# 공개 예측 API

사용자 앱은 Supabase의 station_latest_prediction을 직접 읽을 수 있다. 이 폴더는 동일한 게시 플러스 결과를 /predict-plus 계약으로 제공하는 선택적 서버다. Python 미리보기 서버는 관리자 배치의 새 예측을 별도 게시하기 전에도 조회할 수 있고, 이 공개 서버는 이미 게시된 행을 읽는다.

서버 환경에 SUPABASE_URL과 SUPABASE_PUBLISHABLE_KEY를 설정하고 backend 폴더에서 python -m uvicorn app:app --port 8000 으로 실행한다. 운영 사이트 origin은 TRANSIT_FRONTEND_ORIGINS에 넣는다. DB 쓰기 비밀 키는 필요 없다. 여의도 5·9호선과 신분당선 강남을 지원하며, 5호선은 운영 게시 예측을 우선 조회하고 미게시 시간에는 Admin이 게시한 과거 참조 추정값을 읽는다.

## 3D 지도 교통 소통 정보

`GET /road-traffic`은 [서울시 TOPIS 소통정보](https://topis.seoul.go.kr/map/openTrafficMap.do)에서 세 대교와 여의동로, 여의서로, 의사당대로의 방향별 구간 속도를 받아 산술평균합니다. 단위는 km/h이며 각 배열의 순서는 TOPIS 상행, 하행입니다. 3분간 서버에서 재사용하고 누락된 방향은 null로 반환합니다. TOPIS 웹사이트의 조회 형식이 바뀌면 연동 코드를 갱신해야 합니다.

위의 uvicorn 실행 방법을 사용합니다. 교통 조회에는 Supabase 키가 필요 없습니다. 배포 시 view/connection.js의 modelApiUrl을 백엔드 주소로 설정합니다. 지도는 재생 중일 때 3분마다 조회하며, 조회 실패 시 기본 시뮬레이션 속도와 밀도를 사용합니다. 월별 통계는 사용하지 않으며, 실시간 방향별 소통 속도로 차량 속도와 밀도를 조절합니다. 차량 수는 시각화용 추정치입니다.

## 지도 주차 차량

`GET /parked-cars`는 [미래한강본부 여의도 주차 정보](https://www.ihangangpark.kr/parking/region/region8)의 주차 가능 대수(`available`)를 그대로 반환합니다. 전체 구획 수(`capacity`)와 점유 추정값(`occupied`)도 제공하며, 주차 가능 대수가 전체 구획 수보다 많으면 점유 추정값은 null로 표시합니다. 지도 재생 중 1분마다 조회하며 서버도 1분간 캐시합니다. 이 값은 점유 구획 수 기준 추정치입니다. 지도에는 점유 구획 수를 전체 구획 수로 나눈 비율에 표시 칸 수를 곱하고 반올림한 만큼 차량을 배치합니다. 응답이 누락되거나 값이 유효하지 않으면 마지막 정상 배치를 유지하며 최초 조회 전에는 차량이 표시되지 않습니다.

## 지하철 시뮬레이터

서버 환경변수 SEOUL_SUBWAY_API_KEY에 서울시 OA-12601 실시간 지하철 도착정보 인증키를 설정하고 서버를 재시작합니다. /subway-arrivals는 강남과 여의도의 2·5·9호선, 신분당선 정보를 조회합니다. 지도는 20초마다 갱신하고, 위치는 도착 예정 시간을 기준으로 추정합니다. 도착과 출발은 arvlCd 수신 상태로만 표시합니다.

## 문의·오류 신고·공지사항 API

- `inquiries/router.py`: 문의 접수 및 본인 내역 조회
- `bug_reports/router.py`: 오류 신고 접수 및 본인 내역 조회
- `notices/router.py`: 게시 공지 조회
- `support_db.py`: Supabase 요청 및 인증 확인
- `support_schemas.py`: 요청 입력 검증

상위 `staion_subway_parking/`의 `main.py`를 실행하면 5호선 서버와 지원 기능 라우터가 같은 프로세스에서 동작합니다. 8001번 포트를 기본으로 사용합니다. 기존 Supabase 인증 토큰을 전달하여 RLS를 적용합니다. 공개 키 및 URL은 `staion_subway_parking/.env`의 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`로 설정합니다. 프론트엔드와 같은 프로젝트의 공개 키를 사용하고, 설정 변경 후 통합 서버를 재시작합니다. 관리자 계정은 Supabase Auth에 연결됩니다. 정적 배포 시 `view/connection.js`의 API 주소 및 서버 CORS 출처를 설정합니다.

<!-- 작업자 : 신현진 / 작업일 : 2026-12-30 -->
## 한강공원 주차장 예측 API

`parking/router.py`는 여의도한강공원 1·3주차장 예측을 조회합니다. GitHub Actions(hangang-parking 저장소)가 10분마다 Supabase `parking_prediction` 표에 저장한 값을 읽기만 하며, 모델 실행이나 쓰기 기능은 없습니다. 설정은 위의 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`를 그대로 사용합니다.

| 주소 | 기능 |
|---|---|
| `GET /api/parking` | 두 주차장의 현재 시각 예측 요약 |
| `GET /api/parking/{parking_id}?date=2026-12-30` | 그날의 10분 단위 예측 (날짜를 비우면 오늘) |
| `GET /api/parking/{parking_id}/arrival?at=2026-12-30T18:00` | 도착 시각의 예상 빈자리와 상태 |

- `parking_id`는 `parking-1`(1주차장), `parking-3`(3주차장)이고 시각은 모두 한국 시간입니다.
- `available`은 예상 빈자리, `official_available`은 정식 면 남은 대수입니다. `capacity`는 이중주차·갓길을 포함한 최대 빈자리로, 재학습하면 바뀔 수 있습니다.
- 만차 기준은 `capacity - 정식 주차면`(462면, 785면)입니다. 빈자리가 기준 이하면 `만차`, 기준보다 15대(1주차장)·35대(3주차장) 이내로 많으면 `만차 가능성`, 그보다 많으면 `여유`입니다.
- `stale`이 `true`이면 30분 넘게 새 예측이 없다는 뜻입니다.
- 같은 시각의 예측이 여러 개면 가장 최근 것을 쓰고, 옛 모델이 저장한 예측(`parking-`로 시작하는 버전)은 제외합니다.
- 없는 주차장이나 예측이 없는 날짜·시각은 404, 잘못된 날짜 형식은 422를 돌려줍니다.
