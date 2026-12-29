# 작업일 - 2026년 12월 29일 화요일
# 작업자 - 양태건
# 적용 대상 - 강남역 2호선 평일·주말공휴일 통합 연결
# 설명 - 날짜 유형별 예측 라우터를 기존 통합 서버 구성에 등록합니다.

# 작업자 : 최현준
# 작업일 : 2026-12-29

"""User 교통 예측 통합 FastAPI 서버 진입점.

각 시설별 API 라우터를 한 프로세스에 연결합니다.
실행: python main.py
"""
import os
import sys
from pathlib import Path
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from api_settings import load_settings, origins, server_port

load_settings()
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from station_5line_subway.app.main import model_router as yeouido_5_router
from station_5line_subway.app.frontend import router as yeouido_router
from station_2line_subway.평일.app.main import model_router as gangnam_2_weekday_router
from station_2line_subway.평일.app.frontend import router as gangnam_2_weekday_frontend
from station_2line_subway.주말공휴일.app.main import model_router as gangnam_2_weekend_router
from station_2line_subway.주말공휴일.app.frontend import router as gangnam_2_weekend_frontend
from backend.inquiries.router import router as inquiries_router
from backend.bug_reports.router import router as bug_reports_router
from backend.notices.router import router as notices_router

app = FastAPI(title="User 교통 예측 API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins(),
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(yeouido_5_router, prefix="/api/yeouido-5", tags=["여의도역 5호선"])
# 기존 프런트엔드의 여의도역 조회 주소 유지
app.include_router(yeouido_router, tags=["여의도역 5·9호선"])
# 날짜 유형별 모델과 화면용 조회 경로를 서로 다른 주소로 등록합니다.
app.include_router(gangnam_2_weekday_router, prefix="/api/gangnam-2/weekday", tags=["강남역 2호선 평일"])
app.include_router(gangnam_2_weekday_frontend, tags=["강남역 2호선 평일"])
app.include_router(gangnam_2_weekend_router, prefix="/api/gangnam-2/weekend", tags=["강남역 2호선 주말·공휴일"])
app.include_router(gangnam_2_weekend_frontend, tags=["강남역 2호선 주말·공휴일"])
app.include_router(inquiries_router)
app.include_router(bug_reports_router)
app.include_router(notices_router)


# 모델 파일을 제외한 화면 파일만 제공하고 첫 접속을 예측 화면으로 연결합니다.
app.mount("/web", StaticFiles(directory=Path(__file__).resolve().parent.parent / "view", html=True), name="web")


@app.get("/", include_in_schema=False)
def home():
    return RedirectResponse("/web/station.html?target=0")


@app.get("/health", tags=["서버 상태"])
def health():
    return {"status": "ok", "service": "User", "facilities": [
    {"id": "yeouido-5", "name": "여의도역 5호선", "status": "ready"},
    {"id": "gangnam-2", "name": "강남역 2호선", "status": "ready",
     "day_types": ["평일", "주말·공휴일"],
     "endpoints": {"weekday": "/api/gangnam-2/weekday", "weekend": "/api/gangnam-2/weekend"}},
    ]}


if __name__ == "__main__":
    uvicorn.run(app, host=os.getenv("HOST", "127.0.0.1"), port=server_port())
