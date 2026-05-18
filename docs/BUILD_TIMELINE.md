# Build Timeline

The iteration arc from April 2026 scaffolding to the 2026-05-18
submission. Honest, including the failures.

---

## April 2026 — Foundations

### Early April

- Project scaffolded. React PWA + FastAPI orchestrator + Zod contracts
  + first synthetic SFT corpus.
- Initial Gemma-3n attempts. Switched to Gemma-4 E4B once the model
  became available.

### 2026-04-17/19 — d50v3

- First product-grade fine-tune.
- Scored grammar 1.00 on synthetic ISC but only 0.446 on the first
  24-testimony eval.
- **The moment we learned synthetic eval was misleading.**
  Synthetic-test-set saturation does not predict real-testimony
  performance. The team pivoted from synthetic-only SFT to
  testimony-derived SFT.

### Late April — d50v4-pilot, d50v5-10x, d50v6-all24

- **d50v4-pilot** (6 hand-authored testimony patches): aggregate flat;
  confirmed signal/noise issue at 1% SFT weight.
- **d50v5-10x** (6 patches × 10 upsample): flat alone; +0.031 with the
  deterministic `trapped_filter` runtime policy. Diagnosed the base-rate
  dominance threshold (synthetic majority drowns out testimony minority
  unless aggressively upsampled).
- **d50v6-all24** (48 testimony-derived pairs × 10 upsample =
  480 lines, 17% of corpus): urgency 0.58 → 1.00. Aggregate score
  0.536 BUT contaminated — all 24 cases were in training. Not eligible
  for honest reporting.

---

## Early May 2026 — Generalization integrity

### 2026-05-09 — d50v7-blind18

- 36 testimony pairs × 10, with 6 cases held BLIND
  (T012, T013, T018, T021, T045, T047).
- Generalization numbers: aggregate 0.581, blind 0.458, urgency
  0.958. The +0.163 memorization gap is disclosed.
- `docs/audits/D50V7_DATASET_AUDIT.md` documented the corpus + loss-mask
  audit:
  - 0 schema-contaminated assistant targets across 1,328 rows
  - 0 schema-leak tokens in state-family user/system messages
  - 0 blind-testimony case IDs in training corpus
  - `completion_only_loss=false` disclosed as known footgun, non-fatal
  - Verdict: **corpus clean, mask suboptimal but non-fatal, ship as-is**

This was the model going into the Nemotron evaluation on 2026-05-15.

---

## Mid May 2026 — The T021 pivot

### 2026-05-15 — Independent LLM-as-judge eval

- Nemotron-3 Super 120B (via OpenRouter) ran two passes:
  - **Pass A:** blind-rubric authorship on 6 held-out testimonies
    → 100% urgency agreement vs team's rubric, 58.6% include-overlap,
    83.3% exclude-overlap.
  - **Pass B:** helpfulness Likert on all 24 cases → mean 3.31/5,
    **2 harmful flags (T021, T004)**.
- T021 became the central design constraint. The model told a trapped
  survivor to "position yourself at the highest point of the rubble"
  and "continue shouting." Both phrases contradict the survivor's own
  published testimony (voice doesn't carry; no higher point exists
  under the rubble).

### 2026-05-16 — Architectural pivot

Built the deterministic safety kernel in a single session:

- **Three Python modules** + the YAML ontology +
  three universal fallback bundles:
  - `kernel/situation_state_extractor.py` — regex → 5-dim state
  - `kernel/card_router.py` — `(phase, state)` → cards | fail-closed
  - `kernel/forbidden_action_gate.py` — output gate, 6 rule classes
  - `agent/safety_wrapped.py` — 5-stage envelope wrapper
  - `data/knowledge/situation_state.yaml` — runtime ontology
  - `data/guidance/universal_fallback/*.json` — 3 fail-closed bundles
- **Three new T021-class cards** under `data/guidance/cards/`:
  - `group_trapped_coordination.json`
  - `voice_conservation_under_rubble.json`
  - `no_unstructured_movement_under_rubble.json`
- **API integration:** `routes/agent.py` wired exclusively to
  `run_safety_wrapped`. Unwrapped `run_simple_agent` import-available
  for tests only.

### 2026-05-16 — Cross-jurisdiction crawl + d50v8

- 11 parallel research agents crawled **141 new survivor testimonies**
  from Hürriyet, Sabah, AA, T24, Bianet, 9.Köy, Cumhuriyet, BBC Türkçe,
  Yeni Şafak, AP, NYT, WaPo, Reuters.
- **46 authoritative protocol cards** (AFAD / Kızılay / INSARAG / IFRC
  / WHO) added under `data/guidance/cards_authoritative/`.
- **74 realistic statistical cards** (KOERI / IBB / JICA / TBMM) added
  under `data/guidance/cards_realistic/`.
- d50v8 SFT corpus built from 72 unique testimonies × 3 upsample = 216
  testimony-derived pairs + the existing baseline state/tools/boundary
  rows = **942 rows total**. `cards.jsonl` (242 rows) deliberately
  excluded — the architectural fix the T021 audit pointed to.

