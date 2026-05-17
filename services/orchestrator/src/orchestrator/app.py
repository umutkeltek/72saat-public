"""FastAPI entry. Phase 1 routes expose health, policy gate, and tool calls.
Model endpoints exist but always return deterministic fallback when MODEL_PROVIDER=none."""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import __version__
from .config import settings
from .routes import (
    agent as agent_routes,
    health,
    model as model_routes,
    policy as policy_routes,
    tools as tool_routes,
)


def create_app() -> FastAPI:
    app = FastAPI(
        title="72Saat Orchestrator",
        version=__version__,
        description="Deterministic safety gate + tool router. Model is optional.",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health.router)
    app.include_router(policy_routes.router)
    app.include_router(tool_routes.router)
    app.include_router(model_routes.router)
    app.include_router(agent_routes.router)
    return app


app = create_app()
