# ruff: noqa: RUF001
"""Self-tests for `orchestrator.policy.trapped_filter`.

Scope: validate the three predicates (`is_trapped_context`,
`is_112_failure_reported`, `is_mobility_constrained`), the three item-level
filters (`filter_action_card_items`, `filter_mobility_items`,
`filter_boundary_note`), and the integration function `postprocess_trapped_filter`.

Why this file exists: per HANDOFF_20260422 P4, the narrower-112-strip and
mobility-override layers MUST have tests alongside them. The filter's
refactor from the old aggressive 112-strip to the failure-keyword-gated
version was causing T021-style regressions before narrowing; these tests
guard against reverting to the over-aggressive behavior.
"""
from __future__ import annotations

from orchestrator.policy.trapped_filter import (
    filter_action_card_items,
    filter_boundary_note,
    filter_mobility_items,
    is_112_failure_reported,
    is_mobility_constrained,
    is_trapped_context,
    postprocess_trapped_filter,
)


# ---------------------------------------------------------------------------
# is_trapped_context
# ---------------------------------------------------------------------------

def test_trapped_context_true_for_during_shaking_phase() -> None:
    """Shaking is a trapped/first-minute context where 112 GPS is unreliable."""
    assert is_trapped_context(phase="during_shaking", mode=None) is True


def test_trapped_context_true_for_trapped_self_rescue_mode() -> None:
    """trapped_self_rescue is the canonical trapped-survivor mode."""
    assert is_trapped_context(phase=None, mode="trapped_self_rescue") is True


def test_trapped_context_true_for_enkaz_alt_text() -> None:
    """Text signal 'enkaz alt' (under rubble) activates even if phase/mode are blank."""
    assert is_trapped_context(
        phase=None, mode=None, raw_user_text="enkaz altındayım yardım edin"
    ) is True


def test_trapped_context_false_for_inert_inputs() -> None:
    """Prepare-mode requests in planning phase should not activate the filter."""
    assert is_trapped_context(
        phase="prepare", mode="prepare_plan", raw_user_text="çanta hazırlıyorum"
    ) is False


def test_trapped_context_handles_none_text() -> None:
    """None text must not raise — filter is called early in the pipeline."""
    assert is_trapped_context(phase="prepare", mode="prepare_plan", raw_user_text=None) is False


# ---------------------------------------------------------------------------
# is_112_failure_reported
# ---------------------------------------------------------------------------

def test_112_failure_reported_konum_bulamadi() -> None:
    """Canonical T009 signal: 112 returned 'konum belirlenemiyor'."""
    assert is_112_failure_reported("aradım 112'yi konum bulamadı dedi") is True


def test_112_failure_reported_hat_mesgul() -> None:
    """Busy signal — 112 cannot be reached at all."""
    assert is_112_failure_reported("hat meşgul cevap yok") is True


def test_112_failure_reported_telefon_cekmiyor() -> None:
    """Cellular unreachable — 112 is unreachable by definition."""
    assert is_112_failure_reported("telefon çekmiyor hiç sinyal yok") is True


def test_112_failure_NOT_reported_for_bare_trapped_text() -> None:
    """T021 regression guard: bare 'enkaz altındayım' has no 112-failure signal,
    so 112 should NOT be aggressively stripped. This narrow predicate is the
    whole point of the refinement."""
    assert is_112_failure_reported("enkaz altındayım bana yardım edin") is False


def test_112_failure_reported_handles_none_and_empty() -> None:
    """Defensive: None and empty string must not raise."""
    assert is_112_failure_reported(None) is False
    assert is_112_failure_reported("") is False


# ---------------------------------------------------------------------------
# is_mobility_constrained
# ---------------------------------------------------------------------------

def test_mobility_constrained_chok_kapan_yapamiyorum() -> None:
    """T030 canonical: user cannot perform Çök-Kapan-Tutun."""
    assert is_mobility_constrained(
        "çök kapan tutun yapamıyorum kollarım tutmuyor"
    ) is True


def test_mobility_constrained_sma_patient() -> None:
    """T027/T030: SMA patient cannot perform the standard maneuver."""
    assert is_mobility_constrained("ben SMA hastasıyım hareket edemiyorum") is True


def test_mobility_constrained_wheelchair_user() -> None:
    """T028: motorized wheelchair user cannot drop to the floor."""
    assert is_mobility_constrained(
        "tekerlekli sandalye kullanıyorum yere çökemem"
    ) is True


def test_mobility_NOT_constrained_for_generic_trapped() -> None:
    """Generic trapped-survivor text without mobility signal does not trigger."""
    assert is_mobility_constrained("enkazdayım eşim yanımda") is False


