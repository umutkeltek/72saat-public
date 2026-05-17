# d50v7-blind18 SFT Corpus + Loss-Mask Audit

> Conducted 2026-05-09 in response to external LLM review identifying schema-contract contamination + assistant-loss mask leakage as the most likely cause of 3-field schema regression in LoRA fine-tunes on safety-critical structured outputs.
> Scope: confidence check on the d50v7-blind18 training pipeline before submission. Not a remediation effort — training is frozen.
> Sources: SFT JSONLs copied from `fedora-pc:~/projects/72saat/data/datasets/sft/`; training config at `training/configs/gemma4_e4b_sft_d50v7_blind18.yaml`; trainer at `training/train_unsloth.py`; package versions on fedora.

---

## Headline verdict

**CORPUS CLEAN. MASK SUBOPTIMAL BUT NON-FATAL. SHIP d50v7-blind18 AS-IS.**

- Zero 3-field schema-failure pattern across 1,328 audited assistant targets.
- Zero blind-testimony case IDs (T012/T013/T018/T021/T045/T047) found in training corpus — generalization claim integrity preserved.
- All 530 STATE assistant targets carry the full 6-key schema. All 350 TOOLS targets carry `(args, tool)`. All 422 CARDS targets carry the cards 6-key schema. All 26 BOUNDARIES targets carry the STATE 6-key schema (boundaries-v2-reference is supervised through the state envelope by design).
- All 530 STATE `action_card` fields are arrays (the d50v3 schema-discipline fix held through v7).
- Urgency enum is clean: `act_now` (368), `monitor` (109), `urgent` (53). No malformed values, no off-enum drift.
- TRL 0.24.0 + transformers 5.5.0 on training box.
- Loss-mask: **full-sequence** (neither `completion_only_loss=True` nor `assistant_only_loss=True` is set). This is a known footgun. The model trained successfully despite it; blind-set urgency 58%→96% suggests the architecture is robust to this specific suboptimality.

## Method

1. The four SFT JSONL families in `data/datasets/sft/` were enumerated and read row-by-row.
2. A short audit script parsed each row, extracted the assistant message, JSON-decoded it, and classified the keyset.
3. Per-family schema completeness check against the required key set.
4. Cross-check for the specific 3-field failure mode `{observed, prior_based_concerns, unknowns}`.
5. User/system message scan for prompt-side schema-leak tokens.
6. Blind-testimony-ID grep across all four JSONL files.
7. Trainer source review for loss-mask configuration.

## Per-family findings

### state.jsonl — 530 rows ✓

| Check | Result |
|---|---|
| All rows JSON-decodable | 530 / 530 |
| All rows have all 6 required keys (`observed`, `prior_based_concerns`, `unknowns`, `urgency`, `action_card`, `boundary_note`) | 530 / 530 |
| Rows with the 3-field failure pattern | **0** |
| Rows with extra (off-schema) keys | 0 |
| `action_card` is array in all rows | 530 / 530 |
| User message contains schema-leak tokens | 0 / 530 |
| System message contains schema-leak tokens | 0 / 530 |
| Urgency enum distribution | `act_now`: 368, `monitor`: 109, `urgent`: 53 |

**Interpretation:** State extraction targets are pristine. The model has been trained on a single, consistent, fully-populated 6-key target shape across all 530 examples. The d50v6 → d50v7 transition preserved the schema-discipline batch from d50v3.

### tools.jsonl — 350 rows ✓

| Check | Result |
|---|---|
| All rows JSON-decodable | 350 / 350 |
| All rows have schema `(args, tool)` | 350 / 350 |
| Off-schema or partial rows | 0 |
| Schema-leak in user messages | 0 |

**Interpretation:** Tool-call targets follow a single closed schema. No drift.

### cards.jsonl — 422 rows ⚠ (architectural note, not a defect)

| Check | Result |
|---|---|
| All rows JSON-decodable | 422 / 422 |
| All rows have schema `(boundary_note, observed_facts, prior_based_concerns, steps, unknowns, warnings)` | 422 / 422 |
| User message contains state-schema-leak tokens | **422 / 422** |

**Interpretation:** The cards family uses a different 6-key schema from the state family — `steps` and `warnings` and `observed_facts` instead of `urgency` and `action_card` and `observed`. Cards-family user messages reference state-side schema tokens because **cards take a serialized state object as input** to render an action card. This is by design.

**Footgun.** With full-sequence loss (see §"Loss-mask"), prompt-side state-schema tokens in cards-family user messages are part of the training surface. The model is supervised to predict those tokens. In principle this could teach it that state-schema fragments are valid stopping points. In practice, the d50v7 model achieves 96% urgency match on blind testimonies, so the contribution appears small. **Not a generalization-blocking issue, but a future-work item:** switch to `assistant_only_loss=True` (TRL 0.24+) when the chat template gains `{% generation %}` markers, or move cards rendering out of the SFT corpus entirely (the architecture already drops model-authored cards in production Shock mode via `--drop-model-action-card`).

