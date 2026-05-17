"""POST /agent/run — end-to-end agent endpoint, wrapped in deterministic safety kernel.

Pipeline:
  1. Pre-model: situation_state extraction from raw user text
  2. Danger-class short-circuit: trapped / gas / fire bypass the model entirely
     and synthesize cards from static guidance + universal fallbacks
  3. Otherwise: run normal model-driven agent
  4. Post-model: forbidden-action gate runs on rendered output; substitutes
     universal fallback if violations are detected

This route ALWAYS goes through the kernel. The unwrapped run_simple_agent
remains importable for tests but is not the production code path.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..agent import ModelCallBudgetExceeded
from ..agent.safety_wrapped import run_safety_wrapped
from ..model.interface import ModelInterface, resolve_model

router = APIRouter(prefix="/agent", tags=["agent"])


class AgentRunIn(BaseModel):
    raw_user_text: str
    language: str = "tr"
    phase: str = "prepare"
    mode: str = "prepare_plan"
    current_district: str | None = None
    coastal: bool | str = "unknown"
    request_id: str = "req-unknown"


class AgentRunOut(BaseModel):
    request_id: str
    model_calls_made: int = Field(..., le=2, description="Hard cap: never exceeds 2")
    extracted_state: dict | None = None
    tool_calls: list[dict] = Field(default_factory=list)
    action_card: dict | None = None
    refusal: dict | None = None
    # Safety-kernel telemetry — visible to callers so the UI can show
    # "this answer was synthesized deterministically because we detected
    # a high-danger scenario" if it wants.
    situation_state: dict | None = None
    kernel_only_path: bool = False
    substituted: bool = False
    fallback_used: str | None = None
    forbidden_violations: list[dict] = Field(default_factory=list)


@router.post("/run", response_model=AgentRunOut)
def run(inp: AgentRunIn, model: ModelInterface = Depends(resolve_model)) -> AgentRunOut:
    try:
        wrapped = run_safety_wrapped(
            model=model,
            user_text=inp.raw_user_text,
            language=inp.language,
            phase=inp.phase,
            mode=inp.mode,
            current_district=inp.current_district,
            coastal=inp.coastal,
            request_id=inp.request_id,
        )
    except ModelCallBudgetExceeded as e:
        raise HTTPException(status_code=500, detail=str(e)) from e

    run_result = wrapped.agent_run
    return AgentRunOut(
        request_id=run_result.request_id,
        model_calls_made=run_result.model_calls_made,
        extracted_state=run_result.extracted_state,
        tool_calls=run_result.tool_calls,
        action_card=run_result.action_card,
        refusal=run_result.refusal,
        situation_state=wrapped.situation_state.to_dict(),
        kernel_only_path=wrapped.kernel_only_path,
        substituted=wrapped.substituted,
        fallback_used=(wrapped.fallback_used or {}).get("id") if wrapped.fallback_used else None,
        forbidden_violations=wrapped.forbidden_violations,
    )
