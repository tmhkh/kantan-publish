"""テストの共通の準備。AWS は moto で置き換え、外には出ない。"""

from __future__ import annotations

import base64
import json
import os
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
from typing import Any

import boto3
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import FastAPI
from fastapi.testclient import TestClient
from jwt.algorithms import RSAAlgorithm
from moto import mock_aws

from app.config import Settings
from app.main import create_app
from app.services import Services, build_services

ORIGIN = "https://kantan-publish.example.com"
PARENT = "11111111-1111-4111-8111-111111111111"
OTHER_PARENT = "22222222-2222-4222-8222-222222222222"
STRANGER = "33333333-3333-4333-8333-333333333333"

SETTINGS = Settings(
    app_origin=ORIGIN,
    table_name="kantan-publish",
    user_pool_id="ap-northeast-1_example",
    client_id="example-client",
    region="ap-northeast-1",
    allowed_sub_parameter="/kantan-publish/allowed-sub",
    hmac_key_parameter="/kantan-publish/hmac-key",
)

type MakeToken = Callable[..., str]


@dataclass
class FakeClock:
    """進められる時計。"""

    now: int = 1_800_000_000

    def __call__(self) -> int:
        return self.now

    def advance(self, seconds: int) -> None:
        self.now += seconds


@dataclass
class World:
    """1 つのテストで使うもの一式。"""

    app: FastAPI
    services: Services
    clock: FakeClock
    table: Any
    ssm: Any
    make_token: MakeToken
    clients: list[TestClient] = field(default_factory=list)

    def browser(self) -> TestClient:
        """別々の Cookie を持つブラウザを 1 つ開く。"""
        client = TestClient(self.app, base_url=ORIGIN, headers={"Origin": ORIGIN})
        self.clients.append(client)
        return client

    def parent(self, sub: str = PARENT, **claims: Any) -> TestClient:
        """ログイン済みの親のブラウザを開く。"""
        client = self.browser()
        client.headers["Authorization"] = f"Bearer {self.make_token(sub, **claims)}"
        return client

    def items(self) -> list[dict[str, Any]]:
        """テーブルの中身をすべて返す。"""
        return list(self.table.scan()["Items"])


@pytest.fixture(scope="session")
def signing_key() -> rsa.RSAPrivateKey:
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(autouse=True)
def fake_credentials(monkeypatch: pytest.MonkeyPatch) -> None:
    """手元の AWS の設定を、間違っても使わない。"""
    for name in list(os.environ):
        if name.startswith("AWS_"):
            monkeypatch.delenv(name)
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")
    monkeypatch.setenv("AWS_DEFAULT_REGION", "ap-northeast-1")
    monkeypatch.setenv("AWS_CONFIG_FILE", os.devnull)
    monkeypatch.setenv("AWS_SHARED_CREDENTIALS_FILE", os.devnull)


@pytest.fixture
def make_token(signing_key: rsa.RSAPrivateKey, clock: FakeClock) -> MakeToken:
    """共通認証基盤が出すのと同じ形の ID トークンを作る。"""

    def make(sub: str = PARENT, *, key: Any = None, kid: str = "test-key", **changes: Any) -> str:
        import time

        now = int(time.time())
        claims: dict[str, Any] = {
            "sub": sub,
            "aud": SETTINGS.client_id,
            "iss": SETTINGS.issuer,
            "token_use": "id",
            "auth_time": clock.now,
            "iat": now,
            "exp": now + 3600,
        }
        claims.update(changes)
        claims = {name: value for name, value in claims.items() if value is not None}
        return jwt.encode(claims, key or signing_key, algorithm="RS256", headers={"kid": kid})

    return make


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture
def world(
    clock: FakeClock,
    make_token: MakeToken,
    signing_key: rsa.RSAPrivateKey,
    monkeypatch: pytest.MonkeyPatch,
) -> Iterator[World]:
    jwk = json.loads(RSAAlgorithm.to_jwk(signing_key.public_key()))
    jwks = {"keys": [{**jwk, "kid": "test-key", "use": "sig", "alg": "RS256"}]}
    monkeypatch.setattr("jwt.PyJWKClient.fetch_data", lambda self: jwks)
    with mock_aws():
        table = boto3.resource("dynamodb", region_name="ap-northeast-1").create_table(
            TableName=SETTINGS.table_name,
            KeySchema=[
                {"AttributeName": "PK", "KeyType": "HASH"},
                {"AttributeName": "SK", "KeyType": "RANGE"},
            ],
            AttributeDefinitions=[
                {"AttributeName": "PK", "AttributeType": "S"},
                {"AttributeName": "SK", "AttributeType": "S"},
            ],
            BillingMode="PAY_PER_REQUEST",
        )
        ssm = boto3.client("ssm", region_name="ap-northeast-1")
        ssm.put_parameter(
            Name=SETTINGS.allowed_sub_parameter, Value=f"{PARENT}, {OTHER_PARENT}", Type="String"
        )
        ssm.put_parameter(
            Name=SETTINGS.hmac_key_parameter,
            Value=base64.b64encode(bytes(range(32))).decode(),
            Type="SecureString",
        )
        services = build_services(SETTINGS, clock)
        world = World(create_app(services), services, clock, table, ssm, make_token)
        yield world
        for client in world.clients:
            client.close()
