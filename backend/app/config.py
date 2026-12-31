"""環境変数から読む設定。"""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    """サーバーの設定。環境に固有の値はすべて環境変数から受け取る。

    Attributes:
        app_origin: アプリ本体の Origin（例: https://kantan-publish.example.com）。
        table_name: DynamoDB のテーブル名。
        user_pool_id: 共通認証基盤の Cognito ユーザープール。
        client_id: kantan-publish の App Client。
        region: AWS のリージョン。
        allowed_sub_parameter: 親として使える人の一覧を置いた SSM パラメータの名前。
        hmac_key_parameter: HMAC の鍵を置いた SSM パラメータ（SecureString）の名前。
    """

    app_origin: str
    table_name: str
    user_pool_id: str
    client_id: str
    region: str
    allowed_sub_parameter: str
    hmac_key_parameter: str

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> Settings:
        """環境変数から作る。1 つでも欠けていれば起動しない。

        Raises:
            RuntimeError: 必要な環境変数がないとき。値は出さず、名前だけを示す。
        """
        source = os.environ if env is None else env
        names = {
            "app_origin": "APP_ORIGIN",
            "table_name": "TABLE_NAME",
            "user_pool_id": "COGNITO_USER_POOL_ID",
            "client_id": "COGNITO_CLIENT_ID",
            "region": "COGNITO_REGION",
            "allowed_sub_parameter": "ALLOWED_SUB_PARAMETER",
            "hmac_key_parameter": "HMAC_KEY_PARAMETER",
        }
        values = {field: source.get(name, "").strip() for field, name in names.items()}
        missing = [names[field] for field, value in values.items() if not value]
        if missing:
            raise RuntimeError(f"環境変数がありません: {', '.join(missing)}")
        return cls(**values)

    @property
    def issuer(self) -> str:
        """トークンの発行者。"""
        return f"https://cognito-idp.{self.region}.amazonaws.com/{self.user_pool_id}"
