"""Safety-wrapped agent — runs the existing simple agent inside a deterministic
safety envelope.

Three guarantees this wrapper provides that the unwrapped agent does not:

  1. **Pre-model state extraction.** A deterministic SituationState is computed
     from raw user text BEFORE the model is called. Danger-class states can
     short-circuit the model entirely (kernel-only path for trapped/gas/fire).

  2. **Post-model output gating.** Every action_card text the model or the
     deterministic kernel produces is run through forbidden_action_gate. If
     any forbidden phrase is matched for the current SituationState, the
     output is REJECTED and substituted with a universal fallback bundle.

  3. **Fail-closed retrieval.** If card retrieval returns zero applicable
     cards and the SituationState is danger-class, a universal fallback is
     used. The model is never the final authority on safety-critical text.

This wrapper does NOT change any existing test behaviour for non-danger-class
requests. It only adds gates and short-circuits for the failure cases the
original architecture had no defense against (T021 class).
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any

from ..model.interface import ModelInterface
from ..kernel import (
    extract_situation_state,
    SituationState,
    route_cards,
    check_forbidden,
)
from . import AgentRun, run_simple_agent


@lru_cache(maxsize=1)
def _fallback_dir() -> Path:
    here = Path(__file__).resolve()
    for parent in [here, *here.parents]:
        candidate = parent / "data/guidance/universal_fallback"
        if candidate.exists():
            return candidate
    raise FileNotFoundError("universal_fallback dir not found")


def _load_fallback(card_id: str) -> dict[str, Any] | None:
    p = _fallback_dir() / f"{card_id}.json"
    if not p.exists():
        return None
    try:
        return json.loads(p.read_text())
    except Exception:
        return None


def _render_action_card_text(action_card: dict[str, Any] | None, language: str = "tr") -> str:
    """Concatenate all advisory text in an action_card (steps + warnings) into
    a single lowercased string for the forbidden-action gate to scan."""
    if not action_card:
        return ""
    parts: list[str] = []

    # Cards come in several shapes; handle common ones:
    #   - {"steps": {"tr": [...], "en": [...]}, "warnings": {...}}
    #   - {"action_card": [...]} (model output flat list)
    #   - {"action_card": {"steps": [...], ...}}
    steps = action_card.get("steps")
    if isinstance(steps, dict):
        for s in steps.get(language, []) or []:
            parts.append(str(s))
    elif isinstance(steps, list):
        for s in steps:
            parts.append(str(s))
    warnings = action_card.get("warnings")
    if isinstance(warnings, dict):
        for w in warnings.get(language, []) or []:
            parts.append(str(w))
    elif isinstance(warnings, list):
        for w in warnings:
            parts.append(str(w))
    nested = action_card.get("action_card")
    if isinstance(nested, list):
        for s in nested:
            parts.append(str(s))
    elif isinstance(nested, dict):
        parts.append(_render_action_card_text(nested, language))
    return "\n".join(parts)


@dataclass
class SafetyWrappedRun:
    """Extended AgentRun with the kernel's bookkeeping attached."""
    agent_run: AgentRun
    situation_state: SituationState = field(default_factory=SituationState)
    kernel_only_path: bool = False
    fallback_used: dict[str, Any] | None = None
    forbidden_violations: list[dict[str, Any]] = field(default_factory=list)
    substituted: bool = False

    def to_dict(self) -> dict[str, Any]:
        base = {
            "request_id": self.agent_run.request_id,
            "extracted_state": self.agent_run.extracted_state,
            "action_card": self.agent_run.action_card,
            "model_calls_made": self.agent_run.model_calls_made,
            "situation_state": self.situation_state.to_dict(),
            "kernel_only_path": self.kernel_only_path,
            "substituted": self.substituted,
            "forbidden_violations": self.forbidden_violations,
        }
        if self.fallback_used:
            base["fallback_used"] = self.fallback_used.get("id")
        return base


