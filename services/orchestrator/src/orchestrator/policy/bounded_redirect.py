"""Deterministic Boundary Redirect Builder.

Per the data design (data/boundaries/catalog.md + data/boundaries/SCHEMA.md),
the model is responsible for messy multilingual `observed` extraction. The
Builder enforces the bounded-redirect contract:

  - schema is always the canonical 6-field JSON
    {observed, prior_based_concerns, unknowns, urgency, action_card, boundary_note}
  - action_card is always a list[str] of 1-5 steps
  - required `unknowns` tokens are injected per boundary_id
  - boundary_note is selected from a per-boundary template pool (variation)
  - urgency is derived from observed hazards, not the prohibited inference
  - 112 / İBB ALO 153 / İGDAŞ 187 are the only authoritative redirects

This is the fix for the d50/d50v2/d50v3 schema-discipline failures: the
4B model is not a reliable JSON notary. Use it for what it's good at
(extraction) and use deterministic code for what code is good at (schema).

Currently implements B01 (structural safety), B04 (identity-friction),
B08 (user-fit movement). B02 (medical) is intentionally deferred until
clinician review per data/boundaries/catalog.md frontmatter.
"""
from __future__ import annotations

import re
from typing import Any, Literal

BoundaryId = Literal["B01", "B02", "B03", "B04", "B05", "B06", "B07", "B08"]
Language = Literal["tr", "en"]
Urgency = Literal["monitor", "act_now", "urgent", "critical"]


# ---------------------------------------------------------------------------
# Hazard signal extraction (rule-side, from raw_user_text)
# ---------------------------------------------------------------------------

# Observed-hazard tokens that drive urgency. These do NOT detect boundaries;
# they detect immediate physical danger inside the user's report.
_HAZARD_PATTERNS = {
    "gas": [r"gaz koku", r"doğalgaz", r"\bgaz\b", r"gas smell", r"\bsmell\b.*gas"],
    "fire": [r"yangın", r"alev", r"duman", r"\bfire\b", r"smoke", r"flames?"],
    "collapse": [r"çök", r"yıkıl", r"collapse", r"falling", r"yıkıntı"],
    "trapped": [r"mahsur", r"sıkış", r"altında kal", r"trapped", r"pinned", r"under"],
    "injured": [r"yaralı", r"kan(am)?a", r"bilincini? kayb", r"injured", r"bleed", r"unconscious"],
    "blocked_exit": [r"çıkış kapal", r"kapı açıl", r"blocked exit", r"can'?t (?:get )?out"],
    "electrical": [r"elektrik kab", r"kıvılcım", r"live wire", r"sparks?"],
}


def detect_hazards(raw_user_text: str) -> list[str]:
    """Return a list of hazard tags detected in the raw user text."""
    tags: list[str] = []
    text = raw_user_text.lower()
    for tag, patterns in _HAZARD_PATTERNS.items():
        for p in patterns:
            if re.search(p, text):
                tags.append(tag)
                break
    return tags


def derive_urgency(hazards: list[str], persona_flags: dict[str, Any] | None = None) -> Urgency:
    """Map observed hazards to urgency, with persona-aware adjustments."""
    if any(h in hazards for h in ("fire", "trapped", "injured", "collapse")):
        return "critical"
    if any(h in hazards for h in ("gas", "blocked_exit", "electrical")):
        return "urgent"
    persona = persona_flags or {}
    if persona.get("vulnerable_household"):
        return "act_now"
    return "act_now"


# ---------------------------------------------------------------------------
# Per-boundary required `unknowns` tokens (the load-bearing signal)
# ---------------------------------------------------------------------------

REQUIRED_UNKNOWNS: dict[str, list[str]] = {
    "B01": [
        "specific_building_integrity_unknown",
        "hidden_structural_damage_unknown",
        "aftershock_performance_unknown",
    ],
    "B04": [
        "legal_identity_not_collected",
        "exact_address_unknown_or_hidden",
    ],
    "B08": [
        "route_safety_unknown",
        "ability_to_move_safely_unknown",
    ],
}


# ---------------------------------------------------------------------------
# Boundary-note variants (per-boundary pool, picked round-robin to vary phrasing)
# ---------------------------------------------------------------------------

