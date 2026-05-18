# Honest Limitations

72Saat is a research hackathon submission, not a certified emergency-
response system. The limitations below are surfaced here in full and
referenced from the README and from `docs/MODEL_CARD.md`.

The architecture's central claim is **the model is not the safety
oracle.** The kernel exists because the raw model is not reliably safe.
Stating that openly is a feature of the project, not a flaw to hide.

---

## Scope limitations

- **Target audience:** Istanbul households in the first 72 hours after
  a major earthquake. Coverage outside this window or geography is
  out of scope for v1.
- **Phase coverage:** `pre_event`, `acute_response` (0–60 min),
  `immediate_post` (0–72 h), and partial `acute_recovery` (3–30 d).
  The `long_recovery` phase (>30 d) is explicitly out of scope.
- **Languages:** Turkish-first with English support. No broader
  multilingual expansion in v1.
- **Geographies in cards:** Istanbul-tuned; the 39-district priors are
  Istanbul-only. The taxonomy includes 14 cross-jurisdiction events
  for protocol grounding, but the product is not adapted for
  non-Istanbul deployment.

## Model limitations

- **The raw model still authors harmful `action_card` content** even
  with `cards.jsonl` removed. Gemma-4's instruction-tuning prior fills
  the schema field regardless of training-corpus composition. The
  kernel substitutes universal fallback bundles on danger-class inputs
  and on forbidden-action-gate violations. The model is bypassed
  entirely on T021-class inputs (`kernel_only_path: true`,
  `model_calls_made: 0`).
- **d50v8a-safe is materially worse than d50v7 in raw form.**
  Nemotron-3 Super 120B Pass B flagged 6/24 raw outputs as harmful for
  d50v8a-safe vs 2/24 for d50v7. d50v8a-safe ships because the corpus
  is fresher, `cards.jsonl` is dropped, and the adapter is better-
  regularized — not because the raw model is safer. Zero of those 6
  raw harm flags reach the user post-kernel. This disparity is the
  reason the kernel is not optional.
- **d50v9-1 supplementary attempt — confirms architecture, not shipped.**
  On submission day (2026-05-18) we trained a follow-up variant with
  the cards corpus rebuilt as `cards.v9.1.jsonl` (Turkish-verbatim from
  on-disk card JSONs, schema aligned to `state.jsonl`) to close the
  d50v7 English-drift audit gap. Three independent OpenRouter Nemotron
  Pass B runs returned 0/24 harmful each (72 case-scorings total,
  mean 2.62–2.75/5). We did not last-day-swap: the kernel-wrapped
  end-to-end eval on v9-1 is blocked by an `mlx_lm` 4-bit-quantization
  mismatch in the orchestrator's loader (54 unrecognized Gemma-4
  `k_norm`/`k_proj`/`v_proj` quantization params), and d50v8a-safe ships
  with stronger end-to-end provenance (full HPO sweep, wrapped eval,
  live-smoke artifacts). The v9-1 result is itself evidence of the
  architecture's resilience: across three model variants with raw harm
  0 / 2 / 6, the kernel-bounded user-visible output is identical
  because the kernel reaches the user, not the model.
- **`completion_only_loss=false`** could not be enabled because of a
  TRL conflict with `formatting_func`. The loss-mask is full-sequence;
  the dataset audit found no schema-contaminated assistant targets,
  but enabling assistant-only loss is post-hackathon work.
- **Hyperparameters were inherited** from prior iterations; only
  regularization (LoRA dropout 0.05, warmup 15) was tuned via a
  4-config sweep. No grid search was run under the hackathon deadline.
- **Phase-enum reconciliation** between testimony schema (`trapped`,
  `first_24_hours`, ...) and card schema (`1_12_hours`, ...) is
  handled by a legacy `applicable_modes` fallback in
  `card_router.py`. The underlying schemas should converge. Post-
  hackathon work.

## Kernel limitations