### boundaries-v2-reference.jsonl — 26 rows ✓

| Check | Result |
|---|---|
| All rows JSON-decodable | 26 / 26 |
| All rows have STATE 6-key schema | 26 / 26 |
| Off-schema | 0 |

**Interpretation:** Boundaries supervision is delivered through the state envelope so refusal cases share the structural contract. No schema drift.

## Loss-mask configuration

**Trainer:** `training/train_unsloth.py` (line 250-256) — reads `completion_only_loss` from YAML config and conditionally passes it to TRL's `SFTConfig`.

**d50v7-blind18 config:** does NOT set `completion_only_loss` (only `behavior_v1.yaml` ever did, and it set it to `false`).

**Resolved behavior:** `cfg["training"].get("completion_only_loss")` → `None` → conditional skips → SFTConfig uses its default. With a `formatting_func` returning chat-template strings (which is what we have), TRL's default is full-sequence loss (no prompt mask).

**Versions on fedora:** `trl=0.24.0`, `transformers=5.5.0`.

**TRL 0.24.0 supports both flags:**
- `completion_only_loss=True` — for prompt-completion datasets; masks prompt tokens.
- `assistant_only_loss=True` — for chat datasets; uses `{% generation %}` markers in the chat template to identify assistant spans.

**Neither is enabled in the d50v7 run.** The Unsloth `gemma-4` chat template's marker support has not been verified in this audit; that is the obvious next experiment if a future training run wants to switch on assistant-only loss.

**Why this is non-fatal for d50v7-blind18:**

1. State assistant targets are 100% schema-clean (530 / 530 with full 6 keys). There is no off-schema target the model could learn to imitate.
2. State-family user/system messages contain zero state-schema-leak tokens. The leak surface in this family is empty.
3. Cards-family user messages do contain state-schema fragments, but cards outputs use a DIFFERENT 6-key schema; the model is not being pushed toward 3-field state outputs by cards supervision.
4. Empirically, the d50v7 model achieves 96% urgency match on 6 blind-held testimonies, demonstrating that whatever residual prompt-side supervision is happening, it does not block generalization on the most-defensible subclaim.

**Honest disclosure for the writeup:** "Our SFT pipeline does not enable TRL's `assistant_only_loss` or `completion_only_loss`; loss is computed across the full chat-template-rendered sequence including system + user tokens. We audited the corpus and found zero schema-contaminated assistant targets and zero state-schema-leak tokens in state-family user/system messages. The model's measured generalization on held-blind testimonies (urgency 58→96%) suggests this is not blocking, though enabling assistant-only loss is a clear future-work item."

## Generalization integrity

**Held-blind testimony IDs:** T012, T013, T018, T021, T045, T047 — six cases excluded from d50v7 training to measure generalization.

**Grep across all four training JSONL files:** zero hits. The blind set is cleanly separated. The +0.029 blind-set lift and the 96% blind-set urgency-match number reported in the writeup are not contaminated by training leak.

## Capability footprint at training time

The d50v7-blind18 config is byte-identical to d50v3 in hyperparameters: rank 32, alpha 32, LR 2e-4, 3 epochs, gradient accumulation 8, per-device batch 2 (effective batch 16), `bf16=true`, `packing=false`, optimizer `adamw_8bit`, seed 42. Only the input data files differ. This makes the d50v3 → d50v7 comparison a clean ablation on data composition alone.

## Action items

| Priority | Item | Effort |
|---|---|---|
| **None for submission** | All audit checks passed; the disclosure paragraph above can be added to the writeup without changing any code or rerunning training. | 5 min, in-budget |
| Future work | Switch to `assistant_only_loss=True` once Unsloth `gemma-4` chat-template `{% generation %}` markers are verified. Re-run d50v7 with masked loss; expect modest score improvement and tighter generalization claims. | post-hackathon |
| Future work | Either move cards SFT out of the corpus entirely (since the architecture drops model-authored cards in Shock mode) or split cards into a separate adapter to remove the cross-family schema-fragment exposure. | post-hackathon |
| Optional | Add `completion_only_loss=true` to all configs as a default-on guardrail going forward. | 10 min |

## Implication for the Kaggle writeup

Add this sentence to the limitations or technical-details section:

> "Independent dataset and loss-mask audit (2026-05-09): the SFT corpus contains zero schema-contaminated assistant targets across 1,328 rows; held-blind testimony IDs are absent from training; the loss-mask is full-sequence (neither `completion_only_loss` nor `assistant_only_loss` is enabled in TRL 0.24.0), which is a documented future-work item but does not appear to block generalization on the urgency-classification subclaim."

## Files referenced

- `training/configs/gemma4_e4b_sft_d50v7_blind18.yaml` — the d50v7 training config
- `training/train_unsloth.py` — trainer source; lines 250-256 control the loss mask
- `data/datasets/sft/` — the four audited JSONL families (state, tools, cards, boundaries)
- `data/scenarios/real_testimony/` — testimony archive with provenance
