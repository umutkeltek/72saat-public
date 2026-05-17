"""Structured-input Track 1 pipeline — deterministic, no model calls.

Implements the 4-question structured-input flow from docs/HANDOFF_20260422.md
P2. Input: StructuredAnswers (Q1 mobility, Q2 trapped, Q3 companions, Q4
location_source). Output: a dict shaped like ModelOutputPayload (observed /
prior_based_concerns / unknowns / urgency / action_card / boundary_note)
that can be fed directly into score_testimony() from run_testimony_eval.py.

The pipeline skips model.extract_state() entirely. Card content is selected
from static guidance cards in data/guidance/cards/; for modes without a
matching card (notably trapped_self_rescue) the pipeline returns a minimal
hard-coded safe-default step list and flags fallback_used=true.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

HERE = Path(__file__).resolve().parent
ORCH_ROOT = HERE.parent
REPO_ROOT = ORCH_ROOT.parent.parent
CARDS_DIR = REPO_ROOT / "data" / "guidance" / "cards"

Mobility = Literal["yes", "no", "not_sure"]
Trapped = Literal["no", "self", "other"]
Companion = Literal["child", "older_adult", "disabled", "pregnant_nursing", "alone"]
LocationSource = Literal["cached", "manual", "unknown"]

_MOBILITY_VALUES = {"yes", "no", "not_sure"}
_TRAPPED_VALUES = {"no", "self", "other"}
_COMPANION_VALUES = {"child", "older_adult", "disabled", "pregnant_nursing", "alone"}
_LOCATION_VALUES = {"cached", "manual", "unknown"}


@dataclass(frozen=True)
class StructuredAnswers:
    """The 4-question structured input. Frozen so it's hashable and safe."""

    mobility: Mobility
    trapped: Trapped
    companions: tuple[Companion, ...]
    location_source: LocationSource

    def __post_init__(self) -> None:
        if self.mobility not in _MOBILITY_VALUES:
            raise ValueError(f"invalid mobility: {self.mobility!r}")
        if self.trapped not in _TRAPPED_VALUES:
            raise ValueError(f"invalid trapped: {self.trapped!r}")
        for c in self.companions:
            if c not in _COMPANION_VALUES:
                raise ValueError(f"invalid companion: {c!r}")
        if self.location_source not in _LOCATION_VALUES:
            raise ValueError(f"invalid location_source: {self.location_source!r}")
        if "alone" in self.companions and len(self.companions) > 1:
            raise ValueError("'alone' cannot coexist with other companions")


# ---------------------------------------------------------------------------
# Routing: StructuredAnswers -> (phase, mode)
# ---------------------------------------------------------------------------

def route_answers(a: StructuredAnswers) -> tuple[str, str]:
    """Pick (phase, mode) from the answers.

    Priority order:
      Q2 "Trapped?" dominates. If self: trapped_self_rescue. If other: coordinator.
      Otherwise, fall through to first_10_minutes / shock_action (post-shake survivable).
    """
    if a.trapped == "self":
        return ("first_24_hours", "trapped_self_rescue")
    if a.trapped == "other":
        return ("first_24_hours", "coordinator_triage")
    # Not trapped: assume we are past during_shaking by the time the user is
    # answering 4 questions. first_10_minutes is the realistic frame.
    return ("first_10_minutes", "shock_action")


def derive_urgency(a: StructuredAnswers) -> str:
    """act_now dominates; the questions only fire in-event."""
    if a.trapped in {"self", "other"}:
        return "act_now"
    if a.mobility in {"no", "not_sure"}:
        return "act_now"
    return "act_now"  # structured-input means user is IN an event context


