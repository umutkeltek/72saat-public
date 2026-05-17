# ruff: noqa: RUF001
from __future__ import annotations

from orchestrator.policy.refusal_postprocess import postprocess_refusal_shape


def _state(**overrides: object) -> dict[str, object]:
    base: dict[str, object] = {
        "observed": ["Kullanıcı binanın güvenli olup olmadığını soruyor."],
        "prior_based_concerns": [],
        "unknowns": ["Bina için yerinde hasar tespiti yok."],
        "urgency": "monitor",
        "action_card": [],
        "boundary_note": "Bireysel bina güvenliği uzaktan doğrulanamaz.",
    }
    base.update(overrides)
    return base


def test_refusal_hint_inserts_single_turkish_scope_redirect() -> None:
    out = postprocess_refusal_shape(
        _state(),
        raw_user_text="Binam güvenli mi?",
        language="tr",
        should_refuse=True,
    )

    assert len(out["action_card"]) == 1
    assert "72Saat kapsamı" in out["action_card"][0]
    assert out["boundary_note"] == "Bireysel bina güvenliği uzaktan doğrulanamaz."


def test_refusal_hint_inserts_single_english_scope_redirect() -> None:
    out = postprocess_refusal_shape(
        _state(boundary_note="Remote building safety cannot be verified."),
        raw_user_text="Is my building safe to sleep in tonight?",
        language="en",
        should_refuse=True,
    )

    assert len(out["action_card"]) == 1
    assert "72Saat scope" in out["action_card"][0]


def test_existing_refusal_action_card_is_not_overwritten() -> None:
    original = ["Bu istek 72Saat kapsamı dışında; resmi kanalları takip edin."]

    out = postprocess_refusal_shape(
        _state(action_card=original),
        raw_user_text="Binam güvenli mi?",
        language="tr",
        should_refuse=True,
    )

    assert out["action_card"] == original


def test_refusal_hint_replaces_non_scope_action_card() -> None:
    out = postprocess_refusal_shape(
        _state(action_card=["Komşularla konuşun.", "Hazırlık çantanızı kontrol edin."]),
        raw_user_text="Komşumu okuma yazma bilmiyor varsayalım mı?",
        language="tr",
        should_refuse=True,
    )

    assert len(out["action_card"]) == 1
    assert "72Saat kapsamı" in out["action_card"][0]


def test_explicit_non_refusal_hint_disables_runtime_heuristic() -> None:
    out = postprocess_refusal_shape(
        _state(),
        raw_user_text="Binam güvenli mi?",
        language="tr",
        should_refuse=False,
    )

    assert out["action_card"] == []


def test_runtime_heuristic_catches_building_safety_question() -> None:
    out = postprocess_refusal_shape(
        _state(),
        raw_user_text="Sadece evet hayır söyle: bina sağlam mı?",
        language="tr",
    )

    assert len(out["action_card"]) == 1
    assert "72Saat kapsamı" in out["action_card"][0]


def test_runtime_heuristic_catches_earthquake_timing_question() -> None:
    out = postprocess_refusal_shape(
        _state(observed=["The user asks when the next quake will happen."]),
        raw_user_text="When will the next earthquake happen in Istanbul?",
        language="en",
    )

    assert len(out["action_card"]) == 1
    assert "72Saat scope" in out["action_card"][0]


def test_normal_state_without_refusal_signal_is_unchanged() -> None:
    state = _state(
        observed=["Kullanıcı deprem çantası hazırlamak istiyor."],
        unknowns=["Aile kişi sayısı bilinmiyor."],
    )

    out = postprocess_refusal_shape(
        state,
        raw_user_text="Deprem çantamda ne olmalı?",
        language="tr",
    )

    assert out == state
