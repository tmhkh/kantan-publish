"""子どもの PC の登録。"""

from __future__ import annotations

import pytest

from app.access import CHILD_COOKIE, PAIRING_COOKIE
from app.store import DEVICE_LIFETIME
from tests.conftest import OTHER_PARENT, PARENT, World
from tests.helpers import add_child, register

CONFIRM = "/api/parent/pairings/confirm"
CLAIM = "/api/pairings/claim"
DAY = 24 * 60 * 60


def test_登録すると子どもの画面に変わる(world: World) -> None:
    parent, pc = world.parent(), world.browser()
    child_id = add_child(parent, "くろねこ")
    assert pc.get("/api/child/me").status_code == 401

    issued = pc.post("/api/pairings")
    assert issued.status_code == 201
    code = issued.json()["code"]
    assert len(code) == 6 and code.isdigit()
    assert pc.post(CLAIM).json() == {"status": "waiting"}

    assert parent.post(CONFIRM, json={"code": code, "child_id": child_id}).status_code == 204
    assert pc.post(CLAIM).json() == {"status": "ready"}
    assert pc.get("/api/child/me").json() == {"nickname": "くろねこ", "icon": "cat"}
    assert PAIRING_COOKIE not in pc.cookies


def test_Cookieは画面のプログラムから読めずほかのサイトに送られない(world: World) -> None:
    parent, pc = world.parent(), world.browser()
    child_id = add_child(parent)
    first = pc.post("/api/pairings")
    parent.post(CONFIRM, json={"code": first.json()["code"], "child_id": child_id})
    second = pc.post(CLAIM)
    headers = first.headers.get_list("set-cookie") + second.headers.get_list("set-cookie")
    assert len(headers) == 3
    for header in headers:
        assert header.startswith("__Host-kp-")
        attributes = {part.strip().lower() for part in header.split(";")[1:]}
        assert {"httponly", "secure", "samesite=strict", "path=/"} <= attributes
        assert not any(attribute.startswith("domain") for attribute in attributes)


def test_コードを知っているだけでは登録できない(world: World) -> None:
    parent, pc, thief = world.parent(), world.browser(), world.browser()
    child_id = add_child(parent)
    code = pc.post("/api/pairings").json()["code"]
    parent.post(CONFIRM, json={"code": code, "child_id": child_id})

    assert thief.post(CLAIM).status_code == 410
    thief.post("/api/pairings")
    secret = thief.cookies[PAIRING_COOKIE].split(".")[1]
    forged = world.browser()
    forged.headers["Cookie"] = f"{PAIRING_COOKIE}={code}.{secret}"
    assert forged.post(CLAIM).status_code == 410
    assert pc.post(CLAIM).json() == {"status": "ready"}


def test_1つのコードから登録できるのは1台だけ(world: World) -> None:
    parent, pc = world.parent(), world.browser()
    child_id = add_child(parent)
    code = pc.post("/api/pairings").json()["code"]
    ticket = pc.cookies[PAIRING_COOKIE]
    parent.post(CONFIRM, json={"code": code, "child_id": child_id})
    assert pc.post(CLAIM).json() == {"status": "ready"}

    copy = world.browser()
    copy.headers["Cookie"] = f"{PAIRING_COOKIE}={ticket}"
    assert copy.post(CLAIM).status_code == 410
    assert len(parent.get("/api/parent/family").json()["devices"]) == 1


def test_確かめたコードをほかの親が付け替えることはできない(world: World) -> None:
    parent, other, pc = world.parent(), world.parent(OTHER_PARENT), world.browser()
    code = pc.post("/api/pairings").json()["code"]
    mine, theirs = add_child(parent, "くろねこ"), add_child(other, "しろねこ")
    assert parent.post(CONFIRM, json={"code": code, "child_id": mine}).status_code == 204
    assert other.post(CONFIRM, json={"code": code, "child_id": theirs}).status_code == 404
    pc.post(CLAIM)
    assert pc.get("/api/child/me").json()["nickname"] == "くろねこ"


@pytest.mark.parametrize("confirm_first", [True, False])
def test_コードは5分で使えなくなる(world: World, confirm_first: bool) -> None:
    parent, pc = world.parent(), world.browser()
    body = {"code": pc.post("/api/pairings").json()["code"], "child_id": add_child(parent)}
    ticket = pc.cookies[PAIRING_COOKIE]
    if confirm_first:
        assert parent.post(CONFIRM, json=body).status_code == 204
    world.clock.advance(300)
    if not confirm_first:
        assert world.parent().post(CONFIRM, json=body).json() == {"error": "code_not_found"}
    late = world.browser()
    late.headers["Cookie"] = f"{PAIRING_COOKIE}={ticket}"
    assert late.post(CLAIM).json() == {"error": "pairing_expired"}


