from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp

from backend.app.api.routes import router
from backend.app.db.database import initialize_database
from backend.app.mcp_server.server import mcp
from backend.app.services.commerce import CommerceError


@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize_database()
    async with mcp.session_manager.run():
        yield


app = FastAPI(
    title="Twiggy Commerce API",
    version="1.0.0",
    description="Twiggy delivery commerce API, Genie agent, and authenticated MCP endpoint.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type", "Mcp-Session-Id", "Mcp-Protocol-Version", "Mcp-Method"],
    expose_headers=["Mcp-Session-Id", "Mcp-Protocol-Version"],
)


@app.exception_handler(CommerceError)
async def handle_commerce_error(request: Request, error: CommerceError) -> JSONResponse:
    return JSONResponse(status_code=error.status_code, content={"detail": error.detail})


app.include_router(router)
app.mount("/mcp", mcp.streamable_http_app())


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
