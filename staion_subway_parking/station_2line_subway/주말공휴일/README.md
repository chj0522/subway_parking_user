<!--
작업일 - 2026년 12월 29일 화요일
작업자 - 양태건
적용 대상 - 주말·공휴일용
설명 - 독립 폴더의 구성·설치·API 사용 방법을 안내합니다.
-->

# 강남역 2호선 주말·공휴일 전용 예측

이 폴더의 `app/`, `models/`, `docs/`, `tests/`는 **주말·공휴일 전용**입니다. 모델은 확정된 원본을 그대로 사용하며 재학습하지 않았습니다.

## 실행

`station_2line_subway/주말공휴일`를 작업 폴더로 사용합니다. 각각 가상환경을 만들 수 있습니다.

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m app.main
```

기본 포트는 **8002**입니다. 두 폴더의 `app` 이름이 같으므로 서로 다른 프로세스로 실행하거나, 상위 폴더에서 전체 패키지 경로로 실행하세요.

```bash
# staion_subway_parking 폴더에서
uvicorn station_2line_subway.주말공휴일.app.main:app --host 127.0.0.1 --port 8002
```

## API

- `GET /health`, `GET /model`
- `GET /predict?date=2026-12-19`
- `POST /predict`: `sample_day_request.json` 또는 `sample_request.json` 사용
- `GET /api/gangnam-2/weekend/day?day=2026-12-19`
- `GET /api/gangnam-2/weekend/display?day=2026-12-19`
- `GET /api/gangnam-2/weekend/capabilities`

시간대별 19행과 승차·하차 합계를 반환합니다. `06시이전`은 합산 시간대이므로 `hour`와 `interval_start`를 임의의 한 시간으로 채우지 않습니다. 실제 관측값은 연결되지 않아 `actual: null`입니다.

파일 상단 주석은 작업일·작업자·적용 대상을 표시합니다. 함수와 처리 코드 위의 주석에는 해당 코드의 역할만 적습니다. JSON·CSV·joblib은 주석을 넣을 수 없어 `docs/FILE_HEADERS.md`에 별도로 설명합니다.

모델 설명: [models/README.md](models/README.md). 통합 서버 연결: [docs/INTEGRATION.md](docs/INTEGRATION.md).
