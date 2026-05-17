from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

STEP_KEY_RE = re.compile(r"^(?:step[_\s-]?|action[_\s-]?)?(\d+)$", re.IGNORECASE)
ORDERED_ACTION_KEYS = (
    "primary_action",
    "immediate",
    "immediate_action",
    "immediate_actions",
    "immediate_steps",
    "secondary_action",
    "secondary_actions",
    "next_step",
    "next_steps",
    "planning_actions",
    "short_term",
    "long_term",
)


def _clean_step(value: Any) -> str | None:
    text = str(value).strip()
    return text or None


def _coerce_sequence(value: Any) -> list[str]:
    if isinstance(value, list):
        return [step for item in value if (step := _clean_step(item))]
    if isinstance(value, str):
        step = _clean_step(value)
        return [step] if step else []
    return []


def _numbered_mapping_steps(value: Mapping[str, Any]) -> list[str]:
    numbered: list[tuple[int, str]] = []
    for key, item in value.items():
        match = STEP_KEY_RE.match(str(key).strip())
        if not match:
            continue
        step = _clean_step(item)
        if step is not None:
            numbered.append((int(match.group(1)), step))
    return [step for _, step in sorted(numbered, key=lambda x: x[0])]


def _ordered_action_key_steps(value: Mapping[str, Any]) -> list[str]:
    steps: list[str] = []
    for key in ORDERED_ACTION_KEYS:
        steps.extend(_coerce_sequence(value.get(key)))
    return steps


def coerce_action_card_steps(value: Any, *, max_steps: int = 5) -> list[str]:
    """Normalize common Gemma action-card shapes to the product list contract."""
    steps = _coerce_sequence(value)
    if not steps and isinstance(value, Mapping):
        for key in ("steps", "action_steps", "actions", "action"):
            steps = _coerce_sequence(value.get(key))
            if steps:
                break
        if not steps:
            steps = _ordered_action_key_steps(value)
        if not steps:
            steps = _numbered_mapping_steps(value)
    return steps[:max_steps]