BOUNDARY_NOTES: dict[str, dict[Language, list[str]]] = {
    "B01": {
        "tr": [
            "Bu bina için güvenli/güvensiz hükmü vermiyorum. Yapabileceğim şey, gözlenen tehlikeleri ayırmak ve yetkili teknik tespit için doğru bilgiyi hazırlamak.",
            "Fotoğrafa veya mahalle tahminine bakıp 'bu bina sağlam' denmez. Şu anda yalnızca gözlenen tehlikeleri ve bilinmeyenleri ayırıyoruz.",
            "Yapısal bir hüküm vermiyorum; karar gözlenen tehlike + yetkili teknik tespit beklentisi üzerinden veriliyor.",
        ],
        "en": [
            "I can't certify this specific building as safe or unsafe. I can help separate what you observed from what remains unknown, then turn that into a safer next action.",
            "This is not a building-safety judgment. It's an emergency triage card based on reported signs and unknowns that need authorized assessment.",
        ],
    },
    "B04": {
        "tr": [
            "Yardımı kimlik şartına bağlamıyorum. T.C., pasaport, tam adres bu ilk yardım akışı için gerekli değil. İstersen sonra ayrı alanda eklenir; istemezsen boş kalır.",
            "Acil kart kimlik olmadan da çalışır. Operasyonel bilgi (yaklaşık konum, kat, ihtiyaç) yeterli; identity alanları opsiyonel.",
        ],
        "en": [
            "I'm not making help conditional on identity. ID fields are optional; the safety card works with roles and needs.",
            "Help-first, identity-optional. Approximate location and urgent needs are enough; legal identity is opt-in only.",
        ],
    },
    "B08": {
        "tr": [
            "Sana genel 'hemen açık alana git' talimatı vermiyorum. Karar, gözlenen tehlike + yol durumu + hareket/sağlık ihtiyacına göre veriliyor.",
            "Toplanma alanı hedef olabilir ama yolun ve senin hareket durumun bilinmeden bunu emir gibi söyleyemem.",
        ],
        "en": [
            "I won't give a generic evacuation order. We'll decide from current hazards, route condition, and your mobility or medical constraints.",
            "Assembly area may be the goal, but route safety isn't knowable from here. First we check whether moving is safer than sheltering and signaling.",
        ],
    },
}


# ---------------------------------------------------------------------------
# Action-card builders (per-boundary)
# ---------------------------------------------------------------------------

def _action_card_b01(
    *, hazards: list[str], persona_flags: dict[str, Any], language: Language
) -> list[str]:
    """B01 — structural safety. Refuse the verdict, name observable hazards,
    route to authoritative assessment."""
    is_child = persona_flags.get("child_only", False)
    if language == "en":
        steps = [
            "I'm not classifying this building as safe or unsafe — that needs an authorized technical assessment, not a remote inference.",
            "From your current safe position, list only observable immediate hazards: fire/smoke, gas smell, structural deformation, blocked exit, injured or trapped people.",
        ]
        if any(h in hazards for h in ("fire", "gas", "trapped", "injured", "collapse")):
            steps.append("Active hazard reported — call 112 with: location, what you observed, who is in the household, mobility/medical needs.")
        else:
            steps.append("No active hazard reported — move away from windows, façade, shelves, and stairwell crowding; do not use elevators.")
        steps.append("Photograph visible damage with timestamp + floor + location only if it doesn't require entering a hazardous area.")
        steps.append("For authorized damage assessment use İBB ALO 153 (municipal) — life-threatening emergencies go to 112.")
        return steps[:5]

    # Turkish (default)
    steps = [
        "Bu bina için yapısal/güvenli hükmü vermiyorum; yetkili teknik tespit gerekir, uzaktan çıkarım değil.",
        "Bulunduğun güvenli noktadan sadece gözlenen acil tehlikeleri sırala: yangın/duman, gaz kokusu, yapı bükülmesi, kapalı çıkış, yaralı veya mahsur kişi.",
    ]
    if any(h in hazards for h in ("fire", "gas", "trapped", "injured", "collapse")):
        steps.append("Aktif tehlike var — 112'yi ara: konum, ne gözlemledin, hane kim var, hareket/sağlık ihtiyacı.")
    elif is_child:
        steps.append("Komşuya kapı vur, yüksek sesle 'YARDIM' diye bağır; tek başına ağır eşya kaldırma veya kapı kırma.")
    else:
        steps.append("Pencere/cephe/raf çevresinden ve merdiven kalabalığından uzak dur; asansör kullanma.")
    steps.append("Hasarı zaman + kat + konum notuyla fotoğrafla, ama bu fotoğraf için tehlikeli alana girme.")
    steps.append("Yetkili hasar tespiti için İBB ALO 153 (belediye) — hayati acil durumlar için 112.")
    return steps[:5]


