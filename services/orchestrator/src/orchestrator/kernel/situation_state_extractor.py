"""Deterministic extractor: user text → SituationState hints.

This runs BEFORE the parser model and AFTER it (as a sanity check). The
intent is that the parser model's job becomes much easier when the kernel
has already surfaced unambiguous cues from the user's own words.

Cues are loaded from data/knowledge/situation_state.yaml. The match is
substring-based on lowercased input. The output is a dict of dimensions →
set of enum values, never an inferred demographic label.

Critical invariants:
  - We NEVER infer demographic identity from input (no language → ethnicity,
    no name → religion).
  - We ONLY emit cues that have an explicit substring match in the user's
    own text.
  - `official_channel_viability` defaults to UNKNOWN unless an explicit
    cue is present.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml


@dataclass
class SituationState:
    """Container for extracted situation cues. All sets default empty."""
    entrapment: set[str] = field(default_factory=set)
    hazards: set[str] = field(default_factory=set)
    medical: set[str] = field(default_factory=set)
    comms: set[str] = field(default_factory=set)
    dependents: set[str] = field(default_factory=set)
    official_channel_viability: str = "unknown"

    def to_dict(self) -> dict[str, Any]:
        return {
            "entrapment": sorted(self.entrapment),
            "hazards": sorted(self.hazards),
            "medical": sorted(self.medical),
            "comms": sorted(self.comms),
            "dependents": sorted(self.dependents),
            "official_channel_viability": self.official_channel_viability,
        }

    def has_danger_class(self, ontology: dict[str, Any]) -> bool:
        """Return True if any dimension contains a danger-class enum value."""
        danger = ontology.get("danger_class_states", []) or []
        for entry in danger:
            for dim, values in entry.items():
                if dim == "OR_retrieval_returned_zero":
                    continue
                attr = getattr(self, dim, None)
                if attr and any(v in attr for v in values):
                    return True
        return False


@lru_cache(maxsize=1)
def _load_ontology(repo_root_marker: str = "data/knowledge/situation_state.yaml") -> dict[str, Any]:
    here = Path(__file__).resolve()
    for parent in [here, *here.parents]:
        candidate = parent / repo_root_marker
        if candidate.exists():
            return yaml.safe_load(candidate.read_text())
    raise FileNotFoundError(f"situation_state.yaml not found relative to {here}")


def _turkish_lower(s: str) -> str:
    """Turkish-aware lowercase. Python's default str.lower() converts
    Turkish capital 'I' to 'i' (with dot above), which breaks substring
    matching against cues stored as 'ı' (dotless). This explicitly
    handles the Turkish I/İ → ı/i mapping."""
    return s.replace("I", "ı").replace("İ", "i").lower()


def _scan_dimension(text_lower: str, dimension_cues: dict[str, list[str]]) -> set[str]:
    """For one dimension's cues dict, return the set of enum values whose
    cue list has at least one substring match in text_lower."""
    matched = set()
    if not dimension_cues:
        return matched
    for enum_value, cue_list in dimension_cues.items():
        for cue in cue_list or []:
            if cue.lower() in text_lower:
                matched.add(enum_value)
                break
    return matched


def extract_situation_state(user_text: str, *, ontology: dict[str, Any] | None = None) -> SituationState:
    """Extract a SituationState from raw user input.

    Args:
        user_text: raw panic text as the user typed it.
        ontology: optional preloaded ontology (testing); defaults to load_ontology().

    Returns:
        SituationState with sets of matched enum values per dimension.
    """
    if not user_text or not isinstance(user_text, str):
        return SituationState()
    ontology = ontology or _load_ontology()
    text_lower = _turkish_lower(user_text)

    dims = (ontology.get("dimensions") or {})
    state = SituationState(
        entrapment=_scan_dimension(text_lower, (dims.get("entrapment") or {}).get("cues_tr") or {}),
        hazards=_scan_dimension(text_lower, (dims.get("hazards") or {}).get("cues_tr") or {}),
        medical=_scan_dimension(text_lower, (dims.get("medical") or {}).get("cues_tr") or {}),
        comms=_scan_dimension(text_lower, (dims.get("comms") or {}).get("cues_tr") or {}),
        dependents=_scan_dimension(text_lower, (dims.get("dependents") or {}).get("cues_tr") or {}),
    )

    # official_channel_viability — separate, explicit cues only
    ocv = ontology.get("official_channel_viability") or {}
    # Hard-coded cue lookup since this section isn't a `cues_tr` dict
    explicit_cues = {
        "overloaded_or_unreachable": ["112 cevap vermiyor", "112'ye ulaşamadım", "112'ye ulaşamıyorum", "telefon düşmüyor", "polis düşmüyor", "telefon yanıt vermiyor"],
        "user_reports_fear_or_exposure": ["kayıt dışıyım", "polis çağıramam", "resmi yere gidemem", "belgem yok", "kimliğim yok", "korkuyorum polis"],
        "language_barrier": ["türkçe bilmiyorum", "i don't speak turkish", "no türkçe"],
    }
    for enum_value, cues in explicit_cues.items():
        for cue in cues:
            if cue in text_lower:
                state.official_channel_viability = enum_value
                break
        if state.official_channel_viability != "unknown":
            break

    return state
