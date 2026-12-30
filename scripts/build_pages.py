# 작업일 - 2026년 12월 30일 수요일
# 작업자 - 양태건
# 설명 - 모델 서버 없이 배포할 정적 파일을 검사하고 공개 화면 파일만 복사합니다.

import argparse
import json
import math
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "view" / "data" / "gangnam-2"


# 날짜 목록과 모든 모델 결과를 확인하며 실제값·모델 원본의 혼입을 거릅니다.
def validate_static(root=ROOT):
    data = Path(root) / "view" / "data" / "gangnam-2"
    manifest = json.loads((data / "manifest.json").read_text(encoding="utf-8"))
    if manifest["schema_version"] != 1 or manifest["station_line_id"] != "gangnam-2":
        raise ValueError("정적 모델 목록이 올바르지 않습니다.")
    dates = manifest["dates"]
    if set(dates["weekday"]) & set(dates["weekend"]):
        raise ValueError("날짜 유형이 중복됩니다.")
    total = 0
    for scope in ["weekday", "weekend"]:
        for day in dates[scope]:
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
                raise ValueError("잘못된 파일 날짜입니다.")
            payload = json.loads((data / scope / f"{day}.json").read_text(encoding="utf-8"))
            if payload["date"] != day or payload["station_line_id"] != "gangnam-2":
                raise ValueError("예측 날짜·역 정보가 다릅니다.")
            slots = payload["slots"]
            if len(slots) != 19 or [s["time_slot"] for s in slots] != manifest["time_slots"]:
                raise ValueError("시간대가 누락되거나 순서가 다릅니다.")
            for slot in slots:
                if slot["actual"] is not None or len(slot["prediction"]) != 2 or not all(type(v) in (int, float) and math.isfinite(v) and v >= 0 for v in slot["prediction"]):
                    raise ValueError("정적 예측값 또는 실제값 필드가 올바르지 않습니다.")
            if slots[0]["hour"] is not None or not slots[0]["is_aggregate"]:
                raise ValueError("새벽 합산 구간이 단일 시간으로 바뀌었습니다.")
            total += 1
    if total != manifest["day_count"] or total * 19 != manifest["row_count"]:
        raise ValueError("목록과 예측 파일 수가 다릅니다.")
    return manifest


# 백엔드·환경변수·joblib을 제외하고 브라우저 공개 파일만 묶습니다.
def build(output, root=ROOT):
    root, output = Path(root).resolve(), Path(output).resolve()
    manifest = validate_static(root)
    if output == root or output.is_relative_to(root / "view"):
        raise ValueError("출력 위치를 프로젝트 원본이나 view 안으로 지정할 수 없습니다.")
    if output.exists() and any(output.iterdir()):
        raise ValueError("기존 파일이 없는 새 출력 폴더를 지정하세요.")
    output.mkdir(parents=True, exist_ok=True)
    shutil.copy2(root / "index.html", output / "index.html")
    allowed = {".html", ".css", ".js", ".json", ".svg", ".png", ".jpg", ".jpeg", ".webp", ".ico", ".woff", ".woff2", ".txt"}
    for source in (root / "view").rglob("*"):
        if source.is_symlink():
            raise ValueError("정적 소스의 심볼릭 링크는 허용하지 않습니다.")
        if source.is_file() and source.suffix in allowed:
            dest = output / source.relative_to(root)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, dest)
    (output / ".nojekyll").touch()
    return manifest


# GitHub Pages의 브랜치 배포나 별도 정적 호스팅 전에 독립적으로 검사합니다.
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--output", type=Path, default=ROOT / "_site")
    args = parser.parse_args()
    result = validate_static() if args.check else build(args.output)
    print(f"정적 배포 검사 통과: {result['day_count']}일 / {result['row_count']:,}개 시간대")


if __name__ == "__main__":
    main()
