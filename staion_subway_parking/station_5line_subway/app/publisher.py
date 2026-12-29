"""5호선 예측을 기존 9호선과 같은 실행·예측·게시 테이블에 기록한다.

입력은 예측 시각에 실제로 수집된 5호선 승하차와 필요 시 기상 관측이어야 한다.
SQL 생성만 기본으로 수행하며 --publish는 신뢰된 서버의 PostgreSQL 연결이 필요하다.
"""
import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
from uuid import uuid4

from .main import ForecastRequest, MODEL_DIR, predict, seoul_time


def sql_literal(value):
    return "'" + str(value).replace("'", "''") + "'"


def model_signature():
    digest = hashlib.sha256()
    for filename in ("weekday_boarding.joblib", "weekday_alighting.joblib", "weekend_boarding.joblib", "weekend_alighting.joblib"):
        data = (MODEL_DIR / filename).read_bytes()
        digest.update(filename.encode("utf-8"))
        digest.update(data)
    return digest.hexdigest()


def make_record(request: ForecastRequest, *, now=None):
    """실제 예측 결과와 기록용 메타데이터를 만들며, 시각을 소급하지 않는다."""
    supplied_clock = now is not None
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None or now.utcoffset() is None:
        raise ValueError("현재 시각에는 시간대가 필요합니다.")
    target = seoul_time(request.target_time, "target_time")
    issued = seoul_time(request.issued_at, "issued_at")
    now = now.astimezone(timezone.utc)
    if issued > now:
        raise ValueError("아직 도래하지 않은 발행 시각은 사용할 수 없습니다.")
    if now >= target:
        raise ValueError("대상 시간대가 시작되기 전 생성된 예측만 운영 게시할 수 있습니다.")
    usable = [row for row in request.history
              if seoul_time(row.interval_start, "interval_start").hour == target.hour
              and timedelta(days=1) <= target - seoul_time(row.interval_start, "interval_start") <= timedelta(days=7)
              and row.boarding is not None and row.alighting is not None]
    if not usable:
        raise ValueError("최근 7일 중 동일 시간대의 실제 승·하차 이력이 필요합니다.")
    result = predict(request)  # 관측시간 및 available_at <= 발행시각을 다시 검증한다.
    generated = (now if supplied_clock else datetime.now(timezone.utc)).astimezone(timezone.utc)
    if generated >= target:
        raise ValueError("예측 생성이 대상 시간대 시작 전에 완료되어야 합니다.")
    signature = model_signature()
    known_times = [seoul_time(row.available_at, "available_at") for row in request.history]
    if request.weather is not None:
        known_times.append(seoul_time(request.weather.available_at, "weather.available_at"))
    return {
        "run_id": str(uuid4()), "run_key": "live-yeouido-5/" + str(uuid4()),
        "model_version": "yeouido-5-" + signature[:12], "artifact_sha256": signature,
        "forecast_origin_at": issued.isoformat(), "generated_at": generated.isoformat(),
        "history_cutoff_at": max(known_times).isoformat(),
        "station_line_id": "yeouido-5", "target_at": target.isoformat(),
        "boarding": result["prediction"]["boarding"], "alighting": result["prediction"]["alighting"],
        "input_manifest": {"history_rows": len(request.history), "same_hour_history_rows": len(usable),
                           "weather_provided": request.weather is not None,
                           "forecast_notice": "시간대 시작 전 최대 1시간 발행; 기존 시점 평가와 구분"},
    }


def publication_sql(record):
    """9호선 게시와 동일하게 버전·실행·예측·공개 포인터를 한 트랜잭션에 작성한다."""
    if record["station_line_id"] != "yeouido-5":
        raise ValueError("5호선 예측만 게시할 수 있습니다.")
    for col in ("boarding", "alighting"):
        if not isinstance(record[col], (int, float)) or not math.isfinite(record[col]) or record[col] < 0:
            raise ValueError("승하차 값은 0 이상의 유한한 숫자여야 합니다.")
    q = sql_literal
    manifest = q(json.dumps(record["input_manifest"], ensure_ascii=False, separators=(",", ":")))
    run_id, key = q(record["run_id"]), q(record["run_key"])
    version, signature = q(record["model_version"]), q(record["artifact_sha256"])
    origin, generated = q(record["forecast_origin_at"]), q(record["generated_at"])
    cutoff, target = q(record["history_cutoff_at"]), q(record["target_at"])
    return f"""begin;
do $line5$
begin
  if now() >= {target}::timestamptz then
    raise exception 'Forecast target has already started; publication is not allowed';
  end if;
end
$line5$;
insert into subway_private.model_versions (model_version,model_key,artifact_uri,artifact_sha256,feature_schema,rules)
values ({version},'basic','git:station_5line_subway/models',{signature},
        '{{"station_line_id":"yeouido-5"}}'::jsonb,
        '{{"max_lead_minutes":60,"unvalidated_early_lead":true}}'::jsonb)
on conflict (model_version) do nothing;

insert into subway_private.forecast_runs
  (id,run_key,model_version,run_kind,forecast_origin_at,generated_at,history_cutoff_at,target_from,target_until,status,input_manifest)
values ({run_id}::uuid,{key},{version},'live',{origin}::timestamptz,{generated}::timestamptz,
        {cutoff}::timestamptz,{target}::timestamptz,{target}::timestamptz + interval '1 hour','ready',{manifest}::jsonb)
on conflict (run_key) do nothing;

insert into public.station_prediction
  (run_id,model_version,generated_at,station_line_id,target_at,boarding,alighting)
values ({run_id}::uuid,{version},{generated}::timestamptz,'yeouido-5',{target}::timestamptz,
        {float(record['boarding'])},{float(record['alighting'])})
on conflict (run_id,station_line_id,target_at) do nothing;

insert into public.station_publication (station_line_id,target_at,run_id)
values ('yeouido-5',{target}::timestamptz,{run_id}::uuid)
on conflict (station_line_id,target_at) do update set run_id=excluded.run_id,published_at=now()
where exists (select 1 from subway_private.forecast_runs old_run, subway_private.forecast_runs new_run
              where old_run.id=station_publication.run_id and new_run.id=excluded.run_id
                and new_run.generated_at>old_run.generated_at);
commit;
"""


def main():
    parser = argparse.ArgumentParser(description="실제 5호선 입력으로 게시용 SQL 생성")
    parser.add_argument("input", type=Path, help="실제 수집된 이력·기상 입력 JSON")
    parser.add_argument("--output", type=Path, default=Path("output/publish_yeouido_5.sql"))
    parser.add_argument("--publish", action="store_true", help="검증된 서버 DB 연결로 SQL 실행")
    args = parser.parse_args()
    if args.input.name == "sample_request.json":
        parser.error("sample_request.json은 가상 자료이므로 운영 게시용으로 사용할 수 없습니다.")
    request = ForecastRequest.model_validate_json(args.input.read_text(encoding="utf-8"))
    record = make_record(request)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(publication_sql(record), encoding="utf-8")
    print(json.dumps({"target_at":record["target_at"], "generated_at":record["generated_at"],
                      "boarding":record["boarding"], "alighting":record["alighting"],
                      "sql_file":str(args.output)}, ensure_ascii=False))
    if args.publish:
        if not os.environ.get("PGHOST"):
            raise SystemExit("서버 PostgreSQL 연결 설정이 없어 게시하지 않았습니다.")
        subprocess.run(["psql", "-w", "-v", "ON_ERROR_STOP=1", "-f", str(args.output)], check=True,
                       env={**os.environ, "PGSSLMODE":os.environ.get("PGSSLMODE", "require")})


if __name__ == "__main__":
    main()
