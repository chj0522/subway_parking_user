# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 주말·공휴일용 (weekend)
# 설명 - 기준 예측값과 API 요청·응답을 검증합니다.

"""Verify the copied model, API contracts and untouched reference predictions."""
import csv
import hashlib
import json
from pathlib import Path
import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient

try:
    from ..app.main import app, model_router
    from ..app.frontend import router as frontend_router
    from ..app.service import get_predictor
except ImportError:
    from app.main import app, model_router
    from app.frontend import router as frontend_router
    from app.service import get_predictor

ROOT = Path(__file__).resolve().parent.parent


class GangnamApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.predictor = get_predictor()

    def test_model_hash(self):
        manifest = json.loads((ROOT / "models/manifest.json").read_text())
        model = ROOT / "models" / manifest["artifact"]
        self.assertEqual(hashlib.sha256(model.read_bytes()).hexdigest(), manifest["sha256"])

    def test_all_3496_reference_predictions(self):
        with (ROOT / "tests/reference_predictions.csv").open(encoding="utf-8-sig", newline="") as stream:
            reference = list(csv.DictReader(stream))
        outputs = {date: self.predictor.predict(date) for date in sorted({r["date"] for r in reference})}
        for row in reference:
            field = "boarding" if row["direction"] == "geton" else "alighting"
            estimate = next(r[field] for r in outputs[row["date"]]["rows"] if r["time_slot"] == row["time_slot"])
            self.assertAlmostEqual(estimate, float(row["prediction"]), places=9)
        self.assertEqual(len(reference), 3496)

    def test_health_and_model(self):
        self.assertEqual(self.client.get("/health").json()["status"], "ok")
        self.assertEqual(self.client.get("/model").json()["feature_count"], 122)

    def test_day_and_single_slot(self):
        daily = self.client.get("/predict", params={"date": "2026-12-19"})
        self.assertEqual(daily.status_code, 200)
        self.assertEqual(len(daily.json()["rows"]), 19)
        single = self.client.post("/predict", json={"date": "2026-12-19", "time_slot": "16-17시"})
        self.assertEqual(single.status_code, 200)
        expected = next(r for r in daily.json()["rows"] if r["time_slot"] == "16-17시")
        self.assertEqual(single.json()["prediction"], {"boarding": expected["boarding"], "alighting": expected["alighting"]})
        self.assertEqual(single.json()["target_time"], "2026-12-19T16:00:00+09:00")
        hourly = self.client.post("/predict", json={"target_time": "2026-12-19T16:00:00+09:00"})
        self.assertEqual(hourly.json()["prediction"], single.json()["prediction"])

    def test_early_aggregate_is_not_hour_five(self):
        early = self.client.post("/predict", json={"date": "2026-12-19", "time_slot": "06시이전"})
        self.assertEqual(early.status_code, 200)
        self.assertTrue(early.json()["is_aggregate"])
        self.assertIsNone(early.json()["hour"])
        self.assertIsNone(early.json()["target_time"])
        self.assertAlmostEqual(early.json()["prediction"]["boarding"], 362.0863813131319, places=9)
        self.assertEqual(self.client.post("/predict", json={"target_time": "2026-12-19T05:00:00+09:00"}).status_code, 422)

    def test_browser_payload_and_aliases(self):
        for endpoint in ["/api/gangnam-2/weekend/day", "/api/gangnam-2/weekend/display", "/api/gangnam-2/weekend/admin/day"]:
            response = self.client.get(endpoint, params={"day": "2026-12-20"})
            self.assertEqual(response.status_code, 200)
            payload = response.json()
            self.assertEqual(len(payload["slots"]), 19)
            self.assertTrue(all(row["actual"] is None for row in payload["slots"]))
            self.assertTrue(all(row["prediction_available"] for row in payload["slots"]))
            self.assertIsNone(payload["slots"][0]["hour"])
        capabilities = self.client.get("/api/gangnam-2/weekend/capabilities").json()
        self.assertFalse(capabilities["weekday_supported"])
        self.assertFalse(capabilities["weather_required"])

    def test_invalid_or_unsupported_input(self):
        for body in [
            {}, {"date": "2026-12-16"}, {"date": "2028-01-01"},
            {"date": "2026-02-30"}, {"date": "2026-12-19", "time_slot": "05-06시"},
            {"target_time": "2026-12-19T16:00:00"},
            {"date": "2026-12-20", "target_time": "2026-12-19T16:00:00+09:00"},
            {"date": "2026-12-19", "history": []},
        ]:
            self.assertEqual(self.client.post("/predict", json=body).status_code, 422, body)
        self.assertEqual(self.client.post("/predict", json={"date": "2026-05-01"}).status_code, 200)

    def test_integrated_router_mount_without_parent_changes(self):
        integrated = FastAPI()
        integrated.include_router(model_router, prefix="/api/gangnam-2")
        integrated.include_router(frontend_router)
        client = TestClient(integrated)
        self.assertEqual(client.get("/api/gangnam-2/health").status_code, 200)
        self.assertEqual(client.post("/api/gangnam-2/predict", json={"date": "2026-12-19"}).status_code, 200)
        self.assertEqual(client.get("/api/gangnam-2/weekend/day", params={"day": "2026-12-19"}).status_code, 200)


if __name__ == "__main__":
    unittest.main()
