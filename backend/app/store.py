"""DynamoDB の読み書き（design.md「保存するデータ」）。

家族のデータは、すべて検証済みの親の sub から作ったキー（FAMILY#<sub>）の下に置く。
ほかの家族のデータは、キーが違うので引けない。
期限切れの削除（TTL）は遅れることがあるので、期限は読むたびに確かめる。
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import TYPE_CHECKING, Any, Literal

from boto3.dynamodb.conditions import Key

from app.clock import Clock

if TYPE_CHECKING:
    from mypy_boto3_dynamodb.service_resource import Table

DEVICE_LIFETIME = 90 * 24 * 60 * 60
"""PC の登録の期限。使うたびに延びる。"""

RENEW_AFTER = 24 * 60 * 60
"""期限を延ばすのは 1 日に 1 回まで。毎回は書き込まない。"""


_RESERVED = {"#status": "status", "#family": "family"}
"""DynamoDB の予約語なので、式の中では別の名前で書く。"""


@dataclass(frozen=True)
class Child:
    """子ども。本名・年齢・学年・学校は持たない。"""

    child_id: str
    nickname: str
    icon: str


@dataclass(frozen=True)
class Device:
    """登録した PC。"""

    family: str
    device_id: str
    child_id: str
    created_at: int
    expires_at: int


@dataclass(frozen=True)
class Pairing:
    """登録の途中の PC。"""

    secret_digest: str
    status: Literal["waiting", "confirmed"]
    family: str | None
    child_id: str | None


def _family_key(family: str) -> str:
    return f"FAMILY#{family}"


def _pairing_key(code_digest: str) -> dict[str, str]:
    return {"PK": f"PAIRING#{code_digest}", "SK": "PAIRING"}


def _token_key(token_digest: str) -> dict[str, str]:
    return {"PK": f"DEVICE#{token_digest}", "SK": "DEVICE"}


def _device_key(family: str, device_id: str) -> dict[str, str]:
    return {"PK": _family_key(family), "SK": f"DEVICE#{device_id}"}


def _child_key(family: str, child_id: str) -> dict[str, str]:
    return {"PK": _family_key(family), "SK": f"CHILD#{child_id}"}


def _number(value: object) -> int:
    if not isinstance(value, Decimal):
        raise TypeError("数の項目が数ではありません")
    return int(value)


class Store:
    """テーブル kantan-publish。"""

    def __init__(self, table: Table, clock: Clock) -> None:
        self._table = table
        self._clock = clock
        self._client = table.meta.client

    # ---- 子ども ----

    def put_child(self, family: str, child: Child) -> None:
        """子どもを足す。"""
        self._table.put_item(
            Item={
                **_child_key(family, child.child_id),
                "nickname": child.nickname,
                "icon": child.icon,
                "created_at": self._clock(),
            }
        )

    def get_child(self, family: str, child_id: str) -> Child | None:
        """この家族の子どもを返す。ほかの家族の子どもなら None。"""
        item = self._get(_child_key(family, child_id))
        return None if item is None else self._to_child(item)

    def list_children(self, family: str) -> list[Child]:
        """この家族の子どもを、足した順に返す。"""
        items = self._query(family, "CHILD#")
        items.sort(key=lambda item: _number(item["created_at"]))
        return [self._to_child(item) for item in items]

    # ---- 登録の途中 ----

    def put_pairing(self, code_digest: str, secret_digest: str, expires_at: int) -> bool:
        """登録用コードを置く。同じコードが使われている間は False。"""
        try:
            self._table.put_item(
                Item={
                    **_pairing_key(code_digest),
                    "secret_digest": secret_digest,
                    "status": "waiting",
                    "expires_at": expires_at,
                },
                ConditionExpression="attribute_not_exists(PK) OR expires_at <= :now",
                ExpressionAttributeValues={":now": self._clock()},
            )
        except self._client.exceptions.ConditionalCheckFailedException:
            return False
        return True

    def get_pairing(self, code_digest: str) -> Pairing | None:
        """期限内の登録用コードを返す。"""
        item = self._get(_pairing_key(code_digest))
        if item is None:
            return None
        return Pairing(
            secret_digest=item["secret_digest"],
            status=item["status"],
            family=item.get("family"),
            child_id=item.get("child_id"),
        )

    def confirm_pairing(self, code_digest: str, family: str, child_id: str) -> bool:
        """親が確かめた印を付ける。コードがないか、もう使われていれば False。"""
        try:
            self._table.update_item(
                Key=_pairing_key(code_digest),
                UpdateExpression="SET #status = :confirmed, #family = :family, child_id = :child",
                ConditionExpression="#status = :waiting AND expires_at > :now",
                ExpressionAttributeNames=_RESERVED,
                ExpressionAttributeValues={
                    ":confirmed": "confirmed",
                    ":waiting": "waiting",
                    ":family": family,
                    ":child": child_id,
                    ":now": self._clock(),
                },
            )
        except self._client.exceptions.ConditionalCheckFailedException:
            return False
        return True

    # ---- 登録した PC ----

    def exchange_pairing(
        self, code_digest: str, secret_digest: str, token_digest: str, device: Device
    ) -> bool:
        """登録用コードを消し、同時に PC を登録する。

        まとめて行うので、同じコードから 2 台は登録できない。先に使われていれば False。
        """
        shared: dict[str, Any] = {"child_id": device.child_id, "expires_at": device.expires_at}
        try:
            self._client.transact_write_items(
                TransactItems=[
                    {
                        "Delete": {
                            "TableName": self._table.name,
                            "Key": _pairing_key(code_digest),
                            "ConditionExpression": (
                                "#status = :confirmed AND secret_digest = :secret "
                                "AND #family = :family AND expires_at > :now"
                            ),
                            "ExpressionAttributeNames": _RESERVED,
                            "ExpressionAttributeValues": {
                                ":confirmed": "confirmed",
                                ":secret": secret_digest,
                                ":family": device.family,
                                ":now": self._clock(),
                            },
                        }
                    },
                    {
                        "Put": {
                            "TableName": self._table.name,
                            "Item": {
                                **_device_key(device.family, device.device_id),
                                **shared,
                                "token_digest": token_digest,
                                "created_at": device.created_at,
                            },
                        }
                    },
                    {
                        "Put": {
                            "TableName": self._table.name,
                            "Item": {
                                **_token_key(token_digest),
                                **shared,
                                "family": device.family,
                                "device_id": device.device_id,
                                "created_at": device.created_at,
                            },
                        }
                    },
                ]
            )
        except self._client.exceptions.TransactionCanceledException as exc:
            if self._condition_failed(exc):
                return False
            raise
        return True

    def find_device(self, token_digest: str) -> Device | None:
        """Cookie から PC を引く。使っている間は期限を延ばす。

        外した直後から使えなくなるよう、毎回、最新の値を読む。
        """
        item = self._get(_token_key(token_digest))
        if item is None:
            return None
        device = Device(
            family=item["family"],
            device_id=item["device_id"],
            child_id=item["child_id"],
            created_at=_number(item["created_at"]),
            expires_at=_number(item["expires_at"]),
        )
        renewed = self._clock() + DEVICE_LIFETIME
        if renewed - device.expires_at < RENEW_AFTER:
            return device
        return device if self._renew(token_digest, device, renewed) else None

    def list_devices(self, family: str) -> list[Device]:
        """この家族の PC を、登録した順に返す。"""
        now = self._clock()
        devices = [
            Device(
                family=family,
                device_id=item["SK"].removeprefix("DEVICE#"),
                child_id=item["child_id"],
                created_at=_number(item["created_at"]),
                expires_at=_number(item["expires_at"]),
            )
            for item in self._query(family, "DEVICE#")
            if _number(item["expires_at"]) > now
        ]
        return sorted(devices, key=lambda device: device.created_at)

    def remove_device(self, family: str, device_id: str) -> bool:
        """PC を外す。この家族の PC でなければ False。"""
        item = self._get(_device_key(family, device_id))
        if item is None:
            return False
        self._client.transact_write_items(
            TransactItems=[
                {"Delete": {"TableName": self._table.name, "Key": key}}
                for key in (_device_key(family, device_id), _token_key(item["token_digest"]))
            ]
        )
        return True

    # ---- 共通 ----

    def _renew(self, token_digest: str, device: Device, expires_at: int) -> bool:
        """期限を延ばす。その間に外されていたら False。外した PC を書き戻さない。"""
        keys = (_token_key(token_digest), _device_key(device.family, device.device_id))
        try:
            self._client.transact_write_items(
                TransactItems=[
                    {
                        "Update": {
                            "TableName": self._table.name,
                            "Key": key,
                            "UpdateExpression": "SET expires_at = :expires_at",
                            "ConditionExpression": "attribute_exists(PK)",
                            "ExpressionAttributeValues": {":expires_at": expires_at},
                        }
                    }
                    for key in keys
                ]
            )
        except self._client.exceptions.TransactionCanceledException as exc:
            if self._condition_failed(exc):
                return False
            # 同時に来た別のリクエストが延ばしている。登録は残っているので続けてよい
            return True
        return True

    @staticmethod
    def _condition_failed(exc: Any) -> bool:
        reasons = exc.response.get("CancellationReasons", [])
        return any(reason.get("Code") == "ConditionalCheckFailed" for reason in reasons)

    def _get(self, key: dict[str, str]) -> dict[str, Any] | None:
        item = self._table.get_item(Key=key, ConsistentRead=True).get("Item")
        if item is None:
            return None
        if "expires_at" in item and _number(item["expires_at"]) <= self._clock():
            return None
        return dict(item)

    def _query(self, family: str, prefix: str) -> list[dict[str, Any]]:
        condition = Key("PK").eq(_family_key(family)) & Key("SK").begins_with(prefix)
        response = self._table.query(KeyConditionExpression=condition, ConsistentRead=True)
        items = response["Items"]
        while "LastEvaluatedKey" in response:
            response = self._table.query(
                KeyConditionExpression=condition,
                ConsistentRead=True,
                ExclusiveStartKey=response["LastEvaluatedKey"],
            )
            items += response["Items"]
        return [dict(item) for item in items]

    @staticmethod
    def _to_child(item: dict[str, Any]) -> Child:
        return Child(
            child_id=item["SK"].removeprefix("CHILD#"),
            nickname=item["nickname"],
            icon=item["icon"],
        )
