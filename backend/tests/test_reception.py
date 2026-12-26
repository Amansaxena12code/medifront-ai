"""Run the database exercise with MEDIFRONT_TEST_RECEPTION=1 on development PostgreSQL."""
import os
import unittest
from uuid import uuid4

from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_profile
from app.api.reception import Arrival, Update, arrive, board, least_busy, update
from app.db.session import get_engine
from app.main import app
from app.schemas.auth import Profile, UserRole


def profile(role=UserRole.PATIENT):
    return Profile(id=uuid4(), full_name="Test", phone=None, role=role)


class ReceptionTests(unittest.TestCase):
    def test_balancing(self):
        self.assertEqual(least_busy({}), "A")
        self.assertEqual(least_busy({"A": 2, "B": 1}), "C")
        self.assertEqual(least_busy({"A": 3, "B": 1, "C": 2}), "B")

    def test_patient_cannot_claim_and_guest_cannot_read(self):
        client = TestClient(app)
        self.assertEqual(client.get("/api/v1/reception").status_code, 401)
        try:
            app.dependency_overrides[get_current_profile] = profile
            response = client.patch("/api/v1/reception/1", json={"action": "claim"})
            self.assertEqual(response.status_code, 403)
        finally:
            app.dependency_overrides.pop(get_current_profile, None)


@unittest.skipUnless(os.getenv("MEDIFRONT_TEST_RECEPTION") == "1", "Opt-in PostgreSQL exercise")
class ReceptionDatabaseTests(unittest.IsolatedAsyncioTestCase):
    async def test_full_flow(self):
        engine = get_engine()
        self.addAsyncCleanup(engine.dispose)
        async with engine.connect() as connection:
            async with connection.begin():
                for name in ["profiles", "appointments", "reception_tickets"]:
                    await connection.execute(text(
                        f"CREATE TEMP TABLE {name} (LIKE public.{name} INCLUDING ALL) ON COMMIT DROP"
                    ))
                async with AsyncSession(connection, join_transaction_mode="create_savepoint") as db:
                    await self.exercise(db)
                await connection.rollback()

    async def exercise(self, db):
        doctor, other = profile(UserRole.DOCTOR), profile(UserRole.RECEPTIONIST)
        patients = [profile() for _ in range(4)]
        patient = patients[0]
        for user in [doctor, other, *patients]:
            await db.execute(text("INSERT INTO profiles(id,role) VALUES (:id,:role)"),
                             {"id": user.id, "role": user.role.value})
        booking = uuid4()
        await db.execute(text("""INSERT INTO appointments
            (id,patient_id,doctor_id,appointment_date,appointment_time,status)
            VALUES (:id,:p,:d,(now() AT TIME ZONE 'Asia/Kolkata')::date,'10:00','confirmed')"""),
            {"id": booking, "p": patient.id, "d": doctor.id})
        await db.commit()
        self.assertEqual(len((await board(patient, db))["bookings"]), 1)
        opd = Arrival(kind="opd", appointment_id=booking, location="Test desk")
        with self.assertRaises(HTTPException):
            await arrive(opd, patients[1], db)
        first = await arrive(opd, patient, db)
        self.assertEqual(first, await arrive(opd, patient, db))
        self.assertFalse((await board(patient, db))["bookings"])
        walk = Arrival(kind="walkin", location="Gate")
        for person in patients:
            self.assertEqual(await arrive(walk, person, db), await arrive(walk, person, db))
        tickets = (await board(doctor, db))["tickets"]
        self.assertEqual([t["counter"] for t in tickets if t["counter"]], ["A","B","C","A"])
        self.assertEqual(len((await board(patients[2], db))["tickets"]), 1)
        a, b = tickets[1:3]
        with self.assertRaises(HTTPException):
            await update(a["id"], Update(action="rebalance"), doctor, db)
        await update(b["id"], Update(action="claim"), doctor, db)
        await update(b["id"], Update(action="close"), doctor, db)
        await update(a["id"], Update(action="rebalance"), doctor, db)
        changed = (await board(patient, db))["tickets"]
        self.assertEqual(next(t["counter"] for t in changed if t["id"] == a["id"]), "B")
        alert = await arrive(Arrival(kind="review", location="Gate"), patient, db)
        self.assertEqual(alert, await arrive(Arrival(kind="help", location="Lobby"), patient, db))
        self.assertEqual((await board(doctor, db))["tickets"][0]["kind"], "help")
        key = alert["id"]
        await update(key, Update(action="claim"), doctor, db)
        with self.assertRaises(HTTPException):
            await update(key, Update(action="direct", room="101"), other, db)
        await update(key, Update(action="direct", room="101"), doctor, db)
        self.assertEqual((await board(patient, db))["tickets"][0]["room"], "101")
        await update(key, Update(action="close"), doctor, db)
        self.assertNotIn(key, [t["id"] for t in (await board(patient, db))["tickets"]])
