"""アプリの組み立てと、すべての呼び出しに共通の守り。"""

from __future__ import annotations

import logging
import time
import traceback
from collections.abc import Awaitable, Callable
from pathlib import Path

from botocore.exceptions import ClientError
from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.errors import ApiError
from app.routes import child, pairings, parent
from app.services import Services

logger = logging.getLogger(__name__)
logging.getLogger("app").setLevel(logging.INFO)

APP_DIR = str(Path(__file__).parent)
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
RESPONSE_HEADERS = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}


def _describe(exc: Exception) -> str:
    """例外の種類と場所だけを書く。文面には入力や保存した値が混ざることがある。"""
    kind = type(exc).__name__
    if isinstance(exc, ClientError):
        kind += f"({exc.response.get('Error', {}).get('Code', '?')})"
    frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename.startswith(APP_DIR)]
    where = " < ".join(f"{f.name}:{f.lineno}" for f in reversed(frames[-5:]))
    return f"{kind} at {where}"


def _error(status: int, code: str) -> JSONResponse:
    return JSONResponse({"error": code}, status_code=status)


async def _on_api_error(_: Request, exc: Exception) -> Response:
    if not isinstance(exc, ApiError):
        raise exc
    response = _error(exc.status, exc.code)
    if exc.retry_after is not None:
        response.headers["Retry-After"] = str(exc.retry_after)
    return response


async def _on_invalid_input(_: Request, exc: Exception) -> Response:
    # 既定の応答は入力値をそのまま返すので、決まったコードだけにする
    return _error(422, "invalid_input")


async def _on_http_error(_: Request, exc: Exception) -> Response:
    status = exc.status_code if isinstance(exc, HTTPException) else 500
    return _error(status, "not_found" if status in (404, 405) else "bad_request")


def create_app(services: Services) -> FastAPI:
    """アプリを作る。API の説明書（OpenAPI）は公開しない。"""
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.state.services = services
    app.add_exception_handler(ApiError, _on_api_error)
    app.add_exception_handler(RequestValidationError, _on_invalid_input)
    app.add_exception_handler(HTTPException, _on_http_error)
    for module in (pairings, child, parent):
        app.include_router(module.router)

    @app.middleware("http")
    async def guard(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        started = time.perf_counter()
        response: Response
        # SameSite=Strict の Cookie は、同じドメインの下のほかのアプリからの呼び出しにも付く。
        # 書き込みは、アプリ本体の画面から来たものだけを受け付ける
        if (
            request.method not in SAFE_METHODS
            and request.headers.get("origin") != services.app_origin
        ):
            response = _error(403, "bad_origin")
        else:
            try:
                response = await call_next(request)
            except Exception as exc:  # 最後の受け皿。種類と場所を記録し、500 を返す
                logger.error("想定外のエラー: %s", _describe(exc))
                response = _error(500, "server_error")
        response.headers.update(RESPONSE_HEADERS)
        route = getattr(request.scope.get("route"), "path", "(none)")
        elapsed = round((time.perf_counter() - started) * 1000)
        # 実際の URL には ID が入るので、入口の名前だけを書く
        logger.info("%s %s %s %dms", request.method, route, response.status_code, elapsed)
        return response

    return app
