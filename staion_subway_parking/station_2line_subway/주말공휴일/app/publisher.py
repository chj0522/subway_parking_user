# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 주말·공휴일용 (weekend)
# 설명 - 예측 결과를 로컬 JSON 파일로 저장합니다.

"""Export a real model forecast as JSON. Does not publish to a database.

python -m app.publisher --date 2026-12-19 --output prediction.json
"""
import argparse
from datetime import date
import json
from pathlib import Path
from .service import forecast_day


# 명령줄 인자를 읽어 서버 또는 예측 파일 내보내기를 실행합니다.
def main():
    parser = argparse.ArgumentParser(description="강남역 2호선 실제 모델 예측 JSON 내보내기")
    parser.add_argument("--date", required=True, type=date.fromisoformat)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    try:
        result = forecast_day(args.date)
    except (ValueError, RuntimeError, FileNotFoundError) as exc:
        parser.exit(2, f"오류: {exc}\n")
    text = json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    if args.output:
        args.output.write_text(text, encoding="utf-8")
        print(args.output)
    else:
        print(text, end="")


if __name__ == "__main__":
    main()
