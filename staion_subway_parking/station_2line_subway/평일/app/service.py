# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 평일용 (weekday)
# 설명 - 모델 로딩과 시간대별 응답 구성을 처리합니다.

from datetime import date, datetime, timedelta
from functools import lru_cache
from zoneinfo import ZoneInfo
from .predictor import SubwayPredictor

SEOUL = ZoneInfo("Asia/Seoul")
STATION_LINE_ID = "gangnam-2"
TIME_SLOTS = ("06시이전",) + tuple(f"{hour:02d}-{hour + 1:02d}시" for hour in range(6, 24))

# 학습된 모델을 한 번 로드해 요청 간에 재사용합니다.
@lru_cache(maxsize=1)
def get_predictor() -> SubwayPredictor:
    return SubwayPredictor()

# 추론 결과를 날짜별 행·합계 및 모델 식별 정보로 구성합니다.
def forecast_day(day: date) -> dict:
    payload = get_predictor().predict_json(day.isoformat())
    rows = [{"time_slot": r["시간대"], "boarding": r["승차"], "alighting": r["하차"]} for r in payload["predictions"]]
    totals = payload["daily_totals"][0]
    return {"date": day.isoformat(), "station": "강남", "station_code": "0222", "line": "2호선",
            "station_line_id": STATION_LINE_ID, "day_group": "평일", "model_scope": "평일",
            "model_version": "gangnam-2-weekday-v1", "rows": rows,
            "totals": {"boarding": totals["승차"], "alighting": totals["하차"]},
            "notes": ["06시이전은 합산 구간이며 원자료별 집계 범위가 다릅니다. 예측값은 반올림 전 인원입니다."]}

# 합산 시간대와 개별 한 시간 구간을 구분해 시각 정보를 만듭니다.
def slot_metadata(day: date, slot: str) -> dict:
    if slot not in TIME_SLOTS:
        raise ValueError("지원하는 시간대가 아닙니다. 06시이전 또는 06-07시~23-24시를 선택하세요.")
    if slot == "06시이전":
        return {"time_slot": slot, "hour": None, "is_aggregate": True, "interval_start": None, "interval_end": None}
    hour = int(slot[:2])
    start = datetime.combine(day, datetime.min.time(), tzinfo=SEOUL) + timedelta(hours=hour)
    return {"time_slot": slot, "hour": hour, "is_aggregate": False,
            "interval_start": start.isoformat(), "interval_end": (start + timedelta(hours=1)).isoformat()}
