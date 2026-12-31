"""だれが何をできるか（design.md「子どもの使い始め」「使える人の制限」）。

API の入口は、次の 3 つのどれかを必ず通す。
- require_child: 登録した子どもの PC
- require_parent: 許可リストに入っている親
- require_recent_parent: 上に加えて、5 分以内に本人確認をした親（承認・公開・設定変更）

どれも通さないのは、PC の登録の 2 つ（routes/pairings.py）だけ。
このことは tests/test_access.py が固定している。
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Request

from app.errors import ApiError
from app.services import Services
from app.store import Device

CHILD_COOKIE = "__Host-kp-child"
PAIRING_COOKIE = "__Host-kp-pairing"
RECENT_LOGIN_SECONDS = 5 * 60
CLOCK_SKEW_SECONDS = 30


@dataclass(frozen=True)
class Parent:
    """許可された親。

    Attributes:
        family: 家族の ID。検証済みトークンの sub だけから作る。
        auth_time: 最後に本人確認をした時刻。
    """

    family: str
    auth_time: int


def get_services(request: Request) -> Services:
    """アプリに持たせた部品を返す。"""
    services = request.app.state.services
    if not isinstance(services, Services):
        raise TypeError("services が設定されていません")
    return services


ServicesDep = Annotated[Services, Depends(get_services)]


def require_child(request: Request, services: ServicesDep) -> Device:
    """登録した PC からの呼び出しだけを通す。"""
    token = request.cookies.get(CHILD_COOKIE)
    device = services.pairing.device_for(token) if token else None
    if device is None:
        raise ApiError(401, "not_registered")
    return device


def require_parent(request: Request, services: ServicesDep) -> Parent:
    """許可された親だけを通す。子どもの Cookie では通れない（P1）。"""
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        if CHILD_COOKIE in request.cookies:
            raise ApiError(403, "forbidden")
        raise ApiError(401, "login_required")
    identity = services.tokens.verify(token)
    if not services.allowed_parents.includes(identity.sub):
        raise ApiError(403, "forbidden")
    return Parent(family=identity.sub, auth_time=identity.auth_time)


ParentDep = Annotated[Parent, Depends(require_parent)]


def require_recent_parent(parent: ParentDep, services: ServicesDep) -> Parent:
    """5 分以内に本人確認をした親だけを通す（R5.5）。"""
    age = services.clock() - parent.auth_time
    if not -CLOCK_SKEW_SECONDS <= age <= RECENT_LOGIN_SECONDS:
        raise ApiError(403, "reauth_required")
    return parent


ChildDep = Annotated[Device, Depends(require_child)]
RecentParentDep = Annotated[Parent, Depends(require_recent_parent)]
