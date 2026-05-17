"""Read-only loader for data/ artifacts. Caches by path. Never mutates disk."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

from ..config import settings


def _data_root() -> Path:
    root = Path(__file__).resolve().parents[4] / "data"
    # Fallback: settings.data_root may override for tests
    override = Path(settings.data_root) if settings.data_root else None
    if override and override.is_absolute() and override.exists():
        return override
    return root


@lru_cache(maxsize=256)
def load_json(rel: str) -> Any:
    path = _data_root() / rel
    return json.loads(path.read_text(encoding="utf-8"))


@lru_cache(maxsize=256)
def load_yaml(rel: str) -> Any:
    path = _data_root() / rel
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def list_guidance_cards() -> list[str]:
    cards_dir = _data_root() / "guidance" / "cards"
    if not cards_dir.exists():
        return []
    return sorted(p.stem for p in cards_dir.glob("*.json"))
