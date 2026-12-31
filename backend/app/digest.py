"""Cookie や登録用コードを、元に戻せない値に変える。"""

from __future__ import annotations

import hashlib
import hmac
from collections.abc import Callable
from typing import Literal

type Purpose = Literal["device-token", "pairing-code", "pairing-secret"]


class Digester:
    """HMAC-SHA256。用途を混ぜるので、同じ文字列でも用途が違えば別の値になる。"""

    def __init__(self, load_key: Callable[[], bytes]) -> None:
        self._load_key = load_key

    def digest(self, purpose: Purpose, value: str) -> str:
        """16 進の文字列で返す。"""
        message = f"{purpose}\0{value}".encode()
        return hmac.new(self._load_key(), message, hashlib.sha256).hexdigest()

    def matches(self, purpose: Purpose, value: str, expected: str) -> bool:
        """かかる時間から中身を推測されない方法で比べる。"""
        return hmac.compare_digest(self.digest(purpose, value), expected)
