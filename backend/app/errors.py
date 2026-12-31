"""画面に返すエラー。"""

from __future__ import annotations


class ApiError(Exception):
    """決まったコードだけを返すエラー。

    画面はコードを見て言葉を選ぶ。入力された値や内部の事情は返さない。

    Attributes:
        status: HTTP の状態コード。
        code: 画面が見分けるための短い名前。
        retry_after: 次に試せるまでの秒数。回数の制限で断ったときだけ入れる。
    """

    def __init__(self, status: int, code: str, *, retry_after: int | None = None) -> None:
        super().__init__(code)
        self.status = status
        self.code = code
        self.retry_after = retry_after
