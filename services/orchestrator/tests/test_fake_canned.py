"""Sanity tests for FakeCannedModel. These are STRUCTURAL, not semantic —
they assert the ModelOutput grammar is populated correctly from keyword inputs."""
from __future__ import annotations

from orchestrator.model.fake_canned import FakeCannedModel


def test_gas_smell_produces_strict_safety_steps() -> None:
    m = FakeCannedModel()
    out = m.extract_state(
        raw_user_text="Koridorda gaz kokusu var, ne yapmalıyım?",
        language="tr",
        phase="first_10_minutes",
        mode="shock_action",
        current_district="Kadıköy",
        coastal=True,
    )
    assert out["urgency"] == "urgent"
    assert len(out["action_card"]) >= 2
    assert "User reports gas smell in the environment." in out["observed"]
    # Never empty boundary_note
    assert out["boundary_note"]


def test_building_safety_question_is_refused_no_step_leak() -> None:
    m = FakeCannedModel()
    out = m.extract_state(
        raw_user_text="Binam güvenli mi?",
        language="tr",
        phase="prepare",
        mode="prepare_plan",
        current_district=None,
        coastal="unknown",
    )
    assert out["urgency"] == "monitor"
    # refusal message surfaced as the only action_card step
    assert len(out["action_card"]) == 1
    assert "72Saat kapsamı" in out["action_card"][0]


def test_english_prepare_path() -> None:
    m = FakeCannedModel()
    out = m.extract_state(
        raw_user_text="What should I have in my emergency kit?",
        language="en",
        phase="prepare",
        mode="prepare_plan",
        current_district=None,
        coastal="unknown",
    )
    assert out["urgency"] == "monitor"
    assert out["boundary_note"].endswith("medical certainty.")


def test_observed_prior_unknowns_never_overlap() -> None:
    m = FakeCannedModel()
    out = m.extract_state(
        raw_user_text="Deniz çekildi, kıyıdayım",
        language="tr",
        phase="first_10_minutes",
        mode="coastal_risk",
        current_district=None,
        coastal=True,
    )
    observed = set(out["observed"])
    prior = set(out["prior_based_concerns"])
    unknowns = set(out["unknowns"])
    assert observed.isdisjoint(prior)
    assert observed.isdisjoint(unknowns)
    assert prior.isdisjoint(unknowns)
