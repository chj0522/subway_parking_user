# 작업자 : 최현준
# 작업일 : 2026-12-30

"""Read-only access to Admin-published Yeouido forecasts."""
from datetime import date, datetime, timedelta
import json
import os
from pathlib import Path
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
SEOUL = ZoneInfo("Asia/Seoul")
router = APIRouter(prefix="/api/yeouido")
LINES = ("yeouido-5", "yeouido-9")


def public_config():
    config = (Path(__file__).resolve().parents[3] / "view" / "connection.js").read_text()
    url = os.getenv("SUPABASE_URL") or re.search(r'supabaseUrl:\s*"([^"]+)"', config)[1]
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY") or re.search(r'supabasePublishableKey:\s*"([^"]+)"', config)[1]
    return url.rstrip("/"), key


def request_json(path):
    url, key = public_config()
    try:
        with urlopen(Request(url + path, headers={"apikey": key}), timeout=15) as response:
            return json.load(response)
    except Exception:
        raise HTTPException(502, "Supabase 공개 데이터 조회 실패") from None


def db_rows(table, start, end):
    query = urlencode([
        ("select", "*"), ("station_line_id", "in.(yeouido-5,yeouido-9)"),
        ("target_at", "gte." + start.isoformat()), ("target_at", "lt." + end.isoformat()),
        ("order", "target_at.asc"),
    ])
    return request_json("/rest/v1/" + table + "?" + query)


def as_pair(row):
    if row is None:
        return None
    values = [row.get("boarding"), row.get("alighting")]
    return values if all(isinstance(value, (int, float)) and value >= 0 for value in values) else None


def indexed(rows):
    return {(row["station_line_id"], datetime.fromisoformat(row["target_at"]).astimezone(SEOUL)): row
            for row in rows}


def combine(five, nine):
    return [a + b for a, b in zip(five, nine)] if five is not None and nine is not None else None


@router.get("/day")
@router.get("/display")
@router.get("/admin/day")
def day_data(day: date):
    start = datetime.combine(day, datetime.min.time(), SEOUL)
    end = start + timedelta(days=1)
    errors = []
    def read(table):
        try:
            return indexed(db_rows(table, start, end))
        except HTTPException as exc:
            errors.append(str(exc.detail))
            return {}
    predictions = read("station_latest_prediction")
    estimates = read("yeouido_line5_estimates")
    slots = []
    for hour in range(5, 24):
        target = start + timedelta(hours=hour)
        five = as_pair(predictions.get((LINES[0], target)))
        nine = as_pair(predictions.get((LINES[1], target)))
        reference = estimates.get((LINES[0], target))
        line5_display = five or as_pair(reference)
        prediction = combine(five, nine)
        display = combine(line5_display, nine) or line5_display or nine
        source = "prediction" if prediction else "estimate" if line5_display and not five else "partial" if display else "missing"
        slots.append({"hour": hour, "prediction": prediction, "display_prediction": display,
                      "actual": None, "error": None, "line5_prediction": five, "line5_display_prediction": line5_display,
                      "line9_prediction": nine, "line5_actual": None, "line9_actual": None,
                      "line9_prediction_available": nine is not None, "line9_actual_available": False,
                      "line5_reference": reference if not five else None, "display_source": source})
    return {"date": day.isoformat(), "slots": slots, "errors": list(dict.fromkeys(errors))}


@router.get("/arrivals")
def arrivals():
    rows = request_json("/functions/v1/subway-arrivals")
    trains = []
    for row in rows:
        if row.get("statnNm") != "여의도" or str(row.get("subwayId")) != "1005":
            continue
        try:
            received = datetime.fromisoformat(row["recptnDt"]).replace(tzinfo=SEOUL)
            remaining = max(0, int(row["barvlDt"]) - max(0, int((datetime.now(SEOUL) - received).total_seconds())))
        except (KeyError, TypeError, ValueError):
            received, remaining = None, None
        trains.append({"direction": row.get("updnLine"), "destination": row.get("trainLineNm"),
                       "train_number": row.get("btrainNo"), "message": row.get("arvlMsg2"),
                       "position": row.get("arvlMsg2"), "remaining_seconds": remaining,
                       "received_at": received.isoformat() if received else None})
    return {"trains": trains, "updated_at": datetime.now(SEOUL).isoformat()}
