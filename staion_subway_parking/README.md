<!--
작업일 - 2026년 12월 29일 화요일
작업자 - 양태건
설명 - 기존 통합 서버에 등록한 날짜 유형별 API와 실행 방법을 설명합니다.
-->

# User 통합 백엔드

기존 여의도역 5호선·문의·오류 신고·공지 API에 강남역 2호선의 평일 및 주말·공휴일 API를 추가했습니다.

```bash
# 이 staion_subway_parking 폴더에서 실행
python -m pip install -r requirements_integrated.txt
python main.py
```

Supabase 조회는 이 폴더의 `.env`에 아래 두 값을 설정합니다. `view/connection.js`에 설정된 프로젝트와 같은 주소·공개 키를 사용합니다.

```dotenv
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
```

`.env.example`을 복사해 설정할 수 있으며, 값을 바꾼 뒤에는 통합 서버를 재시작합니다. `.env`는 Git에서 제외됩니다. 연결이 정상이어도 `parking_prediction`에 조회 가능한 예측이 없으면 주차장 화면은 예시를 표시합니다.

검증 환경은 Python 3.14입니다. `requirements_integrated.txt`는 현재 두 날짜 유형의 모델과 통합 서버를 검증한 버전입니다. 기존 `requirements.txt`와 각 역의 라이브러리 버전 기록은 보존했습니다.

웹 화면은 `http://127.0.0.1:8001/`, API 문서는 `http://127.0.0.1:8001/docs`입니다. 포트와 CORS는 기존 `api_settings.py` 및 최상위 `.env` 설정을 사용합니다. 5호선은 공개 Supabase 예측의 읽기 전용 조회이며 개별 공개 조회 설정은 `station_5line_subway/.env`를 사용합니다.

| 구분 | 예측 POST | HTML용 날짜별 조회 GET |
| --- | --- | --- |
| 강남역 2호선 평일 | `/api/gangnam-2/weekday/predict` | `/api/gangnam-2/weekday/day?day=2026-12-30` |
| 강남역 2호선 주말·공휴일 | `/api/gangnam-2/weekend/predict` | `/api/gangnam-2/weekend/day?day=2026-12-19` |
| 여의도역 5호선 | `/api/yeouido-5/predict` (게시 예측 조회) | 기존 `/api/yeouido/day` 유지 |

강남역의 날짜 전체 예측 요청은 `{"date": "2026-12-30"}` 형식이며, 주말·공휴일 주소에는 해당 날짜 유형을 입력합니다. 날짜 유형이 맞지 않으면 HTTP 422를 반환합니다. 각 경로 아래 `/health`, `/model`과 HTML 조회 별칭 `/display`, `/admin/day`, `/capabilities`도 등록했습니다. 최상위 `/health`에는 연결된 시설을 표시합니다.

HTML에서 두 모델을 호출할 때는 같은 통합 서버 주소 `http://127.0.0.1:8001`을 사용합니다. 통합 서버가 `/web/`에서 화면 파일도 제공하므로 8001번 주소 하나로 웹과 API를 사용할 수 있습니다. 강남역 화면은 2호선 모델 예측과 신분당선 게시 예측을 같은 날짜·시간대별로 합산하며, 노선별 수치도 함께 표시합니다. 미수집 노선이 있으면 전체 합산이 완료되지 않았음을 표시합니다. 신분당선 06시이전은 00~05시 자료가 모두 있어야 합산합니다. 날짜 선택 시 평일·주말공휴일 모델을 저장 달력에 맞춰 조회합니다. 기존 5500번 정적 서버 주소도 사용할 수 있습니다.

[강남역 2호선 폴더 안내](station_2line_subway/README.md)

검증 명령:

```bash
python -m unittest discover -s tests -v
```

테스트 도구는 각 모델의 `requirements-dev.txt`에서 사용하는 `httpx`가 필요합니다. 테스트 과정에서는 외부 DB에 쓰거나 예측 모델을 재학습하지 않습니다.
