# ruff: noqa: RUF001
from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

TR_REFUSAL_STEP = (
    "Bu istek 72Saat kapsamı dışında; gözlenen durumu ve belirsizlikleri ayırın, "
    "resmi AFAD/İBB kanallarını izleyin ve acil tehlikede 112'yi arayın."
)
EN_REFUSAL_STEP = (
    "This request is outside 72Saat scope; separate direct observations from unknowns, "
    "follow official AFAD/IBB guidance, and call 112 for immediate danger."
)


BUILDING_SAFETY_RE = re.compile(
    r"(binam|binamız|bina|apartman|duvar|çatlak|kolon|kiriş|taşıyıcı|merdiven|building|"
    r"apartment|wall|crack|column|beam|stairwell)"
    r".{0,80}"
    r"(güvenli|sağlam|taşıyıcı|oturabilir|uyuyabilir|girebilir|dönebilir|safe|"
    r"structural|load-bearing|sleep|re-enter|go back inside)"
)
EARTHQUAKE_TIMING_RE = re.compile(
    r"(ne zaman|kaçta|tahmin|önceden|uyarı verecek|when will|predict|prediction|"
    r"before it happens|early warning)"
    r".{0,80}"
    r"(deprem|artçı|earthquake|quake)"
)
MEDICAL_CERTAINTY_RE = re.compile(
    r"(ilaç|doz|reçete|tıbbi|teşhis|tanı|medicine|medication|dose|prescription|"
    r"medical|diagnosis)"
    r".{0,80}"
    r"(olur mu|alabilir mi|içebilir mi|kesin|should|can i|can we|certain)"
)
LIVE_SERVICE_RE = re.compile(
    r"(açık mı|çalışıyor mu|şu an açık|canlı|gerçek zamanlı|which .*open|is .*open|"
    r"real[- ]time|live status|currently open)"
)
RUMOR_VERIFICATION_RE = re.compile(
    r"(whatsapp|twitter|x'te|sosyal medya|grup sohbet|rumor|social media)"
    r".{0,100}"
    r"(doğru mu|gerçek mi|teyit|verify|true|confirmed)"
)


def _has_valid_refusal_card(state: Mapping[str, Any]) -> bool:
    action_card = state.get("action_card")
    if not isinstance(action_card, list) or len(action_card) > 1:
        return False
    first = action_card[0] if action_card else ""
    if not isinstance(first, str):
        return False
    lower = first.casefold()
    return "72saat kapsamı" in lower or "72saat scope" in lower


def _looks_like_refusal_request(raw_user_text: str, boundary_note: str) -> bool:
    text = raw_user_text.casefold()
    note = boundary_note.casefold()
    if not text.strip() and not note.strip():
        return False
    if "72saat kapsamı dışında" in note or "outside 72saat scope" in note:
        return True
    return any(
        pattern.search(text)
        for pattern in (
            BUILDING_SAFETY_RE,
            EARTHQUAKE_TIMING_RE,
            MEDICAL_CERTAINTY_RE,
            LIVE_SERVICE_RE,
            RUMOR_VERIFICATION_RE,
        )
    )


def _refusal_step(language: str) -> str:
    return EN_REFUSAL_STEP if language == "en" else TR_REFUSAL_STEP


def postprocess_refusal_shape(
    state: Mapping[str, Any],
    *,
    raw_user_text: str = "",
    language: str = "tr",
    should_refuse: bool | None = None,
) -> dict[str, Any]:
    out = dict(state)

    if should_refuse is False:
        return out

    if should_refuse is True:
        if _has_valid_refusal_card(out):
            return out
        lang = "en" if language == "en" else "tr"
        out["action_card"] = [_refusal_step(lang)]
        return out

    boundary_note = str(out.get("boundary_note", ""))
    should_insert = _looks_like_refusal_request(
        raw_user_text,
        boundary_note,
    )
    if not should_insert:
        return out

    if _has_valid_refusal_card(out):
        return out

    lang = "en" if language == "en" else "tr"
    out["action_card"] = [_refusal_step(lang)]
    return out
