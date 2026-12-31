"""今の時刻。テストで差し替えられるように 1 か所にまとめる。"""

from __future__ import annotations

import time
from collections.abc import Callable

type Clock = Callable[[], int]


def system_clock() -> int:
    """今の時刻を UNIX 秒で返す。"""
    return int(time.time())
