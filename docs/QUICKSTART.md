# Quickstart — Judge Navigation

A one-page tour that maps every claim in the writeup to a concrete file
path. Use this as the entry point if you've read the writeup and want to
verify implementation.

---

## The 90-second version

72Saat is an offline-first first-72-hours earthquake-response copilot for
Istanbul households. The shipped system is built on one architectural
claim: **the model is not allowed to be the safety oracle.** A fine-tuned
Gemma-4 E4B model parses messy Turkish panic input into structured state;
a deterministic Python safety kernel authors every user-visible action
card from cited AFAD / INSARAG / IFRC / WHO / KOERI / IBB / JICA / TBMM
protocol cards.

The repo's central proof is **testimony T021** — a 2020 Bayraklı survivor
trapped 9 hours under the Rıza Bey Apartment. The raw fine-tuned model
produces harmful advice on this case. The kernel-wrapped pipeline
short-circuits the model entirely (`model_calls_made: 0`) and synthesizes
four cited trapped-survival cards. The before/after artifacts on disk are
byte-reproducible.

---

## Where to find what

| Asset | Location |
|-------|----------|
| Authoritative technical writeup | [`docs/KAGGLE_WRITEUP.md`](./KAGGLE_WRITEUP.md) |
| Architecture (5 layers) | [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md) |
| Safety kernel (load-bearing) | [`docs/SAFETY_KERNEL.md`](./SAFETY_KERNEL.md) |
| Model card | [`docs/MODEL_CARD.md`](./MODEL_CARD.md) |
| Training pipeline | [`docs/TRAINING.md`](./TRAINING.md) |
| Evaluation (3 methods) | [`docs/EVALUATION.md`](./EVALUATION.md) |
| Knowledge base + taxonomy | [`docs/DATA_AND_KNOWLEDGE.md`](./DATA_AND_KNOWLEDGE.md) |
| Public data reproducibility | [`docs/DATA_REPRODUCIBILITY.md`](./DATA_REPRODUCIBILITY.md) |
| Testimony archive (191 accounts) | [`docs/TESTIMONY_ARCHIVE.md`](./TESTIMONY_ARCHIVE.md) |
| Companion website | [`docs/WEBSITE.md`](./WEBSITE.md) |
| Reproducibility | [`docs/REPRODUCIBILITY.md`](./REPRODUCIBILITY.md) |
| Honest limitations | [`docs/LIMITATIONS.md`](./LIMITATIONS.md) |
| Build timeline | [`docs/BUILD_TIMELINE.md`](./BUILD_TIMELINE.md) |
| Citation registry | [`docs/SOURCES.md`](./SOURCES.md) |
| HPO sweep results | [`docs/audits/HPO_SWEEP_RESULTS.md`](./audits/HPO_SWEEP_RESULTS.md) |
| SFT corpus audit | [`docs/audits/D50V7_DATASET_AUDIT.md`](./audits/D50V7_DATASET_AUDIT.md) |
| T021 pivot handoff (historical) | [`docs/archive/T021_PIVOT_HANDOFF_20260516.md`](./archive/T021_PIVOT_HANDOFF_20260516.md) |

| External | Link |
|---|---|
| Live demo | <https://72saat.pages.dev> |
| Fine-tuned model on Kaggle | `umutkeltek/72saat-d50v8a-safe` |
| Reproducing notebook on Kaggle | `umutkeltek/72saat-kernel-demo` |

---

## The five layers, top to bottom

### Layer 1 — Knowledge base

- `data/scenarios/real_testimony/T*.yaml` — 50 hand-curated testimonies
- `data/scenarios/real_testimony/_crawled/*.yaml` — 141 crawled testimonies
  from Hürriyet, Sabah, AA, T24, Bianet, BBC Türkçe, Yeni Şafak, AP, NYT,
  WaPo, Reuters
- `data/guidance/cards/*.json` — 13 hand-authored protocol cards
  (including 3 new T021-class cards: `group_trapped_coordination`,
  `voice_conservation_under_rubble`, `no_unstructured_movement_under_rubble`)
- `data/guidance/cards_authoritative/*.json` — 46 AFAD / Kızılay / INSARAG /
  IFRC / WHO protocol cards
- `data/guidance/cards_realistic/*.json` — 74 KOERI / IBB / JICA / TBMM
  statistical cards
