# 작업일 - 2026년 12월 30일 수요일
# 작업자 - 양태건
# 적용 대상 - 평일·주말공휴일 정적 배포
# 설명 - 확정 모델의 날짜별 예측을 정적 웹에서 읽을 JSON으로 내보냅니다.

import os
for name in ["OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "VECLIB_MAXIMUM_THREADS"]:
    os.environ.setdefault(name, "1")

import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import json
import math
from pathlib import Path
from zoneinfo import ZoneInfo

from .평일.app.predictor import SubwayPredictor
from .주말공휴일.app.predictor import GangnamWeekendPredictor

PACKAGE = Path(__file__).resolve().parent
DEFAULT_OUTPUT = PACKAGE.parents[1] / "view" / "data" / "gangnam-2"
SEOUL = ZoneInfo("Asia/Seoul")


# 같은 파일을 Git과 브라우저에서 다룰 수 있게 UTF-8 JSON으로 저장합니다.
def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n"
    temporary = path.with_suffix(".tmp")
    temporary.write_text(text, encoding="utf-8")
    temporary.replace(path)


# 모델 결과의 구간 정의를 유지하고 실제 관측값은 생성하지 않습니다.
def day_payload(day, rows, group, version, notes, generated_at):
    slots = []
    for row in rows:
        label = row["time_slot"]
        hour = None if label == "06시이전" else int(label[:2])
        start = None if hour is None else datetime.fromisoformat(day).replace(hour=hour, tzinfo=SEOUL)
        pair = [float(row["boarding"]), float(row["alighting"])]
        if not all(math.isfinite(v) and v >= 0 for v in pair):
            raise ValueError("모델 결과에 유효하지 않은 인원이 있습니다.")
        slots.append({
            "time_slot": label, "hour": hour, "is_aggregate": hour is None,
            "interval_start": start.isoformat() if start else None,
            "interval_end": (start + timedelta(hours=1)).isoformat() if start else None,
            "prediction": pair, "actual": None, "prediction_available": True,
            "actual_available": False, "display_source": "frozen_model_static",
        })
    if len(slots) != 19 or len({s["time_slot"] for s in slots}) != 19:
        raise ValueError("하루 예측은 서로 다른 19개 시간대여야 합니다.")
    return {
        "date": day, "station_line_id": "gangnam-2", "station": "강남", "line": "2호선",
        "day_type": group, "model_version": version, "slots": slots,
        "totals": {"boarding": sum(s["prediction"][0] for s in slots),
                   "alighting": sum(s["prediction"][1] for s in slots)},
        "actual_source": "not_connected", "notes": notes, "errors": [],
        "updated_at": generated_at, "generated_at": generated_at,
        "source": "frozen_model_static_export",
    }


# 날짜별 파일과 모델 지문을 함께 내보내 날짜 유형을 혼용하지 않게 합니다.
def export(output=DEFAULT_OUTPUT, start="2025-01-01", end="2027-12-31"):
    import pandas as pd

    output = Path(output)
    start_date, end_date = pd.Timestamp(start), pd.Timestamp(end)
    if start_date > end_date:
        raise ValueError("시작일은 종료일 이하여야 합니다.")
    generated = datetime.now(timezone.utc).isoformat()
    weekday = SubwayPredictor()
    weekend = GangnamWeekendPredictor()
    off = weekday.pipeline.package["off_calendar"]
    train_end = pd.Timestamp(weekday.pipeline.package["train_end"])
    dates = off.index[(~off.to_numpy()) & (off.index > train_end) &
                      (off.index >= start_date) & (off.index <= end_date)]
    weekend_dates = [d for d in weekend.date_index if start <= d <= end]
    weekday_dates = dates.strftime("%Y-%m-%d").tolist()
    if set(weekday_dates) & set(weekend_dates):
        raise ValueError("평일·휴일 달력의 날짜가 중복됩니다.")
    all_dates = sorted(weekday_dates + weekend_dates)
    if not all_dates:
        raise ValueError("指定期間に対応するモデル日付がありません。")
    print(f"평일 {len(weekday_dates)}일 / 주말·공휴일 {len(weekend_dates)}일 내보내기", flush=True)
    if len(dates):
        frame = weekday.predict(dates)
        for day, part in frame.groupby("수송일자", sort=True):
            rows = [{"time_slot": r["시간대"], "boarding": r["승차"], "alighting": r["하차"]}
                    for r in part.to_dict(orient="records")]
            key = day.strftime("%Y-%m-%d")
            payload = day_payload(key, rows, "평일", "gangnam-2-weekday-v1",
                                  ["06시이전은 원본의 합산 구간입니다. 자료별 새벽 집계 범위가 다릅니다."], generated)
            write_json(output / "weekday" / f"{key}.json", payload)
    for key in weekend_dates:
        result = weekend.predict(key)
        payload = day_payload(key, result["rows"], result["day_group"], result["model_version"],
                              result["notes"], generated)
        write_json(output / "weekend" / f"{key}.json", payload)
    models = {}
    for scope, folder, artifact in [
        ("weekday", "평일", "selected_hourly_pipeline.joblib"),
        ("weekend", "주말공휴일", "gangnam_weekend_final.joblib"),
    ]:
        models[scope] = {"sha256": hashlib.sha256((PACKAGE / folder / "models" / artifact).read_bytes()).hexdigest()}
    manifest = {
        "schema_version": 1, "station_line_id": "gangnam-2", "generated_at": generated,
        "source": "frozen_model_static_export", "models": models,
        "dates": {"weekday": weekday_dates, "weekend": weekend_dates},
        "date_start": all_dates[0], "date_end": all_dates[-1],
        "time_slots": list(weekday.pipeline.slots), "day_count": len(all_dates),
        "row_count": len(all_dates) * 19,
        "note": "고정 모델의 사전 계산 결과입니다. 실제값을 받아 온라인 재학습하지 않습니다.",
    }
    # 모든 날짜의 파일을 만든 뒤 목록을 저장해 미완성 결과를 노출하지 않습니다.
    write_json(output / "manifest.json", manifest)
    print(f"내보내기 완료: {len(all_dates)}일, {len(all_dates)*19:,}개 시간대", flush=True)
    return manifest


# 날짜 범위와 출력 위치를 명령줄에서 지정합니다.
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", default="2025-01-01")
    parser.add_argument("--end", default="2027-12-31")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    export(args.output, args.start, args.end)


if __name__ == "__main__":
    main()
