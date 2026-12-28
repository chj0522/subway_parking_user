# 공개 예측 API

사용자 앱은 Supabase의 station_latest_prediction을 직접 읽을 수 있다. 이 폴더는 동일한 게시 플러스 결과를 /predict-plus 계약으로 제공하는 선택적 서버다. Python 미리보기 서버는 관리자 배치의 새 예측을 별도 게시하기 전에도 조회할 수 있고, 이 공개 서버는 이미 게시된 행을 읽는다.

서버 환경에 SUPABASE_URL과 SUPABASE_PUBLISHABLE_KEY를 설정하고 backend 폴더에서 python -m uvicorn app:app --port 8000 으로 실행한다. 운영 사이트 origin은 TRANSIT_FRONTEND_ORIGINS에 넣는다. DB 쓰기 비밀 키는 필요 없다. 여의도 9호선과 신분당선 강남만 지원하며, 팀원 5호선은 기존 공개 뷰를 사용하는 화면에서 조회한다.
