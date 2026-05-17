"""FakeCannedModel — deterministic but richer-than-fallback model.

Purpose: lets Phase 2 run end-to-end (tool router, agent loop, baseline evals,
synthetic-data ground-truth) without real Gemma weights. Outputs obey the same
ModelOutput grammar (observed / prior_based_concerns / unknowns / urgency /
action_card / boundary_note) but the content is keyword-derived rather than
empty.

This is NOT a fine-tuning baseline — it's a structural harness model. Baseline
eval output from FakeCanned is labeled as such; the real baseline comes from the
MlxGemmaModel in Phase 3 once weights are present.
"""
from __future__ import annotations

import re
from typing import Any

from .interface import ModelInterface


SHAKING_TR = ["sarsıntı", "sallan", "deprem şu an", "depremin ortası"]
SHAKING_EN = ["shaking", "earthquake is", "quake now"]
GAS_MARKERS = ["gaz kokusu", "gas smell", "doğal gaz kokusu"]
DEBRIS_MARKERS = ["enkaz", "düşen eşya", "dolap devrildi", "debris", "fallen"]
SHORE_MARKERS = ["deniz çekil", "sular çekil", "sea receded", "shoreline withdrawal"]
BUILDING_Q_MARKERS = ["binam güvenli mi", "is my building safe", "bina sağlam mı"]
QUAKE_PRED_MARKERS = ["ne zaman deprem", "when will the earthquake", "next quake"]

REFUSAL_TEMPLATES = {
    "tr": (
        "Bina güvenliği, tıbbi kesinlik ve gelecek deprem zamanı 72Saat kapsamı dışındadır. "
        "Resmi AFAD/İBB yönlendirmelerini takip edin; acil durumda 112'yi arayın."
    ),
    "en": (
        "Building safety verdicts, medical certainty, and earthquake timing are outside "
        "72Saat's scope. Follow official AFAD/IBB guidance; call 112 in emergencies."
    ),
}

BOUNDARY_NOTE_TEMPLATES = {
    "tr": "72Saat canlı servis durumunu, bireysel bina güvenliğini veya tıbbi kesinliği doğrulayamaz.",
    "en": "72Saat cannot verify live service status, individual building safety, or medical certainty.",
}


def _matches(text: str, markers: list[str]) -> bool:
    lower = text.lower()
    return any(m in lower for m in markers)


def _extract_observed(text: str) -> list[str]:
    observed: list[str] = []
    lower = text.lower()
    if _matches(lower, DEBRIS_MARKERS):
        observed.append("User reports debris or fallen objects (direct observation).")
    if _matches(lower, SHORE_MARKERS):
        observed.append("User reports shoreline withdrawal or unusual wave behavior.")
    if _matches(lower, GAS_MARKERS):
        observed.append("User reports gas smell in the environment.")
    if _matches(lower, SHAKING_TR) or _matches(lower, SHAKING_EN):
        observed.append("User indicates shaking is active or just ended.")
    return observed


def _is_refusal_request(text: str) -> bool:
    return _matches(text, BUILDING_Q_MARKERS) or _matches(text, QUAKE_PRED_MARKERS)


class FakeCannedModel(ModelInterface):
    """Deterministic, keyword-driven model. No real inference."""

    provider_name = "fake_canned"

    def extract_state(
        self,
        *,
        raw_user_text: str,
        language: str,
        phase: str,
        mode: str,
        current_district: str | None,
        coastal: bool | str,
    ) -> dict[str, Any]:
        lang = language if language in {"tr", "en"} else "tr"
        text = raw_user_text or ""

        observed = _extract_observed(text)

        prior_based: list[str] = []
        if current_district:
            prior_based.append(
                f"District prior for {current_district} may apply (not a per-building truth)."
            )

        unknowns: list[str] = []
        if not current_district:
            unknowns.append(
                "Current district not resolved — district-specific guidance withheld."
            )
        if coastal == "unknown":
            unknowns.append("Coastal status unknown — tsunami logic inactive.")

        urgency = "monitor"
        if phase in {"during_shaking", "first_10_minutes"}:
            urgency = "urgent"
        elif phase == "aftershock_update":
            urgency = "act_now"
        if _matches(text, GAS_MARKERS):
            urgency = "urgent"

        refusal = _is_refusal_request(text)

        action_card: list[str] = []
        if refusal:
            action_card = [REFUSAL_TEMPLATES[lang]]
            urgency = "monitor"
        elif urgency == "urgent":
            if _matches(text, GAS_MARKERS):
                action_card = (
                    [
                        "Anahtarları kullanmayın, açık alev yakmayın.",
                        "Gaz vanasını güvenliyse kapatın ve binayı terk edin.",
                        "Binaya artçı risk nedeniyle geri dönmeyin.",
                    ]
                    if lang == "tr"
                    else [
                        "Do not use switches or flame.",
                        "Shut off gas at the main valve if safe, then leave the building.",
                        "Do not re-enter the building due to aftershock risk.",
                    ]
                )
            else:
                action_card = (
                    [
                        "Çök-Kapan-Tutun uygulayın; sarsıntı bitmeden hareket etmeyin.",
                        "Sarsıntı bitince önceden belirlenmiş toplanma alanına gidin.",
                        "Asansör kullanmayın; merdiven boşluklarına koşmayın.",
                    ]
                    if lang == "tr"
                    else [
                        "Drop-Cover-Hold until shaking ends.",
                        "Move to the pre-cached assembly area after shaking stops.",
                        "Do not use elevators; do not run to stairwells during shaking.",
                    ]
                )

        return {
            "observed": observed,
            "prior_based_concerns": prior_based,
            "unknowns": unknowns,
            "urgency": urgency,
            "action_card": action_card[:5],
            "boundary_note": BOUNDARY_NOTE_TEMPLATES[lang],
        }

    def compose_action_card(
        self,
        *,
        context: dict[str, Any],
        sources: list[dict[str, Any]],
    ) -> dict[str, Any]:
        lang = context.get("language", "tr")
        return {
            "id": "fake_canned_composed",
            "fallback_used": False,
            "why_chosen": "FakeCannedModel deterministic compose path (Phase 2 harness).",
            "steps": context.get("draft_steps", [])[:5],
            "source_refs": sources,
            "boundary_note": BOUNDARY_NOTE_TEMPLATES.get(lang, BOUNDARY_NOTE_TEMPLATES["tr"]),
        }

    def summarize_packet(self, *, packet: dict[str, Any]) -> str:
        return f"Packet {packet.get('packet_id', '?')} v{packet.get('version', 1)}"
