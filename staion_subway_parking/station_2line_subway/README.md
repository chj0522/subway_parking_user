<!--
작업일 - 2026년 12월 29일 화요일
작업자 - 양태건
적용 대상 - 평일·주말공휴일 폴더 안내
설명 - 두 독립 모델 폴더와 통합 서버 연결 방법을 안내합니다.
-->

# 강남역 2호선 - 날짜 유형별 독립 패키지

```text
station_2line_subway/
├── 평일/
│   ├── app/        # 평일 추론·서비스·API
│   ├── models/     # 평일 확정 joblib
│   ├── docs/
│   ├── tests/
│   └── requirements.txt
└── 주말공휴일/
    ├── app/        # 주말·공휴일 추론·서비스·API
    ├── models/     # 주말·공휴일 확정 joblib
    ├── docs/
    ├── tests/
    └── requirements.txt
```

- [평일 실행·모델 설명](평일/README.md): 기본 포트 8003.
- [주말·공휴일 실행·모델 설명](주말공휴일/README.md): 기본 포트 8002.

각 폴더는 상대 날짜 유형의 모델을 가져다 쓰지 않습니다. 날짜 유형이 맞지 않는 요청은 거부합니다. 모델 파일은 원본과 동일합니다.

## 한 통합 서버에 모두 연결

상위 `staion_subway_parking/main.py`에 다음 라우터를 등록했습니다.

```python
from station_2line_subway.평일.app.main import model_router as weekday_router
from station_2line_subway.평일.app.frontend import router as weekday_frontend
from station_2line_subway.주말공휴일.app.main import model_router as weekend_router
from station_2line_subway.주말공휴일.app.frontend import router as weekend_frontend

app.include_router(weekday_router, prefix="/api/gangnam-2/weekday")
app.include_router(weekday_frontend)
app.include_router(weekend_router, prefix="/api/gangnam-2/weekend")
app.include_router(weekend_frontend)
```

연결 후 HTML 조회 주소는 평일 `/api/gangnam-2/weekday/day`, 주말·공휴일 `/api/gangnam-2/weekend/day`입니다. 날짜는 `?day=YYYY-MM-DD`로 보냅니다. 통합 서버에는 두 라우터를 연결했습니다. HTML 파일 자체는 변경하지 않았습니다.

파일 상단에는 작업일·작업자·적용 대상을 표시하고, 코드 위 주석에는 해당 코드의 설명만 넣었습니다. 구조 변경 전 폴더는 별도 ZIP으로 백업했습니다.

## 모델 내려받기

모델 joblib 파일은 Git LFS로 관리합니다. 저장소를 복제한 뒤 아래 명령으로 모델 원본을 내려받으세요.

```bash
git lfs install
git lfs pull
```

Git LFS를 받지 않은 포인터 파일은 예측 모델로 로드할 수 없습니다.
