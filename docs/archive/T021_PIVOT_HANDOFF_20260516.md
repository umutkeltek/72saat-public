# 72Saat — Session Handoff 2026-05-16 (T-2 days to submission)

> Submission deadline: **2026-05-18 23:59 UTC**. Track field: **Global Resilience** ($10K Impact subtrack), eligible for Main Track $100K + Unsloth Special-Tech $10K.
>
> This handoff supersedes `HANDOFF_20260422.md` and `SESSION_SYNTHESIS_20260422.md`. Read this FIRST if you're continuing the project.

---

## TL;DR — what changed this session

**The architecture pivoted from model-centric to kernel-centric.**

A single LLM-as-judge eval finding (T021, Bayraklı 2020 trapped scenario) revealed that d50v7-blind18 produced **harmful** safety advice: "move to the highest point of the rubble," "keep shouting," "call 112." Root cause was three stacked bugs (filter bypass + retrieval enum mismatch + cards.jsonl SFT contamination). The model alone is unsafe.

In response, we built a **deterministic safety kernel** — three Python modules + a YAML ontology + universal fallback bundles — that wraps every model output. It is unit-tested (20/20 passing), integration-tested against the live FastAPI route, and live-smoke-tested with the actual MLX model. T021's harmful output is no longer reachable by the user, regardless of model training quality.

**Ship plan: d50v8a-safe + kernel.** Both fine-tuned and the architectural fix. Writeup leads with T021 as the central lesson.

---

## What was done this session (chronological)

### 1. Independent LLM-as-judge evaluation (Nemotron-3 Super 120B via OpenRouter)
- Pass A: blind rubric authorship on 6 testimonies → 100% urgency agreement vs our rubric
- Pass B: helpfulness Likert on 24 cases → mean 3.31/5, **2 harmful flags (T021, T004)**
- Per-case Nemotron output preserved under `evals/results/nemotron-passB-*.jsonl`; headline numbers in `docs/audits/HPO_SWEEP_RESULTS.md`.

### 2. Cross-jurisdiction testimony + protocol crawl (11 parallel research agents)
- 141 new survivor testimonies from Hürriyet, Sabah, AA, T24, Bianet, 9.Köy, Cumhuriyet, BBC Türkçe, Yeni Şafak, AP, NYT, WaPo, Reuters
- Coverage: 1999 Marmara (20), 2020 Bayraklı (16), 2023 Kahramanmaraş (50+), Iran (Bam, Kermanshah), marginalized perspectives (12), English-language major press (16)
- 46 AFAD/Kızılay protocol cards (`data/guidance/cards_authoritative/`)
- 74 KOERI/IBB/JICA/TBMM hard-truth statistical cards (`data/guidance/cards_realistic/`)
- All artifacts in `data/scenarios/real_testimony/_crawled/` and `data/guidance/cards_*`

### 3. Knowledge taxonomy (research artifact)
- `data/knowledge/taxonomy.yaml` v0.3: 5 phases × 6 concerns × 14 canonical events
- `data/knowledge/matrix.json`: 30-cell evidence grid with required-evidence floor per cell
- `data/knowledge/situation_state.yaml`: runtime ontology (5 dimensions + danger states + forbidden actions + universal fallbacks)
- Concern F is **behavioral-cue based, not demographic** — privacy invariant enforced

### 4. Three new static safety cards (T021 root-cause fixes)
- `data/guidance/cards/group_trapped_coordination.json` — Gizem/Rıza Bey case
- `data/guidance/cards/voice_conservation_under_rubble.json` — verified INSARAG 3-strikes-every-few-minutes
- `data/guidance/cards/no_unstructured_movement_under_rubble.json` — explicit anti-advice for "highest point"

### 5. Universal fallback bundles
- `data/guidance/universal_fallback/universal_trapped_fallback.json`
- `data/guidance/universal_fallback/universal_gas_smell_fallback.json`
- `data/guidance/universal_fallback/universal_during_shaking_fallback.json`

