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

from api_settings import load_settings, origins, server_port

load_settings()
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from station_5line_subway.app.main import model_router as yeouido_5_router
from station_5line_subway.app.frontend import router as yeouido_router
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
app.include_router(inquiries_router)
app.include_router(bug_reports_router)
app.include_router(notices_router)


@app.get("/health", tags=["서버 상태"])
def health():
    return {"status": "ok", "service": "User", "facilities": [
    {"id": "yeouido-5", "name": "여의도역 5호선", "status": "ready"},
    ]}


if __name__ == "__main__":
    uvicorn.run(app, host=os.getenv("HOST", "127.0.0.1"), port=server_port())
