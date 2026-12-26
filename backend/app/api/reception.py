"""Authenticated arrivals and staff acknowledgement. No automated medical routing."""
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.live import changed
from app.vision.zones import adjust
from app.api.dependencies import get_current_profile, require_roles
from app.db.session import get_db_session
from app.schemas.auth import Profile, UserRole

router = APIRouter(prefix="/api/v1/reception", tags=["reception"])
DB = Annotated[AsyncSession, Depends(get_db_session)]
User = Annotated[Profile, Depends(get_current_profile)]
Staff = Annotated[Profile, Depends(require_roles(UserRole.RECEPTIONIST, UserRole.DOCTOR))]
TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date"
COUNTERS = ("A", "B", "C")


class Arrival(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    kind: Literal["help", "review", "opd", "walkin"]
    appointment_id: UUID | None = None
    location: str = Field(min_length=1, max_length=80)
    note: str = Field(default="", max_length=300)


class Update(BaseModel):
    action: Literal["claim", "direct", "close", "rebalance"]
    room: str = Field(default="", max_length=60)


def least_busy(loads):
    return min(COUNTERS, key=lambda key: loads.get(key, 0))


async def counter_loads(db):
    rows = await db.execute(text("""SELECT counter,count(*) FROM reception_tickets
        WHERE kind='walkin' AND closed_at IS NULL AND created_at >= now()-interval '12 hours'
        GROUP BY counter"""))
    return dict(rows.all())


# Do not expose other patients or staff identifiers on the patient screen.
@router.get("")
async def board(user: User, db: DB):
    patient = user.role == UserRole.PATIENT
    urgent = "t.kind IN ('help','review')"
    fields = "false AS mine" if patient else "t.claimed_by=:uid AS mine, p.full_name AS patient"
    rows = await db.execute(text(f"""
        SELECT t.id,t.kind,t.counter,t.location,t.created_at,t.room,t.note,
               t.claimed_by IS NOT NULL AS acknowledged,t.appointment_id,{fields}
        FROM reception_tickets t JOIN profiles p ON p.id=t.patient_id
        LEFT JOIN appointments a ON a.id=t.appointment_id
        WHERE t.closed_at IS NULL AND {('t.patient_id=:uid' if patient else 'TRUE')}
          AND ({urgent} OR (t.kind='walkin' AND t.created_at >= now()-interval '12 hours')
               OR (a.status IN ('scheduled','confirmed') AND a.appointment_date={TODAY}))
        ORDER BY ({urgent}) DESC,t.created_at,t.id
    """), {"uid": user.id})
    bookings = []
    if patient:
        result = await db.execute(text(f"""
            SELECT a.id,a.appointment_time AS time,d.full_name AS doctor
            FROM appointments a JOIN profiles d ON d.id=a.doctor_id
            WHERE a.patient_id=:uid AND a.appointment_date={TODAY}
            AND a.status IN ('scheduled','confirmed')
            AND NOT EXISTS (SELECT 1 FROM reception_tickets t WHERE t.appointment_id=a.id)
            ORDER BY a.appointment_time
        """), {"uid": user.id})
        bookings = result.mappings().all()
    available = await db.scalar(text(
        "SELECT EXISTS(SELECT 1 FROM profiles WHERE role IN ('admin','doctor','receptionist') OR cardinality(staff_roles)>0)"
    )) if patient else True
    return {"staff_configured": available, "tickets": [dict(r) for r in rows.mappings()], "bookings": [dict(b) for b in bookings]}


@router.post("")
async def arrive(body: Arrival, user: User, db: DB):
    if user.role != UserRole.PATIENT:
        raise HTTPException(403, "Use a patient account to check in.")
    if (body.kind == "opd") != bool(body.appointment_id):
        raise HTTPException(422, "Select a valid booking for OPD.")
    params = {**body.model_dump(), "uid": user.id, "counter": None}
    # Serialize assignments across API workers, including double taps.
    await db.execute(text("SELECT pg_advisory_xact_lock(7358042)"))
    if body.kind == "opd":
        booking = await db.scalar(text(f"""
            SELECT id FROM appointments WHERE id=:appointment_id AND patient_id=:uid
            AND appointment_date={TODAY} AND status IN ('scheduled','confirmed') FOR UPDATE
        """), params)
        if not booking:
            raise HTTPException(409, "Only your active bookings for today can be checked in.")
        condition = "appointment_id=:appointment_id"
    elif body.kind == "walkin":
        condition = "kind='walkin' AND closed_at IS NULL AND created_at >= now()-interval '12 hours'"
    else:
        condition = "kind IN ('help','review') AND closed_at IS NULL"
    prior = (await db.execute(text(f"""
        SELECT id,closed_at FROM reception_tickets WHERE patient_id=:uid AND {condition} FOR UPDATE
    """), params)).first()
    if prior:
        if prior.closed_at:
            raise HTTPException(409, "This visit was already served.")
        if body.kind == "help":
            await db.execute(text("""UPDATE reception_tickets SET kind='help',location=:location,
                note=CASE WHEN :note='' THEN note ELSE :note END WHERE id=:id"""),
                {**params, "id": prior.id})
        await db.commit()
        changed()
        return {"id": prior.id}
    if body.kind == "walkin":
        params["counter"] = least_busy(adjust(await counter_loads(db)))
    ticket = await db.scalar(text("""INSERT INTO reception_tickets
        (patient_id,kind,appointment_id,counter,location,note)
        VALUES (:uid,:kind,:appointment_id,:counter,:location,:note) RETURNING id"""), params)
    await db.commit()
    changed()
    return {"id": ticket}


@router.patch("/{ticket_id}")
async def update(ticket_id: int, body: Update, user: Staff, db: DB):
    room = body.room.strip()
    if body.action == "direct" and not room:
        raise HTTPException(422, "Enter a staff-confirmed destination.")
    if body.action == "rebalance":
        await db.execute(text("SELECT pg_advisory_xact_lock(7358042)"))
        current = await db.scalar(text("""SELECT counter FROM reception_tickets
            WHERE id=:id AND kind='walkin' AND closed_at IS NULL AND claimed_by IS NULL
            AND created_at >= now()-interval '12 hours' FOR UPDATE"""), {"id": ticket_id})
        if not current:
            raise HTTPException(409, "Only unclaimed walk-ins can move.")
        loads = adjust(await counter_loads(db))
        target = least_busy(loads)
        if loads.get(current, 0) - loads.get(target, 0) < 2:
            raise HTTPException(409, "This transfer would not improve the balance.")
        await db.execute(text("UPDATE reception_tickets SET counter=:target WHERE id=:id"),
                         {"target": target, "id": ticket_id})
        await db.commit()
        changed()
        return {"id": ticket_id}
    change = {
        "claim": "claimed_by=:uid",
        "direct": "room=:room",
        "close": "closed_at=now()",
    }[body.action]
    owner = "claimed_by IS NULL" if body.action == "claim" else "claimed_by=:uid"
    if body.action == "close":
        owner += " AND appointment_id IS NULL"
    if body.action == "direct":
        owner += """ AND NOT EXISTS (SELECT 1 FROM appointments a
            WHERE a.id=reception_tickets.appointment_id AND a.called_at IS NOT NULL)"""
    row = await db.scalar(text(f"""UPDATE reception_tickets SET {change}
        WHERE id=:id AND closed_at IS NULL AND {owner} RETURNING id"""),
        {"uid": user.id, "room": room, "id": ticket_id})
    if not row:
        raise HTTPException(409, "Ticket changed or belongs to another staff member. Refresh the board.")
    await db.commit()
    changed()
    return {"id": row}
