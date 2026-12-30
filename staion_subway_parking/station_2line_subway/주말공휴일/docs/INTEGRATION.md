<!--
작업일 - 2026년 12월 29일 화요일
작업자 - 양태건
적용 대상 - 주말·공휴일용
설명 - 통합 서버 라우터 연결과 HTML 조회 방법을 설명합니다.
-->

# 통합 서버 연결

```python
from station_2line_subway.주말공휴일.app.main import model_router as weekend_router
from station_2line_subway.주말공휴일.app.frontend import router as weekend_frontend
app.include_router(weekend_router, prefix="/api/gangnam-2/weekend")
app.include_router(weekend_frontend)
```

HTML은 `/api/gangnam-2/weekend/day?day=2026-12-19`를 호출합니다. `slots[].prediction`의 순서는 `[승차, 하차]`이고, 그래프 시간축은 `time_slot`을 사용합니다. API 키와 실제 승하차 이력은 예측 입력에 필요하지 않습니다. 상위 서버의 CORS 정책을 그대로 사용하세요.
