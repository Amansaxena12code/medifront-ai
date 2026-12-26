import os
from datetime import date, time, timedelta
import unittest
from unittest.mock import AsyncMock, patch
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.reception import Arrival, arrive, board
from app.api.visits import Decision, decide, review, visits
from app.db.session import get_engine
from app.schemas.auth import UserRole
from app.schemas.triage import TriageResponse
from app.services.appointments import AppointmentConflict, create_appointment, update_appointment_status
from app.schemas.appointments import AppointmentCreate, AppointmentStatus
from tests.test_reception import profile


@unittest.skipUnless(os.getenv("MEDIFRONT_TEST_RECEPTION") == "1", "Opt-in temporary tables")
class VisitFlow(unittest.IsolatedAsyncioTestCase):
    async def test_clinical_access_and_workflow(self):
        engine = get_engine()
        self.addAsyncCleanup(engine.dispose)
        async with engine.connect() as conn, conn.begin():
            for table in ("profiles", "appointments", "reception_tickets"):
                await conn.execute(text(
                    f"CREATE TEMP TABLE {table} (LIKE public.{table} INCLUDING ALL) ON COMMIT DROP"))
            async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
                await self.exercise(db)
            await conn.rollback()

    async def exercise(self, db):
        patient, doctor = profile(), profile(UserRole.DOCTOR)
        other, staff = profile(UserRole.DOCTOR), profile(UserRole.RECEPTIONIST)
        for u in [patient, doctor, other, staff]:
            await db.execute(text("INSERT INTO profiles(id,role,full_name) VALUES (:id,:role,'Demo')"),
                             {"id": u.id, "role": u.role.value})
        visit, declined = uuid4(), uuid4()
        for key, hour in [(visit, 9), (declined, 11)]:
            await db.execute(text("""INSERT INTO appointments
              (id,patient_id,doctor_id,appointment_date,appointment_time,status,reason,age_years)
              VALUES (:id,:p,:d,(now() AT TIME ZONE 'Asia/Kolkata')::date,
                      make_time(:hour,0,0),'scheduled','fictional checkup',25)"""),
              {"id":key, "p":patient.id, "d":doctor.id, "hour":hour})
        await db.commit()
        self.assertEqual(await visits(other, db), [])
        with self.assertRaises(HTTPException):
            await visits(staff, db)
        for caller in (patient, other, staff):
            with self.assertRaises(HTTPException):
                await decide(visit, Decision(action="accept"), caller, db)
        with patch("app.api.visits._call_gemini", new=AsyncMock(
                return_value=TriageResponse(priority="routine"))):
            await review(visit, patient, db)
        await decide(declined, Decision(action="reject", reason="Unavailable"), doctor, db)
        await decide(visit, Decision(action="accept"), doctor, db)
        with self.assertRaises(HTTPException):
            await decide(visit, Decision(action="call",room="101"), doctor, db)
        await arrive(Arrival(kind="opd", appointment_id=visit, location="Desk"), patient, db)
        await decide(visit, Decision(action="call",room="101"), doctor, db)
        self.assertEqual((await board(patient, db))["tickets"][0]["room"], "101")
        await decide(visit, Decision(action="release"), doctor, db)
        self.assertIsNone((await board(patient, db))["tickets"][0]["room"])
        await decide(visit, Decision(action="call",room="102"), doctor, db)
        with self.assertRaises(AppointmentConflict):
            await update_appointment_status(db, visit, staff.role, staff.id, AppointmentStatus.COMPLETED)
        await decide(visit, Decision(action="start"), doctor, db)
        record = {"notes":"private", "prescription":"demo only"}
        await decide(visit, Decision(action="save", **record), doctor, db)
        before = (await visits(patient, db))[0]
        self.assertNotIn("doctor_notes", before)
        self.assertIsNone(before["prescription"])
        self.assertEqual(before["ai_priority"], "routine")
        self.assertEqual((await visits(doctor, db))[0]["doctor_notes"], "private")
        await decide(visit, Decision(action="complete", **record), doctor, db)
        records = {r["id"]:r for r in await visits(patient, db)}
        self.assertEqual(records[visit]["prescription"], "demo only")
        self.assertEqual(records[declined]["rejection_reason"], "Unavailable")
        self.assertEqual((await board(patient, db))["tickets"], [])
        with self.assertRaises(HTTPException):
            await decide(visit, Decision(action="save"), doctor, db)

        # New bookings and legacy records without gender must coexist.
        self.assertIsNone(records[visit]["gender"])
        booking = await create_appointment(db, patient.id, AppointmentCreate(
            doctor_id=doctor.id, appointment_date=date.today()+timedelta(days=2),
            appointment_time=time(10), gender="Non-binary"))
        for viewer in (patient, doctor):
            saved = {v["id"]: v for v in await visits(viewer, db)}
            self.assertEqual(saved[booking.id]["gender"], "Non-binary")