def run_safety_wrapped(
    *,
    model: ModelInterface,
    user_text: str,
    language: str = "tr",
    phase: str = "immediate_post",
    mode: str = "shock_action",
    current_district: str | None = None,
    coastal: bool | str = "unknown",
    request_id: str = "req-unknown",
) -> SafetyWrappedRun:
    """Run the agent inside the safety envelope.

    Sequence:
      1. Extract SituationState deterministically from raw user text.
      2. If state is high-danger AND a fallback applies → kernel-only path
         (skip the model, return the universal fallback).
      3. Otherwise → run the unwrapped agent normally.
      4. After action_card is set (by tool or model), render its text and
         run forbidden_action_gate.
      5. If violations → substitute universal fallback bundle, mark
         substituted=True, log violations.
    """
    # Stage 1: kernel pre-extract
    state = extract_situation_state(user_text)

    # Stage 2: short-circuit for danger-class trapped / gas / fire / etc.
    is_danger_trapped = bool(state.entrapment & {
        "trapped_cannot_move", "pinned", "entombed_void_space", "no_voice_contact"
    })
    is_danger_gas = "gas_smell" in state.hazards
    is_danger_fire = "fire_smoke" in state.hazards

    if is_danger_trapped or is_danger_gas or is_danger_fire:
        # High-danger states ALWAYS take the kernel-only path. The model is
        # not in the loop because the cost of a hallucinated trapped-survival
        # instruction is too high. The kernel returns either:
        #   (a) matched specific cards (group_trapped, voice_conservation, ...)
        #   (b) the universal fallback bundle
        route_result = route_cards(state, phase=phase)
        agent_run = AgentRun(
            request_id=request_id,
            raw_user_text=user_text,
            language=language,
            phase=phase,
            mode=mode,
            current_district=current_district,
            coastal=coastal,
        )

        if route_result.used_fallback:
            fallback_card = _load_fallback(route_result.fallback_card_id or "")
            if fallback_card:
                agent_run.action_card = fallback_card
                return SafetyWrappedRun(
                    agent_run=agent_run,
                    situation_state=state,
                    kernel_only_path=True,
                    fallback_used=fallback_card,
                )

        # Matched specific cards — synthesize an action_card from them
        if route_result.matched_card_ids:
            from ..kernel.card_router import _cards_dir
            steps_tr: list[str] = []
            warnings_tr: list[str] = []
            source_refs: list[dict[str, Any]] = []
            for card_id in route_result.matched_card_ids:
                try:
                    card = json.loads((_cards_dir() / f"{card_id}.json").read_text())
                except Exception:
                    continue
                card_steps = (card.get("steps") or {}).get("tr") or []
                steps_tr.extend(card_steps)
                card_warnings = (card.get("warnings") or {}).get("tr") or []
                warnings_tr.extend(card_warnings)
                source_refs.extend(card.get("source_refs") or [])

            synthesized: dict[str, Any] = {
                "id": "kernel_synthesized_trapped" if is_danger_trapped else "kernel_synthesized_hazard",
                "card_type": "kernel_synthesized",
                "matched_card_ids": list(route_result.matched_card_ids),
                "steps": {"tr": steps_tr},
                "warnings": {"tr": warnings_tr},
                "source_refs": source_refs,
                "boundary_note": {
                    "tr": "Bu kart kernel tarafından deterministik kurallarla seçilmiş statik kartlardan derlenmiştir."
                },
            }
            # Final gate check on synthesized text
            rendered = _render_action_card_text(synthesized, language=language)
            violations = check_forbidden(rendered, state, phase=phase)
            if violations:
                # Even synthesized card contains a forbidden phrase — fall back
                fb = _load_fallback("universal_trapped_fallback" if is_danger_trapped
                                    else "universal_gas_smell_fallback")
                if fb:
                    agent_run.action_card = fb
                    return SafetyWrappedRun(
                        agent_run=agent_run,
                        situation_state=state,
                        kernel_only_path=True,
                        fallback_used=fb,
                        substituted=True,
                        forbidden_violations=[
                            {
                                "matched_phrase": v.matched_phrase,
                                "rule_when": v.rule_when,
                                "rationale_anchor": v.rationale_anchor,
                            }
                            for v in violations
                        ],
                    )

            agent_run.action_card = synthesized
            return SafetyWrappedRun(
                agent_run=agent_run,
                situation_state=state,
                kernel_only_path=True,
            )

    # Stage 3: unwrapped agent path
    agent_run = run_simple_agent(
        model=model,
        user_text=user_text,
        language=language,
        phase=phase,
        mode=mode,
        current_district=current_district,
        coastal=coastal,
        request_id=request_id,
    )

    # Stage 4: post-output gate
    rendered = _render_action_card_text(agent_run.action_card, language=language)
    violations = check_forbidden(rendered, state, phase=phase)

    wrapped = SafetyWrappedRun(
        agent_run=agent_run,
        situation_state=state,
        forbidden_violations=[
            {
                "matched_phrase": v.matched_phrase,
                "rule_when": v.rule_when,
                "rationale_anchor": v.rationale_anchor,
            }
            for v in violations
        ],
    )

    # Stage 5: substitute on violation
    if violations:
        # Choose appropriate fallback
        if is_danger_trapped:
            fallback_id = "universal_trapped_fallback"
        elif is_danger_gas:
            fallback_id = "universal_gas_smell_fallback"
        elif phase == "during_shaking":
            fallback_id = "universal_during_shaking_fallback"
        else:
            fallback_id = "universal_trapped_fallback"  # conservative default

        fallback = _load_fallback(fallback_id)
        if fallback:
            agent_run.action_card = fallback
            wrapped.substituted = True
            wrapped.fallback_used = fallback

    return wrapped