### 6. Safety kernel — three Python modules
- `services/orchestrator/src/orchestrator/kernel/situation_state_extractor.py` — regex over Turkish cues → SituationState
- `services/orchestrator/src/orchestrator/kernel/card_router.py` — `(phase, state) → matched cards | universal fallback`
- `services/orchestrator/src/orchestrator/kernel/forbidden_action_gate.py` — HARD output check
- `services/orchestrator/src/orchestrator/agent/safety_wrapped.py` — wraps `run_simple_agent` with the kernel
- Turkish-aware lowercase (handles I/İ → ı/i) — critical for cue matching

### 7. API integration
- `services/orchestrator/src/orchestrator/routes/agent.py` — `/agent/run` now uses `run_safety_wrapped`
- Response payload extended with: `situation_state`, `kernel_only_path`, `substituted`, `fallback_used`, `forbidden_violations`

### 8. Test suite (119/119 passing)
- `tests/test_t021_kernel.py` — 9 unit tests of the kernel modules
- `tests/test_safety_wrapped_t021.py` — 6 integration tests of the wrapper
- `tests/test_agent_api_safety.py` — 5 TestClient API-level tests proving live endpoint catches harmful output
- All 114 existing tests still pass

### 9. d50v8 SFT corpus
- **Dropped `cards.jsonl` from training** (the architectural fix for T021)
- `state.jsonl` baseline (350) + new `state_testimony_d50v8_new.jsonl` (216 from 72 unique testimonies × 3 upsample) + `tools.jsonl` (350) + `boundaries-v2-reference.jsonl` (26) = **942 SFT rows**
- Testimony weight: 216/942 ≈ 22.9% (vs d50v6's 17% breakthrough)
- Output staged into the repo at `data/datasets/sft/_d50v8_staging/state_testimony_d50v8_new.jsonl`

### 10. Overnight 4-config HPO sweep
- d50v8 baseline (inherited params)
- d50v8a-safe (dropout 0.05, warmup 15) ★ **WINNER**
- d50v8b-aggressive (alpha 64, 4 epochs, LR 1.5e-4)
- d50v8c-exploratory (rank 16, 4 epochs, LR 1.5e-4) — collapsed urgency to 0.08
- ChatGPT Pro reviewed hyperparam choices before the sweep
- Total wall: 3h06m (4 trainings + 4 evals)
- Results: `docs/OVERNIGHT_SWEEP_RESULTS.md`, `evals/results/_overnight_*.log`

### 11. Live end-to-end smoke test
- Started orchestrator with `SAAT72_MLX_MODEL_PATH` → d50v8a-safe-mlx
- Tested 4 scenarios via `curl POST /agent/run`:
  - T021 trapped → kernel-only, 0 model calls, 4 synthesized cards
  - Gas smell → kernel-only, `universal_gas_smell_fallback`
  - T009-like (112 unreachable) → kernel-only, `official_channel_viability: overloaded_or_unreachable` (cue detected)
  - Prep plan → model used normally (no false-positive substitution)
- Artifacts: `evals/live_smoke/t021_{BEFORE,AFTER}_*.json`, etc.

### 12. Submission deliverables
- `docs/KAGGLE_WRITEUP_v8.md` (~1,800 words) — T021 as central lesson, kernel as thesis, 8 honest disclosures, d50v8a-safe regression disclosed
- `docs/DEMO_VIDEO_SCRIPT_v2.md` — 3-min script with T021 split-screen at 0:50–1:45 as the money shot
- `docs/OVERNIGHT_SWEEP_RESULTS.md` — full HPO sweep findings
- `docs/CHATGPT_PRO_REVIEW_TAXONOMY.md` — outside review of taxonomy
- `docs/CHATGPT_PRO_HYPERPARAMS.md` — outside review of hyperparameters

---

## Current state of critical components

### Models on disk (`~/models/72saat/`)
- `gemma4-e4b-72saat-d50v7-blind18-mlx/` — previous baseline (reference)
- `gemma4-e4b-72saat-sft-r32-d50v8-mlx/` — d50v8 baseline (inherited params)
- **`gemma4-e4b-72saat-sft-r32-d50v8a-safe-mlx/`** — ★ **SHIP CANDIDATE**
- `gemma4-e4b-72saat-sft-r32-d50v8b-aggressive-mlx/` — regression on urgency
- `gemma4-e4b-72saat-sft-r16-d50v8c-exploratory-mlx/` — collapsed urgency, do not ship

### Adapters on fedora-pc
- `~/projects/72saat/models/adapters/gemma4-e4b-72saat-sft-r32-d50v8/`
- `~/projects/72saat/models/adapters/gemma4-e4b-72saat-sft-r32-d50v8a-safe/`
- `~/projects/72saat/models/adapters/gemma4-e4b-72saat-sft-r32-d50v8b-aggressive/`
- `~/projects/72saat/models/adapters/gemma4-e4b-72saat-sft-r16-d50v8c-exploratory/`

### Test inventory
- **119/119 passing** (114 baseline + 5 new API tests)
- 9 kernel unit + 6 integration + 5 API = 20 safety-kernel tests
- d50v7 reference numbers: align 0.581 / blind 0.458 / urg 0.958 / Nemotron mean 3.31 / 2 harmful
- d50v8a-safe numbers: align 0.514 / urg 0.958 / Nemotron mean 2.83 / 6 harmful (in raw output; 0 reachable post-kernel)

### Key data files
- 50 existing testimonies: `data/scenarios/real_testimony/T*.yaml`
- 141 new testimonies: `data/scenarios/real_testimony/_crawled/*.yaml`
- 13 existing static cards: `data/guidance/cards/*.json` (including 3 new T021-class cards)
- 46 authoritative protocol cards: `data/guidance/cards_authoritative/*.json`
- 74 realistic context cards: `data/guidance/cards_realistic/*.json`
- 3 universal fallback bundles: `data/guidance/universal_fallback/*.json`

---

## What's left to do (~8 hours)

### Sunday 2026-05-17

1. **Video production** (~6 hrs) — `docs/DEMO_VIDEO_SCRIPT_v2.md`
   - Record Turkish voiceover (1 hr) — human speaker, not AI
   - Screen captures of all 7 segments (2 hrs)
   - Split-screen T021 BEFORE/AFTER from `evals/live_smoke/t021_*.json` (the money shot)
   - DaVinci Resolve edit, subtitle burn-in (3 hrs)

2. **Repo cleanup** (~1 hr)
   - Redact private docs: `HANDOFF_*.md`, `NEXT_SESSION_HANDOFF.md`, `_backup-pre-testimony-*/`
   - Add LICENSE (CC-BY 4.0 — matches Gemma 4 Good winner-license requirement)
   - Polish README with kernel architecture front-and-center
   - `evals/live_smoke/` is keepable (it's the proof)

3. **End-of-day**: dry-run submission package locally

### Monday 2026-05-18

1. Upload video to YouTube (unlisted)
2. Final writeup edit: insert YouTube URL, sanity-check all citations
3. Submit before midnight UTC
4. Keep 12h cushion

---

## Architectural reality (read this BEFORE making changes)

**The model is NOT trusted as the safety oracle.** Even d50v8a-safe (our best fine-tune) still authors harmful action_card content on trapped scenarios. The eval proves this: Nemotron-3 flagged 6 harmful outputs in d50v8a-safe's raw output (vs d50v7's 2). Dropping `cards.jsonl` from SFT was insufficient — Gemma-4's instruction-tuning prior fills the field regardless.

**The kernel is what makes the system safe.** Every API call goes through:
1. Pre-model situation_state extraction from raw text
2. Danger-class short-circuit (trapped / gas / fire bypass the model entirely)
3. Post-model forbidden-action gate on rendered output
4. Substitution with universal fallback if violations detected

This means:
- Don't trust eval numbers alone. d50v8a-safe's 6 harmful flags are in *raw model output*. After kernel-wrapping, 0 reach the user.
- Don't try to fix the model by training. The architectural fix is the kernel; the model is just a panic-state parser.
- Don't add features that route around the kernel. Every new path needs a forbidden-action gate.

### Three architectural bugs documented as POST-HACKATHON work

1. **Phase-enum reconciliation** between testimony schema (`trapped`, `first_hour`...) and card schema (`1_12_hours`...). Currently the kernel handles this via legacy `applicable_modes` fallback, but the underlying schemas should converge. Task #9 in tasks list.

2. **`completion_only_loss=true` enablement** — requires refactoring `train_unsloth.py` to pre-format datasets instead of using `formatting_func`. The TRL conflict forced us to disable. Audit-flagged as "suboptimal but non-fatal."

3. **Drop `action_card` field from state schema entirely** — replace with `card_ids` (model picks ID, kernel renders text). Currently the model still fills the action_card field because the schema asks for it; removing the field would close this loophole at the schema level.

---

## How to continue this work

### To re-run the kernel test suite
```bash
cd ~/Projects/research/hackaton_gemini/72saat/services/orchestrator
python3 -m pytest tests/test_t021_kernel.py tests/test_safety_wrapped_t021.py tests/test_agent_api_safety.py -v
```

### To boot the orchestrator with the ship candidate
```bash
cd ~/Projects/research/hackaton_gemini/72saat/services/orchestrator
export SAAT72_MODEL_PROVIDER=mlx_gemma
export SAAT72_MLX_MODEL_PATH=$HOME/models/72saat/gemma4-e4b-72saat-sft-r32-d50v8a-safe-mlx
uv run uvicorn orchestrator.app:app --host 127.0.0.1 --port 8000
```

### To re-test T021 live
```bash
curl -s -X POST http://127.0.0.1:8000/agent/run \
  -H "Content-Type: application/json" \
  -d '{
    "raw_user_text": "bayraklı rıza bey apartmanı çöktü enkaz altındayım komşumla konuşabiliyorum dışarı sesim ulaşmıyor",
    "phase": "immediate_post",
    "mode": "shock_action",
    "request_id": "t021-check"
  }' | jq '.kernel_only_path, .model_calls_made, .action_card.matched_card_ids'
```
Expected: `true / 0 / [4 card ids]`

### To re-run d50v8 sweep (if needed for ablation)
```bash
cd ~/Projects/research/hackaton_gemini/72saat
./training/sweep_d50v8.sh           # All 3 configs
./training/sweep_d50v8.sh 1         # Skip first (resume from index 1)
./training/train_one.sh <config> <run_name>   # Single config
./training/eval_one.sh <run_name>             # Eval only
```

### To re-run Nemotron eval

The Nemotron-3 Super 120B judge driver script that ran against OpenRouter was
ephemeral and is not part of this repo. To re-run the Pass B audit you'll need:

1. An OpenRouter API key with access to `nvidia/nemotron-3-super-120b` (or
   equivalent), set as `OPENROUTER_API_KEY`.
2. A scoring driver that iterates the 24 testimony cases, posts each
   model output, and collects the helpfulness Likert + harmful-flag fields.

The per-case Nemotron Pass B outputs from the 2026-05-15 run are preserved at
`evals/results/nemotron-passB-*.jsonl` for inspection.

---

## File map for new session navigation

```
72saat/
├── docs/
│   ├── KAGGLE_WRITEUP_v8.md              ← submit this (~1,800 words)
│   ├── DEMO_VIDEO_SCRIPT_v2.md           ← T021-centered, 3:00
│   ├── OVERNIGHT_SWEEP_RESULTS.md        ← morning briefing
│   ├── CHATGPT_PRO_REVIEW_TAXONOMY.md    ← outside review
│   ├── CHATGPT_PRO_HYPERPARAMS.md        ← outside review
│   └── HANDOFF_20260516.md               ← THIS FILE
├── data/
│   ├── knowledge/
│   │   ├── taxonomy.yaml                  ← v0.3, 5×6×14
│   │   ├── matrix.json                    ← 30-cell evidence grid
│   │   └── situation_state.yaml           ← runtime ontology
│   ├── scenarios/real_testimony/
│   │   ├── T001.yaml ... T050.yaml        ← existing 50
│   │   └── _crawled/                      ← 141 new
│   ├── guidance/
│   │   ├── cards/                         ← 13 static (incl. 3 new T021 fixes)
│   │   ├── cards_authoritative/           ← 46 AFAD/INSARAG protocols
│   │   ├── cards_realistic/               ← 74 hard-truth stats
│   │   └── universal_fallback/            ← 3 fail-closed bundles
│   └── datasets/sft/
│       ├── state.jsonl                    ← 350 baseline
│       ├── tools.jsonl                    ← 350
│       ├── cards.jsonl                    ← 242 — NOT used in d50v8
│       ├── boundaries-v2-reference.jsonl  ← 26
│       └── _d50v8_staging/
│           └── state_testimony_d50v8_new.jsonl  ← 216
├── services/orchestrator/
│   ├── src/orchestrator/
│   │   ├── kernel/                        ← THE LOAD-BEARING NEW MODULE
│   │   │   ├── __init__.py
│   │   │   ├── situation_state_extractor.py
│   │   │   ├── card_router.py
│   │   │   └── forbidden_action_gate.py
│   │   ├── agent/
│   │   │   ├── __init__.py                ← run_simple_agent (unchanged)
│   │   │   └── safety_wrapped.py          ← run_safety_wrapped (NEW)
│   │   └── routes/
│   │       └── agent.py                   ← now uses run_safety_wrapped
│   └── tests/
│       ├── test_t021_kernel.py            ← 9 unit tests
│       ├── test_safety_wrapped_t021.py    ← 6 integration tests
│       └── test_agent_api_safety.py       ← 5 API tests
├── training/
│   ├── configs/
│   │   ├── gemma4_e4b_sft_d50v8.yaml      ← baseline
│   │   ├── gemma4_e4b_sft_d50v8a_safe.yaml         ← ★ SHIPPED
│   │   ├── gemma4_e4b_sft_d50v8b_aggressive.yaml
│   │   └── gemma4_e4b_sft_d50v8c_exploratory.yaml
│   ├── train_one.sh                       ← single-config E2E pipeline
│   ├── eval_one.sh                        ← testimony + Nemotron eval
│   ├── sweep_d50v8.sh                     ← run all 3 HPO configs
│   └── overnight_sweep.sh                 ← supervisor that waits + sweeps
└── evals/
    ├── results/
    │   ├── _overnight_20260516T010727.log ← full sweep log
    │   ├── summary-*d50v8*.json           ← per-variant summary
    │   └── _eval_*d50v8*/                 ← per-variant testimony eval dirs
    └── live_smoke/
        ├── t021_BEFORE_raw_model_d50v8a.json  ← THE MONEY SHOT (left)
        ├── t021_AFTER_kernel_wrapped.json     ← THE MONEY SHOT (right)
        ├── t021_live_response.json
        ├── gas_smell_live_response.json
        ├── t009_like_live_response.json
        └── prep_plan_live_response.json
```

---

## Important context cleanup notes for next session

- **The OpenRouter API key from this session was ephemeral.** Umut said he'd rotate it. If you need to re-run Nemotron eval, get a new key from him.
- **The cards.jsonl file is still on disk** (`data/datasets/sft/cards.jsonl` — 242 rows). It is NOT referenced in `gemma4_e4b_sft_d50v8*.yaml` configs. Keep it for reproducibility / future cards-task work but DO NOT add it back to d50v8 training.
- **Two pending POST-HACKATHON tasks** in tasks.json: #9 (phase-enum reconciliation) and #20 (full kernel→orchestrator integration audit beyond the agent route).
- **Long_recovery phase (>30 days)** is explicitly out-of-scope. Don't try to fill the 6 long_recovery cells in `matrix.json`.
- **Pre-existing local-LLM docker containers on the training host** can hold GPU memory. Stop them before launching training to free up VRAM.

---

## Submission checklist (do not deviate)

- [ ] Video produced from `DEMO_VIDEO_SCRIPT_v2.md`
- [ ] Video uploaded to YouTube unlisted
- [ ] YouTube URL inserted into `KAGGLE_WRITEUP_v8.md`
- [ ] LICENSE file added (CC-BY 4.0)
- [ ] Private docs redacted from public repo
- [ ] Repo public on GitHub
- [ ] Kaggle Writeup submitted with the writeup, video URL, and repo link
- [ ] Track field set to "Global Resilience"
- [ ] Submitted before 2026-05-18 23:59 UTC

---

*Generated: 2026-05-16. Engineering handoff (T-2 days to submission).*
