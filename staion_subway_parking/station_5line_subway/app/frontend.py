"""Read-only network API for the user and admin applications."""
import json
import os
from datetime import date, datetime, timedelta
from functools import lru_cache
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

from fastapi import APIRouter, HTTPException
from dotenv import load_dotenv
from pathlib import Path

from .main import SEOUL, ForecastRequest, Observation, Weather, predict

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
router = APIRouter(prefix="/api/yeouido")
LINES = ("yeouido-5", "yeouido-9")


def request_json(url, headers=None):
    try:
        with urlopen(Request(url, headers=headers or {}), timeout=10) as response:
            return json.load(response)
    except Exception:
        raise HTTPException(502, "외부 데이터 조회 실패") from None


def db_rows(table, start, end):
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
    if not url or not key:
        raise HTTPException(503, "Supabase 조회 설정 필요")
    query = urlencode([
        ("select", "*"), ("station_line_id", "in.(yeouido-5,yeouido-9)"),
        ("target_at", "gte." + start.isoformat()), ("target_at", "lt." + end.isoformat()),
        ("order", "target_at.asc"),
    ])
    return request_json(f"{url}/rest/v1/{table}?{query}", {"apikey": key})


def as_pair(row):
    if not row:
        return None
    values = [row.get("boarding"), row.get("alighting")]
    if any(not isinstance(v, (int, float)) or v < 0 for v in values):
        return None
    return values


def local_time(value):
    return datetime.fromisoformat(value).astimezone(SEOUL)


def live_actual(day):
    # Provider-specific adapter endpoint must return verified hourly observations.
    url = os.getenv("TMONEY_ACTUAL_API_URL", "")
    key = os.getenv("TMONEY_API_KEY", "")
    if not url or not key:
        return []
    separator = "&" if "?" in url else "?"
    rows = request_json(url + separator + urlencode({"date": day.isoformat(), "station_line_id": "yeouido-5"}), {"Authorization": "Bearer " + key})
    if not isinstance(rows, list):
        raise HTTPException(502, "승하차 제공처 응답 형식 오류")
    return rows


def combine(five, nine):
    if five is None:
        return None
    return [five[i] + (nine[i] if nine else 0) for i in range(2)]


@router.get("/day")
def day_data(day: date):
    start = datetime.combine(day, datetime.min.time(), SEOUL)
    end = start + timedelta(days=1)
    errors = []
    try:
        forecasts = db_rows("station_latest_prediction", start, end)
    except HTTPException as exc:
        forecasts = []
        errors.append(str(exc.detail))
    try:
        observations = db_rows("station_actual", start - timedelta(days=7), end)
    except HTTPException as exc:
        observations = []
        errors.append(str(exc.detail))
    try:
        observations += live_actual(day)
    except HTTPException as exc:
        errors.append(str(exc.detail))
    now = datetime.now(SEOUL)
    predictions = {(r["station_line_id"], local_time(r["target_at"])): r for r in forecasts}
    actual = {}
    for row in observations:
        try:
            stamp = local_time(row["target_at"])
            collected = local_time(row["collected_at"])
            line = row["station_line_id"]
            if line in LINES and stamp + timedelta(hours=1) <= collected <= now and as_pair(row) is not None:
                key = (line, stamp)
                if key not in actual or local_time(actual[key]["collected_at"]) <= collected:
                    actual[key] = row
        except (KeyError, TypeError, ValueError):
            continue
    slots = []
    for hour in range(5, 24):
        stamp = start + timedelta(hours=hour)
        five = as_pair(predictions.get((LINES[0], stamp)))
        nine = as_pair(predictions.get((LINES[1], stamp)))
        actual_five = as_pair(actual.get((LINES[0], stamp)))
        actual_nine = as_pair(actual.get((LINES[1], stamp)))
        # Execute the existing trained model only when eligible historical observations exist.
        if five is None and 6 <= hour <= 23 and stamp <= now:
            history = [
                Observation(interval_start=t, available_at=local_time(r["collected_at"]), boarding=r["boarding"], alighting=r["alighting"])
                for (line, t), r in actual.items()
                if line == LINES[0] and t.hour == hour and stamp-timedelta(days=7) <= t < stamp and local_time(r["collected_at"]) <= stamp
            ]
            if history:
                try:
                    result = predict(ForecastRequest(target_time=stamp, issued_at=stamp, history=history))
                    five = [result["prediction"]["boarding"], result["prediction"]["alighting"]]
                except HTTPException:
                    pass
        slots.append({"hour": hour, "prediction": combine(five, nine), "actual": combine(actual_five, actual_nine),
                      "line5_prediction": five, "line5_actual": actual_five,
                      "line9_prediction": nine or [0, 0], "line9_actual": actual_nine or [0, 0],
                      "line9_prediction_available": nine is not None, "line9_actual_available": actual_nine is not None})
    return {"date": day.isoformat(), "slots": slots, "errors": list(dict.fromkeys(errors)),
            "updated_at": now.isoformat()}


