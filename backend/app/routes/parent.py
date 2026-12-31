"""親が呼ぶ API。"""

from __future__ import annotations

import unicodedata
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, BeforeValidator, ConfigDict, StringConstraints

from app.access import ParentDep, RecentParentDep, ServicesDep
from app.errors import ApiError
from app.store import Child

router = APIRouter(prefix="/api/parent")

type Icon = Literal["cat", "dog", "rabbit", "bear", "panda", "frog", "fish", "bird"]


def _fold(value: object) -> object:
    return unicodedata.normalize("NFKC", value).strip() if isinstance(value, str) else value


# 漢字は本名になりやすく、数字は年齢や組になりやすいので受け付けない（R1.5）
Nickname = Annotated[
    str,
    BeforeValidator(_fold),
    StringConstraints(pattern=r"^[ぁ-ゖァ-ヺーA-Za-z]{1,10}$"),
]
Id = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{32}$")]


class Body(BaseModel):
    """入力の共通の設定。知らない項目は受け付けない。"""

    model_config = ConfigDict(extra="forbid")


class NewChild(Body):
    """足す子ども。"""

    nickname: Nickname
    icon: Icon


class PairingConfirmation(Body):
    """子どもの PC に出ているコードと、だれの PC か。"""

    code: Annotated[str, BeforeValidator(_fold), StringConstraints(pattern=r"^[0-9]{6}$")]
    child_id: Id


class ChildView(BaseModel):
    """子ども。"""

    id: str
    nickname: str
    icon: str


class DeviceView(BaseModel):
    """登録した PC。"""

    id: str
    child_id: str
    created_at: int


class Family(BaseModel):
    """設定の画面に出すもの。"""

    children: list[ChildView]
    devices: list[DeviceView]


def _view(child: Child) -> ChildView:
    return ChildView(id=child.child_id, nickname=child.nickname, icon=child.icon)


@router.get("/family")
def get_family(parent: ParentDep, services: ServicesDep) -> Family:
    """子どもと、登録した PC の一覧。"""
    return Family(
        children=[_view(child) for child in services.store.list_children(parent.family)],
        devices=[
            DeviceView(id=d.device_id, child_id=d.child_id, created_at=d.created_at)
            for d in services.store.list_devices(parent.family)
        ],
    )


@router.post("/children", status_code=201)
def add_child(body: NewChild, parent: RecentParentDep, services: ServicesDep) -> ChildView:
    """子どもを足す。"""
    child = Child(child_id=uuid.uuid4().hex, nickname=body.nickname, icon=body.icon)
    services.store.put_child(parent.family, child)
    return _view(child)


@router.post("/pairings/confirm", status_code=204)
def confirm_pairing(
    body: PairingConfirmation, parent: RecentParentDep, services: ServicesDep
) -> None:
    """子どもの PC を登録する。"""
    services.pairing.confirm(parent.family, body.code, body.child_id)


@router.delete("/devices/{device_id}", status_code=204)
def remove_device(device_id: Id, parent: ParentDep, services: ServicesDep) -> None:
    """PC を外す。急ぐことがあるので、再ログインは求めない。"""
    if not services.store.remove_device(parent.family, device_id):
        raise ApiError(404, "not_found")
