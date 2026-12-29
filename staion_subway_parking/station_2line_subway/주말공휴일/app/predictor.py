# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 주말·공휴일용 (weekend)
# 설명 - 학습된 전처리·변환·보정을 적용해 예측합니다.

"""Portable inference for the exported Gangnam Line 2 weekend models.

Only numpy/joblib/scikit-learn are required at inference time. No notebook,
training CSV, TAIMS directory, or holidays package is read by this module.
"""
from __future__ import annotations

import argparse
from datetime import date as Date
import json
from pathlib import Path
import re
from typing import Iterable

import joblib
import numpy as np
import sklearn

DEFAULT_MODEL = Path(__file__).resolve().parent.parent / "models" / "gangnam_weekend_final.joblib"


# 저장된 전처리·달력·보정을 사용해 승차와 하차를 예측합니다.
class GangnamWeekendPredictor:
    """Load once at server startup, then call predict(YYYY-MM-DD)."""
    # 학습된 구성과 실행에 필요한 모델 또는 네트워크를 초기화합니다.
    def __init__(self, model_path: str | Path = DEFAULT_MODEL):
        self.bundle = joblib.load(Path(model_path))
        if self.bundle.get("artifact_type") != "gangnam_line2_weekend_corrected_rf":
            raise ValueError("지원하지 않는 모델 파일입니다.")
        if self.bundle.get("schema_version") != 1:
            raise ValueError("지원하지 않는 모델 스키마입니다.")
        trained_version = self.bundle["versions"]["scikit-learn"]
        if sklearn.__version__ != trained_version:
            raise RuntimeError(
                f"scikit-learn 버전이 다릅니다. 모델: {trained_version}, 현재: {sklearn.__version__}. "
                "함께 제공한 requirements.txt를 사용하세요."
            )
        self.date_index = {
            value: position for position, value in enumerate(self.bundle["calendar"]["dates"])
        }
        self.feature_names = tuple(self.bundle["feature_names"])
        self.slots = tuple(self.bundle["time_slots"])
        tensor = self.bundle["calendar"]["features"]
        if tensor.shape != (len(self.date_index), 19, 122):
            raise ValueError("모델 전처리 정보의 형태가 올바르지 않습니다.")
        if len(self.feature_names) != 122 or len(self.slots) != 19:
            raise ValueError("입력 특성 또는 시간대 정보가 올바르지 않습니다.")
        for model in self.bundle["models"].values():
            if model.n_features_in_ != len(self.feature_names):
                raise ValueError("모델 입력 특성 수가 전처리 정보와 다릅니다.")
    # 날짜를 검증하고 해당 모델의 승차·하차 예측을 계산합니다.
    def predict(self, date: str) -> dict:
        """Return 19 corrected hourly predictions for one eligible date.

        Nonholiday weekdays and dates outside the frozen calendar range are rejected.
        The 06시이전 row is always retained; excluding Dec19 from evaluation did not
        delete that slot from the trained model.
        """
        if not isinstance(date, str) or re.fullmatch(r"\d{4}-\d{2}-\d{2}", date) is None:
            raise ValueError("날짜는 YYYY-MM-DD 형식으로 입력하세요.")
        try:
            parsed = Date.fromisoformat(date)
        except ValueError as exc:
            raise ValueError("유효한 날짜를 입력하세요.") from exc
        calendar = self.bundle["calendar"]
        if not calendar["start"] <= date <= calendar["end"]:
            raise ValueError(
                f"지원 달력 범위는 {calendar['start']}~{calendar['end']}입니다."
            )
        position = self.date_index.get(date)
        if position is None:
            raise ValueError("이 모델은 토요일·일요일·공휴일 전용입니다. 일반 평일은 예측하지 않습니다.")
        features = calendar["features"][position]
        group = int(calendar["group_indices"][position])
        boarding = np.maximum(self.bundle["models"]["geton"].predict(features), 0.0)
        alighting = np.maximum(self.bundle["models"]["getoff"].predict(features), 0.0)
        boarding = np.maximum(
            boarding + self.bundle["calibrations"]["geton"]["values"], 0.0
        )
        alighting = np.maximum(
            alighting * self.bundle["calibrations"]["getoff"]["values"][group], 0.0
        )
        if not (np.isfinite(boarding).all() and np.isfinite(alighting).all()):
            raise RuntimeError("모델 예측값에 유효하지 않은 수치가 있습니다.")
        rows = [
            {"time_slot": slot, "boarding": float(on), "alighting": float(off)}
            for slot, on, off in zip(self.slots, boarding, alighting)
        ]
        return {
            "date": parsed.isoformat(),
            "station": "강남",
            "station_code": "0222",
            "line": "2호선",
            "day_group": "토요일" if group == 1 else "일요일·공휴일",
            "model_version": self.bundle["model_version"],
            "rows": rows,
            "totals": {
                "boarding": float(boarding.sum()),
                "alighting": float(alighting.sum()),
            },
            "notes": [self.bundle["early_slot_note"]],
        }
    # 여러 날짜의 예측 결과를 순서대로 반환합니다.
    def predict_many(self, dates: Iterable[str]) -> list[dict]:
        return [self.predict(value) for value in dates]
    # 학습 설정과 입력·달력 정보를 반환합니다.
    def model_info(self) -> dict:
        """Return JSON-serializable model metadata, without the fitted models."""
        return {
            "model_version": self.bundle["model_version"],
            "station": "강남역 2호선",
            "feature_count": len(self.feature_names),
            "time_slots": list(self.slots),
            "calendar_start": self.bundle["calendar"]["start"],
            "calendar_end": self.bundle["calendar"]["end"],
            "training": self.bundle["training"],
            "model_specs": self.bundle["model_specs"],
        }
# 명령줄 인자를 읽어 서버 또는 예측 파일 내보내기를 실행합니다.
def main() -> None:
    parser = argparse.ArgumentParser(description="강남역 2호선 주말·공휴일 시간대별 예측")
    parser.add_argument("date", help="예: 2026-12-19")
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    args = parser.parse_args()
    try:
        result = GangnamWeekendPredictor(args.model).predict(args.date)
    except (ValueError, RuntimeError, FileNotFoundError) as exc:
        parser.exit(2, f"오류: {exc}\n")
    print(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
