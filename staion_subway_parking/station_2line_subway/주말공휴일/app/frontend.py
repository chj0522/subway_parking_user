# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 주말·공휴일용 (weekend)
# 설명 - HTML·관리자 화면용 예측 JSON을 제공합니다.

"""Browser-facing JSON contract; no synthetic actuals or external writes."""
from datetime import date, datetime

from fastapi import APIRouter, HTTPException
from .service import SEOUL, STATION_LINE_ID, forecast_day, model_info, slot_metadata

router = APIRouter(prefix="/api/gangnam-2/weekend")


# 화면용 시간대별 예측을 만들고 미연결 실제값을 null로 표시합니다.
@router.get("/day")
@router.get("/display")
@router.get("/admin/day")
def day_data(day: date):
    try:
        prediction = forecast_day(day)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except (FileNotFoundError, RuntimeError) as exc:
        raise HTTPException(503, f"모델을 사용할 수 없습니다: {exc}") from exc
    slots = [{**slot_metadata(day, row["time_slot"]),
              "prediction": [row["boarding"], row["alighting"]],
              "actual": None, "prediction_available": True, "actual_available": False,
              "display_source": "admin_published"} for row in prediction["rows"]]
    return {"date": day.isoformat(), "station_line_id": STATION_LINE_ID,
            "station": "강남", "line": "2호선", "day_type": prediction["day_group"],
            "slots": slots, "totals": prediction["totals"], "model_version": prediction["model_version"],
            "actual_source": "not_connected", "notes": prediction["notes"], "errors": [],
            "updated_at": datetime.now(SEOUL).isoformat()}


# 지원 날짜 유형·시간대 및 입력 요구사항을 반환합니다.
@router.get("/capabilities")
def capabilities():
    try:
        info = model_info("weekend")
    except (FileNotFoundError, RuntimeError, ValueError) as exc:
        raise HTTPException(503, f"모델을 사용할 수 없습니다: {exc}") from exc
    return {"station_line_id": STATION_LINE_ID, "weekday_supported": False,
            "weekend_and_holiday_supported": True, "history_required": False, "weather_required": False,
            "actual_source_connected": False, "early_slot_is_single_hour": False,
            "calendar_start": info["calendar_start"], "calendar_end": info["calendar_end"],
            "time_slots": info["time_slots"]}
