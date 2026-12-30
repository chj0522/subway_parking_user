# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 주말·공휴일용 (weekend)
# 설명 - 모델 로딩과 시간대별 응답 구성을 처리합니다.

"""Shared local inference, used by model and browser routers."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import sys
from pathlib import Path

# Support both the integrated server and standalone app.main execution.
sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from station_2line_subway.published import forecast, model_info

SCOPE = "weekend"

SEOUL = ZoneInfo("Asia/Seoul")
STATION_LINE_ID = "gangnam-2"
TIME_SLOTS = ("06시이전",) + tuple(f"{hour:02d}-{hour + 1:02d}시" for hour in range(6, 24))


def forecast_day(day: date) -> dict:
    return forecast(day, SCOPE)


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
