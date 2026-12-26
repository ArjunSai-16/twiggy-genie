import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.app.api.routes import router
from backend.app.core.config import ALLOWED_ORIGINS, ORDER_SIMULATOR_INTERVAL_SECONDS
from backend.app.db.database import initialize_database
from backend.app.mcp_server.server import mcp
from backend.app.services import commerce
from backend.app.services.commerce import CommerceError


async def _order_simulator() -> None:
    while True:
        await asyncio.to_thread(commerce.advance_order_lifecycle)
        await asyncio.sleep(ORDER_SIMULATOR_INTERVAL_SECONDS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize_database()
    simulator = asyncio.create_task(_order_simulator())
    try:
        async with mcp.session_manager.run():
            yield
    finally:
        simulator.cancel()
        try:
            await simulator
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="Twiggy Commerce API",
    version="1.0.0",
    description="Twiggy delivery commerce API, Genie agent, and authenticated MCP endpoint.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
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