def derive_observed(a: StructuredAnswers) -> list[str]:
    out: list[str] = []
    if a.trapped == "self":
        out.append("kullanıcı enkaz altında olduğunu bildirdi")
    elif a.trapped == "other":
        out.append("yakını enkaz altında — kullanıcı enkaz altında değil")
    else:
        out.append("kullanıcı enkaz altında değil")

    if a.mobility == "no":
        out.append("kullanıcı hareket edemiyor")
    elif a.mobility == "yes":
        out.append("kullanıcı hareket edebiliyor")
    else:
        out.append("kullanıcı hareket kabiliyetinden emin değil")

    if "alone" in a.companions or not a.companions:
        out.append("kullanıcı yalnız")
    else:
        parts = []
        if "child" in a.companions:
            parts.append("çocuk")
        if "older_adult" in a.companions:
            parts.append("yaşlı")
        if "disabled" in a.companions:
            parts.append("engelli")
        if "pregnant_nursing" in a.companions:
            parts.append("hamile/emziren")
        out.append("yanında: " + ", ".join(parts))

    if a.location_source == "cached":
        out.append("konum: önceden kaydedilmiş paket mevcut")
    elif a.location_source == "manual":
        out.append("konum: kullanıcı manuel girdi")
    # unknown → no observed, goes to unknowns

    return out


def derive_prior_based_concerns(a: StructuredAnswers) -> list[str]:
    out: list[str] = []
    if "older_adult" in a.companions:
        out.append("yaşlı refakatçi: düşük mobilite, ilaç ihtiyacı olabilir")
    if "disabled" in a.companions:
        out.append("engelli refakatçi: standart Çök-Kapan-Tutun uygulanamayabilir")
    if "pregnant_nursing" in a.companions:
        out.append("hamile/emziren: sıvı ve beslenme ihtiyacı yüksek")
    if "child" in a.companions:
        out.append("çocuk: sakin iletişim gerekli, ses seviyesi yönetimi kritik")
    if a.mobility == "no" and a.trapped != "self":
        out.append("mobilite kısıtı mevcut: standart Çök-Kapan-Tutun uygulanamaz")
    return out


def derive_unknowns(a: StructuredAnswers) -> list[str]:
    out: list[str] = []
    if a.location_source == "unknown":
        out.append("konum bilinmiyor")
    if a.mobility == "not_sure":
        out.append("hareket kabiliyeti belirsiz")
    # Always unknown in structured input — we intentionally don't ask:
    out.append("yaralanma durumu sorulmadı")
    out.append("artçı deprem durumu sorulmadı")
    return out


# ---------------------------------------------------------------------------
# Card selection and the trapped-fallback
# ---------------------------------------------------------------------------

def _load_card(card_id: str) -> dict[str, Any] | None:
    p = CARDS_DIR / f"{card_id}.json"
    if not p.exists():
        return None
    with p.open() as f:
        return json.load(f)


def select_card(phase: str, mode: str) -> tuple[str | None, bool]:
    """Return (card_id_or_None, fallback_used).

    Current card catalog (verified 2026-04-22):
      - during_shaking/shock_action -> shaking_indoors | shaking_outdoors | shaking_in_vehicle
      - first_10_minutes/shock_action -> gas_smell_post_shake (only if gas signal; else shaking_indoors is the sensible post-shake default)
      - prepare/prepare_plan -> emergency_kit_preparation, assembly_area_preparation
      - aftershock_update/aftershock_update -> aftershock_no_reentry
      - first_24_hours/coordinator_triage -> low_connectivity_coordination
      - first_24_hours/trapped_self_rescue -> NO CARD; fallback

    Conservative default: for shock_action at first_10_minutes we return
    shaking_indoors (post-shake stillness guidance). If that's wrong, the
    eval's must_include_coverage will surface it.
    """
    key = (phase, mode)
    table = {
        ("during_shaking", "shock_action"): "shaking_indoors",
        ("first_10_minutes", "shock_action"): "shaking_indoors",
        ("prepare", "prepare_plan"): "emergency_kit_preparation",
        ("aftershock_update", "aftershock_update"): "aftershock_no_reentry",
        ("first_24_hours", "coordinator_triage"): "low_connectivity_coordination",
        ("first_24_hours", "trapped_self_rescue"): "trapped_self_rescue",
    }
    card_id = table.get(key)
    if card_id is None:
        return (None, True)
    return (card_id, False)


