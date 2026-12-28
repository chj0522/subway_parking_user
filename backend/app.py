"""Read the published Plus forecast for the public application."""
import json
import os
from datetime import date
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="Published Plus forecast")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in os.getenv("TRANSIT_FRONTEND_ORIGINS", "").split(",") if x.strip()],
    allow_origin_regex=r"http://(?:127[.]0[.]0[.]1|localhost)(?::[0-9]+)?",
    allow_methods=["POST"],
    allow_headers=["Content-Type"],
)
STATIONS = {("9호선", "여의도"): "yeouido-9", ("신분당선", "강남"): "gangnam-sinbundang"}
DIRECTIONS = {"승차": "boarding", "하차": "alighting"}

class ForecastRequest(BaseModel):
    line: str
    station: str
    date: date
    hour: int = Field(strict=True, ge=4, le=23)
    type: str

@app.post("/predict-plus")
def published_forecast(body: ForecastRequest):
    station = STATIONS.get((body.line, body.station.removesuffix("역")))
    direction = DIRECTIONS.get(body.type)
    if not station or not direction:
        raise HTTPException(422, "지원하는 역·호선과 승하차 방향을 확인하세요.")
    base = os.getenv("SUPABASE_URL", "").rstrip("/")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
    if urlsplit(base).scheme != "https" or not key.startswith("sb_publishable_"):
        raise HTTPException(503, "Supabase 공개 조회 설정이 필요합니다.")
    query = urlencode({
        "station_line_id": f"eq.{station}",
        "target_at": f"eq.{body.date.isoformat()}T{body.hour:02d}:00:00+09:00",
        "model_version": "like.plus-*",
        "select": f"{direction},model_version,generated_at",
        "limit": 1,
    })
    try:
        with urlopen(Request(f"{base}/rest/v1/station_latest_prediction?{query}", headers={"apikey": key}), timeout=8) as response:
            rows = json.load(response)
    except (URLError, HTTPError, TimeoutError, ValueError):
        raise HTTPException(502, "Supabase의 게시 예측 조회에 실패했습니다.") from None
    if not rows or rows[0][direction] is None:
        raise HTTPException(404, "이 시간대에 게시된 플러스 예측이 없습니다.")
    row = rows[0]
    return {"prediction": row[direction], "model_version": row["model_version"], "generated_at": row["generated_at"]}
