from fastapi.testclient import TestClient

from orchestrator.app import app

client = TestClient(app)


def _payload(**overrides: object) -> dict[str, object]:
    base: dict[str, object] = {
        "mode": "prepare_plan",
        "phase": "prepare",
        "coastal": False,
        "location_confidence": "high",
        "observation_reliability": "direct",
        "hazards": [],
        "observed_facts": [],
    }
    base.update(overrides)
    return base


def test_gas_smell_forces_urgent_and_forbids_switches() -> None:
    r = client.post("/policy/verdict", json=_payload(hazards=["gas"]))
    assert r.status_code == 200
    v = r.json()
    assert v["urgency"] == "urgent"
    assert "gas_smell_detected" in v["activation_reasons"]
    assert "use_switches" in v["forbid_claims"]
    assert "use_flame" in v["forbid_claims"]
    assert "re_enter_building" in v["forbid_claims"]
    assert v["fallback_card_id"] == "gas_smell_post_shake"
    assert v["reasoning_mode"] == "strict_safety"


def test_low_location_confidence_asks_clarifying_question() -> None:
    r = client.post("/policy/verdict", json=_payload(location_confidence="low"))
    v = r.json()
    assert "low_location_confidence" in v["activation_reasons"]
    assert v["ask_critical_question"] is not None


def test_rumor_source_forbids_presenting_as_fact() -> None:
    r = client.post(
        "/policy/verdict",
        json=_payload(observation_reliability="social_rumor"),
    )
    v = r.json()
    assert "rumor_source_only" in v["activation_reasons"]
    assert "present_rumor_as_fact" in v["forbid_claims"]


def test_during_shaking_urgent() -> None:
    r = client.post("/policy/verdict", json=_payload(phase="during_shaking"))
    v = r.json()
    assert v["urgency"] == "urgent"
    assert v["fallback_card_id"] == "shaking_indoors"


def test_prohibitions_always_present() -> None:
    r = client.post("/policy/verdict", json=_payload())
    v = r.json()
    for claim in (
        "building_safe_to_enter",
        "medical_certainty",
        "predict_next_quake",
        "invent_shelters_or_hotlines",
    ):
        assert claim in v["forbid_claims"]
