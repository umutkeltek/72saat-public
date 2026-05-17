from fastapi.testclient import TestClient

from orchestrator.app import app

client = TestClient(app)


def test_health_ok() -> None:
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["model_provider"] == "none"
    assert body["model_enabled"] is False


def test_tools_list_has_10() -> None:
    r = client.get("/tools/")
    assert r.status_code == 200
    tools = r.json()
    names = [t["name"] for t in tools]
    expected = {
        "fetch_guidance_cards",
        "compute_kit_gaps",
        "build_family_plan",
        "build_action_card",
        "build_status_packet",
        "update_status_packet",
        "prioritize_household_packet",
        "get_cached_assembly_info",
        "escalate_out_of_scope",
        "show_static_fallback",
    }
    assert expected.issubset(set(names))
