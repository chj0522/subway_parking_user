# Station & Parking

강남역·여의도역의 지하철 도착 정보와 여의도 한강공원의 주차 현황을 확인하는 웹 서비스입니다.

## 3D 주차장 지도

- Three.js 기반 로우폴리 지도에 도로, 교량, 주요 건물과 여의도공원을 구현했습니다.
- 국회의사당, 더현대 서울, 파크원, IFC, 63빌딩과 두 교회를 배치했습니다. 건물에 마우스를 올리면 이름을 확인할 수 있습니다.
- 서울시 TOPIS 방향별 소통 속도를 3분마다 조회해 차량 밀도와 주행 속도를 조절합니다. 차량 수는 시각적 추정치입니다.
- 한강공원 통합주차포털을 1분마다 조회해 주차장 점유율을 반영합니다. 주차장에 마우스를 올리면 주차 가능 대수를 표시합니다.
- 주차장은 공시 면적을 반영한 직사각형이며, 표시 차량 수는 실제 점유율에 비례합니다.
- 한강버스가 선착장에 정박하고 출발하는 왕복 애니메이션을 제공합니다.
- 지도 회전, 휠 확대·축소와 애니메이션 일시정지를 지원합니다.

## 3D 지하철 지도

- 기존 2D 노선도를 참고해 선로, 레일, 침목과 로우폴리 열차를 구현했습니다.
- 강남역과 여의도역에 색상이 다른 역사 모델을 배치했습니다.
- 서울시 실시간 지하철 도착 API로 강남 2호선·신분당선과 여의도 5·9호선을 20초마다 조회합니다.
- 도착 예정 시간으로 열차 위치를 추정하고, 도착·출발은 API 수신 상태로 표시합니다.
- 호차별로 곡선을 따라 이동하며, 열차에 마우스를 올리면 상태를 확인할 수 있습니다.
- 노선과 건물은 개략 모델이며 실제 지하 선로 좌표와 건물 외관을 정밀하게 재현하지 않습니다.

## 실행

1. backend/requirements.txt의 패키지를 설치합니다.
2. backend/.env에 SEOUL_SUBWAY_API_KEY를 설정합니다. 서울시 실시간 지하철 전용 인증키가 필요하며, backend/.env.example을 참고합니다.
3. backend 폴더에서 아래 명령으로 서버를 실행합니다.

~~~powershell
python -m uvicorn app:app --host 127.0.0.1 --port 8000
~~~

프론트엔드는 index.html에서 시작하며, 지도는 view/parking-map.html과 view/station-map.html입니다. API 주소는 view/connection.js의 modelApiUrl로 설정합니다. 운영 배포에서는 HTTPS 백엔드 주소를 사용합니다.

지도 데이터 조회는 화면에 지도가 보이고 재생 중일 때 진행됩니다. 지하철 도착 정보는 탭이 활성화된 동안 조회합니다. 데이터 제공처의 갱신 지연이나 조회 실패가 발생할 수 있으며, 도로 조회 실패 시 기본 시뮬레이션을 사용합니다.

## 예측 및 안내 기능

Supabase 기반 지하철·주차 예측, 문의·오류 신고, 공지 조회 기능을 포함합니다. 선택적 공개 예측 API 실행과 환경 설정은 [backend/README.md](backend/README.md)를 참고합니다.

## 데이터 출처

- [서울시 TOPIS 도로 소통정보](https://topis.seoul.go.kr/map/openTrafficMap.do) — 웹사이트 조회 경로를 백엔드에서 사용합니다.
- [한강공원 통합주차포털](https://www.ihangangpark.kr/parking/region/region8)
- [서울시 실시간 지하철 도착정보](https://data.seoul.go.kr/dataList/OA-12601/A/1/datasetView.do)
- [OpenStreetMap](https://www.openstreetmap.org/copyright) 및 서울시 시설 안내 — 지도 배치 참고 자료입니다.

## GitHub Pages와 Supabase 배포

3D 지도의 실시간 조회는 Supabase Edge Functions를 호출합니다. 배포와 인증키 설정은 [Supabase 배포 안내](supabase/README.md)를 참고합니다. 함수 배포 전에는 실시간 정보를 조회할 수 없습니다.
