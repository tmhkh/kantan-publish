"""子どもの PC の登録。ログインも登録もしていない PC が呼べるのは、この 2 つだけ（R9.5）。"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel

from app.access import CHILD_COOKIE, PAIRING_COOKIE, ServicesDep
from app.errors import ApiError
from app.pairing import PAIRING_LIFETIME
from app.store import DEVICE_LIFETIME

router = APIRouter(prefix="/api/pairings")


class IssuedCode(BaseModel):
    """画面に出すコード。"""

    code: str
    expires_in: int


class ClaimResult(BaseModel):
    """登録が済んだかどうか。"""

    status: Literal["waiting", "ready"]


def _set_cookie(response: Response, name: str, value: str, max_age: int) -> None:
    response.set_cookie(
        name, value, max_age=max_age, path="/", secure=True, httponly=True, samesite="strict"
    )


@router.post("", status_code=201)
def issue_code(response: Response, services: ServicesDep) -> IssuedCode:
    """「はじめる」を押したときに、登録用のコードを出す。"""
    issued = services.pairing.issue()
    _set_cookie(response, PAIRING_COOKIE, issued.ticket, PAIRING_LIFETIME)
    return IssuedCode(code=issued.code, expires_in=PAIRING_LIFETIME)


@router.post("/claim")
def claim(request: Request, response: Response, services: ServicesDep) -> ClaimResult:
    """親が確かめたかを尋ねる。済んでいれば、子ども用の Cookie を入れる。"""
    ticket = request.cookies.get(PAIRING_COOKIE)
    if not ticket:
        raise ApiError(410, "pairing_expired")
    token = services.pairing.claim(ticket)
    if token is None:
        return ClaimResult(status="waiting")
    _set_cookie(response, CHILD_COOKIE, token, DEVICE_LIFETIME)
    _set_cookie(response, PAIRING_COOKIE, "", 0)
    return ClaimResult(status="ready")