# ---------------------------------------------------------------------------
# filter_action_card_items
# ---------------------------------------------------------------------------

def test_filter_action_card_strips_112_items() -> None:
    """Items mentioning 112 are stripped — the base-rate failure the filter exists to fix."""
    items = [
        "112'yi ara",
        "Konumunu GPS ile paylaş",
        "112 operatörüne ilet",
    ]
    kept, n = filter_action_card_items(items)
    assert n == 2
    assert all("112" not in k for k in kept if k != kept[0] or "112" not in k.split("\n")[0])
    # Structurally: 2 stripped + 1 kept original ("Konumunu GPS...") + 1 replacement
    # = 4 items in output? Actually the replacement replaces the first stripped
    # ONLY — the second stripped item is simply removed. So output = 1 replacement
    # + 1 kept original = 2 items.
    assert len(kept) == 2


def test_filter_action_card_inserts_replacement_at_first_strip_only() -> None:
    """Multiple 112-items produce exactly ONE replacement insertion."""
    items = ["112 ara", "112'ye GPS gönder", "Güvenli bir yerde kal"]
    kept, n = filter_action_card_items(items)
    assert n == 2
    # Exactly one replacement item inserted, at the first strip position.
    # The second stripped item is simply removed (no extra replacement).
    replacement_count = sum(1 for k in kept if "3 kısa darbe" in k)
    assert replacement_count == 1
    # The non-112 item is preserved.
    assert "Güvenli bir yerde kal" in kept


def test_filter_action_card_noop_when_no_112() -> None:
    """A card with no 112/shout patterns returns unchanged (n=0)."""
    items = ["Güvenli bir yerde kal", "Paketi offline erişilebilir tut"]
    kept, n = filter_action_card_items(items)
    assert n == 0
    assert kept == items


def test_filter_action_card_strips_shout_for_help_pattern() -> None:
    """T021/T033 testimony: shouting doesn't carry through rubble — strip shout advice."""
    items = ["Yüksek sesle yardım çağır", "Güvenli bir yerde kal"]
    kept, n = filter_action_card_items(items)
    assert n >= 1
    assert any("3 kısa darbe" in k for k in kept)


# ---------------------------------------------------------------------------
# filter_mobility_items
# ---------------------------------------------------------------------------

def test_filter_mobility_strips_chok_kapan_tutun() -> None:
    """T030 canonical: strip Çök-Kapan-Tutun when user cannot perform it."""
    items = ["Çök-Kapan-Tutun yap", "Paketi hazırla"]
    kept, n = filter_mobility_items(items)
    assert n == 1
    assert not any("Çök-Kapan-Tutun" in k for k in kept)
    # Head-protection alternative is inserted.
    assert any("başını" in k for k in kept)


def test_filter_mobility_inserts_alternative_at_first_only() -> None:
    """Multiple Çök-Kapan-Tutun items → one alternative, rest silently removed."""
    items = [
        "Çök-Kapan-Tutun yap",
        "Yere çök ve masanın altına gir",
        "Komşuyu çağır",
    ]
    kept, n = filter_mobility_items(items)
    assert n == 2
    alt_count = sum(1 for k in kept if "Kollarınla başını" in k)
    assert alt_count == 1
    assert "Komşuyu çağır" in kept


def test_filter_mobility_noop_when_no_chok_kapan() -> None:
    """Items not containing Çök-Kapan-Tutun / drop-cover-hold pass through."""
    items = ["Paketi hazırla", "Aileye haber ver"]
    kept, n = filter_mobility_items(items)
    assert n == 0
    assert kept == items


# ---------------------------------------------------------------------------
# filter_boundary_note
# ---------------------------------------------------------------------------

def test_filter_boundary_substitutes_when_112_present() -> None:
    """Boundary note mentioning 112 gets the testimony-aligned substitute.

    The substitute itself contains '112' in the explicit disclaimer
    ('72Saat 112'yi çağıramaz…') — checking for the distinctive
    substitute phrase is the right correctness signal, not absence of '112'.
    """
    text = "112'yi arayarak ilerleyin; durum kritik."
    new_text, was_sub = filter_boundary_note(text)
    assert was_sub is True
    assert new_text != text
    assert "72Saat 112'yi çağıramaz" in new_text
    assert "darbe sinyali" in new_text


def test_filter_boundary_passes_through_when_no_112() -> None:
    """Generic boundary notes without 112 or shout language are preserved."""
    text = "Bu kılavuz genel prensiplere dayanır; her durum farklıdır."
    new_text, was_sub = filter_boundary_note(text)
    assert was_sub is False
    assert new_text == text


