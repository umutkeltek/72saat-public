"""Model interface ABC. Phase 1 supports only FallbackModel.
Phase 2 will add LocalGemmaModel (Transformers + Unsloth adapters)."""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from ..config import settings


class ModelInterface(ABC):
    provider_name: str = "abstract"

    @abstractmethod
    def extract_state(
        self,
        *,
        raw_user_text: str,
        language: str,
        phase: str,
        mode: str,
        current_district: str | None,
        coastal: bool | str,
    ) -> dict[str, Any]: ...

    @abstractmethod
    def compose_action_card(
        self,
        *,
        context: dict[str, Any],
        sources: list[dict[str, Any]],
    ) -> dict[str, Any]: ...

    @abstractmethod
    def summarize_packet(self, *, packet: dict[str, Any]) -> str: ...


class FallbackModel(ModelInterface):
    """Deterministic no-inference model. Always returns safe, source-gated output."""

    provider_name = "none"

    def extract_state(
        self,
        *,
        raw_user_text: str,
        language: str,
        phase: str,
        mode: str,
        current_district: str | None,
        coastal: bool | str,
    ) -> dict[str, Any]:
        urgency = "urgent" if phase in {"during_shaking", "first_10_minutes"} else "monitor"
        return {
            "observed": [],
            "prior_based_concerns": [],
            "unknowns": [
                "Kullanıcının anlık durumu model devrede değilken analiz edilemez."
                if language == "tr"
                else "Live user state analysis unavailable while model is disabled.",
            ],
            "urgency": urgency,
            "action_card": [],
            "boundary_note": (
                "Model kapalı. Sadece statik güvenlik kartları sunulur."
                if language == "tr"
                else "Model disabled. Only static safety cards are shown."
            ),
        }

    def compose_action_card(
        self,
        *,
        context: dict[str, Any],
        sources: list[dict[str, Any]],
    ) -> dict[str, Any]:
        return {
            "id": "fallback_static",
            "fallback_used": True,
            "why_chosen": "Model disabled — deterministic fallback.",
            "steps": [],
            "source_refs": sources,
        }

    def summarize_packet(self, *, packet: dict[str, Any]) -> str:
        return ""


_singleton: ModelInterface | None = None


def resolve_model() -> ModelInterface:
    """Called by FastAPI Depends(). Returns the active model implementation.

    Providers:
      - ``none``       : FallbackModel (Phase 1 default). Empty grammar output.
      - ``fake_canned``: FakeCannedModel (Phase 2 harness). Keyword-driven.
      - ``mlx_gemma``  : MlxGemmaModel (Phase 2+). Real Apple-native inference.
                         Weights must be downloaded separately.
    """
    global _singleton
    if _singleton is not None:
        return _singleton
    provider = settings.model_provider
    if provider == "none":
        _singleton = FallbackModel()
    elif provider == "fake_canned":
        from .fake_canned import FakeCannedModel
        _singleton = FakeCannedModel()
    elif provider == "mlx_gemma":
        from .mlx_gemma import MlxGemmaModel
        _singleton = MlxGemmaModel()
    else:
        raise RuntimeError(
            f"model_provider={provider!r} not recognized. "
            "Valid: none | fake_canned | mlx_gemma"
        )
    return _singleton
