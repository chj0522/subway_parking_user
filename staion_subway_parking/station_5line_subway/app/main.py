# 작업자 : 최현준
# 작업일 : 2026-12-29

"""여의도역 5호선 시간대별 승하차 예측 API."""
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

import holidays
import joblib
import numpy as np
import pandas as pd
from fastapi import APIRouter, FastAPI, HTTPException
from pydantic import BaseModel, Field

SEOUL = ZoneInfo("Asia/Seoul")
MODEL_DIR = Path(__file__).resolve().parent.parent / "models"
EXCLUDED_HISTORY_DATES = {"2023-10-07", "2024-10-05", "2024-12-07", "2024-12-14", "2026-03-28", "2026-04-26", "2026-09-05", "2026-11-01"}
app = FastAPI(title="여의도역 5호선 승하차 예측", version="0.1.0")
model_router = APIRouter()


class Observation(BaseModel):
    interval_start: datetime
    available_at: datetime
    boarding: float | None = Field(default=None, ge=0)
    alighting: float | None = Field(default=None, ge=0)


class Weather(BaseModel):
    observation_time: datetime
    available_at: datetime
    temperature: float
    feels_like: float


class ForecastRequest(BaseModel):
    target_time: datetime
    issued_at: datetime
    history: list[Observation]
    weather: Weather | None = None


def seoul_time(value: datetime, field: str) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        raise HTTPException(422, f"{field}에 시간대(+09:00)를 포함해야 합니다.")
    return value.astimezone(SEOUL)


def day_type(date):
    # 원본 노트북의 명절·연휴 분류와 동일한 연속 휴일 규칙.
    index = pd.date_range(pd.Timestamp(date) - pd.Timedelta(days=20), pd.Timestamp(date) + pd.Timedelta(days=20))
    calendar = holidays.KR(years=range(index[0].year, index[-1].year + 1), language="ko", observed=True)
    names = pd.Series(index.date, index=index).map(calendar)
    off = pd.Series(index.dayofweek >= 5, index=index) | names.notna()
    anchor = names.str.contains("설날|추석", na=False) | (names.notna() & index.dayofweek.isin([6, 0]))
    groups = off.ne(off.shift(fill_value=False)).cumsum()
    long_break = off & anchor.groupby(groups).transform("any")
    key = pd.Timestamp(date)
    return ("명절·연휴" if long_break.loc[key] else "주말·기타 공휴일" if off.loc[key] else "평일"), date in calendar


@lru_cache(maxsize=4)
def load_model(kind: str, direction: str):
    return joblib.load(MODEL_DIR / f"{kind}_{direction}.joblib")


def build_features(target, direction, observations, kind, is_holiday, weather):
    date = target.date()
    weekday = target.weekday()
    f = {}
    for name, value, options in (("월", target.month, range(1,13)), ("일", target.day, range(1,32)), ("요일", weekday, range(7)), ("시간", target.hour, range(6,24))):
        for choice in options:
            f[f"{name}_{choice}"] = float(value == choice)
    f.update({"평일": float(weekday < 5 and not is_holiday), "주말": float(weekday >= 5 and not is_holiday), "공휴일": float(is_holiday), "명절·연휴": 0.0, "승차": float(direction == "boarding"), "하차": float(direction == "alighting")})
    def past(d, field=direction, filtered=False):
        key = target - timedelta(days=d)
        if filtered and key.date().isoformat() in EXCLUDED_HISTORY_DATES:
            return np.nan
        return observations.get(key, {}).get(field, np.nan)
    filtered = kind == "weekend"
    previous = np.array([past(d, filtered=filtered) for d in range(1,8)], dtype=float)
    finite = previous[np.isfinite(previous)]
    f["가장 가까운 가용일 동일 시간"] = previous[0]
    f["전주 동일 시간"] = previous[6]
    f["동일 시간 최근 7일 평균"] = float(np.mean(finite)) if len(finite) else np.nan
    f["동일 시간 최근 7일 중앙값"] = float(np.median(finite)) if len(finite) else np.nan
    if kind == "weekend":
        f["7일 전 승차"] = past(7, "boarding", True)
        f["7일 전 하차"] = past(7, "alighting", True)
        if direction == "boarding":
            f["기온(°C)"] = weather.temperature if weather else np.nan
            f["체감온도(°C)"] = weather.feels_like if weather else np.nan
        for label, value, cycle in (("시간",target.hour,24),("요일",weekday,7),("월",target.month-1,12)):
            f[f"{label}_sin"] = np.sin(2*np.pi*value/cycle)
            f[f"{label}_cos"] = np.cos(2*np.pi*value/cycle)
    bundle = load_model(kind, direction)
    columns = bundle["columns"]
    if not set(columns).issubset(f):
        raise RuntimeError("저장된 모델과 입력 컬럼이 일치하지 않습니다.")
    return pd.DataFrame([[f[c] for c in columns]], columns=columns, dtype=np.float32), bundle


