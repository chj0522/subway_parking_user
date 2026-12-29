# 작업자 : 최현준
# 작업일 : 2026-12-29

from fastapi import APIRouter, Depends
from backend.support_db import current_user, data_rows, list_rows, single_result
from backend.support_schemas import InquiryCreate

router = APIRouter(prefix="/api/inquiries", tags=["inquiries"])


@router.get("")
def records(user=Depends(current_user)):
    return list_rows("inquiries", user=user, fields="id,category,subject,message,status,reply,created_at")


@router.post("", status_code=201)
def create(body: InquiryCreate, user=Depends(current_user)):
    return single_result(data_rows("inquiries", user=user, method="POST",
                                   payload={**body.model_dump(), "user_id": user["id"]}))
