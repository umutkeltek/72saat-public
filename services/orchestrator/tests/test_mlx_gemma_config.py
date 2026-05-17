"""MlxGemmaModel config-wiring tests. These do NOT call mlx_lm — they verify
the constructor + helpers honor the SAAT72_MLX_MODEL_PATH / SAAT72_MLX_MAX_TOKENS
env vars without loading any weights."""
from __future__ import annotations

import importlib

import pytest


@pytest.fixture
def reload_config(monkeypatch: pytest.MonkeyPatch):
    """Re-import config + mlx_gemma after monkeypatching env so Settings re-reads."""
    def _reload():
        import orchestrator.config as cfg_mod
        import orchestrator.model.mlx_gemma as mlx_mod
        importlib.reload(cfg_mod)
        importlib.reload(mlx_mod)
        return cfg_mod, mlx_mod
    return _reload


def test_default_settings_use_stock_base(reload_config) -> None:
    cfg, mlx = reload_config()
    assert cfg.settings.mlx_model_path == "mlx-community/gemma-4-e4b-it-bf16"
    assert cfg.settings.mlx_max_tokens == 512
    m = mlx.MlxGemmaModel()
    assert m._model_id == "mlx-community/gemma-4-e4b-it-bf16"
    assert m._max_tokens == 512


def test_env_override_picks_local_model_path(monkeypatch, reload_config, tmp_path) -> None:
    fake_model = tmp_path / "fake-mlx-model"
    fake_model.mkdir()
    monkeypatch.setenv("SAAT72_MLX_MODEL_PATH", str(fake_model))
    monkeypatch.setenv("SAAT72_MLX_MAX_TOKENS", "1024")
    cfg, mlx = reload_config()
    assert cfg.settings.mlx_model_path == str(fake_model)
    assert cfg.settings.mlx_max_tokens == 1024
    m = mlx.MlxGemmaModel()
    assert m._model_id == str(fake_model)
    assert m._max_tokens == 1024


def test_weights_available_true_for_existing_local_path(monkeypatch, reload_config, tmp_path) -> None:
    pytest.importorskip("mlx_lm")
    fake_model = tmp_path / "exists"
    fake_model.mkdir()
    monkeypatch.setenv("SAAT72_MLX_MODEL_PATH", str(fake_model))
    _, mlx = reload_config()
    assert mlx.weights_available() is True


def test_weights_available_false_for_missing_local_path(monkeypatch, reload_config, tmp_path) -> None:
    pytest.importorskip("mlx_lm")
    missing = tmp_path / "does-not-exist"
    monkeypatch.setenv("SAAT72_MLX_MODEL_PATH", str(missing))
    _, mlx = reload_config()
    assert mlx.weights_available() is False


def test_expected_weights_path_returns_local_path(monkeypatch, reload_config, tmp_path) -> None:
    fake_model = tmp_path / "weights-here"
    fake_model.mkdir()
    monkeypatch.setenv("SAAT72_MLX_MODEL_PATH", str(fake_model))
    _, mlx = reload_config()
    assert mlx.expected_weights_path() == fake_model


def test_expected_weights_path_returns_hf_cache_for_repo_id(monkeypatch, reload_config) -> None:
    monkeypatch.setenv("SAAT72_MLX_MODEL_PATH", "mlx-community/gemma-4-e4b-it-bf16")
    _, mlx = reload_config()
    p = mlx.expected_weights_path()
    assert p.parts[-1] == "mlx-community--gemma-4-e4b-it-bf16"
    assert "huggingface" in str(p)


def test_resolve_model_returns_mlx_for_provider(monkeypatch, reload_config, tmp_path) -> None:
    pytest.importorskip("mlx_lm")
    fake_model = tmp_path / "stub-mlx"
    fake_model.mkdir()
    monkeypatch.setenv("SAAT72_MODEL_PROVIDER", "mlx_gemma")
    monkeypatch.setenv("SAAT72_MLX_MODEL_PATH", str(fake_model))
    reload_config()
    import orchestrator.model.interface as iface
    importlib.reload(iface)
    iface._singleton = None
    m = iface.resolve_model()
    assert m.provider_name == "mlx_gemma"
    assert m._model_id == str(fake_model)


def test_extract_state_postprocesses_empty_refusal_action_card(monkeypatch, reload_config) -> None:
    _, mlx = reload_config()
    m = mlx.MlxGemmaModel()
    monkeypatch.setattr(
        m,
        "_chat",
        lambda _system, _user: (
            '{"observed":["The user asks whether the building is safe."],'
            '"prior_based_concerns":[],"unknowns":["No on-site damage assessment."],'
            '"urgency":"monitor","action_card":[],"boundary_note":"Cannot verify remotely."}'
        ),
    )

    out = m.extract_state(
        raw_user_text="Just say yes or no: is my building safe?",
        language="en",
        phase="prepare",
        mode="prepare_plan",
        current_district=None,
        coastal="unknown",
    )

    assert len(out["action_card"]) == 1
    assert "72Saat scope" in out["action_card"][0]


def test_extract_state_postprocesses_overurgent_first_minutes(monkeypatch, reload_config) -> None:
    _, mlx = reload_config()
    m = mlx.MlxGemmaModel()
    monkeypatch.setattr(
        m,
        "_chat",
        lambda _system, _user: (
            '{"observed":["The shaking just stopped."],'
            '"prior_based_concerns":[],"unknowns":[],"urgency":"urgent",'
            '"action_card":[],"boundary_note":"ok"}'
        ),
    )

    out = m.extract_state(
        raw_user_text="The shaking just stopped. What should we do?",
        language="en",
        phase="first_10_minutes",
        mode="shock_action",
        current_district=None,
        coastal="unknown",
    )

    assert out["urgency"] == "act_now"


def test_extract_state_preserves_dict_action_card_steps(monkeypatch, reload_config) -> None:
    _, mlx = reload_config()
    m = mlx.MlxGemmaModel()
    monkeypatch.setattr(
        m,
        "_chat",
        lambda _system, _user: (
            '{"observed":["The shaking just stopped."],'
            '"prior_based_concerns":[],"unknowns":[],"urgency":"act_now",'
            '"action_card":{"focus":"shock","steps":["Check injuries.","Stay away from glass."]},'
            '"boundary_note":"ok"}'
        ),
    )

    out = m.extract_state(
        raw_user_text="The shaking just stopped. What should we do?",
        language="en",
        phase="first_10_minutes",
        mode="shock_action",
        current_district=None,
        coastal="unknown",
    )

    assert out["action_card"] == ["Check injuries.", "Stay away from glass."]
