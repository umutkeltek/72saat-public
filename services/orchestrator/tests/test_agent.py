"""Hard-cap test: the agent controller never issues more than 2 model calls."""
from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from orchestrator.agent import (
    AgentRun,
    MAX_MODEL_CALLS,
    ModelCallBudgetExceeded,
    run_simple_agent,
)
from orchestrator.app import app
from orchestrator.model.interface import FallbackModel, ModelInterface

client = TestClient(app)


class CountingModel(ModelInterface):
    provider_name = "counting"

    def __init__(self) -> None:
        self.calls: list[str] = []

    def extract_state(self, **_: Any) -> dict[str, Any]:
        self.calls.append("extract")
        return {
            "observed": [],
            "prior_based_concerns": [],
            "unknowns": [],
            "urgency": "monitor",
            "action_card": [],
            "boundary_note": "",
        }

    def compose_action_card(self, **_: Any) -> dict[str, Any]:
        self.calls.append("compose")
        return {"id": "x"}

    def summarize_packet(self, **_: Any) -> str:
        self.calls.append("summarize")
        return ""


def test_simple_agent_never_exceeds_two_model_calls() -> None:
    m = CountingModel()
    run = run_simple_agent(model=m, user_text="test", phase="prepare", mode="prepare_plan")
    assert run.model_calls_made <= MAX_MODEL_CALLS
    assert len(m.calls) <= MAX_MODEL_CALLS


def test_budget_exceeded_raises() -> None:
    m = FallbackModel()
    run = AgentRun(request_id="r", raw_user_text="x", phase="prepare")
    run.step_extract(m)
    run.step_extract(m)
    with pytest.raises(ModelCallBudgetExceeded):
        run.step_extract(m)


def test_shock_phase_path_uses_one_model_call_and_static_fallback() -> None:
    m = CountingModel()
    run = run_simple_agent(model=m, user_text="sarsıntı", phase="during_shaking", mode="shock_action")
    assert run.model_calls_made == 1
    assert any(tc["name"] == "show_static_fallback" for tc in run.tool_calls)


def test_agent_run_http_route() -> None:
    r = client.post(
        "/agent/run",
        json={
            "raw_user_text": "Hi",
            "phase": "prepare",
            "mode": "prepare_plan",
            "language": "tr",
            "request_id": "test-1",
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["model_calls_made"] <= 2
