# MediFront reception demo

Run Start-MediFront.cmd on the configured Windows PC. On another development installation, configure Supabase and Neon, review the target database and apply the Alembic migrations through 20261226_0002 before starting the servers.

Use two separate browser profiles for the demo. Sign in to the doctor account in one and a separate patient account in the other. Public registration creates patient profiles. The dashboard checks the role stored in Neon.

## Local links

- [Login](http://127.0.0.1:3000/login) · [Register](http://127.0.0.1:3000/register) · [My account](http://127.0.0.1:3000/account) · [Reset password](http://127.0.0.1:3000/forgot-password)
- [Patient](http://127.0.0.1:3000/patient/dashboard) · [Kiosk](http://127.0.0.1:3000/patient/dashboard?view=kiosk) · [OPD check-in](http://127.0.0.1:3000/patient/dashboard?view=checkin) · [Bookings](http://127.0.0.1:3000/patient/dashboard?view=appointments) · [Symptom guidance](http://127.0.0.1:3000/patient/dashboard?view=triage)
- [Doctor](http://127.0.0.1:3000/doctor/dashboard) · [Alerts](http://127.0.0.1:3000/doctor/dashboard?view=alerts) · [Queue](http://127.0.0.1:3000/doctor/dashboard?view=queue) · [Vision](http://127.0.0.1:3000/doctor/dashboard?view=vision)
- [Receptionist](http://127.0.0.1:3000/receptionist/dashboard) · [Admin](http://127.0.0.1:3000/admin/dashboard)
- [API docs](http://127.0.0.1:8000/docs) · [Health](http://127.0.0.1:8000/health)

## Test with fictitious details

1. Book an available doctor for today. The patient can check in once for each active booking using India time. Registration is skipped. Clinical waiting times still apply.
2. For a walk-in, request a counter. The least busy of three demo counters receives the ticket. The load counts open walk-in tickets from the past 12 hours. Staff can redistribute unclaimed tickets if moving one reduces the imbalance.
3. Enter a location and request urgent assistance. Staff should see the request above regular tokens. Acknowledge, send a confirmed destination and verify the patient can read or hear it. Close only after attendance. Optional AI guidance requires consent and a configured Gemini key. A suggestion does not dispatch an alert. The patient sends the request with the red button.
4. Use Hindi dictation only with permission. Some browsers send audio to a speech provider. Review the transcript before sending. In AI Receptionist or the patient kiosk, start the camera for a Hindi greeting when one face is present. Facial movement does not determine urgency. Speak Hindi can suggest the next control for help, OPD or a counter. Check the transcript before opting in to share it. Spoken directions require browser speech support and an active screen.

## Limits

This is a development demo for one facility. Use synthetic information only. Staff can see all open tickets, including notes. Closed records remain in the development database. Do not leave an authenticated session unattended on shared hardware. The board polls about every six seconds while open. No external emergency service, SMS, paging or delivery guarantee is provided. Contact on-site staff immediately for urgent situations.

To exercise the database tests, set MEDIFRONT_TEST_RECEPTION=1 for the backend test process on a migrated development database. The tests use temporary tables and a rolled-back transaction.
