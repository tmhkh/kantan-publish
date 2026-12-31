"""入力の検査、応答、ログ、Lambda の入口。"""

from __future__ import annotations

import base64
import importlib
import json
import logging
import sys
from typing import Any

import pytest

from app.config import Settings
from app.digest import Digester
from app.errors import ApiError
from app.parameters import SecretKey
from tests.conftest import ORIGIN, World
from tests.helpers import add_child, register

ENV = {
    "APP_ORIGIN": ORIGIN,
    "TABLE_NAME": "kantan-publish",
    "COGNITO_USER_POOL_ID": "ap-northeast-1_example",
    "COGNITO_CLIENT_ID": "example-client",
    "COGNITO_REGION": "ap-northeast-1",
    "ALLOWED_SUB_PARAMETER": "/kantan-publish/allowed-sub",
    "HMAC_KEY_PARAMETER": "/kantan-publish/hmac-key",
}


@pytest.mark.parametrize("nickname", ["くろねこ", "クロネコ", "ﾈｺ", "Kuro", " らーめん "])
def test_使えるニックネーム(world: World, nickname: str) -> None:
    response = world.parent().post(
        "/api/parent/children", json={"nickname": nickname, "icon": "cat"}
    )
    assert response.status_code == 201


@pytest.mark.parametrize(
    "nickname", ["", " ", "あ" * 11, "架空太郎", "ねこ9", "ねこ 3ねん", "<b>", "ね\nこ", None, 5]
)
def test_使えないニックネーム(world: World, nickname: object) -> None:
    response = world.parent().post(
        "/api/parent/children", json={"nickname": nickname, "icon": "cat"}
    )
    assert (response.status_code, response.json()) == (422, {"error": "invalid_input"})
    assert world.items() == []


def test_知らない項目は受け付けない(world: World) -> None:
    body = {"nickname": "くろねこ", "icon": "cat", "school": "架空の学校"}
    assert world.parent().post("/api/parent/children", json=body).status_code == 422


def test_子どもは足した順に並ぶ(world: World) -> None:
    parent = world.parent()
    for name in ("さくら", "あおば", "かえで"):
        add_child(parent, name)
        world.clock.advance(1)
    children = parent.get("/api/parent/family").json()["children"]
    assert [child["nickname"] for child in children] == ["さくら", "あおば", "かえで"]


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json", "/api/unknown", "/"])
def test_入口でない場所は404(world: World, path: str) -> None:
    response = world.browser().get(path)
    assert (response.status_code, response.json()) == (404, {"error": "not_found"})


def test_どの応答にも安全設定のヘッダーが付く(world: World) -> None:
    client = world.browser()
    responses = [
        client.post("/api/pairings"),
        client.get("/api/child/me"),
        client.get("/api/unknown"),
        client.post("/api/pairings", headers={"Origin": "https://example.net"}),
    ]
    assert [r.status_code for r in responses] == [201, 401, 404, 403]
    for response in responses:
        assert response.headers["Cache-Control"] == "no-store"
        assert response.headers["X-Content-Type-Options"] == "nosniff"
        assert not [name for name in response.headers if name.startswith("access-control")]


def test_ログに中身を出さない(world: World, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.DEBUG, logger="app")
    pc = register(world, nickname="くろねこ")
    device_id = world.parent().get("/api/parent/family").json()["devices"][0]["id"]
    world.parent().delete(f"/api/parent/devices/{device_id}")
    pc.get("/api/child/me")
    pc.get("/api/himitsu")
    log = caplog.text
    assert "DELETE /api/parent/devices/{device_id} 204" in log
    assert "GET (none) 404" in log
    for value in ("くろねこ", device_id, "himitsu", *pc.cookies.values()):
        assert value not in log


def test_想定外のエラーは種類と場所だけを書く(
    world: World, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    pc = register(world)

    def fail(*_: object) -> None:
        raise KeyError("ひみつの値")

    monkeypatch.setattr(world.services.store, "get_child", fail)
    response = pc.get("/api/child/me")
    assert (response.status_code, response.json()) == (500, {"error": "server_error"})
    assert "KeyError at " in caplog.text and "me:" in caplog.text
    assert "ひみつの値" not in caplog.text


def test_AWSのエラーは番号だけを書く(world: World, caplog: pytest.LogCaptureFixture) -> None:
    world.table.delete()
    assert world.browser().post("/api/pairings").status_code == 500
    assert "(ResourceNotFoundException) at " in caplog.text


def test_足りない設定があれば起動しない() -> None:
    assert Settings.from_env(ENV).app_origin == ORIGIN
    with pytest.raises(RuntimeError, match="TABLE_NAME, COGNITO_CLIENT_ID"):
        Settings.from_env(ENV | {"TABLE_NAME": " ", "COGNITO_CLIENT_ID": ""})


@pytest.mark.parametrize(
    "value", ["not base64!", base64.b64encode(b"short").decode(), None], ids=["形", "長さ", "なし"]
)
def test_鍵が正しくなければ登録を始めない(world: World, value: str | None) -> None:
    name = "/kantan-publish/hmac-key"
    world.ssm.delete_parameter(Name=name)
    if value is not None:
        world.ssm.put_parameter(Name=name, Value=value, Type="SecureString")
    assert world.browser().post("/api/pairings").status_code == 503
    with pytest.raises(ApiError):
        SecretKey(world.ssm, name).load()


def test_同じ文字列でも用途が違えば別の値になる() -> None:
    digester = Digester(lambda: b"k" * 32)
    assert digester.digest("pairing-code", "1") != digester.digest("pairing-secret", "1")
    assert digester.matches("pairing-code", "1", digester.digest("pairing-code", "1"))


def test_Lambdaの入口がCookieを受け渡しする(world: World, monkeypatch: pytest.MonkeyPatch) -> None:
    for name, value in ENV.items():
        monkeypatch.setenv(name, value)
    sys.modules.pop("app.lambda_handler", None)
    handler = importlib.import_module("app.lambda_handler").handler

    def invoke(path: str, cookies: list[str]) -> dict[str, Any]:
        event = {
            "version": "2.0",
            "routeKey": "$default",
            "rawPath": path,
            "rawQueryString": "",
            "cookies": cookies,
            "headers": {"host": "example.com", "origin": ORIGIN},
            "requestContext": {
                "http": {"method": "POST", "path": path, "sourceIp": "192.0.2.1"},
                "stage": "$default",
            },
            "isBase64Encoded": False,
        }
        result: dict[str, Any] = handler(event, None)
        return result

    issued = invoke("/api/pairings", [])
    assert issued["statusCode"] == 201
    [cookie] = issued["cookies"]
    claimed = invoke("/api/pairings/claim", [cookie.split(";")[0]])
    assert json.loads(claimed["body"]) == {"status": "waiting"}
