"""Run the existing 5호선 model and publish a result for the frontend.

Only run on a trusted backend with verified observation inputs.
"""
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from uuid import uuid4

from .main import ForecastRequest, predict, seoul_time


def make_record(request: ForecastRequest, run_id: str | None = None) -> dict:
    now = datetime.now(timezone.utc)
    if seoul_time(request.issued_at, "issued_at") > now:
        raise ValueError("아직 도래하지 않은 발행 시각의 예측은 게시할 수 없습니다.")
    result = predict(request)
    return {
        "run_id": run_id or str(uuid4()),
        "model_version": "yeouido-5-v1",
        "station_line_id": "yeouido-5",
        "target_at": result["target_time"],
        "generated_at": now.isoformat(),
        "boarding": result["prediction"]["boarding"],
        "alighting": result["prediction"]["alighting"],
    }


def publish(record: dict) -> None:
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SECRET_KEY", "")
    if not url.startswith("https://") or not key:
        raise RuntimeError("SUPABASE_URL과 SUPABASE_SECRET_KEY를 서버 환경변수에 설정하세요.")
    headers = {
        "apikey": key,
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = "Bearer " + key
    request = Request(
        url + "/rest/v1/station_prediction",
        data=json.dumps(record).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    try:
        with urlopen(request, timeout=15):
            pass
    except HTTPError as exc:
        raise RuntimeError(f"Supabase 예측 게시 실패 (HTTP {exc.code})") from None
    except URLError:
        raise RuntimeError("Supabase 연결 실패") from None


def main() -> None:
    parser = argparse.ArgumentParser(description="여의도역 5호선 예측 결과 게시")
    parser.add_argument("input", type=Path, help="실제 수집 이력 및 기상 입력 JSON")
    parser.add_argument("--publish", action="store_true", help="검증된 운영 입력의 결과를 Supabase에 게시")
    args = parser.parse_args()
    if args.publish and args.input.name == "sample_request.json":
        parser.error("sample_request.json은 화면 테스트용 입력이므로 게시할 수 없습니다.")
    request = ForecastRequest.model_validate_json(args.input.read_text(encoding="utf-8"))
    record = make_record(request)
    if args.publish:
        publish(record)
    print(json.dumps(record, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
