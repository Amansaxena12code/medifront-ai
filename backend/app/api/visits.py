"""Consultations belong to an assigned doctor and one patient."""
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.api.live import changed
from app.api.reception import DB, TODAY, User
from app.schemas.auth import UserRole
from app.schemas.triage import TriageRequest
from app.services.triage import _call_gemini

router = APIRouter(prefix="/api/v1/visits", tags=["consultations"])


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    action: Literal["accept", "reject", "call", "release", "start", "save", "complete"]
    room: str = Field(default="", max_length=60)
    reason: str = Field(default="", max_length=250)
    notes: str = Field(default="", max_length=5000)
    prescription: str = Field(default="", max_length=3000)


@router.get("")
async def visits(user: User, db: DB):
    doctor = user.role == UserRole.DOCTOR
    if not doctor and user.role != UserRole.PATIENT:
        raise HTTPException(403, "Use your doctor or patient portal.")
    owner, other = ("doctor_id", "patient_id") if doctor else ("patient_id", "doctor_id")
    clinical = ("a.doctor_notes, a.prescription" if doctor else
                "CASE WHEN a.finished_at IS NOT NULL THEN a.prescription END AS prescription")
    rows = await db.execute(text(f"""
        SELECT a.id, a.appointment_date, a.appointment_time, a.status, a.reason,
            a.{other} AS person_id, p.full_name, a.gender, a.age_years, a.ai_priority,
            a.rejection_reason, a.called_at, a.started_at, a.finished_at, {clinical},
            t.created_at AS checked_in, t.room, a.appointment_date = {TODAY} AS today
        FROM appointments a JOIN profiles p ON a.{other}=p.id
        LEFT JOIN reception_tickets t ON t.appointment_id=a.id AND t.closed_at IS NULL
        WHERE a.{owner}=:uid
        ORDER BY (a.called_at IS NOT NULL AND a.status='confirmed') DESC,
                 (a.appointment_date={TODAY} AND t.id IS NOT NULL) DESC,
                 (a.status IN ('scheduled','confirmed')) DESC,
                 a.appointment_date, a.appointment_time, a.id
    """), {"uid": user.id})
    return [dict(row) for row in rows.mappings()]


@router.post("/{visit_id}/review")
async def review(visit_id: UUID, user: User, db: DB):
    """Only the patient can opt in. Send only their booking reason."""
    if user.role != UserRole.PATIENT:
        raise HTTPException(403, "Patient consent required.")
    params = {"id": visit_id, "uid": user.id}
    eligible = """id=:id AND patient_id=:uid AND ai_priority IS NULL
                  AND status IN ('scheduled','confirmed') AND called_at IS NULL"""
    reason = await db.scalar(text(f"SELECT reason FROM appointments WHERE {eligible}"), params)
    if not reason or not reason.strip() or len(reason) > 1500:
        raise HTTPException(409, "Use an active, unreviewed booking with a short reason.")
    await db.rollback()
    try:
        reply = await _call_gemini(TriageRequest(symptoms=reason))
    except Exception:
        raise HTTPException(502, "AI unavailable. Your appointment is unchanged.") from None
    saved = await db.scalar(text(f"""UPDATE appointments SET ai_priority=:priority
        WHERE {eligible} AND reason=:reason RETURNING id"""),
        {**params, "priority": reply.priority, "reason": reason})
    if not saved:
        raise HTTPException(409, "Visit changed. Refresh first.")
    await db.commit()
    changed()
    return {"priority": reply.priority}


@router.patch("/{visit_id}")
async def decide(visit_id: UUID, body: Decision, user: User, db: DB):
    if user.role != UserRole.DOCTOR:
        raise HTTPException(403, "Doctor access required.")
    params = {"id": visit_id, "uid": user.id, **body.model_dump()}
    row = (await db.execute(text(f"""
        SELECT status, called_at, started_at, appointment_date={TODAY} AS today
        FROM appointments WHERE id=:id AND doctor_id=:uid FOR UPDATE
    """), params)).first()
    if not row:
        raise HTTPException(404, "Visit not found.")
    action = body.action
    if action == "accept" and row.status == "scheduled":
        change = "status='confirmed'"
    elif action == "reject" and row.status == "scheduled" and body.reason:
        change = "status='cancelled', rejection_reason=:reason"
        await db.execute(text("""UPDATE reception_tickets SET closed_at=now()
            WHERE appointment_id=:id AND closed_at IS NULL"""), params)
    elif row.status != "confirmed":
        raise HTTPException(409, "Check the appointment status and required fields.")
    elif action == "call" and row.today and not row.called_at and body.room:
        claimed = await db.scalar(text("""UPDATE reception_tickets
            SET room=:room, claimed_by=:uid WHERE appointment_id=:id
            AND kind='opd' AND closed_at IS NULL RETURNING id"""), params)
        if not claimed:
            raise HTTPException(409, "Patient must check in first.")
        change = "called_at=now()"
    elif action == "release" and row.called_at and not row.started_at:
        await db.execute(text("""UPDATE reception_tickets SET room=NULL, claimed_by=NULL
            WHERE appointment_id=:id AND closed_at IS NULL"""), params)
        change = "called_at=NULL"
    elif action == "start" and row.called_at and not row.started_at:
        change = "started_at=now()"
    elif action in ("save", "complete") and row.started_at:
        change = "doctor_notes=:notes, prescription=:prescription"
        if action == "complete":
            change += ", status='completed', finished_at=now()"
            await db.execute(text("""UPDATE reception_tickets SET closed_at=now()
                WHERE appointment_id=:id AND closed_at IS NULL"""), params)
    else:
        raise HTTPException(409, "Refresh the visit and check the required step.")
    try:
        await db.execute(text(f"UPDATE appointments SET {change} WHERE id=:id"), params)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "Finish the active visit first or refresh the queue.") from None
    changed()
    return {"id": visit_id, "action": action}
