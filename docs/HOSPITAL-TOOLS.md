# MediFront integration demo

Run Start-MediFront.cmd once from the repository root. It checks existing servers first. For manual development run python run.py in backend and pnpm dev in frontend. The backend runner also starts search on loopback port 8010 when available. If running uvicorn directly, run python -m uvicorn main:app --port 8010 separately from ai-service with the backend virtual environment.

## Walkthrough

1. Open http://127.0.0.1:3000/account and select a granted role. For separate accounts use separate browser profiles.
2. Patient dashboard ?view=navigation supports English and Latin-script Hinglish. Try "dawai kahan milegi". Routes are fictional. Replace GUIDE in backend/app/api/directory.py with site-approved directions before use.
3. Search trains a multinomial Naive Bayes topic classifier on 24 hand-written examples at startup. Review EXAMPLES in ai-service/main.py. Unknown words are ignored. This is a small baseline, with no measured generalization. Only selected topic IDs map to trusted directory entries. With consent and a configured key, Gemini can generate an answer from retrieved text. The source cards remain available on generation failure. Do not enter sensitive data.
4. Put GEMINI_API_KEY and optionally GEMINI_MODEL in backend/.env only. Restart the API and test with fictional data. Check the selected model with your account. Never commit keys. Symptom guidance is separate from directory search.
5. From patient ?view=checkin request a walk-in. On receptionist ?view=queue claim it, send a destination and close it. WebSocket notifications carry only refresh signals. A one-use pass expires after 20 seconds. A six-second poll covers disconnects. Use a single API worker for local camera state and notifications.
6. Admin ?view=analytics loads daily ticket totals and appointment status counts in India time, plus active walk-in counts from the last 12 hours. Closure time includes service time.
7. Staff ?view=vision uses the camera attached to the API host. Only with permission, verify the unmirrored view has three equal horizontal zones A, B, C from left to right. Only then set CAMERA_COUNTERS=ABC in backend/.env and restart the API. Median person counts from five recent frames and open ticket counts are combined using the larger count per zone. New walk-ins choose the least loaded zone. Staff may move unclaimed walk-ins with a load gap of at least two. Stale cameras revert to ticket counts.
8. Vision and Alerts show an experimental upright-to-wide box change for staff review. This does not track individuals. Crouching or different people can trigger it. Occlusion and missed detections can hide events. No dispatch, diagnosis or unattended monitoring. Never stage physical falls.

## Deployment and evaluation checklist

Validate configuration with docker compose --env-file frontend/.env.local config --quiet. For a private test host use docker compose --env-file frontend/.env.local up --build with a migrated database. Public frontend values are embedded at build time. Configure HTTPS reverse proxy, WebSocket upgrade, allowed FRONTEND_ORIGIN, external API URL and Supabase redirects. Search is private to Compose. Containers have no webcam mapping. Keep staff portal configuration separate from public build arguments. Hosted camera capture needs a separate approved on-site integration.

Before a pilot, obtain site approval, operator consent and a data handling plan. Start with synthetic cases and consented prerecorded clips. Measure count error against independent labels, missed events and false alerts per hour, staff response time, queue imbalance and screen-reader usability. Record failures, sample sizes and environment. Compare against ticket-only routing. Keep staff in control. No real hospital evaluation has been conducted.
