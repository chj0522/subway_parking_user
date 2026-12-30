# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 강남역 2호선 통합 서버
# 설명 - 날짜 유형별 라우터 등록과 기준 예측값 및 기존 API 경로를 검증합니다.

import csv
from pathlib import Path
import unittest

from fastapi.testclient import TestClient
from main import app

ROOT = Path(__file__).resolve().parents[1] / "station_2line_subway"


# 등록된 API 주소에서 실제 모델과 기존 기준 예측값이 올바르게 연결되는지 확인합니다.
class IntegratedLine2Test(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_weekday_predictions(self):
        response = self.client.post("/api/gangnam-2/weekday/predict", json={"date": "2026-12-16"})
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertEqual(payload["day_group"], "평일")
        self.assertEqual(len(payload["rows"]), 19)
        rows = {r["time_slot"]: r for r in payload["rows"]}
        for target, column in [("승차", "boarding"), ("하차", "alighting")]:
            with (ROOT / "평일/tests" / f"{target}_reference_predictions.csv").open(encoding="utf-8-sig") as stream:
                for record in csv.DictReader(stream):
                    if record["수송일자"][:10] == "2026-12-16":
                        self.assertAlmostEqual(rows[record["시간대"]][column], float(record["예측"]), places=7)
        self.assertEqual(self.client.post("/api/gangnam-2/weekday/predict", json={"date": "2026-12-19"}).status_code, 422)

    def test_weekend_predictions(self):
        response = self.client.post("/api/gangnam-2/weekend/predict", json={"date": "2026-12-19"})
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertEqual(payload["day_group"], "토요일")
        self.assertEqual(len(payload["rows"]), 19)
        rows = {r["time_slot"]: r for r in payload["rows"]}
        with (ROOT / "주말공휴일/tests/reference_predictions.csv").open(encoding="utf-8-sig") as stream:
            for record in csv.DictReader(stream):
                if record["date"] == "2026-12-19":
                    column = "boarding" if record["direction"] == "geton" else "alighting"
                    self.assertAlmostEqual(rows[record["time_slot"]][column], float(record["prediction"]), places=7)
        self.assertEqual(self.client.post("/api/gangnam-2/weekend/predict", json={"date": "2026-12-30"}).status_code, 422)

    def test_frontend_routes_and_existing_paths(self):
        for slug, day in [("weekday", "2026-12-30"), ("weekend", "2026-12-19")]:
            response = self.client.get(f"/api/gangnam-2/{slug}/day", params={"day": day})
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(len(response.json()["slots"]), 19)
            self.assertTrue(all(row["actual"] is None for row in response.json()["slots"]))
            self.assertEqual(self.client.get(f"/api/gangnam-2/{slug}/health").status_code, 200)
        paths = self.client.get("/openapi.json").json()["paths"]
        for path in ["/api/yeouido-5/predict", "/api/yeouido/day", "/api/inquiries", "/api/bug_reports", "/api/notices"]:
            self.assertIn(path, paths)
        facility = next(f for f in self.client.get("/health").json()["facilities"] if f["id"] == "gangnam-2")
        self.assertEqual(facility["day_types"], ["평일", "주말·공휴일"])
        keys = [(r.path, method) for r in app.routes if hasattr(r, "methods") for method in r.methods]
        self.assertEqual(len(keys), len(set(keys)))

    def test_web_entry_and_static_files(self):
        response = self.client.get("/", follow_redirects=False)
        self.assertEqual(response.status_code, 307)
        self.assertEqual(response.headers["location"], "/web/station.html?target=0")
        page = self.client.get("/web/station.html")
        self.assertEqual(page.status_code, 200)
        self.assertIn("gangnam-api.js", page.text)
        self.assertIn('id="station-date"', page.text)
        self.assertEqual(self.client.get("/web/gangnam-api.js").status_code, 200)
        self.assertEqual(self.client.get("/web/models/selected_hourly_pipeline.joblib").status_code, 404)


if __name__ == "__main__":
    unittest.main()
