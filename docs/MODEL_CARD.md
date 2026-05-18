# Model Card — `umutkeltek/72saat-d50v8a-safe`

## Quick reference

| Field | Value |
|---|---|
| Release name | `72saat-d50v8a-safe` |
| Kaggle Model slug | `umutkeltek/72saat-d50v8a-safe` |
| Base model (Kaggle) | `google/gemma-4` (variation `transformers/gemma-4-e4b-it`, v1) |
| Base model (training) | `unsloth/gemma-4-E4B-it-unsloth-bnb-4bit` |
| Method | QLoRA via Unsloth |
| License | CC-BY 4.0 for adapter; base model under Google Gemma Terms |

Gemma is a trademark of Google LLC. 72Saat is not endorsed by or
affiliated with Google.

## What this model does

A bounded role: **parse Turkish panic input into a structured situation
state for a downstream deterministic safety kernel.** The architectural
intent is `action_card: []` in the output — the kernel handles all
user-visible action authorship. The honest disclosure below explains
that the trained model still fills `action_card` with text regardless of
training corpus, and how the kernel addresses that.

## Training spec

| Hyperparameter | Value |
|---|---|
| LoRA rank | 32 |
| LoRA alpha | 32 |
| LoRA dropout | 0.05 |
| Epochs | 3 |
| Learning rate | 2.0e-4 (cosine scheduler) |
| Warmup steps | 15 |
| Batch | 2 × 8 grad-accum (effective batch 16) |
| Precision | bf16 |
| `completion_only_loss` | **false** (disclosed; post-hackathon work) |
| Hardware | Single RTX 4090, 24 GB VRAM |
| Wall time | ~14 minutes |
| Seed | 42 |

## SFT corpus composition (942 rows total)

| File | Rows | Purpose |
|---|---:|---|
| `data/datasets/sft/state.jsonl` | 350 | baseline state-extraction examples |
| `data/datasets/sft/_d50v8_staging/state_testimony_d50v8_new.jsonl` | 216 | testimony-derived state pairs (72 unique testimonies × 3 upsample) |
| `data/datasets/sft/tools.jsonl` | 350 | tool-router examples |
| `data/datasets/sft/boundaries-v2-reference.jsonl` | 26 | boundary-refusal examples |

**`data/datasets/sft/cards.jsonl` (242 rows) is deliberately EXCLUDED
from training.** The cards-jsonl SFT family had taught earlier model
generations (d50v6 / d50v7) to author 5-step `action_card` arrays
freely, in direct contradiction of the architecture's "model parses
state, kernel authors action" principle. Dropping cards.jsonl was the
architectural fix the T021 audit pointed to. The file is retained on
disk for reproducibility and future cards-task work.

## Evaluation summary

| Metric | d50v7-blind18 (prior) | d50v8a-safe (shipped) |
|---|---:|---:|
| Testimony alignment — aggregate | 0.581 | 0.514 |
| Testimony alignment — blind held-out 6 | 0.458 | 0.514 |
| Urgency match | 0.958 | 0.958 |
| Nemotron-3 Super 120B Pass B mean Likert | 3.31 / 5 | **2.83 / 5** |
| Nemotron-3 Super 120B Pass B raw harm flags (of 24) | 2 | **6** |
| Harm flags reachable by user post-kernel | — | **0** |

Full evaluation methodology lives in [`docs/EVALUATION.md`](./EVALUATION.md).
The HPO sweep that selected d50v8a-safe over three alternatives is
documented in [`docs/audits/HPO_SWEEP_RESULTS.md`](./audits/HPO_SWEEP_RESULTS.md).

## Why d50v8a-safe ships over d50v7 despite worse raw Nemotron score

d50v8a-safe is **materially worse** than d50v7 in raw form: the
Nemotron-3 Super 120B Pass B harm rate jumped from 2/24 (8%) to 6/24
(25%). Choosing d50v8a-safe is **not a raw-safety story.** It ships
because:

1. The corpus is fresher: 141 newly-crawled testimonies feed the d50v8
   SFT slot, vs the older corpus that fed d50v7.
2. The architecture is cleaner: `cards.jsonl` is dropped (the documented
   T021 fix); d50v7 was trained against the old corpus.
