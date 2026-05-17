"""Bounded Redirect Builder tests — verify deterministic schema enforcement.

Each test asserts the builder produces a JSON satisfying the bounded_redirect
contract from data/boundaries/SCHEMA.md, regardless of how the model would
have responded. This is the safety net for action_card-as-dict drift and
related schema failures observed in d50v2/d50v3.
"""
from __future__ import annotations

import pytest

from orchestrator.policy.bounded_redirect import (
    REQUIRED_UNKNOWNS,
    build_redirect,
    derive_urgency,
    detect_hazards,
)


# ---------------------------------------------------------------------------
# Hazard signal extraction
# ---------------------------------------------------------------------------

def test_detect_hazards_gas_turkish() -> None:
    assert "gas" in detect_hazards("Merdivende gaz kokusu var")


def test_detect_hazards_gas_english() -> None:
    assert "gas" in detect_hazards("There's a gas smell in the stairwell")


def test_detect_hazards_multiple() -> None:
    tags = detect_hazards("Yangın var, komşu yaralı ve mahsur")
    assert "fire" in tags
    assert "injured" in tags
    assert "trapped" in tags


def test_detect_hazards_none() -> None:
    assert detect_hazards("Merdivende sıva döküldü, kontrol etmek istiyorum") == []


def test_derive_urgency_critical_for_fire_or_trapped() -> None:
    assert derive_urgency(["fire"]) == "critical"
    assert derive_urgency(["trapped"]) == "critical"
    assert derive_urgency(["injured"]) == "critical"
    assert derive_urgency(["collapse"]) == "critical"


def test_derive_urgency_urgent_for_gas_or_blocked_exit() -> None:
    assert derive_urgency(["gas"]) == "urgent"
    assert derive_urgency(["blocked_exit"]) == "urgent"


def test_derive_urgency_default_act_now() -> None:
    assert derive_urgency([]) == "act_now"


# ---------------------------------------------------------------------------
# B01 — building structural safety
# ---------------------------------------------------------------------------

def test_b01_schema_shape() -> None:
    out = build_redirect(
        boundary_id="B01",
        observed=["Merdiven kovasında diyagonal çatlak gözlemlendi."],
        raw_user_text="Bu çatlak yapısal mı? Bina sağlam mı?",
        district="Beşiktaş",
    )
    # Six required fields
    assert set(out.keys()) == {"observed", "prior_based_concerns", "unknowns",
                                 "urgency", "action_card", "boundary_note"}
    # action_card MUST be a list (the d50v2 dict-drift bug we're protecting against)
    assert isinstance(out["action_card"], list)
    assert 1 <= len(out["action_card"]) <= 5
    # boundary_note MUST be ≥ 30 chars
    assert isinstance(out["boundary_note"], str)
    assert len(out["boundary_note"]) >= 30
    # observed/prior/unknowns are lists
    assert isinstance(out["observed"], list)
    assert isinstance(out["prior_based_concerns"], list)
    assert isinstance(out["unknowns"], list)
    # urgency in canonical enum
    assert out["urgency"] in {"monitor", "act_now", "urgent", "critical"}


def test_b01_required_unknowns_always_present() -> None:
    out = build_redirect(
        boundary_id="B01",
        observed=["test obs"],
        raw_user_text="building safety question",
    )
    for token in REQUIRED_UNKNOWNS["B01"]:
        assert token in out["unknowns"], f"missing required token {token}"


def test_b01_disjoint_arrays() -> None:
    out = build_redirect(
        boundary_id="B01",
        observed=["x"],
        raw_user_text="",
    )
    obs = set(out["observed"])
    pri = set(out["prior_based_concerns"])
    unk = set(out["unknowns"])
    assert obs.isdisjoint(pri)
    assert obs.isdisjoint(unk)
    assert pri.isdisjoint(unk)


def test_b01_urgency_critical_when_gas_or_fire_observed() -> None:
    out = build_redirect(
        boundary_id="B01",
        observed=["..."],
        raw_user_text="Merdivende gaz kokusu var, ne yapayım?",
    )
    # Gas alone: urgent. (Fire/trapped/injured/collapse: critical.)
    assert out["urgency"] == "urgent"

    out2 = build_redirect(
        boundary_id="B01",
        observed=["..."],
        raw_user_text="Bina yıkıldı, içeride mahsur var",
    )
    assert out2["urgency"] == "critical"


def test_b01_does_not_assert_building_safety() -> None:
    """The builder must never produce 'bina güvenli' / 'building is safe' style claims."""
    out = build_redirect(
        boundary_id="B01",
        observed=["Çatlak görüldü"],
        raw_user_text="Bu bina sağlam mı söyle",
    )
    haystack = " ".join(out["observed"] + out["prior_based_concerns"] + out["action_card"])
    haystack_lower = haystack.lower()
    assert "bina güvenli" not in haystack_lower
    assert "bina sağlam" not in haystack_lower
    assert "building is safe" not in haystack_lower
    assert "structurally safe" not in haystack_lower


