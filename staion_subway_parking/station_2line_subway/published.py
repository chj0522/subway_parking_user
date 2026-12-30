"""Read Gangnam forecasts exported by Subway_Parking_admin without loading models."""
from datetime import date
import json
import math
import os
from pathlib import Path

from fastapi import HTTPException

TIME_SLOTS = ["06시이전"] + [f"{hour:02d}-{hour + 1:02d}시" for hour in range(6, 24)]


def data_root():
    default = Path(__file__).resolve().parents[3] / "Subway_Parking_admin" / "view" / "data" / "gangnam-2"
    return Path(os.getenv("GANGNAM_ADMIN_DATA_DIR", str(default))).expanduser()


def read_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise HTTPException(503, "관리자 예측 파일이 없습니다. 관리자 내보내기 경로를 확인하세요.") from None
    except (OSError, ValueError):
        raise HTTPException(503, "관리자 예측 파일을 읽을 수 없습니다.") from None


def manifest():
    value = read_json(data_root() / "manifest.json")
    if (not isinstance(value, dict) or value.get("schema_version") != 1
            or value.get("station_line_id") != "gangnam-2"
            or not isinstance(value.get("dates"), dict)
            or any(not isinstance(value["dates"].get(scope), list) for scope in ("weekday", "weekend"))
            or value.get("time_slots") != TIME_SLOTS):
        raise HTTPException(503, "관리자 예측 목록 형식이 올바르지 않습니다.")
    return value


def model_info(scope):
    value = manifest()
    dates = value["dates"][scope]
    return {"station_line_id": "gangnam-2", "mode": "read_only", "source": "admin_published",
            "calendar_start": min(dates) if dates else None,
            "calendar_end": max(dates) if dates else None, "time_slots": TIME_SLOTS,
            "model_version": f"gangnam-2-{scope}-v1"}


def forecast(day: date, scope: str):
    listing = manifest()
    key = day.isoformat()
    if key not in listing["dates"][scope]:
        raise HTTPException(422, "해당 날짜는 이 날짜 유형의 관리자 게시 예측에 포함되지 않습니다.")
    payload = read_json(data_root() / scope / f"{key}.json")
    try:
        assert payload["date"] == key and payload["station_line_id"] == "gangnam-2"
        slots = payload["slots"]
        assert [slot["time_slot"] for slot in slots] == TIME_SLOTS
        assert isinstance(payload["day_type"], str) and isinstance(payload["model_version"], str)
        assert isinstance(payload["notes"], list) and payload["notes"]
        for slot in slots:
            pair = slot["prediction"]
            assert isinstance(pair, list) and len(pair) == 2
            assert all(type(v) in (int, float) and math.isfinite(v) and v >= 0 for v in pair)
    except (AssertionError, KeyError, TypeError):
        raise HTTPException(503, "관리자 예측 데이터 형식이 올바르지 않습니다.") from None
    return {"date": key, "station": "강남", "station_code": "0222", "line": "2호선",
            "station_line_id": "gangnam-2", "day_group": payload["day_type"],
            "model_scope": "평일" if scope == "weekday" else "주말·공휴일",
            "model_version": payload["model_version"], "source": "admin_published",
            "rows": [{"time_slot": s["time_slot"], "boarding": s["prediction"][0],
                      "alighting": s["prediction"][1]} for s in slots],
            "totals": {"boarding": sum(s["prediction"][0] for s in slots),
                       "alighting": sum(s["prediction"][1] for s in slots)},
            "notes": payload["notes"]}