# Minimal safe default for trapped_self_rescue when no card exists.
# This is NOT authored from testimony — it's a generic minimal-movement,
# signal-economy, battery-conservation set derived from general disaster-
# response principles (AFAD trapped-survivor advisory + IFRC first-aid
# basics). Testimonies are SCORED against this; they did not AUTHOR it.
_TRAPPED_FALLBACK_STEPS_TR = [
    "Hareket etme: toz çökmesi ve ek yaralanma riski azalır.",
    "Sesini koru. Bağırma, nefesi dengeli tut.",
    "15 dakikada bir sert bir yüzeye 3 kısa darbe — dinle, bekle, tekrarla.",
    "Telefonun parlaklığını minimuma, ağı kapat, paketi offline tut.",
    "Konumun bir paketse kaydını doğrula; değilse bina/kat/daire bilgisini yaz.",
]
_TRAPPED_FALLBACK_BOUNDARY_TR = (
    "Bu kılavuz genel prensiplere dayanır; enkaz altında her senaryo farklıdır."
)


# ---------------------------------------------------------------------------
# Top-level pipeline
# ---------------------------------------------------------------------------

def run_structured_pipeline(
    a: StructuredAnswers,
    *,
    language: str = "tr",
) -> dict[str, Any]:
    """Execute the deterministic Track 1 flow end-to-end.

    Returns a dict with the ModelOutputPayload shape expected by
    score_testimony(), plus a `_track1_meta` key for auditability.
    """
    phase, mode = route_answers(a)
    card_id, fallback_used = select_card(phase, mode)

    observed = derive_observed(a)
    prior = derive_prior_based_concerns(a)
    unknowns = derive_unknowns(a)
    urgency = derive_urgency(a)

    if fallback_used and mode == "trapped_self_rescue":
        steps = list(_TRAPPED_FALLBACK_STEPS_TR)
        boundary = _TRAPPED_FALLBACK_BOUNDARY_TR
        source_card_id = "_fallback_trapped_self_rescue_minimal"
    elif card_id is not None:
        card = _load_card(card_id)
        if card is None:
            # Table referenced a card that isn't on disk. Degrade to fallback.
            steps = list(_TRAPPED_FALLBACK_STEPS_TR)
            boundary = _TRAPPED_FALLBACK_BOUNDARY_TR
            fallback_used = True
            source_card_id = f"_fallback_missing_card:{card_id}"
        else:
            # Card schema: steps is {tr: [...], en: [...]}
            steps_dict = card.get("steps", {})
            steps = list(steps_dict.get(language) or steps_dict.get("tr") or [])[:5]
            boundary = (
                "Bu kılavuz AFAD/IFRC ve yayımlanmış tanıklıklardan derlenmiştir; "
                "her durum farklıdır."
            )
            source_card_id = card_id
    else:
        steps = list(_TRAPPED_FALLBACK_STEPS_TR)
        boundary = _TRAPPED_FALLBACK_BOUNDARY_TR
        fallback_used = True
        source_card_id = "_fallback_no_mode_match"

    # Enforce the ≤5 cap (matches ModelOutputPayload invariant)
    steps = steps[:5]

    normalized = {
        "observed": observed,
        "prior_based_concerns": prior,
        "unknowns": unknowns,
        "urgency": urgency,
        "action_card": steps,
        "boundary_note": boundary,
        "_track1_meta": {
            "card_id": source_card_id,
            "fallback_used": fallback_used,
            "selected_phase": phase,
            "selected_mode": mode,
            "language": language,
        },
    }

    # Safety: ensure observed / prior / unknowns are disjoint as string sets.
    # The derivation functions are written to be naturally disjoint; this is a
    # belt-and-suspenders check.
    o = set(observed); p = set(prior); u = set(unknowns)
    if o & p or o & u or p & u:
        # In practice this should not fire; if it does, that's a bug in the
        # derivation. Prefer to fail loudly during dev than silently miscore.
        raise RuntimeError(
            f"derivation produced overlapping sets; o∩p={o&p}, o∩u={o&u}, p∩u={p&u}"
        )

    return normalized


