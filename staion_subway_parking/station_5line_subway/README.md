# 여의도역 5호선 공개 예측 조회

- 작업자 최현준
- 작업일 2026-12-30

학습 모델과 예측 생성·게시 코드는 Admin 저장소의 동일 시설 폴더에서 관리합니다.
User 앱은 공개 Supabase 키로 `station_latest_prediction`과 `yeouido_line5_estimates`를 조회합니다. 운영 예측이 없는 시간에는 Admin이 게시한 과거 관측 패턴 기반 추정값을 표시합니다. 9호선과 신분당선의 게시 예측 조회 방식과 같은 읽기 전용 구조입니다.

웹은 정적 배포에서 Supabase Data API를 직접 조회합니다. 기존 통합 FastAPI 경로가 필요한 경우 다음 읽기 전용 엔드포인트를 사용할 수 있습니다.

- GET /api/yeouido/day?day=2026-12-30
- GET /api/yeouido/display?day=2026-12-30
- POST /api/yeouido-5/predict (target_time에 해당하는 이미 게시된 예측 조회)
- GET /api/yeouido/arrivals

User에는 5호선 모델 파일과 게시 권한이 필요하지 않습니다.
