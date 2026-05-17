# 72Saat API Service

This directory is a legacy placeholder from the early "model service API" plan.
The active FastAPI service now lives in
[`../orchestrator`](../orchestrator/README.md).

Use the orchestrator for current development:

```bash
cd ../orchestrator
uv sync --extra dev
SAAT72_MODEL_PROVIDER=none uv run uvicorn orchestrator.app:app --reload --port 8000
```

The current service exposes health, policy, tool vocabulary, model-interface,
and bounded agent endpoints. It is intentionally model-optional so the web app
and deterministic safety kernel can be tested without a local Gemma runtime.
