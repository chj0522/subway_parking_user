# 작업자 : 최현준
# 작업일 : 2026-12-29

from fastapi import APIRouter
from backend.support_db import list_rows

router = APIRouter(prefix="/api/notices", tags=["공지사항"])


@router.get("")
def records():
    return list_rows("notices", filters={"published": "eq.true"},
                     fields="id,category,title,content,created_at")