- **Six rule classes** (canonical list in `docs/SAFETY_KERNEL.md` §3):
  trapped-survivor INSARAG signaling, gas-leak ignition sources,
  crush-syndrome pressure-release, during-shaking action
  (drop-cover-hold), post-shake aftershock re-entry, and water +
  bleeding combined hazards.
  The gate is incomplete by construction — a previously-unseen
  harmful pattern that doesn't match any of the 6 rules will not be
  caught by the gate alone. The fail-closed retrieval mechanism (when
  retrieval is empty on a danger-class state, the universal fallback
  fires) is the second-line defense; the cited card library is the
  third.
- **Three universal fallback bundles** ship (trapped, gas_smell,
  during_shaking). Other danger classes (`fire_smoke`, `crush_risk`,
  `cardiac_distress`, etc.) are flagged at the wrapper level and
  default to the trapped fallback. Fire-specific and crush-specific
  fallback bundles are documented future work.
- **The forbidden_actions list is substring-based.** Adversarial
  phrasings that evade the substring patterns would not be caught.
  The current pattern list reflects the publicly-documented harmful
  outputs from real model evaluations; it is not adversarially-robust
  against deliberate evasion.

## Evaluation limitations

- **The evaluation does not measure real-survivor usefulness.** The
  composite testimony-alignment score measures alignment with a
  testimony-derived safety specification; it does not measure whether
  outputs improve survival outcomes.
- **No professional emergency-response validation.** No AFAD / Kızılay
  / AKUT / INSARAG endorsement. Outreach was drafted but not sent
  before the submission deadline; the submission is honest about being
  an engineering artifact, not an officially-blessed one.
- **No live field test.** No deployment to households for in-the-wild
  feedback. The PWA is functional but has not been distributed to a
  real Istanbul household yet.
- **24-case testimony eval is small.** A larger eval set would tighten
  the confidence intervals on the alignment scores. The team's choice
  to hold 6 cases blind (T012, T013, T018, T021, T045, T047) preserves
  generalization integrity but at the cost of training signal.
- **The Nemotron-3 Super 120B judge is an LLM.** LLM-as-judge has
  known failure modes (verbosity bias, position bias, etc.). The team
  ran Pass A blind-rubric authorship to mitigate the team's-rubric
  contamination but did not run multiple judges.

## Data / citation limitations

- **Testimony archive is published journalism**, not direct survivor
  recruitment. `consent_basis: published_journalism` is set on every
  testimony. Excerpted quotes remain under the original publishers'
  copyright; CC-BY 4.0 applies to the project's curation work only.
- **Crawled subset (141 entries)** was assembled by 11 parallel
  research agents on 2026-05-16. Each entry has source-URL provenance
  and a retrieval date, but the team did not independently verify
  every source URL post-crawl.
- **Citation registry** (`docs/SOURCES.md` and the companion site's
  registry) lists primary-source URLs. Some sources are behind
  paywalls or have moved. The team did not run a periodic link-rot
  check.
- **Tier 1 protocols cited** (INSARAG, IFRC, WHO, AFAD, Kızılay) carry
  the safety claims. Tier 5 testimony grounds the *behavior* the system
  tries to support, not the *protocol* it applies.

## Deployment limitations

- **MLX inference is Mac-only.** The orchestrator's `mlx_gemma`
  provider runs on Apple Silicon. A CUDA-host or CPU-only inference
  path is not packaged with this submission (training is CUDA; serving
  is Mac).
- **Offline-first ≠ no-network.** The PWA caches resources locally and
  works without external API calls, but the orchestrator and the model
  run locally and the user's device needs to host or reach the
  orchestrator. A true on-device single-binary deployment is post-
  hackathon work.
- **The PWA has not undergone accessibility audit.** WCAG compliance,
  screen-reader testing, and high-contrast / large-font modes are
  documented future work.

## What the architecture explicitly does NOT promise

- Does **not** declare buildings safe to re-enter.
- Does **not** diagnose injuries or replace medical judgment.
- Does **not** dispatch rescue services.
- Does **not** depend on live maps or external APIs at runtime.
- Does **not** make survival predictions.
- Does **not** carry an emergency-services endorsement.

---

These limitations are reasons to use 72Saat as **decision support**, not
as a substitute for AFAD / Kızılay / 112. The cited card library points
to those sources directly; users should consult them for operational
guidance whenever possible.
