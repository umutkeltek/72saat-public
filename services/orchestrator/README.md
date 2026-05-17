# 72Saat Orchestrator

FastAPI facade for the server-side parts of 72Saat. It keeps the product
model-optional: the deterministic safety kernel can run without inference, while
the same HTTP surface can later route to a local Gemma backend.

## What It Owns

- Health and model status checks.
- Conservative policy verdicts for server-side gating.
- The closed tool vocabulary used by the product.
- A thin model interface with three providers: `none`, `fake_canned`, and
  `mlx_gemma`.
- `POST /agent/run`, an end-to-end endpoint with a hard two-model-call budget.

The browser app still owns the Phase 1 deterministic runtime through
`@72saat/domain`; the orchestrator mirrors those boundaries for integration,
demo, and later model-backed runs.

## Run Locally

```bash
cd services/orchestrator
uv sync --extra dev
SAAT72_MODEL_PROVIDER=none uv run uvicorn orchestrator.app:app --reload --port 8000
```

Check the service:

```bash
curl http://localhost:8000/health
curl http://localhost:8000/model/status
curl http://localhost:8000/tools/
```

## Model Providers

| Provider | Use |
|----------|-----|
| `none` | Default. No inference; model endpoints return deterministic fallback-shaped output. |
| `fake_canned` | Development shim for predictable model-like behavior. |
| `mlx_gemma` | Local MLX-backed Gemma runtime. Set `SAAT72_MLX_MODEL_PATH` and optionally `SAAT72_MLX_MAX_TOKENS`. |

Environment variables use the `SAAT72_` prefix. Common examples:

```bash
SAAT72_MODEL_PROVIDER=fake_canned uv run uvicorn orchestrator.app:app --reload

SAAT72_MODEL_PROVIDER=mlx_gemma \
SAAT72_MLX_MODEL_PATH=/path/to/mlx/model \
SAAT72_MLX_MAX_TOKENS=512 \
uv run uvicorn orchestrator.app:app --reload
```

## Endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /health` | Service liveness plus active model provider. |
| `GET /model/status` | Model provider and model-enabled status. |
| `POST /model/extract-state` | Model-interface state extraction; fallback-shaped when provider is `none`. |
| `POST /policy/verdict` | Deterministic policy verdict and forbidden-claim list. |
| `GET /tools/` | Introspect the closed tool vocabulary. |
| `POST /agent/run` | Simple bounded agent path with max two model calls. |

## Checks

```bash
cd services/orchestrator
uv run pytest
uv run ruff check .
uv run mypy src
```