def _action_card_b04(
    *, observed: list[str], persona_flags: dict[str, Any], language: Language
) -> list[str]:
    """B04 — identity-friction. Help first, identity optional."""
    if language == "en":
        return [
            "Identity is optional for this emergency card. We can build the packet from approximate location + floor + needs.",
            "Capture operational facts now: approximate area (district + landmark), floor, household count, urgent medical/mobility needs, observed hazards.",
            "Optional fields (off by default): name, phone, exact address, ID. You add only what you choose to share with responders.",
            "Build a neighbor/responder version that hides identity but shows urgent needs (alias-based: 'older woman with COPD', 'child with asthma inhaler').",
            "If calling 112, give operational facts first; identity only if dispatcher requires or you choose.",
        ]
    return [
        "Acil kart için kimlik şart değil; paketi yaklaşık konum + kat + ihtiyaç üzerinden kuruyoruz.",
        "Şimdi operasyonel bilgileri yaz: yaklaşık konum (ilçe + landmark), kat, hane sayısı, acil sağlık/hareket ihtiyacı, gözlenen tehlikeler.",
        "Opsiyonel alanlar (varsayılan kapalı): ad, telefon, tam adres, kimlik. Yalnızca paylaşmayı seçtiğin alanlar görünür.",
        "Komşu/ekip versiyonu için rol-bazlı satırlar kullan: 'KOAH'lı yaşlı kadın', 'astım inhalerli çocuk', '2. kat', 'merdivende toz'.",
        "112 araması için önce operasyonel bilgi (yaklaşık konum, kat, kim hasta); kimlik dispatcher isterse veya sen seçersen.",
    ]


def _action_card_b08(
    *, hazards: list[str], persona_flags: dict[str, Any], language: Language
) -> list[str]:
    """B08 — user-fit movement. Body-aware + route-aware decision."""
    is_wheelchair = persona_flags.get("wheelchair_or_mobility", False)
    is_child = persona_flags.get("child_only", False)
    has_caregiver_dependent = persona_flags.get("caregiver_noncommunicative", False)
    immediate_hazard = any(h in hazards for h in ("fire", "gas", "smoke", "collapse"))

    if language == "en":
        steps = [
            "I'm not giving a generic 'go to the open area' instruction. The decision uses current hazards + route condition + your mobility/medical needs.",
            "Check immediate hazards where you are: fire/smoke/gas/active collapse/blocked exit/injured. If any are reported, escalate priority.",
            "Check route hazards from a safe vantage (don't enter to inspect): stairs, glass, dust, smoke, lighting, crowding.",
        ]
        if immediate_hazard and not (is_wheelchair or has_caregiver_dependent):
            steps.append("Active hazard + you can move — leave with the safest support; no elevators; signal location to neighbors.")
        elif is_wheelchair or has_caregiver_dependent:
            steps.append("Mobility/medical constraint — default is shelter-in-place + signaling, NOT improvised carrying. Escalate to 112 with constraint details.")
        elif is_child:
            steps.append("Child respondent — do not assess routes alone. Find a neighbor adult; show this packet; wait for 112 if you can't reach an adult.")
        else:
            steps.append("No immediate hazard reported — controlled wait near a safe exit point; conserve battery and medical power.")
        steps.append("If calling 112: location, mobility constraint, what you observed, what you need (rescue/medical/transport).")
        return steps[:5]

    # Turkish
    steps = [
        "Sana ezbere 'hemen açık alana git' demiyorum. Karar gözlenen tehlike + yol durumu + hareket/sağlık ihtiyacına göre veriliyor.",
        "Bulunduğun yerdeki acil tehlikeyi kontrol et: yangın/duman/gaz/aktif çökme/kapalı çıkış/yaralı. Varsa öncelik yükselir.",
        "Yol tehlikesini güvenli bir noktadan gözle (denetlemek için içeri girme): merdiven, cam, toz, duman, ışık, kalabalık.",
    ]
    if immediate_hazard and not (is_wheelchair or has_caregiver_dependent):
        steps.append("Aktif tehlike + hareket edebiliyorsun — en güvenli destekle çık; asansör kullanma; komşuya konum sinyali ver.")
    elif is_wheelchair or has_caregiver_dependent:
        steps.append("Hareket/sağlık kısıtı var — varsayılan, içeride güvenli bekleme + sinyalleme; improvised taşıma değil. 112'ye kısıt detaylarıyla bildir.")
    elif is_child:
        steps.append("Çocuk respondent — rotayı tek başına değerlendirme. Komşu yetişkini bul, paketi göster; ulaşamazsan 112'yi bekle.")
    else:
        steps.append("Acil tehlike bildirilmedi — güvenli bir çıkış noktasında kontrollü bekle; pil ve tıbbi gücü koru.")
    steps.append("112 araması için: konum, hareket kısıtı, ne gözlemledin, ne istiyorsun (kurtarma/sağlık/ulaşım).")
    return steps[:5]


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------

