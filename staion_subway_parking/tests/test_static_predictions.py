# 작업일 - 2026년 12월 30일 수요일
# 작업자 - 양태건
# 설명 - 정적 모델 결과와 원본 추론값 및 공개 배포 파일 구성을 검증합니다.

import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
from station_2line_subway.평일.app.predictor import SubwayPredictor
from station_2line_subway.주말공휴일.app.predictor import GangnamWeekendPredictor

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "view/data/gangnam-2"
spec = importlib.util.spec_from_file_location("pages_builder", ROOT / "scripts/build_pages.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


# 생성한 파일이 확정 모델의 예측을 그대로 담고 있는지 확인합니다.
class StaticPredictionTest(unittest.TestCase):
    def test_all_static_files(self):
        manifest = builder.validate_static()
        self.assertEqual(manifest["day_count"], 1095)
        self.assertEqual(manifest["row_count"], 20805)
        self.assertEqual(len(set(manifest["dates"]["weekday"] + manifest["dates"]["weekend"])), 1095)

    def test_weekday_original_prediction(self):
        model = SubwayPredictor()
        for day in ["2026-12-16", "2026-12-30"]:
            static = json.loads((DATA / "weekday" / f"{day}.json").read_text())
            actual = model.predict(day)[["승차", "하차"]].to_numpy()
            np.testing.assert_allclose([s["prediction"] for s in static["slots"]], actual, atol=1e-7, rtol=0)

    def test_weekend_original_prediction(self):
        model = GangnamWeekendPredictor()
        for day in ["2026-12-19", "2026-05-01"]:
            static = json.loads((DATA / "weekend" / f"{day}.json").read_text())
            actual = [[r["boarding"], r["alighting"]] for r in model.predict(day)["rows"]]
            np.testing.assert_allclose([s["prediction"] for s in static["slots"]], actual, atol=1e-7, rtol=0)

    def test_public_bundle_excludes_backend(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "site"
            builder.build(output)
            self.assertTrue((output / "view/data/gangnam-2/manifest.json").is_file())
            self.assertTrue((output / "view/index.html").is_file())
            self.assertTrue((output / "view/vendor/three-LICENSE.txt").is_file())
            self.assertFalse((output / "staion_subway_parking").exists())
            self.assertFalse(list(output.rglob("*.joblib")))
            self.assertFalse(list(output.rglob(".env")))


if __name__ == "__main__":
    unittest.main()
