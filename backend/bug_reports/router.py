# 작업자 : 최현준
# 작업일 : 2026-12-29

from fastapi import APIRouter, Depends
from backend.support_db import current_user, data_rows, list_rows, single_result
from backend.support_schemas import BugCreate

router = APIRouter(prefix="/api/bug_reports", tags=["bug_reports"])


@router.get("")
def records(user=Depends(current_user)):
    return list_rows("bug_reports", user=user, fields="id,area,subject,description,status,reply,created_at")


@router.post("", status_code=201)
def create(body: BugCreate, user=Depends(current_user)):
    return single_result(data_rows("bug_reports", user=user, method="POST",
                                   payload={**body.model_dump(), "user_id": user["id"]}))
