# 사용자 프론트엔드

모델 실행·DB 게시는 관리자 저장소 subway_parking_admin/models/facilities에서 실행하며, scripts/publish_models.py 게시 명령을 사용합니다.

- 지하철 예측은 station_latest_prediction, 실측은 station_actual에서 조회합니다.
- 주차 예측은 parking_prediction에서 조회합니다.
- 게시 데이터가 없으면 —로 표시합니다. 모델 API 호출 및 정적 예측 JSON 대체는 사용하지 않습니다.
- 3D 지도용 실시간 교통·주차·열차 정보는 Supabase Edge Functions를 유지합니다.
- connection.js에는 Supabase URL과 공개 키만 설정합니다. 모델 실행용 비밀 키는 넣지 않습니다.
- 정적 웹서버나 GitHub Pages로 배포할 수 있습니다. 루트의 scripts/build_pages.py --check로 배포 파일을 검사합니다.
- 예측 생성·자동 게시 스케줄은 관리자 서버에서 별도로 실행해야 합니다.

Supabase 함수 소스와 배포 설정은 관리자 저장소의 supabase/에서 관리합니다. 사용자 저장소에는 DB 조회·함수 호출 코드만 유지합니다.
