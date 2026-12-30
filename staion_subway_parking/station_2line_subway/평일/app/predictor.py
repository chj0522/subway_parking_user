# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 평일용 (weekday)
# 설명 - 학습된 전처리·변환·보정을 적용해 예측합니다.

"""Relocatable inference adapter for the frozen Gangnam Line 2 weekday model."""
from pathlib import Path
import argparse
import json
import threading

from .runtime import HourlyPipeline

import pandas as pd


# 확정 모델을 로드하고 승차·하차 결과를 결합합니다.
class SubwayPredictor:
    """Load once per server process, then reuse. No actual passenger counts needed."""

    # 학습된 구성과 실행에 필요한 모델 또는 네트워크를 초기화합니다.
    def __init__(self, model_path=None):
        path = Path(model_path) if model_path else Path(__file__).resolve().parents[1] / "models" / "selected_hourly_pipeline.joblib"
        self.pipeline = HourlyPipeline(path)
        self._lock = threading.RLock()

    # 날짜를 검증하고 해당 모델의 승차·하차 예측을 계산합니다.
    def predict(self, dates):
        """Return date/time-slot/boarding/alighting as a pandas DataFrame.

        dates: an ISO date string or a list of ISO date strings.
        All dates must be weekdays in the stored calendar, after 2024-12-31.
        Invalid or holiday dates raise ValueError; none are silently skipped.
        """
        with self._lock:
            encoded = self.pipeline.encode(dates)
            normalized = encoded.index.unique()
            if normalized.min() <= pd.Timestamp(self.pipeline.package["train_end"]):
                raise ValueError("2025-01-01 이후의 저장 달력상 평일만 예측할 수 있습니다.")
            boarding = self.pipeline.predict(normalized, "승차").rename(
                columns={"예측": "승차"}
            )
            alighting = self.pipeline.predict(normalized, "하차").rename(
                columns={"예측": "하차"}
            )
            return boarding.merge(
                alighting,
                on=["수송일자", "시간대"],
                validate="one_to_one",
                sort=False,
            )

    # 학습 설정과 입력·달력 정보를 반환합니다.
    def model_info(self):
        package = self.pipeline.package
        return {
            "model_version": "gangnam-2-weekday-v1",
            "station": "강남역 2호선",
            "feature_count": len(package["input_columns"]),
            "time_slots": list(self.pipeline.slots),
            "calendar_start": "2025-01-01",
            "calendar_end": "2027-12-31",
            "training": {"base_years": [2023, 2024], "correction": "2024 OOF", "selection_end": "2026-12-15"},
        }

    # 시간대별 예측과 일별 합계를 JSON으로 변환할 수 있는 자료로 만듭니다.
    def predict_json(self, dates):
        """Return a JSON-serializable payload, preserving unrounded predictions."""
        frame = self.predict(dates)
        daily = frame.groupby("수송일자", sort=True)[["승차", "하차"]].sum().reset_index()
        frame["수송일자"] = frame["수송일자"].dt.strftime("%Y-%m-%d")
        daily["수송일자"] = daily["수송일자"].dt.strftime("%Y-%m-%d")
        return {
            "station": "강남역 2호선",
            "day_type": "평일",
            "unit": "명",
            "time_slots_per_day": len(self.pipeline.slots),
            "predictions": frame.to_dict(orient="records"),
            "daily_totals": daily.to_dict(orient="records"),
        }


# 명령줄 인자를 읽어 서버 또는 예측 파일 내보내기를 실행합니다.
def main():
    parser = argparse.ArgumentParser(description="강남역 2호선 평일 승하차 예측")
    parser.add_argument("--date", nargs="+", required=True, help="YYYY-MM-DD, 복수 날짜 가능")
    parser.add_argument("--output", type=Path, help="JSON 또는 CSV 저장 경로")
    args = parser.parse_args()
    model = SubwayPredictor()
    try:
        if args.output and args.output.suffix.lower() == ".csv":
            model.predict(args.date).to_csv(args.output, index=False, encoding="utf-8-sig")
        else:
            text = json.dumps(model.predict_json(args.date), ensure_ascii=False, indent=2)
            if args.output:
                args.output.write_text(text, encoding="utf-8")
            else:
                print(text)
    except (ValueError, TypeError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