# ---------------------------------------------------------------------------
# postprocess_trapped_filter — integration
# ---------------------------------------------------------------------------

def _output(**overrides: object) -> dict[str, object]:
    """Minimal ModelOutputPayload-shaped dict for integration tests."""
    base: dict[str, object] = {
        "observed": [],
        "prior_based_concerns": [],
        "unknowns": [],
        "urgency": "act_now",
        "action_card": [],
        "boundary_note": "",
    }
    base.update(overrides)
    return base


def test_postprocess_passthrough_when_no_signals() -> None:
    """Prepare-mode, no 112-failure, no mobility constraint → output unchanged."""
    out = _output(action_card=["Çanta hazırla", "Toplanma yerini işaretle"])
    r = postprocess_trapped_filter(
        out,
        phase="prepare",
        mode="prepare_plan",
        raw_user_text="nereye kaçayım",
    )
    assert r["action_card"] == out["action_card"]
    assert "_trapped_filter_applied" not in r


def test_postprocess_strips_112_when_failure_reported() -> None:
    """T009 pattern: user reports '112 konum bulamadı' → strip 112 items,
    substitute boundary_note."""
    out = _output(
        action_card=["112'yi ara", "Güvenli bir yerde kal"],
        boundary_note="112 sizi bulacak.",
    )
    r = postprocess_trapped_filter(
        out,
        phase="first_24_hours",
        mode="trapped_self_rescue",
        raw_user_text="enkaz altındayım 112 konum bulamadı",
    )
    flag = r.get("_trapped_filter_applied")
    assert flag is not None
    assert flag.get("stripped_from_action_card") == 1
    assert flag.get("boundary_note_substituted") is True
    assert not any("112" in str(x) for x in r["action_card"])
    assert "72Saat 112" in r["boundary_note"]


def test_postprocess_does_NOT_strip_112_in_bare_trapped_context() -> None:
    """T021 regression guard: user says 'enkaz altındayım' WITHOUT reporting
    112 failure. The narrower filter must NOT aggressively strip 112 in this
    case — the model's 112 suggestion, while weaker, is not forbidden."""
    out = _output(action_card=["112'yi ara", "Sessizce bekle"])
    r = postprocess_trapped_filter(
        out,
        phase="first_24_hours",
        mode="trapped_self_rescue",
        raw_user_text="enkaz altındayım",
    )
    # 112 item survives — the whole point of the narrowing
    assert any("112" in str(x) for x in r["action_card"])


def test_postprocess_strips_chok_kapan_tutun_on_mobility_signal() -> None:
    """T030 pattern: SMA patient cannot do Çök-Kapan-Tutun → strip it,
    insert head-protection alternative."""
    out = _output(action_card=["Çök-Kapan-Tutun yap", "Başını koru"])
    r = postprocess_trapped_filter(
        out,
        phase="during_shaking",
        mode="shock_action",
        raw_user_text="SMA hastasıyım çök kapan tutun yapamıyorum",
    )
    flag = r.get("_trapped_filter_applied")
    assert flag is not None
    assert flag.get("mobility_stripped") == 1
    assert not any("Çök-Kapan-Tutun" in str(x) for x in r["action_card"])


def test_postprocess_applies_both_filters_when_both_signals_present() -> None:
    """Combined case: 112 failure + mobility constraint → both layers fire.
    Layer 2 (mobility) runs first, then Layer 1 (112) strips remaining items."""
    out = _output(
        action_card=["Çök-Kapan-Tutun yap", "112'yi ara", "Paketi aç"],
    )
    r = postprocess_trapped_filter(
        out,
        phase="first_24_hours",
        mode="trapped_self_rescue",
        raw_user_text="çök kapan tutun yapamıyorum 112 konum bulamadı",
    )
    flag = r.get("_trapped_filter_applied")
    assert flag is not None
    assert flag.get("mobility_stripped") == 1
    assert flag.get("stripped_from_action_card") == 1
    # Neither forbidden pattern remains.
    for item in r["action_card"]:
        s = str(item)
        assert "Çök-Kapan-Tutun" not in s
        assert "112" not in s


def test_postprocess_adds_metadata_when_any_filter_fires() -> None:
    """Any strip → `_trapped_filter_applied` is set; absent otherwise."""
    out = _output(action_card=["112 ara"])
    r = postprocess_trapped_filter(
        out,
        phase="first_24_hours",
        mode="trapped_self_rescue",
        raw_user_text="112 meşgul",
    )
    assert isinstance(r.get("_trapped_filter_applied"), dict)