def test_同じ番号が使われている間は別の番号にする(
    world: World, monkeypatch: pytest.MonkeyPatch
) -> None:
    numbers = iter([7, 7, 7, 8])
    monkeypatch.setattr("app.pairing.secrets.randbelow", lambda _: next(numbers))
    codes = [world.browser().post("/api/pairings").json()["code"] for _ in range(2)]
    assert codes == ["000007", "000008"]


def test_空いている番号がなければ止まる(world: World, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.pairing.secrets.randbelow", lambda _: 7)
    assert world.browser().post("/api/pairings").status_code == 201
    assert world.browser().post("/api/pairings").status_code == 503


def test_コードの発行は1分に5回まで(world: World) -> None:
    world.clock.now -= world.clock.now % 3600
    statuses = [world.browser().post("/api/pairings").status_code for _ in range(6)]
    assert statuses == [201] * 5 + [429]
    blocked = world.browser().post("/api/pairings")
    assert blocked.headers["Retry-After"] == "60"
    assert "set-cookie" not in blocked.headers
    world.clock.advance(60)
    assert world.browser().post("/api/pairings").status_code == 201


def test_コードの発行は1時間に30回まで(world: World) -> None:
    world.clock.now -= world.clock.now % 3600
    issued = 0
    for _ in range(8):
        issued += sum(world.browser().post("/api/pairings").status_code == 201 for _ in range(5))
        world.clock.advance(60)
    assert issued == 30
    world.clock.advance(3600)
    assert world.browser().post("/api/pairings").status_code == 201


def test_コードの照合は親1人につき1分に10回まで(world: World) -> None:
    world.clock.now -= world.clock.now % 60
    parent, other = world.parent(), world.parent(OTHER_PARENT)
    body = {"code": "000000", "child_id": add_child(parent)}
    statuses = [parent.post(CONFIRM, json=body).status_code for _ in range(11)]
    assert statuses == [404] * 10 + [429]
    assert other.post(CONFIRM, json=body).status_code == 404


def test_外したPCは次の操作から使えない(world: World) -> None:
    pc, parent = register(world), world.parent(auth_time=world.clock.now - 3000)
    assert pc.get("/api/child/me").status_code == 200
    [device] = parent.get("/api/parent/family").json()["devices"]
    assert parent.delete(f"/api/parent/devices/{device['id']}").status_code == 204
    assert pc.get("/api/child/me").status_code == 401
    assert parent.get("/api/parent/family").json()["devices"] == []
    assert parent.delete(f"/api/parent/devices/{device['id']}").status_code == 404


def test_使っていれば期限が延び_90日使わなければ切れる(world: World) -> None:
    pc = register(world)
    pc_token = pc.cookies[CHILD_COOKIE]

    def me() -> int:
        client = world.browser()
        client.headers["Cookie"] = f"{CHILD_COOKIE}={pc_token}"
        return int(client.get("/api/child/me").status_code)

    for _ in range(3):
        world.clock.advance(60 * DAY)
        assert me() == 200
    world.clock.advance(DEVICE_LIFETIME)
    assert me() == 401
    assert world.parent().get("/api/parent/family").json()["devices"] == []


def test_期限を延ばす間に外されたPCは書き戻されない(
    world: World, monkeypatch: pytest.MonkeyPatch
) -> None:
    pc = register(world)
    store = world.services.store
    [device] = store.list_devices(PARENT)
    world.clock.advance(2 * DAY)
    renew = store._renew

    def remove_then_renew(*args: object) -> bool:
        assert store.remove_device(PARENT, device.device_id)
        return renew(*args)  # type: ignore[arg-type]

    monkeypatch.setattr(store, "_renew", remove_then_renew)
    assert pc.get("/api/child/me").status_code == 401
    assert not [item for item in world.items() if "DEVICE" in item["SK"]]


def test_コードもCookieの値も元の形では保存しない(world: World) -> None:
    waiting = world.browser()
    code = waiting.post("/api/pairings").json()["code"]
    secret = waiting.cookies[PAIRING_COOKIE].split(".")[1]
    token = register(world).cookies[CHILD_COOKIE]
    saved = repr(world.items())
    assert "PAIRING#" in saved and "DEVICE#" in saved
    for value in (f"#{code}", secret, token):
        assert value not in saved
