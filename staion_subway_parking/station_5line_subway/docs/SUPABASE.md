# Supabase 연결 계획

예측 모델은 API 요청의 `history`와 `weather`를 입력으로 사용합니다. 하단의 게시 모듈로 Supabase 연동을 준비했으며 실제 수집 자동화 및 운영 INSERT 검증은 필요합니다.

## 예정 데이터 흐름

1. 수집기가 서울 열린데이터의 여의도역 5호선 시간대별 승하차를 수집합니다.
2. 수집기가 관측 기온·체감온도와 **실제로 확인된 제공 또는 수집 시각**을 함께 수집합니다.
3. 원본 관측값과 입수 시각을 Supabase Postgres에 저장합니다.
4. 예측 서버가 목표 시각에 이용 가능했던 과거 데이터만 조회해 모델에 전달합니다.
5. 필요하면 예측 결과와 모델 버전을 저장하고 앱에 반환합니다.

## 저장할 정보 제안

실제 테이블 이름과 정책은 서비스 요구사항 및 연결된 프로젝트를 확인한 뒤 결정합니다.

| 데이터 | 필요한 정보 | 사용하는 이유 |
| --- | --- | --- |
| 시간대별 승하차 | 호선, 역 식별자, 시간대 시작, 승차, 하차, 출처, 실제 수집·가용 시각 | 과거 1~7일 같은 시간대 Feature와 데이터 지연 확인 |
| 시간별 날씨 | 지역·관측소, 관측 시각, 기온, 체감온도, 출처, 실제 수집·가용 시각 | 주말 승차의 직전 시간 기상 입력 |
| 예측 결과 | 역·호선, 대상 시간, 발행 시간, 승차·하차 예측, 모델 버전, 사용 데이터 시각 | 앱 제공 및 사후 성능 확인 |

시간은 시간대가 포함된 값으로 관리하고 앱에서는 한국 시간으로 표시합니다. 동일 시간대 자료가 수정될 수 있으므로 최신값만 덮어쓰면 과거 시점의 예측을 정확히 재현하기 어렵습니다. 원본 버전과 수집 시각 보존 방식을 정해야 합니다.

## 연결 전 결정 사항

- 서울 열린데이터가 제공하는 시간대별 승하차의 **실제 공개 지연**과 수집 주기를 확인합니다. 현재 모델 평가는 시간대 종료 후 즉시 확보된다고 가정합니다.
- API 서버가 과거 데이터 조회와 예측 결과 저장을 담당할지, 앱이 허용된 결과를 직접 읽을지 결정합니다. 앱이 개인별 데이터를 다룬다면 사용자별 접근 범위도 정합니다.
- 공개 API에서 접근할 테이블에는 필요한 권한과 RLS 정책을 설정합니다. RLS는 행 접근을 제어하며, 테이블을 Data API에 노출하는 설정·권한과는 별개입니다.
- 브라우저·모바일 앱에는 Supabase secret/service-role 키를 포함하지 않습니다. 서버에서 해당 키를 쓴다면 환경 변수 등으로 관리하며 RLS 우회를 고려해 서버의 권한을 제한합니다.
- 모델 파일은 현재 `models/`의 로컬 파일입니다. Supabase Storage에 저장하거나 다른 저장소를 사용할지는 아직 결정하지 않았습니다.

참고: [Supabase API 키](https://supabase.com/docs/guides/getting-started/api-keys), [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security), [Data API 접근 관리](https://supabase.com/docs/guides/api/securing-your-api).

## 프런트엔드 연결 구현

기존 공개 Data API를 조회하여 `station_prediction` 및 `station_latest_prediction`의 컬럼을 확인했습니다. 프런트엔드의 `Transit.rows()`가 `station_latest_prediction`에서 `station_line_id = yeouido-5`를 읽습니다. 백엔드 `app/publisher.py`는 기존 모델을 실행한 후 `station_prediction`에 해당 형식으로 결과를 작성하도록 구현했습니다.

5호선 결과는 여의도역 5호선 시뮬레이션 카드에서 표시합니다. 9호선 데이터와 별도로 확인할 수 있습니다.

### 실행 방법

현재 모델이 지원하는 입력은 06~23시 정각, 해당 시각까지 확보된 관측 이력 및 주말 기상입니다. 예측 생성 시각은 실제 실행 시각으로 기록하며 과거 발행 시각으로 위조하지 않습니다.

이 폴더에서 테스트 실행:

```bash
python -m app.publisher sample_request.json
```

운영 입력을 준비한 후 서버 환경변수 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`를 설정하고 실행:

```bash
python -m app.publisher real_request.json --publish
```

예시 입력은 게시하지 않습니다. 실제 관측 자료와 기상 수집 및 스케줄링 작업은 별도 연결이 필요합니다. 서버 키가 제공되지 않아 실제 DB INSERT는 검증하지 않았습니다. 직접 SQL 조회 권한도 확인되지 않았으므로 운영 테이블의 제약 및 쓰기 권한을 확인한 뒤 적용하세요.

## 사용자·관리자 공통 조회 백엔드

이 디렉터리에서 실행합니다.

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

기존 Plus 모델은 8000번 포트를 유지합니다. 사용자·관리자 프런트엔드는 8001번의 공통 API를 조회합니다.

- GET /api/yeouido/day?day=2026-12-29 — 시간별 예측 및 실측, 5·9호선 별도 결과와 합산 결과
- GET /api/yeouido/arrivals — 여의도역 5호선 열차의 방향, 행선지, 도착 잔여 초, 현재 위치 메시지
- 9호선 자료 미연동 시 합산에 0을 적용하며, 5호선 미수집 값은 null로 반환합니다.
- 현재 모델의 지원 범위는 06~23시, 목표 시각까지 확보된 이력 및 주말 기상 입력입니다. 게시된 예측이 있으면 우선 사용하고, 이력이 있는 평일 구간은 기존 모델을 실행합니다. 미래 시간 또는 지원되지 않는 날짜의 미게시 예측은 비어 있습니다.
- 서울시 시간대별 승하차 공개 API CardSubwayTime은 월별 집계이므로 당일 시간별 실측으로 사용할 수 없습니다. 현재 station_actual을 조회하며, 향후 티머니 실시간 제공처 또는 별도 수집기를 연결합니다.
- TMONEY_ACTUAL_API_URL은 계약된 API에 맞춘 중계 어댑터 주소입니다. YYYY-MM-DD date와 station_line_id를 받아 station_line_id, target_at, collected_at, boarding, alighting 객체 배열을 반환해야 합니다. 실제 제공처 명세에 따라 인증과 변환을 구현해야 합니다.
- .env의 SEOUL_SUBWAY_REALTIME_API_KEY에 서울시 실시간 지하철 API 인증키를 설정합니다. SEOUL_OPEN_DATA_API_KEY는 별도 통계 수집기용입니다. .env는 Git에서 제외되며 공개 정적 웹 서버는 view 및 index.html만 제공하도록 구성합니다.
- 서울시 API의 위치는 역명 또는 이전 역 등 제공되는 위치 메시지입니다. 좌표가 없는 경우 역간 정확한 위치를 임의 생성하지 않습니다.

참고: [서울시 실시간 도착정보](https://data.seoul.go.kr/dataList/OA-12764/F/1/datasetView.do), [서울시 시간대별 승하차 정보](https://data.seoul.go.kr/dataList/OA-12252/S/1/datasetView.do).

## 통합 실행

상위 `staion_subway_parking/` 디렉터리에서 `python main.py`를 실행합니다. 기본 포트는 8001입니다.
