"""72Saat safety kernel — deterministic logic between the parser model
and the user-facing output.

Three components:
  - situation_state_extractor: deterministic regex over user text → state hints
  - card_router: (phase, situation_state) → required_card_ids + fallback
  - forbidden_action_gate: HARD safety check on any rendered output

These are deliberately separate from the model. Adding them lets us ship
fail-closed safety guarantees that do not depend on the model's training.
"""
from .situation_state_extractor import extract_situation_state, SituationState
from .card_router import route_cards, RouteResult
from .forbidden_action_gate import check_forbidden, ForbiddenViolation

__all__ = [
    "extract_situation_state",
    "SituationState",
    "route_cards",
    "RouteResult",
    "check_forbidden",
    "ForbiddenViolation",
]