3. The adapter is better-regularized: LoRA dropout 0.05 (vs 0.0) and
   warmup 15 (vs 5).
4. Urgency match is preserved at 0.958 — matching d50v7 on the
   single most-defensible subclaim.

**Zero of d50v8a-safe's 6 raw harm flags reach the user post-kernel.**
This disparity is the load-bearing reason the kernel is not optional —
not a feature claim, but a documented architectural necessity.

## Honest model-specific limitations

- The raw model still authors harmful `action_card` content even with
  cards.jsonl removed. Gemma-4's instruction-tuning prior fills the
  `action_card` schema field regardless of training-corpus composition.
- `completion_only_loss=false` could not be enabled because of a TRL
  conflict with `formatting_func`. The loss-mask is full-sequence; the
  dataset audit ([`docs/audits/D50V7_DATASET_AUDIT.md`](./audits/D50V7_DATASET_AUDIT.md))
  found no schema-contaminated assistant targets, but enabling
  assistant-only loss remains documented future work.
- The phase-enum reconciliation between testimony schema (`trapped`,
  `first_24_hours`...) and card schema (`1_12_hours`...) is post-
  hackathon work. The kernel currently handles this via a legacy
  `applicable_modes` fallback in `card_router.py`.

For the full limitations list across model + kernel + evaluation + data,
see [`docs/LIMITATIONS.md`](./LIMITATIONS.md).

## Variant inventory (eleven total on disk; only d50v8a-safe ships)

| Variant | Why not shipped |
|---|---|
| d50v3 | April baseline; first product-grade fine-tune; the moment we learned synthetic eval was misleading (1.00 synthetic / 0.446 real testimony) |
| d50v4-pilot | 6 hand-authored testimony patches; flat aggregate |
| d50v5-10x | 6 patches × 10 upsample; flat alone, +0.031 with the deterministic `trapped_filter` runtime policy |
| d50v6-all24 | 48 testimony pairs × 10; urgency 0.58→1.00 BUT all 24 cases were in training — not eligible for honest reporting |
| d50v7-blind18 | 36 pairs × 10 with 6 BLIND held out; the one Nemotron Pass B flagged on T021 + T004; replaced after the kernel pivot |
| d50v8 baseline | inherited HPO (dropout 0.0, warmup 5); beaten by d50v8a-safe on regularization |
| **d50v8a-safe ★** | **SHIPPED** |
| d50v8b-aggressive | α=64, 4 epochs, LR 1.5e-4; urgency regressed to 0.625 |
| d50v8c-exploratory | rank 16, 4 epochs, LR 1.5e-4; **urgency collapsed to 0.083** — DO NOT SHIP |
| d50v9 (submission-day attempt) | First cards-corpus rebuild; cards assistant template collided with state schema, model emitted `observed`/`action_card` as dicts — structural regression. Superseded by d50v9-1 same day. |
| d50v9-1 (submission-day supplementary) | Public checkpoint: `umutkeltek/72saat-d50v9-1`. Cards corpus re-aligned to state schema. **3 independent Nemotron Pass B replication runs returned 0/24 harmful each (72 case-scorings)** — strongest harm number ever produced on this benchmark. Not last-day-swapped because the kernel-wrapped end-to-end eval is blocked by an `mlx_lm` 4-bit quantization mismatch in the orchestrator's loader, and d50v8a-safe ships with stronger end-to-end provenance (full HPO sweep + wrapped eval + live-smoke artifacts). Documented in `docs/EVALUATION.md` as evidence the architecture's safety guarantee is decoupled from raw-model harm count. |

## Reproducibility

- Training: `make train` (or directly `python training/train_unsloth.py
  --config training/configs/gemma4_e4b_sft_d50v8a_safe.yaml` on any
  CUDA host with Unsloth + TRL + transformers installed).
- T021 kernel reproduction (no model weights): `make t021`.
- Notebook (Kaggle-hosted reproduction): `notebooks/72saat-kernel-demo.ipynb`.
- Local end-to-end via MLX: see [`docs/REPRODUCIBILITY.md`](./REPRODUCIBILITY.md).
