"""共通認証基盤（Cognito）の ID トークンの検証。

検査の内容は .kiro/infra/lib/shared/cognito_jwt.py と同じ。あちらが使う python-jose は、
修正版のない脆弱性を持つ部品を引き込むため、PyJWT で書き直している。
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

import jwt
from jwt import PyJWKClient
from jwt.exceptions import InvalidTokenError, PyJWKClientConnectionError, PyJWKClientError

from app.config import Settings
from app.errors import ApiError

logger = logging.getLogger(__name__)

JWKS_CACHE_SECONDS = 3600
JWKS_TIMEOUT_SECONDS = 5
REQUIRED_CLAIMS = ["exp", "iat", "iss", "aud", "sub", "auth_time", "token_use"]


@dataclass(frozen=True)
class Identity:
    """検証が済んだトークンから取り出した、必要な項目だけ。

    Attributes:
        sub: 利用者の不透明な ID。
        auth_time: 最後に本人確認をした時刻（UNIX 秒）。トークンを更新しても変わらない。
    """

    sub: str
    auth_time: int


class TokenVerifier:
    """ID トークンの署名・期限・発行者・宛先を確かめる。"""

    def __init__(self, settings: Settings) -> None:
        self._issuer = settings.issuer
        self._client_id = settings.client_id
        self._keys = PyJWKClient(
            f"{settings.issuer}/.well-known/jwks.json",
            lifespan=JWKS_CACHE_SECONDS,
            timeout=JWKS_TIMEOUT_SECONDS,
        )

    def verify(self, token: str) -> Identity:
        """正しいトークンなら中身を返す。

        Raises:
            ApiError: 正しくないとき（401）、公開鍵を取れないとき（503）。
        """
        try:
            key = self._keys.get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                key,
                algorithms=["RS256"],
                audience=self._client_id,
                issuer=self._issuer,
                options={"require": REQUIRED_CLAIMS},
            )
        except PyJWKClientConnectionError:
            logger.error("認証基盤の公開鍵を取得できませんでした")
            raise ApiError(503, "unavailable") from None
        except (InvalidTokenError, PyJWKClientError):
            raise ApiError(401, "login_required") from None
        sub, auth_time = claims["sub"], claims["auth_time"]
        # トークンの種類。パスワードではない
        is_id_token = claims["token_use"] == "id"  # noqa: S105
        if not is_id_token or not sub or not isinstance(auth_time, int):
            raise ApiError(401, "login_required")
        return Identity(sub=sub, auth_time=auth_time)
