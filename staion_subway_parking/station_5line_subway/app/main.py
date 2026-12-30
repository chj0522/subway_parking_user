# 작업자 : 최현준
# 작업일 : 2026-12-30

"""Compatibility endpoint that reads Admin-published 5호선 forecasts."""
from datetime import datetime
from fastapi import APIRouter, FastAPI, HTTPException
from pydantic import BaseModel

from .frontend import SEOUL, day_data

model_router = APIRouter()
app = FastAPI(title="여의도역 5호선 공개 예측 조회")


class ForecastRequest(BaseModel):
    target_time: datetime


@model_router.get("/health")
def health():
    return {"status": "ok", "station": "여의도", "line": "5호선", "mode": "read_only"}


@model_router.post("/predict")
def published_prediction(request: ForecastRequest):
    if request.target_time.tzinfo is None:
        raise HTTPException(422, "target_time에 시간대를 포함해야 합니다.")
    target = request.target_time.astimezone(SEOUL)
    if target.minute or target.second or target.microsecond or target.hour not in range(6, 24):
        raise HTTPException(422, "예측 시간은 06:00~23:00 정각이어야 합니다.")
    slot = next(row for row in day_data(target.date())["slots"] if row["hour"] == target.hour)
    result = slot["line5_display_prediction"]
    if result is None:
        raise HTTPException(404, "해당 시간의 5호선 게시 예측이 없습니다.")
    return {"station": "여의도", "line": "5호선", "target_time": target.isoformat(),
            "prediction": dict(zip(("boarding", "alighting"), result)),
            "source": "published_prediction" if slot["line5_prediction"] else "historical_reference_estimate",
            "reference": slot["line5_reference"]}


app.include_router(model_router)