def estimate_without_history(target: datetime):
    """Calendar-based estimate using the trained model's missing-value handling."""
    target = seoul_time(target, "target_time")
    if target.minute or target.second or target.microsecond or target.hour not in range(6, 24):
        return None
    kind_kor, is_holiday = day_type(target.date())
    if kind_kor == "명절·연휴":
        return None
    kind = "weekday" if kind_kor == "평일" else "weekend"
    predictions = {}
    for direction in ("boarding", "alighting"):
        x, bundle = build_features(target, direction, {}, kind, is_holiday, None)
        matrix = bundle["imputer"].transform(x) if bundle["imputer"] is not None else x
        estimate = bundle["model"].predict(matrix)
        value = bundle["scaler"].inverse_transform(np.expm1(estimate).reshape(-1, 1))[0, 0]
        predictions[direction] = int(np.rint(max(0, float(value))))
    return predictions


@model_router.get("/health")
def health():
    return {"status":"ok", "station":"여의도", "line":"5호선"}


@model_router.post("/predict")
def predict(request: ForecastRequest):
    target = seoul_time(request.target_time, "target_time")
    issued = seoul_time(request.issued_at, "issued_at")
    if target.minute or target.second or target.microsecond or target.hour not in range(6,24):
        raise HTTPException(422, "예측 시간은 06:00~23:00 정각이어야 합니다.")
    if issued > target or target - issued > timedelta(hours=1):
        raise HTTPException(422, "예측 발행 시각은 대상 시간대 시작 전 1시간 이내여야 합니다.")
    kind_kor, is_holiday = day_type(target.date())
    if kind_kor == "명절·연휴":
        raise HTTPException(422, "명절·연휴는 학습·평가 대상이 아니어서 예측을 제공하지 않습니다.")
    kind = "weekday" if kind_kor == "평일" else "weekend"
    observations = {}
    for row in request.history:
        start = seoul_time(row.interval_start, "interval_start")
        available = seoul_time(row.available_at, "available_at")
        if start.minute or start.second or start.microsecond:
            raise HTTPException(422, "과거 시간대는 정각부터 시작해야 합니다.")
        if available < start + timedelta(hours=1) or available > issued:
            raise HTTPException(422, "실제 수집 가능 시각은 시간대 종료 이후이자 예측 발행 시각 이하여야 합니다.")
        if start in observations:
            raise HTTPException(422, "과거 시간대가 중복됩니다.")
        observations[start] = {"boarding": row.boarding if row.boarding is not None else np.nan, "alighting": row.alighting if row.alighting is not None else np.nan}
    if not observations:
        raise HTTPException(422, "예측 시점에 수집된 과거 승하차 자료가 필요합니다.")
    if kind == "weekend":
        if request.weather is None:
            raise HTTPException(422, "주말 승차 예측에는 직전 시간의 기온·체감온도가 필요합니다.")
        weather_at = seoul_time(request.weather.observation_time, "observation_time")
        weather_available = seoul_time(request.weather.available_at, "weather.available_at")
        if weather_at != target - timedelta(hours=1) or weather_available < weather_at or weather_available > issued:
            raise HTTPException(422, "예측 직전 시간의 관측 기상과 예측 시점 이전의 제공 시각이 필요합니다.")
    predictions = {}
    for direction in ("boarding", "alighting"):
        x, bundle = build_features(target, direction, observations, kind, is_holiday, request.weather)
        matrix = bundle["imputer"].transform(x) if bundle["imputer"] is not None else x
        estimate = bundle["model"].predict(matrix)
        value = bundle["scaler"].inverse_transform(np.expm1(estimate).reshape(-1, 1))[0,0]
        predictions[direction] = int(np.rint(max(0, float(value))))
    return {"station":"여의도", "line":"5호선", "target_time":target.isoformat(), "day_type":kind_kor, "prediction":predictions,
            "notice":"행사, 공휴일 등 평소와 이용 패턴이 다른 날에는 예측 정확도가 낮아질 수 있습니다."}

# Load browser-facing read-only endpoints after defining the model functions.
from fastapi.middleware.cors import CORSMiddleware
from .frontend import router
import os

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("FRONTEND_ORIGINS", "http://127.0.0.1:5500,http://localhost:5500,http://127.0.0.1:5501,http://localhost:5501").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
app.include_router(model_router)
app.include_router(router)
