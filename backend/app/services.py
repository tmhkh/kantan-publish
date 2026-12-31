"""API が使う部品をまとめて作る。"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

import boto3

from app.clock import Clock, system_clock
from app.config import Settings
from app.digest import Digester
from app.limits import Limiter
from app.pairing import PairingService
from app.parameters import AllowedParents, SecretKey
from app.store import Store
from app.tokens import TokenVerifier

if TYPE_CHECKING:
    from mypy_boto3_dynamodb import DynamoDBServiceResource
    from mypy_boto3_ssm import SSMClient


@dataclass(frozen=True)
class Services:
    """API の入口に渡す部品。"""

    app_origin: str
    clock: Clock
    store: Store
    pairing: PairingService
    allowed_parents: AllowedParents
    tokens: TokenVerifier


def build_services(settings: Settings, clock: Clock = system_clock) -> Services:
    """設定から部品を作る。この時点では AWS を呼ばない。"""
    dynamodb: DynamoDBServiceResource = boto3.resource("dynamodb", region_name=settings.region)
    ssm: SSMClient = boto3.client("ssm", region_name=settings.region)
    table = dynamodb.Table(settings.table_name)
    store = Store(table, clock)
    digester = Digester(SecretKey(ssm, settings.hmac_key_parameter).load)
    return Services(
        app_origin=settings.app_origin,
        clock=clock,
        store=store,
        pairing=PairingService(store, Limiter(table, clock), digester, clock),
        allowed_parents=AllowedParents(ssm, settings.allowed_sub_parameter, clock),
        tokens=TokenVerifier(settings),
    )
