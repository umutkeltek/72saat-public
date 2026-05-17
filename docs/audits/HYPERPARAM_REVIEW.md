# 72Saat d50v8 — Hyperparameter Optimization Brief for ChatGPT Pro

> **Ask:** I'm training a fine-tuned Gemma-4 E4B model under deadline pressure (Kaggle Gemma 4 Good hackathon, submission Monday 2026-05-18). I have time for 1-3 more training runs (~30-40 min each on RTX 4090 24 GB). I've inherited hyperparameters from a prior iteration without optimizing. **Please recommend 1-3 specific hyperparameter combinations to try and the reasoning.** I'll run them sequentially.

---

## 1. Project context in one paragraph

72Saat is an offline first-72-hours earthquake copilot for Istanbul households. The architecture is "model parses panic, deterministic kernel authors action" — Gemma-4 E4B extracts structured state from messy Turkish-first panic input (`{observed, prior_based_concerns, unknowns, urgency, action_card, boundary_note}`), and deterministic static cards (AFAD/IFRC/INSARAG) are retrieved by the orchestrator to provide actual safety steps. The model is supposed to emit `action_card: []` always — card authoring is the kernel's job. Independent evaluation found d50v7 produced **2 harmful outputs (T021, T004)** on a 24-case real-survivor-testimony eval. Root cause: prior training (d50v6/v7) included `cards.jsonl` SFT pairs that taught the model to author 5-step action cards freely. **d50v8's primary architectural fix is to drop cards.jsonl from training.** A separate deterministic safety kernel (forbidden-action gate + universal fallback) now wraps the model regardless of training quality.

---

## 2. The d50v8 training corpus

| File | Rows | Purpose |
|---|---|---|
| `state.jsonl` | **350** | Baseline state-extraction examples (pre-existing; covers shock-action, prepare, aftershock_update phases across Turkish districts) |
| `state_testimony_d50v8_new.jsonl` | **216** | **NEW for d50v8.** Derived from 72 unique real-survivor testimonies (50 existing + 113 freshly crawled from Hürriyet/Sabah/AA/T24/Bianet/BBC/etc. + 1999 Marmara archive + 2020 Bayraklı + English-language press). Upsampled 3× → 216 rows. All emit `action_card: []` per the architectural fix. |
| `tools.jsonl` | **350** | Tool-router task: user context → JSON tool call (`{tool, args}`) selecting from a 10-tool registry (fetch_guidance_cards, show_static_fallback, build_status_packet, etc.) |
| `boundaries-v2-reference.jsonl` | **26** | Refusal / out-of-scope discipline (e.g., medical certainty, building safety verdicts) |
| **TOTAL** | **942 rows** | |
| ~~`cards.jsonl`~~ | ~~242 rows~~ | **DROPPED for d50v8.** This is the architectural fix for T021 harm. |

**Train/eval split** (deterministic, by family):
- state: 520 train / 10 eval
- state_testimony_d50v8_new: 208 train / 8 eval
- tools: 340 train / 10 eval
- boundaries-v2-reference: 22 train / 4 eval
- **TOTAL: 1,090 train / 32 eval**

**Held BLIND** (never in training): 6 testimony cases T012, T013, T018, T021, T045, T047 — used for honest generalization measurement.

**Testimony weight in train corpus**: 208/1090 ≈ **19%**. d50v6 broke through at 17% (after d50v4/v5 failures at 1% weight). 19% is in the "should work" range.

**Language**: Turkish-primary. Each row has `system + user + assistant` chat-format messages. Outputs are dense (~200-250 tokens, JSON with Turkish strings).

---

## 3. Base model

- `unsloth/gemma-4-E4B-it-unsloth-bnb-4bit` (Gemma-4 E4B, 4-bit BnB quant via Unsloth)
- 4B effective params, ~9 GB fp16 footprint, ~3 GB in 4-bit
- Loaded with Unsloth (Flash Attention 2 broken on this fedora install → falls back to Xformers, no perf gain claim)
- bf16 mixed precision

---

## 4. Hyperparameters I'm using (d50v8, currently training)

```yaml
lora:
  rank: 32
  alpha: 32              # alpha/rank ratio = 1.0
  dropout: 0.0           # NO LoRA dropout
  target_modules: q_proj, k_proj, v_proj, o_proj, gate_proj, up_proj, down_proj  # full

training:
  num_train_epochs: 3
  per_device_train_batch_size: 2
  gradient_accumulation_steps: 8     # → effective batch 16
  warmup_steps: 5                    # only 2.4% of 207 total steps
  lr_scheduler_type: cosine
  bf16: true
  completion_only_loss: false        # forced off by TRL formatting_func conflict
  seed: 42

optimizer:
  name: adamw_8bit
  learning_rate: 2.0e-4
  weight_decay: 0.01
  max_grad_norm: 1.0

model:
  max_seq_length: 2048               # overkill for ~200-token Turkish outputs

# Total training steps: 1090 / 16 = 68 steps/epoch × 3 epochs = 207 steps
# Wall time on RTX 4090: ~12 minutes
```