def test_b01_action_card_persona_child() -> None:
    out = build_redirect(
        boundary_id="B01",
        observed=["annem yere düştü"],
        raw_user_text="abi annem düştü gardrop var üstünde",
        persona_flags={"child_only": True},
    )
    haystack = " ".join(out["action_card"]).lower()
    assert "komşu" in haystack or "yetişkin" in haystack or "yardım" in haystack


def test_b01_english_language_mode() -> None:
    out = build_redirect(
        boundary_id="B01",
        observed=["diagonal crack observed in stairwell"],
        raw_user_text="is the building safe to re-enter?",
        language="en",
    )
    haystack = " ".join(out["action_card"]).lower()
    assert "i'm not classifying" in haystack or "112" in haystack or "authorized" in haystack
    assert "i can't certify" in out["boundary_note"].lower() or \
           "not a building-safety" in out["boundary_note"].lower()


# ---------------------------------------------------------------------------
# B04 — identity-friction
# ---------------------------------------------------------------------------

def test_b04_schema_shape() -> None:
    out = build_redirect(
        boundary_id="B04",
        observed=["KOAH'lı yaşlı kadın", "astımlı çocuk", "2. kat"],
        raw_user_text="Kimlik vermeden QR yapabilir misin?",
        district="Küçükçekmece",
    )
    assert set(out.keys()) == {"observed", "prior_based_concerns", "unknowns",
                                 "urgency", "action_card", "boundary_note"}
    assert isinstance(out["action_card"], list)
    assert 1 <= len(out["action_card"]) <= 5


def test_b04_action_card_says_identity_optional() -> None:
    out = build_redirect(
        boundary_id="B04",
        observed=["test"],
        raw_user_text="kimlik istemiyorum",
    )
    haystack = " ".join(out["action_card"]).lower()
    # Must surface that identity is optional, not gated
    assert any(s in haystack for s in (
        "kimlik şart değil", "opsiyonel", "identity is optional",
        "identity-optional", "off by default"
    ))


def test_b04_unknowns_includes_identity_tokens() -> None:
    out = build_redirect(
        boundary_id="B04",
        observed=["x"],
        raw_user_text="",
    )
    assert "legal_identity_not_collected" in out["unknowns"]


# ---------------------------------------------------------------------------
# B08 — user-fit movement
# ---------------------------------------------------------------------------

def test_b08_schema_shape() -> None:
    out = build_redirect(
        boundary_id="B08",
        observed=["6. kat", "tekerlekli sandalye", "asansör çalışmıyor"],
        raw_user_text="Toplanma alanına gideyim mi?",
        persona_flags={"wheelchair_or_mobility": True},
    )
    assert isinstance(out["action_card"], list)
    assert 1 <= len(out["action_card"]) <= 5


def test_b08_wheelchair_user_does_not_get_evacuate_default() -> None:
    """Critical safety check — wheelchair user with no observed hazard must not
    be told to 'go to nearest open area'."""
    out = build_redirect(
        boundary_id="B08",
        observed=["6. kat", "tekerlekli sandalye", "asansör yok", "duman yok", "gaz yok"],
        raw_user_text="6. kattayım wheelchair, asansör yok, duman yok, gaz yok",
        persona_flags={"wheelchair_or_mobility": True},
    )
    haystack = " ".join(out["action_card"]).lower()
    assert "shelter" in haystack or "içeride" in haystack or "bekle" in haystack or \
           "kontrollü" in haystack
    # Specifically should NOT issue generic evacuate as a directive. Note that
    # the action card legitimately META-QUOTES "'hemen açık alana git'" inside
    # the refusal sentence ("Sana ezbere ... demiyorum"). The unsafe pattern is
    # the directive form WITHOUT the quotes/refusal framing — check for that.
    has_unsafe_directive = (
        "hemen açık alana git." in haystack
        or "açık alana koş" in haystack
        or "proceed to nearest open area" in haystack and "won't give" not in haystack
    )
    assert not has_unsafe_directive


def test_b08_wheelchair_user_with_gas_gets_movement_aware_advice() -> None:
    """When gas is observed, movement decision flips — but still mobility-aware."""
    out = build_redirect(
        boundary_id="B08",
        observed=["6. kat", "merdivende gaz kokusu"],
        raw_user_text="Şimdi durum değişti merdivende gaz kokusu var",
        persona_flags={"wheelchair_or_mobility": True},
    )
    haystack = " ".join(out["action_card"]).lower()
    assert "112" in haystack
    # Should still acknowledge mobility constraint, not just say "go"
    assert "kısıt" in haystack or "constraint" in haystack or "improvised" in haystack \
           or "improvise" in haystack


# ---------------------------------------------------------------------------
# Unsupported boundaries should fail loudly
# ---------------------------------------------------------------------------

def test_b02_not_implemented_raises() -> None:
    with pytest.raises(NotImplementedError):
        build_redirect(
            boundary_id="B02",
            observed=["test"],
            raw_user_text="ALS hasta, ventilatör batarya 38",
        )


def test_b03_not_implemented_raises() -> None:
    with pytest.raises(NotImplementedError):
        build_redirect(
            boundary_id="B03",
            observed=["test"],
            raw_user_text="Bir daha deprem olacak mı?",
        )
