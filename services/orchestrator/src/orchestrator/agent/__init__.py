"""Agent controller — orchestrates at most 2 model calls per request.

Flow:
  1. `extract_state` model call → ModelOutput grammar
  2. deterministic tool execution (0..N tools, all server-side)
  3. (optional) `compose_action_card` model call — omitted if policy gate fires
     a strict-safety fallback (gas smell, during_shaking, etc.)

Hard invariant: `AgentRun.model_calls_made <= 2` at all times.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from ..model.interface import ModelInterface
from ..tools.handlers import TOOL_REGISTRY, call_tool


MAX_MODEL_CALLS = 2


class ModelCallBudgetExceeded(RuntimeError):
    """Raised when a request tries to invoke the model more than MAX_MODEL_CALLS times."""


@dataclass
class AgentRun:
    request_id: str
    raw_user_text: str
    language: str = "tr"
    phase: str = "prepare"
    mode: str = "prepare_plan"
    current_district: str | None = None
    coastal: bool | str = "unknown"
    model_calls_made: int = 0
    tool_calls: list[dict[str, Any]] = field(default_factory=list)
    extracted_state: dict[str, Any] | None = None
    action_card: dict[str, Any] | None = None
    refusal: dict[str, Any] | None = None

    def _check_budget(self) -> None:
        if self.model_calls_made >= MAX_MODEL_CALLS:
            raise ModelCallBudgetExceeded(
                f"request {self.request_id} already used {self.model_calls_made} "
                f"model calls; cap is {MAX_MODEL_CALLS}"
            )

    def step_extract(self, model: ModelInterface) -> dict[str, Any]:
        self._check_budget()
        self.model_calls_made += 1
        self.extracted_state = model.extract_state(
            raw_user_text=self.raw_user_text,
            language=self.language,
            phase=self.phase,
            mode=self.mode,
            current_district=self.current_district,
            coastal=self.coastal,
        )
        return self.extracted_state

    def step_tool(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        if name not in TOOL_REGISTRY:
            raise ValueError(f"unknown tool: {name}")
        out = call_tool(name, args)
        self.tool_calls.append({"name": name, "output": out})
        return out

    def step_compose(
        self, model: ModelInterface, context: dict[str, Any], sources: list[dict[str, Any]]
    ) -> dict[str, Any]:
        self._check_budget()
        self.model_calls_made += 1
        self.action_card = model.compose_action_card(context=context, sources=sources)
        return self.action_card

    def refuse(self, message: str, reason: str) -> dict[str, Any]:
        self.refusal = {"refusal": True, "reason": reason, "message": message}
        return self.refusal


def run_simple_agent(
    *,
    model: ModelInterface,
    user_text: str,
    language: str = "tr",
    phase: str = "prepare",
    mode: str = "prepare_plan",
    current_district: str | None = None,
    coastal: bool | str = "unknown",
    request_id: str = "req-unknown",
) -> AgentRun:
    """Default orchestration: 1 model call (extract) → 0..1 tool call →
    optionally 1 model call (compose). Never exceeds 2 model calls."""
    run = AgentRun(
        request_id=request_id,
        raw_user_text=user_text,
        language=language,
        phase=phase,
        mode=mode,
        current_district=current_district,
        coastal=coastal,
    )
    run.step_extract(model)

    # Deterministic phase 1 default: for shock phases, fetch guidance + return
    # show_static_fallback without burning the 2nd model call.
    if phase in {"during_shaking", "first_10_minutes", "aftershock_update"}:
        out = run.step_tool("show_static_fallback", {"phase": phase, "language": language})
        run.action_card = out
        return run

    # Normal prepare/coordinator path — one more tool call, skip 2nd model call
    # until Phase 2+ compose step is wired to real model. (FallbackModel compose
    # returns an empty stub; calling it would consume budget without adding value.)
    if mode == "prepare_plan":
        run.step_tool("fetch_guidance_cards", {"query": "", "language": language, "phase": phase})
    return run
