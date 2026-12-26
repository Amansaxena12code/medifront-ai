import os
import runpy
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from app.api import live
from app.api.dependencies import get_current_profile
from app.main import app
from app.vision import zones
from tests.test_reception import profile


class HospitalTools(unittest.TestCase):
    def tearDown(self):
        app.dependency_overrides.pop(get_current_profile, None)
        zones.reset()

    def test_search(self):
        service = runpy.run_path(str(Path(__file__).resolve().parents[2]/"ai-service/main.py"))
        client = TestClient(service["app"])
        for query, expected in [("dawai kahan milegi", "pharmacy"), ("blood test", "lab"),
                                ("token", "walkin"), ("urgent help", "help"),
                                ("opd booking", "opd"), ("booking ho gayi", "arrival"),
                                ("book appointment", "opd"), ("check in", "arrival")]:
            ids = client.post("/search", json={"question":query}).json()["ids"]
            self.assertEqual(ids[0], expected)
        self.assertEqual(client.post("/search", json={"question":"xyz"}).json()["ids"], [])

    def test_access(self):
        client = TestClient(app)
        self.assertEqual(client.post("/api/v1/live").status_code, 401)
        self.assertEqual(client.get("/api/v1/directory").status_code, 401)
        app.dependency_overrides[get_current_profile] = profile
        for path in ("analytics", "zones"):
            self.assertEqual(client.get("/api/v1/operations/"+path).status_code, 403)
        self.assertIn("lab", client.get("/api/v1/directory").json()["guide"])

    def test_socket(self):
        app.dependency_overrides[get_current_profile] = profile
        with TestClient(app) as client:
            ticket = client.post("/api/v1/live").json()["ticket"]
            headers = {"origin":live.get_cors_origins()[0]}
            with client.websocket_connect("/api/v1/live", headers=headers) as ws:
                ws.send_text(ticket)
                import asyncio
                async def fire():
                    for _ in range(100):
                        if live.listeners:
                            live.changed()
                            return
                        await asyncio.sleep(0.01)
                    raise AssertionError("listener unavailable")
                client.portal.call(fire)
                self.assertEqual(ws.receive_text(), "refresh")
            with client.websocket_connect("/api/v1/live", headers=headers) as ws:
                ws.send_text(ticket)
                with self.assertRaises(WebSocketDisconnect):
                    ws.receive_text()

    def test_zones(self):
        for i in range(5):
            zones.observe([{"box_xyxy": [10,10,20,50] if i<2 else [1,10,29,20]}], 120)
        self.assertTrue(zones.snapshot()["review"])
        with patch.dict(os.environ, CAMERA_COUNTERS="ABC"):
            self.assertEqual(zones.adjust({"B":2}), {"A":1,"B":2,"C":0})
            with patch.object(zones.time, "monotonic", return_value=zones.history[-1][0]+6):
                self.assertEqual(zones.adjust({}), {})
        zones.reset()
        self.assertFalse(zones.snapshot()["review"])
