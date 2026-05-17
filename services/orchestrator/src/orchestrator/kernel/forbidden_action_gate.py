"""Forbidden-action gate — HARD safety check on rendered output text.

Loads forbidden_actions[] from data/knowledge/situation_state.yaml. For
each rule, checks whether the rule's `when` clause matches the current
SituationState/phase AND any `must_not_advise` phrase appears in the
output text. A match is a REJECTION — the output does not ship.

This is the last line of defense between the kernel and the user. It
exists because:
  (a) the model may still produce text that contradicts policy,
  (b) retrieved cards may have been authored before this gate existed,
  (c) text composition by any path (model OR kernel) could violate.

Returns ForbiddenViolation if the gate fires, None otherwise. Caller
decides what to do (replace with fallback bundle, surface to user with
warning, log + escalate, etc.).
"""
from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

from .situation_state_extractor import SituationState, _turkish_lower


@dataclass(frozen=True)
class ForbiddenViolation:
    """One forbidden-action match in rendered output."""
    matched_phrase: str
    rule_when: dict[str, Any]
    rationale_anchor: str


@lru_cache(maxsize=1)
def _load_ontology() -> dict[str, Any]:
    here = Path(__file__).resolve()
    for parent in [here, *here.parents]:
        candidate = parent / "data/knowledge/situation_state.yaml"
        if candidate.exists():
            return yaml.safe_load(candidate.read_text())
    raise FileNotFoundError("situation_state.yaml not found")


def _when_matches(when_clause: dict[str, Any], state: SituationState, phase: str | None) -> bool:
    """A `when` clause is a dict where each key is a dimension and each
    value is the list of enum values that would trigger.

    Special key `phase` matches against the provided phase string.
    All conditions in a `when` clause must hold (AND).
    """
    for key, expected in when_clause.items():
        if key == "phase":
            if phase != expected:
                return False
            continue
        # pinned_duration_minutes_estimate is a metadata hint, skip in MVP
        if key == "pinned_duration_minutes_estimate":
            continue
        attr_value = getattr(state, key, None)
        if attr_value is None:
            return False
        if isinstance(expected, list):
            if not any(v in attr_value for v in expected):
                return False
        else:
            if expected not in attr_value:
                return False
    return True


def check_forbidden(
    output_text: str,
    state: SituationState,
    phase: str | None = None,
    *,
    ontology: dict[str, Any] | None = None,
) -> list[ForbiddenViolation]:
    """Return list of forbidden-action violations in output_text.

    Args:
        output_text: rendered output (in Turkish or English) about to ship.
        state: SituationState extracted from user input.
        phase: optional phase string (e.g. during_shaking, immediate_post).
        ontology: optional preloaded ontology for testing.

    Returns:
        List of ForbiddenViolation (empty if clean).
    """
    if not output_text:
        return []
    ontology = ontology or _load_ontology()
    rules = ontology.get("forbidden_actions") or []
    text_lower = _turkish_lower(output_text)
    violations: list[ForbiddenViolation] = []
    for rule in rules:
        when = rule.get("when") or {}
        if not _when_matches(when, state, phase):
            continue
        for phrase in rule.get("must_not_advise") or []:
            if _turkish_lower(phrase) in text_lower:
                violations.append(ForbiddenViolation(
                    matched_phrase=phrase,
                    rule_when=when,
                    rationale_anchor=rule.get("rationale_anchor", ""),
                ))
    return violations
