"""よく使う操作。"""

from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import PARENT, World


def add_child(parent: TestClient, nickname: str = "くろねこ") -> str:
    """子どもを足して ID を返す。"""
    response = parent.post("/api/parent/children", json={"nickname": nickname, "icon": "cat"})
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


def register(world: World, sub: str = PARENT, nickname: str = "くろねこ") -> TestClient:
    """PC の登録を最後まで進め、その PC のブラウザを返す。"""
    parent, pc = world.parent(sub), world.browser()
    child_id = add_child(parent, nickname)
    code = pc.post("/api/pairings").json()["code"]
    confirmed = parent.post(
        "/api/parent/pairings/confirm", json={"code": code, "child_id": child_id}
    )
    assert confirmed.status_code == 204, confirmed.text
    assert pc.post("/api/pairings/claim").json() == {"status": "ready"}
    return pc
