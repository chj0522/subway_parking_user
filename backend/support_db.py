# 작업자 : 최현준
# 작업일 : 2026-12-29

"""Supabase Data API adapter. Forward caller identity so database RLS remains active."""
import json
import os
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

bearer = HTTPBearer(auto_error=False)


def request_supabase(path, *, token=None, method="GET", query=None, payload=None):
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
    if not url.startswith("https://") or not key:
        raise HTTPException(503, "Supabase 서버 설정이 필요합니다.")
    headers = {"apikey": key, "Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if payload is not None:
        headers.update({"Content-Type": "application/json", "Prefer": "return=representation"})
    address = url + path + ("?" + urlencode(query) if query else "")
    request = Request(address, headers=headers, method=method,
                      data=json.dumps(payload).encode() if payload is not None else None)
    try:
        with urlopen(request, timeout=10) as response:
            body = response.read()
            return json.loads(body) if body else None
    except HTTPError as error:
        messages = {400: "요청 데이터가 올바르지 않습니다.", 401: "로그인이 필요합니다.",
                    403: "접근 권한이 없습니다.", 404: "데이터를 찾을 수 없습니다.",
                    409: "데이터 충돌이 발생했습니다.", 429: "요청이 너무 많습니다."}
        status = error.code if error.code in messages else 502
        raise HTTPException(status, messages.get(status, "DB 조회에 실패했습니다.")) from None
    except (URLError, TimeoutError, ValueError):
        raise HTTPException(502, "Supabase 연결에 실패했습니다.") from None


def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if not credentials or not credentials.credentials:
        raise HTTPException(401, "로그인이 필요합니다.")
    token = credentials.credentials
    user = request_supabase("/auth/v1/user", token=token)
    if not isinstance(user, dict) or not user.get("id"):
        raise HTTPException(401, "유효하지 않은 세션입니다.")
    return {"id": user["id"], "token": token, "role": (user.get("app_metadata") or {}).get("role")}


def admin_user(user=Depends(current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "관리자 권한이 필요합니다.")
    return user


def data_rows(table, *, user=None, query=None, method="GET", payload=None):
    return request_supabase("/rest/v1/" + table, token=user["token"] if user else None,
                            method=method, query=query, payload=payload)


def list_rows(table, *, user=None, filters=None, fields="*"):
    result = []
    offset = 0
    while True:
        batch = data_rows(table, user=user, query={
            "select": fields, "order": "created_at.desc,id.desc", "limit": 100, "offset": offset,
            **(filters or {}),
        })
        result.extend(batch)
        if len(batch) < 100:
            return result
        offset += len(batch)


def single_result(rows):
    if not rows:
        raise HTTPException(404, "처리할 데이터를 찾을 수 없습니다.")
    return rows[0]
