# Training Pipeline

72Saat's fine-tuned model is `umutkeltek/gemma4-e4b-72saat-d50v8a-safe`,
a QLoRA adapter on Gemma-4 E4B trained via **Unsloth** in ~14 minutes on
a single RTX 4090.

This document describes the training pipeline end-to-end: data, config,
runner, sweep, and the architectural decision to exclude `cards.jsonl`.

## Why Unsloth

Unsloth is the framework that lets a 4B-parameter model fine-tune in
under 15 minutes on consumer hardware. The 72Saat training pipeline uses
Unsloth at three layers:

1. **Base model:** `unsloth/gemma-4-E4B-it-unsloth-bnb-4bit` — Unsloth's
   bnb-4bit prep of Google's Gemma-4 E4B-IT.
2. **LoRA setup:** `FastLanguageModel.get_peft_model(...)` for the
   adapter (see `training/train_unsloth.py:100`).
3. **Memory-efficient checkpointing:**
   `use_gradient_checkpointing: "unsloth"` in the config — Unsloth's
   own gradient-checkpointing implementation, not the generic PyTorch
   one.

This is why 72Saat is also a fit for the **Unsloth Special-Tech track**:
the entire training pipeline is built on Unsloth, the QLoRA configuration
is externally reviewed (see [`docs/audits/HYPERPARAM_REVIEW.md`](./audits/HYPERPARAM_REVIEW.md)),
and the configs are reproducible from this repo.

## Hyperparameters (shipped d50v8a-safe config)

The full config lives at
`training/configs/gemma4_e4b_sft_d50v8a_safe.yaml`. Highlights:

```yaml
run_name: gemma4-e4b-72saat-sft-r32-d50v8a-safe

model:
  base_id: unsloth/gemma-4-E4B-it-unsloth-bnb-4bit
  max_seq_length: 2048
  load_in_4bit: true
  chat_template: gemma-4

lora:
  rank: 32
  alpha: 32
  dropout: 0.05
  use_gradient_checkpointing: unsloth
  target_modules_fallback: [q_proj, k_proj, v_proj, o_proj,
                            gate_proj, up_proj, down_proj]

training:
  num_train_epochs: 3
  per_device_train_batch_size: 2
  gradient_accumulation_steps: 8
  warmup_steps: 15
  lr_scheduler_type: cosine
  packing: false
  seed: 42
  bf16: true
  completion_only_loss: false   # disclosed; post-hackathon work

optimizer:
  name: adamw_8bit
  learning_rate: 2.0e-4
  weight_decay: 0.01
  max_grad_norm: 1.0
```

## SFT corpus

| File | Rows | Role |
|---|---:|---|
| `data/datasets/sft/state.jsonl` | 350 | baseline state-extraction |
| `data/datasets/sft/_d50v8_staging/state_testimony_d50v8_new.jsonl` | 216 | testimony-derived state pairs (72 unique × 3 upsample) |
| `data/datasets/sft/tools.jsonl` | 350 | tool-router examples |
| `data/datasets/sft/boundaries-v2-reference.jsonl` | 26 | boundary-refusal examples |
| **Total** | **942** | |

**Excluded by design:** `data/datasets/sft/cards.jsonl` (242 rows). The
cards-family SFT had taught d50v6 and d50v7 to author 5-step
`action_card` arrays freely, which is the failure mode the T021 audit
surfaced. Dropping it was the architectural fix. The file is retained
on disk for reproducibility / future cards-task experiments but is
intentionally not referenced in any `gemma4_e4b_sft_d50v8*.yaml` config.

The dataset audit ([`docs/audits/D50V7_DATASET_AUDIT.md`](./audits/D50V7_DATASET_AUDIT.md))
verified that the SFT corpus is clean:

- 530/530 state targets carry the full 6-key schema
- 0 schema-contaminated assistant targets
- 0 schema-leak tokens in state-family user/system messages
- 0 blind-testimony case IDs (T012, T013, T018, T021, T045, T047) in
  the training corpus — generalization claim integrity preserved

## Pipeline

```
        Mac (Apple Silicon, MLX)              Linux + CUDA (RTX 4090)
        ─────────────────────────             ──────────────────────────
        write configs + data                  receive configs + data via rsync
                                              ↓
                                              Unsloth QLoRA fine-tune
                                              (training/train_unsloth.py)
                                              ↓
                                              merge LoRA adapter into bf16
                                              (training/merge_adapter.py)
                                              ↓
        rsync merged checkpoint back  ←──────
        mlx_lm.convert → MLX adapter
                                              
        ↓
        local inference via the orchestrator's MLX provider
```

The shell drivers parameterize this pipeline:

| Script | Purpose |
|---|---|
| `training/train_one.sh` | Single-config end-to-end pipeline (push config → SFT → merge → rsync back → MLX convert) |
| `training/train_d50v8.sh` | d50v8-specific driver |
| `training/eval_one.sh` | Testimony + Nemotron eval driver |
| `training/sweep_d50v8.sh` | Run all 3 d50v8 HPO configs in sequence |
| `training/overnight_sweep.sh` | Supervisor that waits + runs `sweep_d50v8.sh` |

Each script carries an `INFRA NOTE` banner at the top explaining the
Mac↔CUDA-host pattern and noting the portable alternative: skip the
orchestration entirely and run `python training/train_unsloth.py
--config <yaml>` directly on any CUDA host.

## The 4-config HPO sweep that selected d50v8a-safe

The d50v8 corpus was trained under four different hyperparameter configs
on 2026-05-16 (~3h06m total wall time). Results in
[`docs/audits/HPO_SWEEP_RESULTS.md`](./audits/HPO_SWEEP_RESULTS.md):

| Config | r | α | dropout | epochs | LR | warmup | urgency | aggregate | Nemotron Pass B harm |
|---|---:|---:|---:|---:|---|---:|---:|---:|---:|
| d50v8 (baseline) | 32 | 32 | 0.0 | 3 | 2.0e-4 | 5 | 0.667 | 0.456 | 6 |
| **d50v8a-safe ★** | **32** | **32** | **0.05** | **3** | **2.0e-4** | **15** | **0.958** | **0.514** | **6** |
| d50v8b-aggressive | 32 | 64 | 0.05 | 4 | 1.5e-4 | 15 | 0.625 | 0.472 | 5 |
| d50v8c-exploratory | 16 | 32 | 0.05 | 4 | 1.5e-4 | 15 | 0.083 | 0.369 | 8 |

ChatGPT Pro reviewed the three new candidate configs (Safe / Aggressive /
Exploratory) before the sweep launched; the review is preserved at
[`docs/audits/HYPERPARAM_REVIEW.md`](./audits/HYPERPARAM_REVIEW.md). The
prediction held: rank 32 is the floor (rank 16 collapsed urgency to
0.083); dropout is the right knob; alpha increases need careful LR
offset that wasn't tuned enough.

## Reproducing training

### Portable path (any CUDA host with Unsloth installed)

```bash
pip install "unsloth[cu121-torch260]" trl datasets pyyaml
python training/train_unsloth.py \
  --config training/configs/gemma4_e4b_sft_d50v8a_safe.yaml
```

### Driven path (Mac → remote CUDA host)

Edit the `REPO_LOCAL` / `REPO_REMOTE` / SSH host in `training/train_one.sh`
to match your environment, then:

```bash
./training/train_one.sh \
  training/configs/gemma4_e4b_sft_d50v8a_safe.yaml \
  gemma4-e4b-72saat-sft-r32-d50v8a-safe
```

### Sweep (all 3 HPO candidates)

```bash
./training/sweep_d50v8.sh
```
