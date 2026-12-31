"""子どもの PC から呼ぶ API。公開・公開範囲・投稿先・設定に触れるものを、ここに足さない（P1）。"""

from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

from app.access import ChildDep, ServicesDep
from app.errors import ApiError

router = APIRouter(prefix="/api/child")


class Me(BaseModel):
    """この PC を使う子ども。"""

    nickname: str
    icon: str


@router.get("/me")
def me(device: ChildDep, services: ServicesDep) -> Me:
    """だれの PC かを返す。登録していない PC は 401 になり、「はじめる」を出す。"""
    child = services.store.get_child(device.family, device.child_id)
    if child is None:
        raise ApiError(401, "not_registered")
    return Me(nickname=child.nickname, icon=child.icon)
