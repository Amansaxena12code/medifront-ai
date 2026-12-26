from fastapi import APIRouter, Depends
from sqlalchemy import text
from app.api.dependencies import require_roles
from app.api.reception import DB, Staff, TODAY, counter_loads
from app.schemas.auth import UserRole
from app.vision.zones import snapshot

router = APIRouter(prefix="/api/v1/operations")


@router.get("/zones")
async def zones(user: Staff):
    return snapshot()


@router.get("/analytics")
async def analytics(db: DB, user=Depends(require_roles(UserRole.ADMIN))):
    result = await db.execute(text(f"""
        SELECT count(*) AS arrivals, count(closed_at) AS served,
          count(*) FILTER (WHERE closed_at IS NULL) AS open_today,
          count(*) FILTER (WHERE kind IN ('help','review')) AS requests,
          round(avg(extract(epoch FROM closed_at-created_at)/60),1) AS minutes_to_close
        FROM reception_tickets WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date={TODAY}
    """))
    appointments = await db.execute(text(f"""
        SELECT status,count(*) FROM appointments WHERE appointment_date={TODAY} GROUP BY status
    """))
    return {"today": dict(result.mappings().one()), "appointments": dict(appointments.all()),
            "counters": await counter_loads(db)}
