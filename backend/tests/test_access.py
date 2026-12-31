"""だれが何を呼べるか。入口を足したら、必ずここの検査を通る。"""

from __future__ import annotations

import jwt
import pytest
from botocore.exceptions import ClientError
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import FastAPI
from fastapi.routing import iter_route_contexts
from fastapi.testclient import TestClient

from app.access import CHILD_COOKIE
from tests.conftest import ORIGIN, OTHER_PARENT, PARENT, STRANGER, World
from tests.helpers import add_child, register

OPEN_TO_ANYONE = {("POST", "/api/pairings"), ("POST", "/api/pairings/claim")}
CHILD_API = {("GET", "/api/child/me")}
SOME_ID = "0" * 32


def endpoints(app: FastAPI) -> set[tuple[str, str]]:
    """アプリが受け付ける、すべての入口。中を数えられない入口（mount など）があれば失敗する。"""
    found: set[tuple[str, str]] = set()
    for route in iter_route_contexts(app.routes):
        assert route.path and route.methods, f"想定していない入口です: {route!r}"
        found |= {(method, route.path) for method in route.methods}
    return found


def call(client: TestClient, method: str, path: str) -> int:
    url = path.replace("{device_id}", SOME_ID)
    return int(client.request(method, url, json={} if method == "POST" else None).status_code)


def test_入口はすべて数えられる(world: World) -> None:
    found = endpoints(world.app)
    assert found >= OPEN_TO_ANYONE | CHILD_API
    assert {path.split("/")[2] for _, path in found} == {"pairings", "child", "parent"}


def test_ログインも登録もしていない人が呼べるのは登録の2つだけ(world: World) -> None:
    for method, path in endpoints(world.app) - OPEN_TO_ANYONE:
        assert call(world.browser(), method, path) == 401, (method, path)


def test_子どもの権限で親のAPIを呼ぶと403(world: World) -> None:
    pc = register(world)
    parent_api = endpoints(world.app) - OPEN_TO_ANYONE - CHILD_API
    assert parent_api
    for method, path in parent_api:
        assert call(pc, method, path) == 403, (method, path)


def test_親のトークンだけでは子どものAPIを呼べない(world: World) -> None:
    for method, path in CHILD_API:
        assert call(world.parent(), method, path) == 401


def test_許可リストにない人は403(world: World) -> None:
    stranger = world.parent(STRANGER)
    for method, path in endpoints(world.app) - OPEN_TO_ANYONE - CHILD_API:
        assert call(stranger, method, path) == 403, (method, path)


def test_許可リストを読めないときは403(world: World, monkeypatch: pytest.MonkeyPatch) -> None:
    def fail(**_: object) -> None:
        raise ClientError({"Error": {"Code": "InternalServerError"}}, "GetParameter")

    monkeypatch.setattr(world.services.allowed_parents._ssm, "get_parameter", fail)
    assert world.parent().get("/api/parent/family").status_code == 403


def test_許可リストから外した人は1分後には使えない(world: World) -> None:
    parent = world.parent()
    assert parent.get("/api/parent/family").status_code == 200
    world.ssm.put_parameter(
        Name="/kantan-publish/allowed-sub", Value=OTHER_PARENT, Type="String", Overwrite=True
    )
    world.clock.advance(60)
    assert parent.get("/api/parent/family").status_code == 403


@pytest.mark.parametrize(
    "changes",
    [
        {"aud": "another-app"},
        {"iss": "https://cognito-idp.ap-northeast-1.amazonaws.com/another-pool"},
        {"token_use": "access"},
        {"exp": 1},
        {"auth_time": None},
        {"auth_time": "yesterday"},
        {"sub": ""},
        {"kid": "unknown-key"},
    ],
    ids=lambda changes: next(iter(changes)),
)
def test_正しくないトークンは401(world: World, changes: dict[str, object]) -> None:
    sub = str(changes.pop("sub", PARENT))
    assert world.parent(sub, **changes).get("/api/parent/family").status_code == 401


def test_ほかの鍵で署名したトークンは401(world: World) -> None:
    other = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    assert world.parent(PARENT, key=other).get("/api/parent/family").status_code == 401


@pytest.mark.parametrize("token", ["", "x", "a.b.c", "Bearer"])
def test_トークンの形をしていないものは401(world: World, token: str) -> None:
    client = world.browser()
    client.headers["Authorization"] = f"Bearer {token}"
    assert client.get("/api/parent/family").status_code == 401


def test_署名なしのトークンは401(world: World) -> None:
    claims = jwt.decode(world.make_token(), options={"verify_signature": False})
    client = world.browser()
    client.headers["Authorization"] = (
        f"Bearer {jwt.encode(claims, '', algorithm='none', headers={'kid': 'test-key'})}"
    )
    assert client.get("/api/parent/family").status_code == 401


def test_公開鍵を取れないときは通さない(world: World, monkeypatch: pytest.MonkeyPatch) -> None:
    def fail(_: object) -> None:
        raise jwt.PyJWKClientConnectionError("network")

    monkeypatch.setattr("jwt.PyJWKClient.fetch_data", fail)
    assert world.parent().get("/api/parent/family").status_code == 503


@pytest.mark.parametrize(
    ("age", "status"), [(0, 201), (300, 201), (301, 403), (-30, 201), (-31, 403)]
)
def test_設定の変更は5分以内の本人確認が要る(world: World, age: int, status: int) -> None:
    parent = world.parent(auth_time=world.clock.now - age)
    response = parent.post("/api/parent/children", json={"nickname": "くろねこ", "icon": "cat"})
    assert response.status_code == status
    if status == 403:
        assert response.json() == {"error": "reauth_required"}


@pytest.mark.parametrize(
    "origin", [None, "null", "https://another-app.example.com", ORIGIN + ".example.net"]
)
def test_ほかの画面からの書き込みは断る(world: World, origin: str | None) -> None:
    client = world.browser()
    del client.headers["Origin"]
    headers = {} if origin is None else {"Origin": origin}
    response = client.post("/api/pairings", headers=headers)
    assert (response.status_code, response.json()) == (403, {"error": "bad_origin"})
    assert world.items() == []


def test_ほかの家族のものは無いものとして扱う(world: World) -> None:
    pc = register(world)
    mine, other = world.parent(), world.parent(OTHER_PARENT)
    family = mine.get("/api/parent/family").json()
    device_id, child_id = family["devices"][0]["id"], family["children"][0]["id"]

    assert other.get("/api/parent/family").json() == {"children": [], "devices": []}
    assert other.delete(f"/api/parent/devices/{device_id}").status_code == 404
    code = world.browser().post("/api/pairings").json()["code"]
    stolen = other.post("/api/parent/pairings/confirm", json={"code": code, "child_id": child_id})
    assert stolen.status_code == 404
    assert pc.get("/api/child/me").status_code == 200


def test_子どものCookieの値を変えたら使えない(world: World) -> None:
    pc = register(world)
    token = pc.cookies[CHILD_COOKIE]
    for bad in ("", token[:-1], token + "A", token.swapcase(), "../" + token):
        client = world.browser()
        client.headers["Cookie"] = f"{CHILD_COOKIE}={bad}"
        assert client.get("/api/child/me").status_code == 401


def test_親の画面には本人確認の古いトークンでも入れる(world: World) -> None:
    add_child(world.parent())
    old = world.parent(auth_time=world.clock.now - 3000)
    assert len(old.get("/api/parent/family").json()["children"]) == 1
