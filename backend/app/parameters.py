"""SSM Parameter Store から読む、秘密の鍵と許可リスト。"""

from __future__ import annotations

import base64
import binascii
import logging
from typing import TYPE_CHECKING

from botocore.exceptions import BotoCoreError, ClientError

from app.clock import Clock
from app.errors import ApiError

if TYPE_CHECKING:
    from mypy_boto3_ssm import SSMClient

logger = logging.getLogger(__name__)

ALLOWED_PARENTS_TTL = 60
MIN_KEY_BYTES = 32


class AllowedParents:
    """親として使える人の一覧（R8.6）。

    共通認証基盤は全アプリで 1 つなので、ログインできただけでは親とみなさない。
    読めなかったときは、だれも通さない。
    """

    def __init__(self, ssm: SSMClient, name: str, clock: Clock) -> None:
        self._ssm = ssm
        self._name = name
        self._clock = clock
        self._subs: frozenset[str] = frozenset()
        self._valid_until = 0

    def includes(self, sub: str) -> bool:
        """一覧に入っていれば True。"""
        return sub in self._load()

    def _load(self) -> frozenset[str]:
        now = self._clock()
        if now < self._valid_until:
            return self._subs
        try:
            value = self._ssm.get_parameter(Name=self._name)["Parameter"]["Value"]
        except (ClientError, BotoCoreError) as exc:
            logger.error("許可リストを読めませんでした: %s", type(exc).__name__)
            return frozenset()
        self._subs = frozenset(part.strip() for part in value.split(",") if part.strip())
        self._valid_until = now + ALLOWED_PARENTS_TTL
        return self._subs


class SecretKey:
    """HMAC の鍵。最初に使うときに 1 回だけ読む。"""

    def __init__(self, ssm: SSMClient, name: str) -> None:
        self._ssm = ssm
        self._name = name
        self._key: bytes | None = None

    def load(self) -> bytes:
        """鍵を返す。

        Raises:
            ApiError: 読めないか、短すぎるとき（503）。鍵なしで続けない。
        """
        if self._key is not None:
            return self._key
        try:
            response = self._ssm.get_parameter(Name=self._name, WithDecryption=True)
            key = base64.b64decode(response["Parameter"]["Value"], validate=True)
        except (ClientError, BotoCoreError, binascii.Error, ValueError) as exc:
            logger.error("HMAC の鍵を読めませんでした: %s", type(exc).__name__)
            raise ApiError(503, "unavailable") from None
        if len(key) < MIN_KEY_BYTES:
            logger.error("HMAC の鍵が短すぎます")
            raise ApiError(503, "unavailable")
        self._key = key
        return key