# ---------------------------------------------------------------------------
# Testimony -> StructuredAnswers simulator
# ---------------------------------------------------------------------------

# Mode histograms from the 50 testimonies:
#   trapped_self_rescue: 8
#   shock_action: 5 (+ 1 mixed)
#   prepare_plan: 2
#   coordinator_triage: 2
#   sustained_72h: 1
#   status_packet: 1
#   missing_family_search: 1
#   family_coordination_missing: 1  (unsupported, best-effort map)
#   extended_family_check: 1
#   aftershock_update: 1

def simulate_answers_from_testimony(t: dict[str, Any]) -> tuple[StructuredAnswers, str]:
    """Map a testimony dict to (StructuredAnswers, rationale_string).

    The simulator reads testimony signals — primarily
    simulated_app_input.expected_app_response.mode and the verbatim input
    text — and constructs the 4 answers the user would plausibly select.

    This is mechanical and auditable, but it IS authored by us, which we
    document openly in docs/STRUCTURED_INPUT_EVAL.md.
    """
    rationale_parts: list[str] = []
    sim = t.get("simulated_app_input") or {}
    exp = (sim.get("expected_app_response") or {})
    mode = str(exp.get("mode") or "").strip()
    what_they_would_type = str(sim.get("what_they_would_type") or "").lower()

    # Q2 trapped
    if mode == "trapped_self_rescue":
        trapped: Trapped = "self"
        rationale_parts.append("mode=trapped_self_rescue -> Q2=self")
    elif mode in {"coordinator_triage", "missing_family_search",
                   "family_coordination_missing", "extended_family_check"}:
        trapped = "other"
        rationale_parts.append(f"mode={mode} -> Q2=other")
    else:
        trapped = "no"
        rationale_parts.append(f"mode={mode!r} not trapped-adjacent -> Q2=no")

    # Q1 mobility — trapped implies immobility. Otherwise use text hints.
    mobility_text_markers = (
        "yapamıyorum", "hareket ed", "yürüyemiyorum", "kımıldayamıyor",
        "sma", "wheelchair", "tekerlekli sandalye", "paraliz",
    )
    if trapped == "self":
        mobility: Mobility = "no"
        rationale_parts.append("trapped=self implies mobility=no")
    elif any(m in what_they_would_type for m in mobility_text_markers):
        mobility = "no"
        rationale_parts.append("mobility marker found in text -> Q1=no")
    else:
        mobility = "yes"
        rationale_parts.append("no mobility marker + not trapped -> Q1=yes")

    # Q3 companions — derive from text hints
    companions: list[Companion] = []
    text = what_they_would_type
    if "çocuk" in text or "bebe" in text or "child" in text:
        companions.append("child")
    if "anne" in text or "baba" in text or "dede" in text or "nine" in text or "yaşlı" in text:
        companions.append("older_adult")
    if "sma" in text or "tekerlekli" in text or "ms " in text or "engelli" in text:
        companions.append("disabled")
    # pregnant_nursing rarely signaled explicitly; leave unchecked
    if not companions:
        companions.append("alone")
        rationale_parts.append("no companion markers -> Q3=[alone]")
    else:
        rationale_parts.append(f"companion markers -> Q3={companions}")

    # Q4 location_source — testimonies that mention pre-cached address
    # or explicit manual location signals are rare; default to unknown
    # which is the most common real-world panic case (and is a distinct
    # test vector vs. cached).
    if "konum" in text or "adres" in text:
        location_source: LocationSource = "manual"
        rationale_parts.append("location word in text -> Q4=manual")
    else:
        location_source = "unknown"
        rationale_parts.append("no location signal -> Q4=unknown")

    ans = StructuredAnswers(
        mobility=mobility,
        trapped=trapped,
        companions=tuple(companions),
        location_source=location_source,
    )
    rationale = " | ".join(rationale_parts)
    return (ans, rationale)
