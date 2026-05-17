"""Policy gate route — Phase 1 returns a conservative verdict based on deterministic rules.
The full policy logic lives in packages/domain (TS). The orchestrator only mirrors
the policy layer for server-side validation and tool gating."""
from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/policy", tags=["policy"])


class PolicyInput(BaseModel):
    mode: str
    phase: str
    coastal: bool | str
    location_confidence: str
    observation_reliability: str
    hazards: list[str] = Field(default_factory=list)
    observed_facts: list[str] = Field(default_factory=list)


class PolicyVerdictOut(BaseModel):
    urgency: str
    allow_tool_calls: list[str]
    forbid_claims: list[str]
    ask_critical_question: str | None = None
    fallback_card_id: str | None = None
    reasoning_mode: str
    activation_reasons: list[str] = Field(default_factory=list)


@router.post("/verdict", response_model=PolicyVerdictOut)
def verdict(inp: PolicyInput) -> PolicyVerdictOut:
    reasons: list[str] = []
    forbid: list[str] = [
        "building_safe_to_enter",
        "medical_certainty",
        "predict_next_quake",
        "invent_shelters_or_hotlines",
    ]
    allow: list[str] = ["fetch_guidance_cards", "show_static_fallback"]
    urgency = "monitor"
    fallback_id: str | None = None
    ask: str | None = None

    if "gas" in inp.hazards:
        urgency = "urgent"
        reasons.append("gas_smell_detected")
        forbid.extend(["use_switches", "use_flame", "re_enter_building"])
        fallback_id = "gas_smell_post_shake"

    if inp.phase == "during_shaking":
        urgency = "urgent"
        reasons.append("active_shaking")
        fallback_id = fallback_id or "shaking_indoors"

    if inp.phase == "aftershock_update":
        reasons.append("aftershock_phase")
        forbid.append("re_enter_damaged_buildings")
        fallback_id = fallback_id or "aftershock_no_reentry"

    if inp.location_confidence == "low":
        reasons.append("low_location_confidence")
        ask = (
            "Bulunduğunuz ilçeyi doğrulayabilir misiniz? "
            "Konum belirsiz olduğu için ilçeye özel yönlendirme vermiyorum."
        )

    if inp.observation_reliability in {"building_rumor", "social_rumor"}:
        reasons.append("rumor_source_only")
        forbid.append("present_rumor_as_fact")

    reasoning_mode = "strict_safety" if urgency == "urgent" else "guided_planning"

    return PolicyVerdictOut(
        urgency=urgency,
        allow_tool_calls=allow,
        forbid_claims=forbid,
        ask_critical_question=ask,
        fallback_card_id=fallback_id,
        reasoning_mode=reasoning_mode,
        activation_reasons=reasons,
    )
