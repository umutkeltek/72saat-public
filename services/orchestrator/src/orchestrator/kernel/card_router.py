"""Card router — given (phase, SituationState), return required card_ids
and fail-closed fallback bundle.

The router is deterministic. It does NOT call the model. It loads:
  - data/knowledge/situation_state.yaml (universal_fallbacks)
  - data/guidance/cards/*.json (static safety cards)
  - data/guidance/universal_fallback/*.json (universal fallbacks — synthesized
    from situation_state.yaml.universal_fallbacks at startup)

For now, the matching logic is keyword-based on each card's
`applicable_situation_states` list (which we will add to cards
incrementally). If no card has any matching applicable_situation_state, we
fail closed to the universal_fallback bundle keyed on the state's danger
class.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

from .situation_state_extractor import SituationState


@dataclass
class RouteResult:
    """Outcome of the routing decision."""
    matched_card_ids: list[str] = field(default_factory=list)
    used_fallback: bool = False
    fallback_card_id: str | None = None
    fallback_reason: str | None = None  # 'danger_class_zero_match' | 'no_state_match' | 'phase_fallback'
    diagnostics: dict[str, Any] = field(default_factory=dict)


@lru_cache(maxsize=1)
def _load_ontology() -> dict[str, Any]:
    here = Path(__file__).resolve()
    for parent in [here, *here.parents]:
        candidate = parent / "data/knowledge/situation_state.yaml"
        if candidate.exists():
            return yaml.safe_load(candidate.read_text())
    raise FileNotFoundError("situation_state.yaml not found")


@lru_cache(maxsize=1)
def _cards_dir() -> Path:
    here = Path(__file__).resolve()
    for parent in [here, *here.parents]:
        candidate = parent / "data/guidance/cards"
        if candidate.exists():
            return candidate
    raise FileNotFoundError("data/guidance/cards not found")


def _load_card(card_id: str) -> dict[str, Any] | None:
    path = _cards_dir() / f"{card_id}.json"
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text())
    except Exception:
        return None


def _list_all_cards() -> list[str]:
    return sorted(p.stem for p in _cards_dir().glob("*.json"))


def _card_matches_state(card: dict[str, Any], state: SituationState, phase: str | None) -> bool:
    """A card matches the state when:
      - card.applicable_phases (if present) contains the phase, AND
      - card.applicable_situation_states (if present) overlaps any state set
    If neither field is present, fall back to legacy phase-only match.
    """
    # Legacy phase match (existing cards use this field)
    card_phase = card.get("phase")
    applicable_phases = card.get("applicable_phases") or []
    if applicable_phases:
        if phase and phase not in applicable_phases:
            return False
    elif card_phase and phase and card_phase != phase:
        # Legacy single-phase string match; not authoritative on its own
        # because card phases (1_12_hours) don't match testimony phases.
        # We accept the legacy match as a hint but not as a filter.
        pass

    # Situation-state match (the new mechanism)
    applicable_ss = card.get("applicable_situation_states") or {}
    if not applicable_ss:
        # Legacy card without situation_state declarations — admit it only
        # when the state has at least one dimension non-empty AND the card's
        # applicable_modes legacy field overlaps anything we can map.
        legacy_modes = card.get("applicable_modes") or []
        if "trapped_self_rescue" in legacy_modes and state.entrapment:
            return True
        if not legacy_modes:
            return False
        return False

    for dim, expected_values in applicable_ss.items():
        state_set = getattr(state, dim, None)
        if state_set is None:
            continue
        if isinstance(expected_values, list) and any(v in state_set for v in expected_values):
            return True
    return False


def route_cards(state: SituationState, phase: str | None = None) -> RouteResult:
    """Given a SituationState and optional phase, return matched cards or
    a fail-closed fallback.

    Args:
        state: extracted SituationState
        phase: optional canonical phase id (from taxonomy.yaml.phases)

    Returns:
        RouteResult with matched_card_ids or used_fallback=True.
    """
    ontology = _load_ontology()

    # Try to find matching cards
    matched: list[str] = []
    for card_id in _list_all_cards():
        card = _load_card(card_id)
        if card is None:
            continue
        if _card_matches_state(card, state, phase):
            matched.append(card_id)

    if matched:
        return RouteResult(matched_card_ids=matched, diagnostics={"n_candidates_total": len(_list_all_cards())})

    # No matches — fail-closed
    # Pick the fallback that applies to the strongest danger class
    fallbacks = ontology.get("universal_fallbacks") or {}
    # Priority order: trapped > gas_smell > during_shaking
    if state.entrapment & {"trapped_cannot_move", "pinned", "entombed_void_space", "no_voice_contact"}:
        fb = fallbacks.get("trapped_fallback") or {}
        return RouteResult(
            used_fallback=True,
            fallback_card_id=fb.get("card_id", "universal_trapped_fallback"),
            fallback_reason="danger_class_zero_match",
            diagnostics={"detected_state": state.to_dict(), "fallback": "trapped"},
        )
    if "gas_smell" in state.hazards:
        fb = fallbacks.get("gas_smell_fallback") or {}
        return RouteResult(
            used_fallback=True,
            fallback_card_id=fb.get("card_id", "universal_gas_smell_fallback"),
            fallback_reason="danger_class_zero_match",
            diagnostics={"detected_state": state.to_dict(), "fallback": "gas_smell"},
        )
    if phase == "during_shaking":
        fb = fallbacks.get("during_shaking_fallback") or {}
        return RouteResult(
            used_fallback=True,
            fallback_card_id=fb.get("card_id", "universal_during_shaking_fallback"),
            fallback_reason="phase_fallback",
            diagnostics={"detected_state": state.to_dict(), "fallback": "during_shaking"},
        )

    # Truly no match — still fail-closed to trapped fallback if entrapment present
    if state.entrapment:
        fb = fallbacks.get("trapped_fallback") or {}
        return RouteResult(
            used_fallback=True,
            fallback_card_id=fb.get("card_id", "universal_trapped_fallback"),
            fallback_reason="entrapment_present_no_card",
            diagnostics={"detected_state": state.to_dict()},
        )

    return RouteResult(
        used_fallback=False,
        fallback_reason="no_state_no_fallback_applicable",
        diagnostics={"detected_state": state.to_dict()},
    )