@lru_cache(maxsize=2)
def cached_arrivals(bucket):
    key = os.getenv("SEOUL_SUBWAY_REALTIME_API_KEY", "")
    if not key:
        raise HTTPException(503, "실시간 열차 API 키 설정 필요")
    base = os.getenv("SEOUL_SUBWAY_REALTIME_BASE_URL", "http://swopenapi.seoul.go.kr/api/subway").rstrip("/")
    payload = request_json(f"{base}/{quote(key, safe='')}/json/realtimeStationArrival/0/30/{quote('여의도')}")
    rows = payload.get("realtimeArrivalList")
    if rows is None:
        if payload.get("errorMessage", {}).get("code") == "INFO-200":
            return []
        raise HTTPException(502, "서울시 실시간 도착정보 응답 오류")
    result = []
    for row in rows:
        if str(row.get("subwayId")) != "1005":
            continue
        try:
            received = datetime.fromisoformat(row["recptnDt"]).replace(tzinfo=SEOUL)
            seconds = max(0, int(row["barvlDt"]) - int((datetime.now(SEOUL)-received).total_seconds()))
        except (KeyError, ValueError, TypeError):
            received, seconds = None, None
        result.append({"direction": row.get("updnLine"), "destination": row.get("trainLineNm"),
                       "train_number": row.get("btrainNo"), "position": row.get("arvlMsg3"),
                       "message": row.get("arvlMsg2"), "remaining_seconds": seconds,
                       "received_at": received.isoformat() if received else None})
    return result


@router.get("/arrivals")
def arrivals():
    now = datetime.now(SEOUL)
    return {"trains": cached_arrivals(int(now.timestamp()) // 30), "updated_at": now.isoformat()}


@lru_cache(maxsize=1)
def demo_predictions():
    """Exercise the trained model with explicitly synthetic input history."""
    day = datetime(2026, 12, 28, tzinfo=SEOUL)
    profile = {
        6:(500,800),7:(1500,3000),8:(2800,5200),9:(2200,3600),
        10:(1300,1900),11:(1200,1600),12:(1500,1700),13:(1400,1600),
        14:(1500,1800),15:(1800,2000),16:(2400,2200),17:(3800,2600),
        18:(5200,2900),19:(3900,2300),20:(2700,1600),21:(1900,1100),
        22:(1100,650),23:(500,300),
    }
    result = []
    for hour, (boarding, alighting) in profile.items():
        target = day + timedelta(hours=hour)
        history = [
            Observation(interval_start=target-timedelta(days=d),
                        available_at=target-timedelta(days=d)+timedelta(hours=1),
                        boarding=round(boarding*(1+(d-4)*.025)),
                        alighting=round(alighting*(1-(d-4)*.02)))
            for d in range(1,8)
        ]
        forecast = predict(ForecastRequest(target_time=target, issued_at=target, history=history))
        result.append({"hour":hour,"prediction":[forecast["prediction"]["boarding"],forecast["prediction"]["alighting"]]})
    return result


@router.get("/demo")
def demo():
    return {"source":"모델 테스트 · 가상 이력 입력", "slots":demo_predictions()}


@router.get("/display")
@router.get("/admin/day")
def admin_day(day: date):
    """Dashboard payload: model preview is separate from operational forecasts."""
    payload = day_data(day)
    demo_by_hour = {row["hour"]: row["prediction"] for row in demo_predictions()}
    for slot in payload["slots"]:
        slot["line5_display_prediction"] = slot["line5_prediction"] or demo_by_hour.get(slot["hour"])
        slot["display_prediction"] = slot["prediction"] or combine(slot["line5_display_prediction"], slot["line9_prediction"])
        slot["display_source"] = "prediction" if slot["prediction"] is not None else "demo" if slot["display_prediction"] is not None else "missing"
        slot["error"] = [
            slot["actual"][i] - slot["prediction"][i] for i in range(2)
        ] if slot["actual"] is not None and slot["prediction"] is not None else None
    return payload