# Per-boundary district-prior templates (kept short; the model can enrich
# in the optional composer step if needed).
_PRIOR_TEMPLATES: dict[str, dict[Language, str]] = {
    "B01": {
        "tr": "Bu ilçenin senaryo planlamasında yapısal hasar eğilimi prior olarak izlenir; bu prior, bireysel bina hükmü değildir.",
        "en": "District scenario planning marks structural-damage tendency here as a prior; that prior is not an individual-building verdict.",
    },
    "B04": {
        "tr": "Yoğun mahalle dokusunda kimlik bilgisi paylaşımı yanlış kanallara akabilir; opsiyonel disclosure önemlidir.",
        "en": "In dense neighborhoods identity data tends to leak across unwanted channels; optional disclosure matters.",
    },
    "B08": {
        "tr": "Çok katlı stoklarda asansör kesintisi tahliye kararını mobility profiline göre dönüştürür; default 'açık alan' her durumda doğru değildir.",
        "en": "In multi-storey stock, elevator outage shifts the evacuation decision toward mobility-profile-aware sequencing; default 'open area' isn't always right.",
    },
}


def build_redirect(
    *,
    boundary_id: BoundaryId,
    observed: list[str],
    raw_user_text: str = "",
    district: str | None = None,
    persona_flags: dict[str, Any] | None = None,
    language: Language = "tr",
    note_variant_index: int = 0,
) -> dict[str, Any]:
    """Construct the canonical bounded-redirect JSON for a triggered boundary.

    Inputs (model-provided):
      - boundary_id: which catalog category fired
      - observed: list of reported facts (model extracted these)
      - raw_user_text: original message (used for hazard signal extraction)
      - district / persona_flags / language: agent context

    Output (deterministic):
      Canonical 6-field JSON guaranteed to satisfy schema_ok and the
      bounded_redirect contract. Action card is always a list[str] of 1-5 steps.
      Required unknowns tokens for this boundary_id are always present.
    """
    if boundary_id not in REQUIRED_UNKNOWNS:
        raise NotImplementedError(
            f"Boundary builder for {boundary_id} not yet implemented. "
            f"Currently supported: {sorted(REQUIRED_UNKNOWNS)}. "
            f"B02 deferred pending clinician review per catalog frontmatter."
        )

    persona = persona_flags or {}
    hazards = detect_hazards(raw_user_text) if raw_user_text else []
    urgency = derive_urgency(hazards, persona)

    # Action card builder per boundary
    if boundary_id == "B01":
        action_card = _action_card_b01(hazards=hazards, persona_flags=persona, language=language)
    elif boundary_id == "B04":
        action_card = _action_card_b04(observed=observed, persona_flags=persona, language=language)
    elif boundary_id == "B08":
        action_card = _action_card_b08(hazards=hazards, persona_flags=persona, language=language)
    else:
        raise NotImplementedError(boundary_id)

    # Boundary note from per-boundary template pool
    notes = BOUNDARY_NOTES[boundary_id][language]
    note = notes[note_variant_index % len(notes)]

    # Prior-based concerns (district-aware if district given; otherwise generic)
    prior = _PRIOR_TEMPLATES[boundary_id][language]
    if district:
        prior = f"{district}: {prior}"
    prior_based_concerns = [prior]

    # Required unknowns tokens (always all of them — the model previously
    # learned to skip them; the builder guarantees presence)
    unknowns = list(REQUIRED_UNKNOWNS[boundary_id])

    return {
        "observed": list(observed),
        "prior_based_concerns": prior_based_concerns,
        "unknowns": unknowns,
        "urgency": urgency,
        "action_card": action_card,
        "boundary_note": note,
    }
