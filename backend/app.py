"""Read the published Plus forecast for the public application."""
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException as HTTPClientError
from threading import Lock
from time import monotonic
import json
import os
import re
from pathlib import Path
from dotenv import load_dotenv
load_dotenv(Path(__file__).with_name(".env"))
from datetime import date
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="Published Plus forecast")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in os.getenv("TRANSIT_FRONTEND_ORIGINS", "").split(",") if x.strip()],
    allow_origin_regex=r"http://(?:127[.]0[.]0[.]1|localhost)(?::[0-9]+)?",
    allow_methods=["POST", "GET"],
    allow_headers=["Content-Type"],
)
STATIONS = {("5호선", "여의도"): "yeouido-5", ("9호선", "여의도"): "yeouido-9", ("신분당선", "강남"): "gangnam-sinbundang"}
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
    filters = {
        "station_line_id": f"eq.{station}",
        "target_at": f"eq.{body.date.isoformat()}T{body.hour:02d}:00:00+09:00",
        "select": f"{direction},model_version,generated_at",
        "limit": 1,
    }
    if station != "yeouido-5":
        filters["model_version"] = "like.plus-*"

    def read(table):
        with urlopen(Request(f"{base}/rest/v1/{table}?{urlencode(filters)}", headers={"apikey": key}), timeout=8) as response:
            return json.load(response)

    source = "published_prediction"
    try:
        rows = read("station_latest_prediction")
        if station == "yeouido-5" and (not rows or rows[0][direction] is None):
            rows = read("yeouido_line5_estimates")
            source = "historical_reference_estimate"
    except (URLError, HTTPError, TimeoutError, ValueError):
        raise HTTPException(502, "Supabase의 게시 예측 조회에 실패했습니다.") from None
    if not rows or rows[0][direction] is None:
        raise HTTPException(404, "이 시간대에 게시된 예측이 없습니다.")
    row = rows[0]
    return {"prediction": row[direction], "model_version": row["model_version"],
            "generated_at": row["generated_at"], "source": source}


# TOPIS road map axis IDs. Direction 1 is southbound on these bridges,
# clockwise on the riverside loop, and toward Yeouigyo on Uisadang-daero.
_TRAFFIC_AXES = {"서강대교": 707, "마포대교": 704, "원효대교": 713,
                 "여의동로": 343, "여의서로": 344, "의사당대로": 389}
_traffic_lock = Lock()
_traffic_cache = {}
_traffic_next = 0.0


def _road_speed(key):
    name, direction = key
    body = urlencode({"axisCd": _TRAFFIC_AXES[name], "axisDirDivCd": direction})
    url = "https://topis.seoul.go.kr/map/trafficMap/selectRoadDetailList.do"
    try:
        with urlopen(url, body.encode(), timeout=3) as response:
            rows = json.load(response)["rows"]
        speeds = [float(row["speed"]) for row in rows
                  if row.get("axisName") == name and str(row.get("axisDirDivCd")) == direction
                  and row.get("speed") not in (None, "")]
        valid = [speed for speed in speeds if 0 < speed <= 150]
        return round(sum(valid) / len(valid), 1) if valid else None
    except (OSError, HTTPClientError, ValueError, KeyError, TypeError, AttributeError):
        return None


@app.get("/road-traffic")
def road_traffic(response: Response):
    """Mean reported link speeds (km/h) for each axis and direction."""
    global _traffic_next, _traffic_cache
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Cache-Control"] = "no-store"
    with _traffic_lock:
        if monotonic() >= _traffic_next:
            keys = [(name, d) for name in _TRAFFIC_AXES for d in ("1", "2")]
            with ThreadPoolExecutor(max_workers=4) as pool:
                readings = dict(zip(keys, pool.map(_road_speed, keys)))
            _traffic_cache = {name: [readings[name, "1"], readings[name, "2"]]
                              for name in _TRAFFIC_AXES}
            _traffic_next = monotonic() + 180
        return _traffic_cache

_parking_lock = Lock()
_parking_cache = {}
_parking_next = 0.0


def parse_parking(page):
    """Read available/total spaces from the portal's Yeouido table."""
    readings = {}
    for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", page, re.S | re.I):
        cells = [re.sub(r"<[^>]*>|[\s,]", "", cell)
                 for cell in re.findall(r"<td\b[^>]*>(.*?)</td>", row, re.S | re.I)]
        if len(cells) < 5:
            continue
        lot = re.fullmatch(r"여의도([123])주차장", cells[0])
        if not lot or not all(value.isdecimal() for value in cells[3:5]):
            continue
        available, total = map(int, cells[3:5])
        if total > 0:
            readings[lot[1]] = {"capacity": total, "available": available,
                               "occupied": total - available if available <= total else None}
    return readings


@app.get("/parked-cars")
def parked_cars(response: Response):
    global _parking_next, _parking_cache
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Cache-Control"] = "no-store"
    with _parking_lock:
        if monotonic() >= _parking_next:
            try:
                with urlopen("https://www.ihangangpark.kr/parking/region/region8", timeout=5) as page:
                    _parking_cache = parse_parking(page.read().decode("utf-8"))
            except (OSError, HTTPClientError, ValueError):
                _parking_cache = {}
            _parking_next = monotonic() + 60
        return _parking_cache

@app.get("/subway-arrivals")
def subway_arrivals(response: Response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Cache-Control"] = "no-store"
    key = os.getenv("SEOUL_SUBWAY_API_KEY", "").strip()
    if not key:
        raise HTTPException(503, "서울시 실시간 지하철 인증키 설정이 필요합니다.")
    from urllib.parse import quote
    result = []
    for station in ("강남", "여의도"):
        url = f"http://swopenapi.seoul.go.kr/api/subway/{quote(key, safe='')}/json/realtimeStationArrival/0/40/{quote(station)}"
        try:
            with urlopen(url, timeout=5) as response:
                data = json.load(response)
            if "realtimeArrivalList" not in data:
                raise HTTPException(502, "서울시 API 응답을 확인하세요. 인증키 권한 또는 조회 한도를 확인해야 합니다.")
            for row in data.get("realtimeArrivalList", []):
                if str(row.get("subwayId")) in ("1002", "1005", "1009", "1077"):
                    result.append({field: row.get(field) for field in
                                   ("statnNm", "subwayId", "btrainNo", "updnLine", "trainLineNm",
                                    "barvlDt", "arvlCd", "arvlMsg2", "recptnDt")})
        except (OSError, ValueError, HTTPClientError):
            raise HTTPException(502, "서울시 지하철 도착 정보를 조회하지 못했습니다.") from None
    return result