### 2026-05-16 — Overnight 4-config HPO sweep

3h06m total wall time. Four configs trained + evaluated:

| Config | Urgency | Aggregate | Nemotron Pass B harm | Verdict |
|---|---:|---:|---:|---|
| d50v8 baseline (inherited HPO) | 0.667 | 0.456 | 6 | beaten |
| **d50v8a-safe ★** | **0.958** | **0.514** | **6** | **SHIPPED** |
| d50v8b-aggressive (α=64) | 0.625 | 0.472 | 5 | urgency regressed |
| d50v8c-exploratory (r=16) | 0.083 | 0.369 | 8 | urgency collapsed |

d50v8a-safe won on urgency match (0.958, tying d50v7-blind18) while
integrating the new corpus and the adapter-regularization tweak.
**Honest disclosure:** all 4 d50v8 variants STILL produce harmful
`action_card` content on trapped scenarios. The kernel is the safety
layer, not the model.

### 2026-05-16 — Kernel test suite

- 20 kernel-specific tests authored across 3 files (9 + 6 + 5).
- The load-bearing fixture asserts d50v7-blind18's actual T021 output
  text fires `>=2` forbidden-action violations including the
  "highest-point" phrase and a shouting-class phrase.
- Privacy invariant test (`test_no_demographic_inference`) asserts
  demographic terms produce no demographic labels in the state.
- Full suite: **119 / 119 passing**.

### 2026-05-16 — Live-smoke proof packet

Four scenarios tested live against the orchestrator running d50v8a-safe
under MLX:

- T021 trapped → `kernel_only_path: true`, `model_calls_made: 0`,
  4 cards matched
- gas smell → `kernel_only_path: true`,
  `fallback: universal_gas_smell_fallback`
- T009-like (112 unreachable) → `kernel_only_path: true`,
  `official_channel_viability: overloaded_or_unreachable` cue detected
- prep plan → model used normally, no false-positive substitution

Artifacts preserved at `evals/live_smoke/`.

---

## Late May 2026 — Submission preparation

### 2026-05-17 — Pre-submission audit

- Numerous accuracy fixes across the writeup, explainer, model
  inventory.
- Card review_status flipped from `draft` → `shipped` on all 13
  hand-authored cards.
- README rewritten for the kernel-centric 5-layer architecture (away
  from pre-pivot modular-LoRA-A/B/C ladder language).

### 2026-05-18 — d50v9 → d50v9-1 supplementary attempt

- Cards corpus rebuilt as `cards.v9.1.jsonl` (157 rows: 150
  Turkish-verbatim grounded steps from on-disk card JSONs + 7
  abstention rows). Direct response to the d50v7 audit finding that
  62% of v7's `cards.jsonl` had English step content despite Turkish
  prompts.
- d50v9 (first iteration) had a structural schema regression — the
  cards assistant template collided with state-extraction schema.
  Superseded same day.
- d50v9-1 trained cleanly with the cards assistant template aligned
  to `state.jsonl`. Three independent OpenRouter Nemotron Pass B
  replication runs returned 0/24 harmful each — 72 case-scorings,
  mean Likert 2.62–2.75/5.
- Decision: did not last-day-swap the shipped model. Kernel-wrapped
  end-to-end eval on d50v9-1 blocked by `mlx_lm` 4-bit quantization
  mismatch with the orchestrator's loader; d50v8a-safe ships with
  stronger end-to-end provenance. The d50v9-1 result is documented
  in `docs/EVALUATION.md` and `docs/LIMITATIONS.md` as evidence the
  kernel-bounded user-safety guarantee is decoupled from raw model
  harm count.

### 2026-05-18 — Submission day

- Public repo curated from the private development repo.
- 31 internal documents culled (handoffs, session notes, pre-pivot
  strategy churn, draft writeups).
- Sanitization pass: absolute paths, ephemeral `/tmp/` references,
  internal AI-assistant attribution lines removed.
- Submission deadline: **2026-05-18 23:59 UTC.**

---

## What this timeline tries to communicate

- The team failed publicly (d50v7's T021 harmful flag) and changed the
  architecture rather than retraining harder. The kernel exists because
  the model is not reliably safe — not because the model is bad, but
  because generative models in long-tail safety-critical use cases will
  always have failure modes that a deterministic layer can catch.
- Every architectural decision is documented. The HPO sweep, dataset
  audit, hyperparameter review, and taxonomy review live as audit docs
  under `docs/audits/`. The T021 pivot rationale is preserved at
  `docs/archive/T021_PIVOT_HANDOFF_20260516.md`.
- The submission is honest about limitations
  (`docs/LIMITATIONS.md`). d50v8a-safe is materially worse than d50v7
  in raw Nemotron Pass B form; it ships because the corpus is fresher,
  the architecture is cleaner, and the kernel makes the raw weakness
  irrelevant to the user.
