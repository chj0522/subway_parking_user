# 작업자 : 최현준
# 작업일 : 2026-12-29

"""공통 서버 환경 설정."""
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent


def load_settings():
    load_dotenv(BASE_DIR / ".env")


def origins():
    default = "http://127.0.0.1:5500,http://localhost:5500,http://127.0.0.1:5501,http://localhost:5501"
    return [value.strip() for value in os.getenv("FRONTEND_ORIGINS", default).split(",") if value.strip()]


def server_port():
    return int(os.getenv("PORT", "8001"))
