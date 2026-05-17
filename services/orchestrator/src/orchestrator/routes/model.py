"""Model interface route — Phase 1 always returns deterministic fallback.
When MODEL_PROVIDER=none the ABC dispatches to FallbackModel (no inference)."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..config import settings
from ..model.interface import ModelInterface, resolve_model

router = APIRouter(prefix="/model", tags=["model"])


class ExtractStateIn(BaseModel):
    raw_user_text: str
    language: str = "tr"
    phase: str = "prepare"
    mode: str = "prepare_plan"
    current_district: str | None = None
    coastal: bool | str = "unknown"


class ModelOutputPayload(BaseModel):
    observed: list[str]
    prior_based_concerns: list[str]
    unknowns: list[str]
    urgency: str
    action_card: list[str] = Field(default_factory=list, max_length=5)
    boundary_note: str


@router.get("/status")
def model_status() -> dict[str, str | bool]:
    return {
        "provider": settings.model_provider,
        "enabled": settings.model_provider != "none",
        "note": "Phase 1 runs with fallback only. Actual model integration comes in Phase 2.",
    }


@router.post("/extract-state", response_model=ModelOutputPayload)
def extract_state(
    inp: ExtractStateIn,
    model: ModelInterface = Depends(resolve_model),
) -> ModelOutputPayload:
    out = model.extract_state(
        raw_user_text=inp.raw_user_text,
        language=inp.language,
        phase=inp.phase,
        mode=inp.mode,
        current_district=inp.current_district,
        coastal=inp.coastal,
    )
    return ModelOutputPayload(**out)
