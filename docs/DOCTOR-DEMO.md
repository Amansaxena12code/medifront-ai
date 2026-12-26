# Doctor consultation demo

Apply the schema from backend with python -m alembic upgrade head using the project environment. Use synthetic data only. Use separate demo patient and doctor accounts or authorized portal tabs.

1. In Patient > Appointments select the doctor and book an available future slot today in India time. Age, gender and a reason are optional. Existing bookings can have missing details.
2. On an active booking, Review reason with Gemini asks for confirmation before sending the reason. The suggestion is visible to the patient and assigned doctor. It neither changes queue order nor sends an urgent request. For the urgent flow use Request urgent help separately.
3. In Doctor > Appointments accept a scheduled booking or reject it with a patient-visible reason. Acceptance sets confirmed. Rejection records a cancellation. Refresh visits if needed.
4. The patient selects today's booking in Patient Check-In. Call next patient uses the first confirmed checked-in appointment in appointment-time order. This queue covers booked OPD visits, separate from walk-in counter allocation.
5. Enter a verified room and call. The room appears on the patient's ticket. The call assigns the OPD ticket to the doctor. Withdraw a mistaken call before starting. Only one active call or consultation is allowed per doctor.
6. Select Start consultation after arrival. Save draft before leaving. Only the assigned doctor sees private notes and the draft. Completing closes the OPD ticket, locks the record and shares the finalized prescription text with the patient. This demo does not issue legally signed prescriptions or contact pharmacies.
7. Prior completed visits with the same doctor appear under Patient history. For urgent sound press Enable urgent sound on the reception board. A test tone plays, then a tone for new urgent tickets while the board is mounted. The browser must allow playback.

Test with MEDIFRONT_TEST_RECEPTION=1 and python -m unittest discover from backend. The visit integration test uses temporary PostgreSQL tables and a stub AI response. Verify audio separately on the demo PC. Do not use this prototype as an emergency dispatch or clinical record system.
