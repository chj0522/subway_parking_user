# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 평일용 (weekday)
# 설명 - 확정 모델의 예측 재현과 독립 API 계약을 검증합니다.

import json
from pathlib import Path
import unittest

import numpy as np
import pandas as pd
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

ROOT = Path(__file__).resolve().parents[1]


# 기준 예측값과 날짜·시간대 처리 및 웹 응답을 확인합니다.
class WeekdayApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_original_predictions(self):
        references = {
            t: pd.read_csv(ROOT / "tests" / f"{t}_reference_predictions.csv", parse_dates=["수송일자"])
            for t in ["승차", "하차"]
        }
        dates = references["승차"]["수송일자"].drop_duplicates().dt.strftime("%Y-%m-%d").tolist()
        result = get_predictor().predict(dates)
        for target, reference in references.items():
            matched = reference.merge(result, on=["수송일자", "시간대"], validate="one_to_one")
            self.assertEqual(len(matched), 133)
            np.testing.assert_allclose(matched[target], matched["예측"], atol=1e-7, rtol=0)

    def test_day_and_single_slot(self):
        response = self.client.post("/predict", json={"date": "2026-12-30"})
        self.assertEqual(response.status_code, 200, response.text)
        daily = response.json()
        self.assertEqual(daily["day_group"], "평일")
        self.assertEqual(len(daily["rows"]), 19)
        single = self.client.post("/predict", json={"date": "2026-12-30", "time_slot": "16-17시"})
        self.assertEqual(single.status_code, 200)
        expected = next(r for r in daily["rows"] if r["time_slot"] == "16-17시")
        self.assertEqual(single.json()["prediction"]["boarding"], expected["boarding"])
        self.assertEqual(single.json()["target_time"], "2026-12-30T16:00:00+09:00")
        early = self.client.post("/predict", json={"date": "2026-12-30", "time_slot": "06시이전"}).json()
        self.assertTrue(early["is_aggregate"])
        self.assertIsNone(early["hour"])
        self.assertIsNone(early["target_time"])

    def test_health_browser_and_capabilities(self):
        self.assertEqual(self.client.get("/health").json()["available_models"],
                         {"weekend_and_holiday": False, "weekday": True})
        for path in ["day", "display", "admin/day"]:
            response = self.client.get(f"/api/gangnam-2/weekday/{path}", params={"day": "2026-12-30"})
            self.assertEqual(response.status_code, 200)
            self.assertTrue(all(s["actual"] is None for s in response.json()["slots"]))
        capabilities = self.client.get("/api/gangnam-2/weekday/capabilities").json()
        self.assertTrue(capabilities["weekday_supported"])
        self.assertFalse(capabilities["weekend_and_holiday_supported"])

    def test_wrong_dates_and_inputs_rejected(self):
        for body in [
            {}, {"date": "2026-12-19"}, {"date": "2026-12-20"}, {"date": "2026-05-01"},
            {"date": "2028-01-03"}, {"date": "2024-12-30"}, {"date": "2026-02-30"},
            {"date": "2026-12-30", "time_slot": "05-06시"},
            {"target_time": "2026-12-30T16:00:00"},
            {"date": "2026-12-30", "history": []},
        ]:
            self.assertEqual(self.client.post("/predict", json=body).status_code, 422, body)

    def test_integrated_mount(self):
        combined = FastAPI()
        combined.include_router(model_router, prefix="/api/gangnam-2/weekday")
        combined.include_router(frontend_router)
        with TestClient(combined) as client:
            self.assertEqual(client.get("/api/gangnam-2/weekday/health").status_code, 200)
            self.assertEqual(client.post("/api/gangnam-2/weekday/predict", json={"date": "2026-12-30"}).status_code, 200)


if __name__ == "__main__":
    unittest.main()