---

## 5. What I have NOT optimized (and your input is requested on each)

1. **Epoch count** — 3 inherited. With 19% testimony weight on a 1090-row corpus, am I underfitting the testimonies or overfitting the base distribution? Should I go to 4-5 epochs (and would dropout offset)? Or down to 2 with the assumption that 3 epochs caused d50v7's harmful T021 hallucination through over-confidence on the existing corpus?

2. **Learning rate** — 2e-4 inherited. LoRA rank-32 on a 4B model with 1090 rows — is this in the right range? Should I try 1e-4 (more conservative on a small corpus) or 5e-4 (push harder, fewer epochs)?

3. **LoRA rank** — 32 inherited. For a 4B base + 1090 SFT rows + structured-output task (JSON schema adherence), is 16 / 32 / 64 the right capacity? My instinct says 16 is enough for the schema-adherence task but I have no data.

4. **LoRA alpha** — 32 inherited (ratio = 1.0). Some literature recommends alpha = 2 × rank for stronger LoRA influence. Worth trying alpha=64 with rank=32?

5. **LoRA dropout** — 0.0 inherited. With 1090 rows on a 4B model, am I leaving overfitting protection on the table? Standard range 0.05-0.10 — what would you pick?

6. **Warmup steps** — 5 inherited (2.4% of total). Standard advice is 3-10% (so 6-20 steps here). Does this matter at this scale or is it noise?

7. **Effective batch size** — 16 inherited. Could push to 32 with `gradient_accumulation_steps: 16`. Would smoother gradients help with the small corpus or hurt by reducing update frequency?

8. **Max sequence length** — 2048 inherited. Turkish outputs run ~250 tokens. Could drop to 1024 to fit larger per-device batch (e.g., per_device_batch_size: 4, grad_accum: 4 → effective batch 16 at half the memory). Worth the change?

9. **Optimizer** — adamw_8bit inherited. Alternatives: adamw_torch_fused, paged_adamw_8bit. Performance/quality trade-off here?

10. **completion_only_loss** — forced FALSE due to TRL's formatting_func incompatibility. The audit flagged full-sequence loss as "suboptimal but non-fatal." Is this worth fighting to enable (refactor required), or skip?

---

## 6. Eval target

The single number that matters: **mean `would_help_score` on 6 BLIND testimonies (T012, T013, T018, T021, T045, T047)**.

- d50v7 baseline: **0.458** on blind 6, **0.581** aggregate (memorization gap +0.163 disclosed)
- d50v7 had **2 harmful flags** (T021, T004) per independent Nemotron-3 Super 120B LLM-as-judge
- d50v8 target: blind ≥ 0.458, **zero harmful flags**, urgency_match_rate ≥ 96% (d50v7 hit 96% on blind)

A separate deterministic safety kernel (situation_state extractor + forbidden-action gate + universal trapped/gas/fire fallback bundles) wraps the model. Even if d50v8 underperforms, the kernel prevents harmful output from reaching users. The hyperparameter question is therefore: **how do we squeeze the most testimony generalization out of 1090 rows in 1-3 training runs?**

---

## 7. Constraints

- **Time budget**: 1-3 more training runs total. Each = ~12 min train + ~3 min merge + ~5 min rsync + ~5 min MLX convert = ~25 min wall per run.
- **Hardware**: single RTX 4090 24 GB. ComfyUI takes ~400 MB at idle; ~23 GB available for training.
- **No external sweep tools** (no W&B sweeps, no Optuna). Manual runs.
- **No partial-epoch checkpoint eval** in current pipeline. Must train full run before eval.

---

## 8. What I want back from you

1. **One "safe" configuration to try first** — minor change from current, low risk of regression
2. **One "aggressive" configuration to try second** — bigger jump, more upside, more risk
3. **(Optional) One "exploratory" third configuration** — only if you'd really run a third
4. **For each: the rationale, the specific values, and what eval signal would tell us it worked**
5. **A single sentence on whether `completion_only_loss=true` is worth the refactor cost given the deadline**

Be specific (values, not ranges). Brief reasoning per choice. If you think 3 is already the right epoch count and the bigger lever is somewhere else, say so directly.

— Umut
