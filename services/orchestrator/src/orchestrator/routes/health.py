from fastapi import APIRouter

from ..config import settings

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict[str, str | bool]:
    return {
        "status": "ok",
        "model_provider": settings.model_provider,
        "model_enabled": settings.model_provider != "none",
    }