- `data/guidance/universal_fallback/*.json` — 3 fail-closed bundles
- `data/knowledge/taxonomy.yaml` — research filing system (5 phases ×
  6 concerns × 14 events)
- `data/knowledge/situation_state.yaml` — runtime ontology + 6 forbidden-
  action rule classes

### Layer 2 — Fine-tuning

- `training/configs/gemma4_e4b_sft_d50v8a_safe.yaml` — the shipped config
  (QLoRA r32 / α32 / dropout 0.05 / 3 epochs / LR 2e-4 / warmup 15)
- `training/train_unsloth.py` — Unsloth + TRL trainer
- `training/train_one.sh` — single-config end-to-end pipeline
- `data/datasets/sft/` — 942-row SFT corpus (350 state + 216 testimony +
  350 tools + 26 boundaries). `cards.jsonl` (242 rows) is deliberately
  excluded from training — the architectural fix the T021 audit pointed to.

### Layer 3 — Deterministic safety kernel

Three Python modules + one wrapper, none of which imports an LLM client:

- `services/orchestrator/src/orchestrator/kernel/situation_state_extractor.py`
- `services/orchestrator/src/orchestrator/kernel/card_router.py`
- `services/orchestrator/src/orchestrator/kernel/forbidden_action_gate.py`
- `services/orchestrator/src/orchestrator/agent/safety_wrapped.py`

See [`docs/SAFETY_KERNEL.md`](./SAFETY_KERNEL.md) for the deep dive.

### Layer 4 — API surface

- `services/orchestrator/src/orchestrator/routes/agent.py` — `POST /agent/run`
  is wired exclusively to `run_safety_wrapped`. Response payload carries
  `situation_state`, `kernel_only_path`, `substituted`, `fallback_used`,
  `forbidden_violations`.
- `services/orchestrator/tests/test_t021_kernel.py` — 9 unit tests
- `services/orchestrator/tests/test_safety_wrapped_t021.py` — 6 integration tests
- `services/orchestrator/tests/test_agent_api_safety.py` — 5 API-level tests
- **Total test count: 119/119 passing.**

### Layer 5 — User surfaces

- `apps/web/` — React PWA, offline-capable, household + apartment-coordinator
  flows. Consumes the orchestrator's `/agent/run` endpoint.
- Companion evidence-panel website at <https://72saat.pages.dev>
  (Next.js 16, Tailwind 4, statically exported to Cloudflare Pages). The
  website source lives in a separate deployment surface; see
  [`docs/WEBSITE.md`](./WEBSITE.md) for the tour and the source-trail map.

---

## How to reproduce the central claim

### Without model weights (kernel-only path — recommended for judges)

```bash
make t021
```

This runs `scripts/reproduce_t021_kernel.py`, which loads the T021 input,
calls `extract_situation_state`, routes cards, renders the synthesized
output, runs the forbidden-action gate, and prints a JSON payload showing:

- `model_calls_made: 0`
- `kernel_only_path: true`
- four matched cards (`group_trapped_coordination`,
  `voice_conservation_under_rubble`, `no_unstructured_movement_under_rubble`,
  `trapped_self_rescue`)
- `forbidden_violations: []`

No model weights required.

### Running the kernel test suite

```bash
make test-kernel
```

Runs the 20 kernel-specific tests across the 3 test files.

### Running the full orchestrator suite

```bash
make test
```

Expected: **119 passed**.

### Validating the public data DB

```bash
make data
```

Expected: `1539 validated, 0 failed`. This covers the 191 testimony files,
39 district priors, guidance cards, and SFT provenance inventory.

### Booting the orchestrator end-to-end

```bash
cd services/orchestrator
export SAAT72_MODEL_PROVIDER=mlx_gemma
export SAAT72_MLX_MODEL_PATH=$HOME/models/72saat/gemma4-e4b-72saat-sft-r32-d50v8a-safe-mlx
uv run uvicorn orchestrator.app:app --host 127.0.0.1 --port 8000
```

Then POST T021's text to `/agent/run` (see [`docs/REPRODUCIBILITY.md`](./REPRODUCIBILITY.md)
for the exact curl + jq pipeline).

### Reproducing on Kaggle (no local setup)

Open `notebooks/72saat-kernel-demo.ipynb` and Save & Run All. The notebook
loads `google/gemma-4` + `umutkeltek/72saat-d50v8a-safe` from
Kaggle Models and walks T021 in-notebook.
