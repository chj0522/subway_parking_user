# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 주말·공휴일용 (weekend)
# 설명 - API 앱과 요청 검증·예측 경로를 정의합니다.

"""강남역 2호선 주말·공휴일 최종 모델 FastAPI.

Standalone: cd station_2line_subway/주말공휴일 && python -m app.main
Integration: import model_router from station_2line_subway.주말공휴일.app.main
"""
from datetime import date as Date, datetime
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict

from .service import SEOUL, STATION_LINE_ID, forecast_day, get_predictor, slot_metadata

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
app = FastAPI(title="강남역 2호선 주말·공휴일 승하차 예측", version="1.0.0")
model_router = APIRouter()


# 날짜·시간대·시각 입력의 요청 형식을 정의합니다.
class ForecastRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    date: Date | None = None
    time_slot: str | None = None
    target_time: datetime | None = None


# 예측을 실행하고 입력 또는 모델 로딩 오류를 HTTP 응답으로 변환합니다.
def checked_forecast(day: Date) -> dict:
    try:
        return forecast_day(day)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except (FileNotFoundError, RuntimeError) as exc:
        raise HTTPException(503, f"모델을 사용할 수 없습니다: {exc}") from exc


# 모델 로딩 상태와 지원 날짜 범위를 조회합니다.
@model_router.get("/health")
def health():
    try:
        predictor = get_predictor()
    except (FileNotFoundError, RuntimeError, ValueError) as exc:
        return JSONResponse(status_code=503, content={"status": "not_ready", "station_line_id": STATION_LINE_ID,
                                                    "detail": str(exc)})
    return {"status": "ok", "station": "강남", "line": "2호선", "station_line_id": STATION_LINE_ID,
            "model_version": predictor.bundle["model_version"],
            "available_models": {"weekend_and_holiday": True, "weekday": False},
            "calendar_start": predictor.bundle["calendar"]["start"],
            "calendar_end": predictor.bundle["calendar"]["end"]}


# 학습 설정과 입력·달력 정보를 반환합니다.
@model_router.get("/model")
def model_info():
    try:
        return get_predictor().model_info()
    except (FileNotFoundError, RuntimeError, ValueError) as exc:
        raise HTTPException(503, f"모델을 사용할 수 없습니다: {exc}") from exc


# 날짜 전체의 19개 시간대 예측을 반환합니다.
@model_router.get("/predict")
def predict_daily(date: Date):
    return checked_forecast(date)


# 날짜를 검증하고 해당 모델의 승차·하차 예측을 계산합니다.
@model_router.post("/predict")
def predict(request: ForecastRequest):
    day = request.date
    time_slot = request.time_slot
    if request.target_time is not None:
        target = request.target_time
        if target.tzinfo is None or target.utcoffset() is None:
            raise HTTPException(422, "target_time에는 시간대(+09:00)를 포함하세요.")
        target = target.astimezone(SEOUL)
        if target.minute or target.second or target.microsecond or target.hour not in range(6, 24):
            raise HTTPException(422, "target_time은 06~23시 정각만 지원합니다. 06시이전은 date와 time_slot으로 명시하세요.")
        derived_slot = f"{target.hour:02d}-{target.hour + 1:02d}시"
        if day is not None and day != target.date():
            raise HTTPException(422, "date와 target_time의 한국 날짜가 다릅니다.")
        if time_slot is not None and time_slot != derived_slot:
            raise HTTPException(422, "time_slot과 target_time이 다릅니다.")
        day, time_slot = target.date(), derived_slot
    if day is None:
        raise HTTPException(422, "date 또는 시간대가 포함된 target_time을 입력하세요.")
    if time_slot is not None:
        try:
            interval = slot_metadata(day, time_slot)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
    payload = checked_forecast(day)
    if time_slot is None:
        return payload
    row = next(item for item in payload["rows"] if item["time_slot"] == time_slot)
    return {"station": "강남", "station_code": "0222", "line": "2호선", "station_line_id": STATION_LINE_ID,
            "date": day.isoformat(), "target_time": interval["interval_start"], **interval,
            "day_type": payload["day_group"], "model_version": payload["model_version"],
            "prediction": {"boarding": row["boarding"], "alighting": row["alighting"]},
            "notice": payload["notes"][0]}


from .frontend import router as frontend_router

app.add_middleware(CORSMiddleware,
    allow_origins=[value.strip() for value in os.getenv("FRONTEND_ORIGINS", "http://127.0.0.1:5500,http://localhost:5500,http://127.0.0.1:5501,http://localhost:5501").split(",") if value.strip()],
    allow_methods=["GET", "POST"], allow_headers=["Content-Type"])
app.include_router(model_router)
app.include_router(frontend_router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=os.getenv("HOST", "127.0.0.1"), port=int(os.getenv("PORT", "8002")))
