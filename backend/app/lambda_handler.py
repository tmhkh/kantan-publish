"""Lambda の入口（kantan-publish-api）。"""

from __future__ import annotations

from mangum import Mangum

from app.config import Settings
from app.main import create_app
from app.services import build_services

handler = Mangum(create_app(build_services(Settings.from_env())), lifespan="off")
