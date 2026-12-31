"""子どもの PC の登録（design.md「子どもの使い始め」）。

コードを知っているだけでは登録できない。「はじめる」を押した PC にだけ入る合言葉（Cookie）と、
親が確かめたコードの両方がそろったときに、1 回だけ子ども用の Cookie を渡す。
"""

from __future__ import annotations

import re
import secrets
import uuid
from dataclasses import dataclass

from app.clock import Clock
from app.digest import Digester
from app.errors import ApiError
from app.limits import Limiter, Window
from app.store import DEVICE_LIFETIME, Device, Store

PAIRING_LIFETIME = 5 * 60
ISSUE_WINDOWS = (Window(seconds=60, limit=5), Window(seconds=60 * 60, limit=30))
CONFIRM_WINDOW = Window(seconds=60, limit=10)

_CODE_ATTEMPTS = 5
_TOKEN_BYTES = 32
_TICKET = re.compile(r"(?P<code>\d{6})\.(?P<secret>[\w-]{43})", re.ASCII)
_DEVICE_TOKEN = re.compile(r"[\w-]{43}", re.ASCII)


@dataclass(frozen=True)
class IssuedPairing:
    """発行したコード。

    Attributes:
        code: 画面に出す 6 桁の数字。
        ticket: 「はじめる」を押した PC の Cookie に入れる値。
    """

    code: str
    ticket: str


class PairingService:
    """コードの発行から、子ども用の Cookie を渡すまで。"""

    def __init__(self, store: Store, limiter: Limiter, digester: Digester, clock: Clock) -> None:
        self._store = store
        self._limiter = limiter
        self._digester = digester
        self._clock = clock

    def issue(self) -> IssuedPairing:
        """コードを発行する。だれでも呼べるので、全体の回数を制限する。

        Raises:
            ApiError: 上限に達しているとき（429）、空いているコードがないとき（503）。
        """
        self._limiter.hit("pairing-issue", *ISSUE_WINDOWS)
        secret = secrets.token_urlsafe(_TOKEN_BYTES)
        secret_digest = self._digester.digest("pairing-secret", secret)
        expires_at = self._clock() + PAIRING_LIFETIME
        for _ in range(_CODE_ATTEMPTS):
            code = f"{secrets.randbelow(10**6):06d}"
            code_digest = self._digester.digest("pairing-code", code)
            if self._store.put_pairing(code_digest, secret_digest, expires_at):
                return IssuedPairing(code=code, ticket=f"{code}.{secret}")
        raise ApiError(503, "unavailable")

    def confirm(self, family: str, code: str, child_id: str) -> None:
        """親が、画面に出ているコードと、だれの PC かを伝える。

        Raises:
            ApiError: 回数の上限（429）、この家族の子どもでない・コードがない（404）。
        """
        self._limiter.hit(f"pairing-confirm#{family}", CONFIRM_WINDOW)
        if self._store.get_child(family, child_id) is None:
            raise ApiError(404, "not_found")
        code_digest = self._digester.digest("pairing-code", code)
        if not self._store.confirm_pairing(code_digest, family, child_id):
            raise ApiError(404, "code_not_found")

    def claim(self, ticket: str) -> str | None:
        """親が確かめていれば、子ども用の Cookie の値を返す。まだなら None。

        Raises:
            ApiError: 期限切れ・使用済み・合言葉が違うとき（410）。はじめからやり直す。
        """
        match = _TICKET.fullmatch(ticket)
        if match is None:
            raise ApiError(410, "pairing_expired")
        code_digest = self._digester.digest("pairing-code", match["code"])
        pairing = self._store.get_pairing(code_digest)
        if pairing is None or not self._digester.matches(
            "pairing-secret", match["secret"], pairing.secret_digest
        ):
            raise ApiError(410, "pairing_expired")
        if pairing.status == "waiting" or pairing.family is None or pairing.child_id is None:
            return None

        token = secrets.token_urlsafe(_TOKEN_BYTES)
        now = self._clock()
        device = Device(
            family=pairing.family,
            device_id=uuid.uuid4().hex,
            child_id=pairing.child_id,
            created_at=now,
            expires_at=now + DEVICE_LIFETIME,
        )
        token_digest = self._digester.digest("device-token", token)
        if not self._store.exchange_pairing(
            code_digest, pairing.secret_digest, token_digest, device
        ):
            raise ApiError(410, "pairing_expired")
        return token

    def device_for(self, token: str) -> Device | None:
        """子ども用の Cookie の値から、登録した PC を引く。"""
        if _DEVICE_TOKEN.fullmatch(token) is None:
            return None
        return self._store.find_device(self._digester.digest("device-token", token))
