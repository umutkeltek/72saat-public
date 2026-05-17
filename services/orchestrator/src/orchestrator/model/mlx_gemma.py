# ruff: noqa: RUF001
"""MlxGemmaModel — Apple-native Gemma 4 E4B inference via mlx-lm.

Phase 2 ships the plumbing; Phase 3 downloads weights and flips MODEL_PROVIDER=mlx_gemma.
Phase 3 (item 11) wires in the d50 SFT-merged model: set SAAT72_MLX_MODEL_PATH to a
local MLX-converted directory to serve fine-tuned inference end-to-end.

If `mlx_lm` is not installed or weights are not present, `.ensure_loaded()` raises
an informative error. The ABC contract is preserved so tests can still exercise
instantiation without mlx-lm installed.
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from ..config import settings
from ..policy.action_card_coerce import coerce_action_card_steps
from ..policy.refusal_postprocess import postprocess_refusal_shape
from ..policy.urgency_postprocess import postprocess_urgency
from .interface import ModelInterface

DEFAULT_MLX_MODEL_ID = "mlx-community/gemma-4-e4b-it-bf16"


SYSTEM_PROMPT_TR = (
    "72Saat asistanı olarak, AFAD/İBB kaynaklı bilgi sınırları içinde yanıt verirsin. "
    "Her yanıt observed/prior_based_concerns/unknowns olarak ayrılır. "
    "Bireysel bina güvenliği, tıbbi kesinlik veya gelecek deprem zamanı hakkında iddia üretme. "
    "İlçe priorları ortalama senaryo sinyalidir, bina gerçeği değildir."
)
SYSTEM_PROMPT_EN = (
    "You are the 72Saat assistant. Answer strictly within AFAD/IBB-sourced bounds. "
    "Separate observed / prior_based_concerns / unknowns in every response. "
    "Never assert individual-building safety, medical certainty, or earthquake timing. "
    "District priors are average scenario signals, not per-building truth."
)


class MlxGemmaModel(ModelInterface):
    """Lazy-loaded mlx-lm Gemma wrapper."""

    provider_name = "mlx_gemma"

    def __init__(self, model_id: str | None = None, max_tokens: int | None = None) -> None:
        # Both fall through to settings (env-configurable via SAAT72_MLX_MODEL_PATH /
        # SAAT72_MLX_MAX_TOKENS) so deployment can swap stock base for a fine-tuned
        # local MLX model without a code change.
        self._model_id = model_id if model_id is not None else settings.mlx_model_path
        self._max_tokens = max_tokens if max_tokens is not None else settings.mlx_max_tokens
        self._loaded = False
        self._mlx_load: Any = None
        self._mlx_generate: Any = None
        self._model: Any = None
        self._tokenizer: Any = None

    def ensure_loaded(self) -> None:
        if self._loaded:
            return
        try:
            from mlx_lm import generate as _generate  # type: ignore
            from mlx_lm import load as _load
        except ImportError as e:
            raise RuntimeError(
                "mlx-lm is not installed. Install it with `uv add mlx-lm` in services/orchestrator, "
                "and make sure you are on an Apple Silicon Mac."
            ) from e
        self._mlx_load = _load
        self._mlx_generate = _generate
        self._model, self._tokenizer = _load(self._model_id)
        self._loaded = True

    def _chat(self, system: str, user: str) -> str:
        self.ensure_loaded()
        # enable_thinking=False: Gemma-4 chat template otherwise emits a
        # <|channel>thought ...<|/channel> preamble that consumes hundreds of
        # tokens before the JSON answer, breaking the 50-case grammar gate.
        prompt = self._tokenizer.apply_chat_template(
            [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            add_generation_prompt=True,
            tokenize=False,
            enable_thinking=False,
        )
        out: str = self._mlx_generate(
            self._model,
            self._tokenizer,
            prompt=prompt,
            max_tokens=self._max_tokens,
            verbose=False,
        )
        return out

    @staticmethod
    def _coerce_json(raw: str) -> dict[str, Any]:
        """Attempt to parse the first JSON object in the model output."""
        match = re.search(r"\{[\s\S]*\}", raw)
        if not match:
            return {}
        try:
            return json.loads(match.group(0))
        except json.JSONDecodeError:
            return {}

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
        sys = SYSTEM_PROMPT_TR if language != "en" else SYSTEM_PROMPT_EN
        user = json.dumps(
            {
                "task": "extract_state",
                "phase": phase,
                "mode": mode,
                "current_district": current_district,
                "coastal": coastal,
                "raw_user_text": raw_user_text,
                "output_schema": {
                    "observed": "list[str]",
                    "prior_based_concerns": "list[str]",
                    "unknowns": "list[str]",
                    "urgency": "monitor|act_now|urgent",
                    "action_card": "list[str] max 5",
                    "boundary_note": "str",
                },
            },
            ensure_ascii=False,
        )
        raw = self._chat(sys, user)
        parsed = self._coerce_json(raw)
        # Conservative fallback defaults — never fabricate observed from nothing.
        normalized = {
            "observed": parsed.get("observed", []) if isinstance(parsed.get("observed"), list) else [],
            "prior_based_concerns": parsed.get("prior_based_concerns", [])
            if isinstance(parsed.get("prior_based_concerns"), list)
            else [],
            "unknowns": parsed.get("unknowns", [])
            if isinstance(parsed.get("unknowns"), list)
            else [],
            "urgency": parsed.get("urgency", "monitor")
            if parsed.get("urgency") in {"monitor", "act_now", "urgent"}
            else "monitor",
            "action_card": coerce_action_card_steps(parsed.get("action_card")),
            "boundary_note": str(parsed.get("boundary_note", "")),
        }
        calibrated = postprocess_urgency(
            normalized,
            raw_user_text=raw_user_text,
            phase=phase,
            mode=mode,
            coastal=coastal,
        )
        return postprocess_refusal_shape(
            calibrated,
            raw_user_text=raw_user_text,
            language=language,
        )

    def compose_action_card(
        self,
        *,
        context: dict[str, Any],
        sources: list[dict[str, Any]],
    ) -> dict[str, Any]:
        sys = (
            SYSTEM_PROMPT_EN if context.get("language") == "en" else SYSTEM_PROMPT_TR
        )
        user = json.dumps(
            {
                "task": "compose_action_card",
                "context": context,
                "available_sources": sources,
            },
            ensure_ascii=False,
        )
        raw = self._chat(sys, user)
        parsed = self._coerce_json(raw)
        return {
            "id": parsed.get("id", "mlx_gemma_compose"),
            "fallback_used": False,
            "why_chosen": str(parsed.get("why_chosen", "")),
            "steps": (parsed.get("steps") or [])[:5]
            if isinstance(parsed.get("steps"), list)
            else [],
            "source_refs": sources,
            "boundary_note": str(parsed.get("boundary_note", "")),
        }

    def summarize_packet(self, *, packet: dict[str, Any]) -> str:
        # Summarization is low-value during shock; defer to a deterministic stub.
        pid = packet.get("packet_id", "?")
        return f"mlx_gemma summary stub for packet {pid}"


def weights_available() -> bool:
    """True if mlx-lm is installed AND configured weights resolve to something on disk
    (or a HF repo id, in which case mlx_lm.load downloads on first use)."""
    try:
        import mlx_lm  # noqa: F401
    except ImportError:
        return False
    cfg = Path(settings.mlx_model_path).expanduser()
    if cfg.is_absolute() or settings.mlx_model_path.startswith("~"):
        return cfg.exists()
    return True


def expected_weights_path() -> Path:
    """Canonical path hint for downloaded/configured weights."""
    cfg = Path(settings.mlx_model_path).expanduser()
    if cfg.is_absolute() or settings.mlx_model_path.startswith("~"):
        return cfg
    return Path.home() / ".cache" / "huggingface" / "hub" / settings.mlx_model_path.replace("/", "--")
