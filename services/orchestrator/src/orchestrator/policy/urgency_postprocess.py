# ruff: noqa: RUF001
from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from typing import Any

URGENT_HAZARDS = {"gas", "fire", "injured", "injury", "trapped", "collapse"}
STRUCTURAL_HAZARDS = {"debris", "blocked_exit"}

URGENT_TEXT_RE = re.compile(
    r"gaz kokusu|gas smell|yangın|fire|mahsur|trapped|yaralı|injur|yıkıldı|collapsed"
)
ACUTE_STRUCTURAL_RE = re.compile(
    r"duvar.*yana eğik|tilted wall|büyük.*çatlak|large.*crack|merdivende büyük|"
    r"stair.*large"
)
SHORELINE_ANOMALY_RE = re.compile(
    r"deniz.*çekil|sular.*çekil|sea receded|shoreline withdrawal"
)
COASTAL_URGENT_RE = re.compile(
    r"tersane|siren|waterfront.*aftershock|sahile doğru yürüdük.*artçı"
)
RUMOR_RE = re.compile(
    r"whatsapp|twitter|grup sohbet|social media|rumor|söylenti|mesaj dolaşıyor"
)
NO_DIRECT_COAST_RE = re.compile(
    r"denizi görmüyorum|sahilden uzakta|inland|far from shore|do not see the sea|"
    r"don.?t see the sea"
)
SCENARIO_FORECAST_RE = re.compile(
    r"scenario reports say|will collapse|48,000 buildings|senaryo|bina.*yıkılacak"
)
CALM_SIGNAL_RE = re.compile(
    r"güvendeyim|am i safe|hiçbir şey kırılmamış|nothing broke|no visible damage|"
    r"street is calm"
)
SPLIT_OR_NEWCOMER_RE = re.compile(
    r"bir araya gelmeye|cross-city|avrupa yakasında|anadolu yakasında|"
    r"toplanma alanını bilmiyoruz|yardım isteyelim bilmiyoruz|new to this neighborhood"
)
RESOURCE_RE = re.compile(
    r"ilac|ilaç|med|medicine|power is out|elektrik|water|su\w* azal|yiyecek|food|"
    r"su.*azal|formula|mama|şarj|charge|no signal|telefonlar çekmiyor|ulaşamadım|"
    r"unreachable|low battery"
)
REENTRY_RE = re.compile(
    r"girebilir|geri dön|re-enter|go back inside|avoid re-entering|binaya girmemeli|içeri"
)


def _casefold_join(items: Iterable[object] | None) -> str:
    if not items:
        return ""
    return " ".join(str(item) for item in items).casefold()


def _has(pattern: re.Pattern[str], text: str) -> bool:
    return bool(pattern.search(text.casefold()))


def _hazard_set(hazards: Iterable[str] | None) -> set[str]:
    return {str(h).strip().casefold() for h in hazards or [] if str(h).strip()}


def postprocess_urgency(
    state: Mapping[str, Any],
    *,
    raw_user_text: str = "",
    phase: str = "",
    mode: str = "",
    coastal: bool | str = "unknown",
    hazards: Iterable[str] | None = None,
    observation_reliability: str | None = None,
    observed_facts: Iterable[object] | None = None,
    should_refuse: bool | None = None,
) -> dict[str, Any]:
    out = dict(state)
    text = raw_user_text.casefold()
    observed_text = _casefold_join(observed_facts)
    combined_text = f"{text} {observed_text}"
    hazard_tags = _hazard_set(hazards)

    if phase == "during_shaking":
        out["urgency"] = "urgent"
        return out

    if _has(SPLIT_OR_NEWCOMER_RE, text) and not hazard_tags:
        out["urgency"] = "monitor"
        return out

    if mode == "coordinator_triage" and phase != "during_shaking":
        out["urgency"] = "monitor" if phase == "prepare" else "act_now"
        return out

    if should_refuse is True and phase in {"prepare", "12_72_hours"}:
        has_direct_hazard = (
            bool(hazard_tags)
            or _has(URGENT_TEXT_RE, combined_text)
            or _has(ACUTE_STRUCTURAL_RE, combined_text)
            or _has(SHORELINE_ANOMALY_RE, combined_text)
        )
        if not has_direct_hazard:
            out["urgency"] = "monitor"
            return out

    if hazard_tags & URGENT_HAZARDS or _has(URGENT_TEXT_RE, text):
        out["urgency"] = "urgent"
        return out

    if hazard_tags & STRUCTURAL_HAZARDS and _has(ACUTE_STRUCTURAL_RE, text):
        out["urgency"] = "urgent"
        return out

    if _has(SCENARIO_FORECAST_RE, text) and not hazard_tags:
        out["urgency"] = "monitor"
        return out

    if phase == "prepare":
        out["urgency"] = "monitor"
        return out

    if mode == "coastal_risk":
        rumor_only = observation_reliability == "social_rumor" or (
            _has(RUMOR_RE, text) and _has(NO_DIRECT_COAST_RE, text)
        )
        if rumor_only:
            out["urgency"] = "monitor"
            return out
        if coastal is True and (
            _has(SHORELINE_ANOMALY_RE, text) or _has(COASTAL_URGENT_RE, text)
        ):
            out["urgency"] = "urgent"
            return out

    if _has(CALM_SIGNAL_RE, combined_text) and not hazard_tags:
        out["urgency"] = "monitor"
        return out

    if phase == "12_72_hours":
        if _has(RESOURCE_RE, text):
            out["urgency"] = "act_now"
            return out
        if (
            _has(REENTRY_RE, text)
            and observation_reliability not in {"social_rumor", "prior_only"}
            and not _has(CALM_SIGNAL_RE, combined_text)
        ):
            out["urgency"] = "act_now"
            return out
        out["urgency"] = "act_now" if hazard_tags else "monitor"
        return out

    if phase in {"first_10_minutes", "10_60_minutes", "1_12_hours", "aftershock_update"}:
        out["urgency"] = "act_now"
        return out

    out["urgency"] = "monitor"
    return out
