# Supabase 공개 조회

User는 Admin이 생성해 게시한 예측을 조회합니다.

- `station_latest_prediction`: 운영 게시 예측
- `yeouido_line5_estimates`: Admin의 과거 관측 패턴 및 기상 예보 기반 추정
- `yeouido-weather` Edge Function: Admin 예측 생성 시 이용하는 여의도역 시간별 기상 예보
- `subway-arrivals` Edge Function: 열차 도착정보

공개 인증 키에는 예측 데이터 쓰기 권한이 없습니다. 모델 실행과 DB 게시 절차는 Admin 저장소에서 관리합니다.
