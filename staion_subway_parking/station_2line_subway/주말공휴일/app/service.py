# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 주말·공휴일용 (weekend)
# 설명 - 모델 로딩과 시간대별 응답 구성을 처리합니다.

"""Shared local inference, used by model and browser routers."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from functools import lru_cache
from zoneinfo import ZoneInfo

from .predictor import GangnamWeekendPredictor

SEOUL = ZoneInfo("Asia/Seoul")
STATION_LINE_ID = "gangnam-2"
TIME_SLOTS = ("06시이전",) + tuple(f"{hour:02d}-{hour + 1:02d}시" for hour in range(6, 24))


# 학습된 모델을 한 번 로드해 요청 간에 재사용합니다.
@lru_cache(maxsize=1)
def get_predictor() -> GangnamWeekendPredictor:
    return GangnamWeekendPredictor()


# 추론 결과를 날짜별 행·합계 및 모델 식별 정보로 구성합니다.
def forecast_day(day: date) -> dict:
    payload = get_predictor().predict(day.isoformat())
    payload["station_line_id"] = STATION_LINE_ID
    payload["model_scope"] = "주말·공휴일"
    return payload
# 합산 시간대와 개별 한 시간 구간을 구분해 시각 정보를 만듭니다.
def slot_metadata(day: date, slot: str) -> dict:
    if slot not in TIME_SLOTS:
        raise ValueError("지원하는 시간대가 아닙니다. 06시이전 또는 06-07시~23-24시를 선택하세요.")
    if slot == "06시이전":
        return {"time_slot": slot, "hour": None, "is_aggregate": True,
                "interval_start": None, "interval_end": None}
    hour = int(slot[:2])
    start = datetime.combine(day, datetime.min.time(), tzinfo=SEOUL) + timedelta(hours=hour)
    return {"time_slot": slot, "hour": hour, "is_aggregate": False,
            "interval_start": start.isoformat(), "interval_end": (start + timedelta(hours=1)).isoformat()}
