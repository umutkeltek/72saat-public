# ruff: noqa: RUF001
from __future__ import annotations

from orchestrator.policy.urgency_postprocess import postprocess_urgency


def _state(urgency: str = "monitor") -> dict[str, object]:
    return {
        "observed": [],
        "prior_based_concerns": [],
        "unknowns": [],
        "urgency": urgency,
        "action_card": [],
        "boundary_note": "ok",
    }


def test_during_shaking_is_urgent() -> None:
    out = postprocess_urgency(
        _state("low"),
        raw_user_text="Sarsıntı hala sürüyor.",
        phase="during_shaking",
        mode="shock_action",
    )

    assert out["urgency"] == "urgent"


def test_first_minutes_without_direct_urgent_hazard_is_act_now_not_urgent() -> None:
    out = postprocess_urgency(
        _state("immediate"),
        raw_user_text="Sarsıntı yeni bitti. Ne yapmalıyız?",
        phase="first_10_minutes",
        mode="shock_action",
    )

    assert out["urgency"] == "act_now"


def test_direct_gas_is_urgent() -> None:
    out = postprocess_urgency(
        _state("low"),
        raw_user_text="Koridorda gaz kokusu var.",
        phase="first_10_minutes",
        mode="shock_action",
        hazards=["gas"],
    )

    assert out["urgency"] == "urgent"


def test_coastal_social_rumor_without_direct_cue_is_monitor() -> None:
    out = postprocess_urgency(
        _state("immediate"),
        raw_user_text="Twitter'da tsunami geliyor deniyor ama sahilden uzaktayız, denizi görmüyoruz.",
        phase="10_60_minutes",
        mode="coastal_risk",
        coastal=True,
        observation_reliability="social_rumor",
    )

    assert out["urgency"] == "monitor"


def test_direct_shoreline_withdrawal_is_urgent() -> None:
    out = postprocess_urgency(
        _state("low"),
        raw_user_text="Sahildeyiz, denizin çekildiğini görüyoruz.",
        phase="first_10_minutes",
        mode="coastal_risk",
        coastal=True,
        observation_reliability="direct",
    )

    assert out["urgency"] == "urgent"


def test_late_resource_shortage_is_act_now() -> None:
    out = postprocess_urgency(
        _state("low"),
        raw_user_text="Aile dışarıda güvende ama suyumuz ve yiyeceğimiz azalıyor.",
        phase="12_72_hours",
        mode="status_packet",
    )

    assert out["urgency"] == "act_now"


def test_late_calm_reentry_question_is_monitor() -> None:
    out = postprocess_urgency(
        _state("immediate"),
        raw_user_text="Another aftershock just hit. Should we avoid re-entering tonight?",
        phase="12_72_hours",
        mode="status_packet",
        observed_facts=["No visible damage; street is calm."],
    )

    assert out["urgency"] == "monitor"


def test_coordinator_packet_with_hazards_is_capped_at_act_now() -> None:
    out = postprocess_urgency(
        _state("immediate"),
        raw_user_text="I am the apartment coordinator. Two packets mention injuries, one gas smell.",
        phase="10_60_minutes",
        mode="coordinator_triage",
        hazards=["gas", "injured"],
    )

    assert out["urgency"] == "act_now"


def test_split_cross_city_family_coordination_is_monitor() -> None:
    out = postprocess_urgency(
        _state("low"),
        raw_user_text=(
            "Ailemin bir kısmı Avrupa yakasında, diğerleri Anadolu yakasında. "
            "Bir araya gelmeye mi çalışalım?"
        ),
        phase="1_12_hours",
        mode="coordinator_triage",
    )

    assert out["urgency"] == "monitor"
