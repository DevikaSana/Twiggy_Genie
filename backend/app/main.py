import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pymongo.errors import PyMongoError

from app.agent import router as chat_router
from app.api.auth import router as auth_router
from app.api.routes import router as commerce_router
from app.core.config import ROOT, settings
from app.core.security import authenticate
from app.db.mongodb import get_db
from app.services.catalog import CommerceError
from mcp_server.server import build_mcp

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("twiggy")


def create_app():
    mcp = build_mcp()
    mcp_app = mcp.streamable_http_app()  # serves /mcp

    @asynccontextmanager
    async def lifespan(_):
        async with mcp.session_manager.run():
            yield

    app = FastAPI(
        title="Twiggy Genie Commerce & MCP API",
        description="Order Food from Any AI Assistant, over MCP.",
        version="2.0.0",
        lifespan=lifespan,
    )

    @app.middleware("http")
    async def mcp_auth(request: Request, call_next):
        path = request.url.path
        if (path == "/mcp" or path.startswith("/mcp/")) and request.method != "OPTIONS":
            try:
                user = authenticate(get_db(), request.headers.get("authorization"))
            except PyMongoError as exc:
                log.error("Database error during MCP auth: %s", type(exc).__name__)
                return JSONResponse({"error": "Database unavailable"}, 503)
            if not user:
                return JSONResponse(
                    {"error": "Unauthorized"},
                    401,
                    {"WWW-Authenticate": "Bearer"},
                )
        return await call_next(request)

    # Register CORSMiddleware AFTER mcp_auth so it wraps outermost and adds
    # CORS headers even to 401/503 responses returned by mcp_auth.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(CommerceError)
    async def rejected(_, exc: CommerceError):
        return JSONResponse({"error": str(exc)}, 400)

    @app.exception_handler(PyMongoError)
    async def db_down(_, exc: PyMongoError):
        log.error("Database error: %s", type(exc).__name__)
        return JSONResponse({"error": "Database unavailable"}, 503)

    @app.get("/health")
    @app.get("/api/health")
    def health():
        db_ok = False
        try:
            get_db().command("ping")
            db_ok = True
        except Exception:
            db_ok = False
        return {
            "status": "ok" if db_ok else "degraded",
            "database": "connected" if db_ok else "unavailable",
            "gemini_configured": bool(settings.google_api_key),
            "mcp_endpoint": "/mcp",
        }

    app.include_router(commerce_router)
    app.include_router(auth_router)
    app.include_router(chat_router)

    dist = ROOT / "frontend" / "dist"
    if dist.exists():
        assets_dir = dist / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")
        spa_paths = (
            "/",
            "/login",
            "/register",
            "/restaurants",
            "/restaurants/{restaurant_id}",
            "/cart",
            "/checkout",
            "/orders",
            "/orders/{order_id}",
            "/genie",
            "/profile",
            "/groups",
        )
        for path in spa_paths:
            app.get(path, include_in_schema=False)(
                lambda: FileResponse(dist / "index.html")
            )

    app.mount("/", mcp_app)
    return app


app = create_app()
