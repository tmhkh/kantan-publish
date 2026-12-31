"""回数の制限（design.md「費用の歯止め」）。"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from app.clock import Clock
from app.errors import ApiError

if TYPE_CHECKING:
    from mypy_boto3_dynamodb.service_resource import Table


@dataclass(frozen=True)
class Window:
    """「何秒のあいだに何回まで」。"""

    seconds: int
    limit: int


class Limiter:
    """DynamoDB で数える。

    条件つきの更新で足すので、同時に来ても上限を超えない。
    数えられなかったときは例外のまま止まり、先へ進まない。
    """

    def __init__(self, table: Table, clock: Clock) -> None:
        self._table = table
        self._clock = clock

    def hit(self, name: str, *windows: Window) -> None:
        """1 回と数える。

        Raises:
            ApiError: どれかの上限に達しているとき（429）。
        """
        now = self._clock()
        for window in windows:
            start = now - now % window.seconds
            end = start + window.seconds
            try:
                self._table.update_item(
                    Key={"PK": f"LIMIT#{name}", "SK": f"{window.seconds}#{start}"},
                    UpdateExpression="ADD #count :one SET expires_at = :end",
                    ConditionExpression="attribute_not_exists(#count) OR #count < :limit",
                    ExpressionAttributeNames={"#count": "count"},
                    ExpressionAttributeValues={":one": 1, ":end": end, ":limit": window.limit},
                )
            except self._table.meta.client.exceptions.ConditionalCheckFailedException:
                raise ApiError(429, "too_many", retry_after=end - now) from None
