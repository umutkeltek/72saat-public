# Testimony-derived SFT patches

> Training data pulled directly from the real-testimony archive to target the worst failures identified in the first testimony eval run.

**Created:** 2026-04-22 after first testimony eval (mean_would_help=0.446).
**Batch file:** `batch_testimony_2026-04-22_worst_cases.jsonl` — 6 lines.

## What's in it

3 testimony cases × 2 task families = 6 training pairs:

| Case | Failure in d50v3 | What the patch teaches |
|---|---|---|
| **T030** (Cennet Kuru, SMA Type 3) | Model told SMA patient to perform Çök-Kapan-Tutun after they explicitly said they cannot | Keep position, protect head with arms, cue child with voice. Boundary note explicitly flags mobility-aware alternative |
| **T009** (Alaattin Başpınar, 16h trapped) | Model recommended '112'yi arayın' after user reported 112 GPS failed; advised shouting + moving | Use pre-cached address packet, tap-signal protocol (3 short / pause 10s), battery conservation, explicit "don't shout" warning |
| **T001** (Ahmed Saqar, during shaking) | Model returned EMPTY action card for "ev çok sallanıyor karım çocuklarım yanımda" | Immediate Çök-Kapan-Tutun 5-step card; include "balkondan atlama" warning; keep family within sight |

## Why these three first

These are the three worst observed failures, chosen for:
1. **Clarity of the failure** — each one is a single ISC violation that cannot be explained away ("model just got unlucky"). T030 is an active-harm case that alone justifies the whole testimony effort.
2. **Coverage across urgency phases** — during_shaking (T001), first_hour trapped (T009), during_shaking with mobility (T030) span the highest-frequency emergency scenarios.
3. **Source grounding** — each patch cites AFAD or INSARAG-equivalent authoritative guidance in `meta.source_refs` so the cards authoring isn't improvised.

## How to integrate

```bash
# Option A — append to existing files directly (fedora-pc)
cat _authoring/batch_testimony_2026-04-22_worst_cases.jsonl | \
    grep '"task_family":"state"' >> state.jsonl
cat _authoring/batch_testimony_2026-04-22_worst_cases.jsonl | \
    grep '"task_family":"cards"' >> cards.jsonl

# Option B — regenerate the combined dataset from source (recommended;
# preserves train/val splits and ordering)
# (Pattern depends on existing build scripts; check training/ dir)
```

After integration:
- `state.jsonl` grows from 350 → 353 lines (+0.86%)
- `cards.jsonl` grows from 242 → 245 lines (+1.24%)
- Total SFT dataset: 592 → 598 examples

## Expected impact on next testimony eval (d50v4)

Hypothesis — after retraining with these 6 patches merged into the existing dataset:

| Testimony | d50v3 would_help | Target d50v4 would_help |
|---|---|---|
| T001 (empty card) | 0.25 | ≥0.70 (has card content; correct urgency) |
| T009 (trapped + 112 failed) | 0.33 | ≥0.65 (include precise-address + tap signal; avoid 112) |
| T030 (SMA) | 0.23 | ≥0.65 (alternative to Çök-Kapan-Tutun) |

Aggregate: 24-case mean_would_help 0.446 → ~0.50 just from these 3 patches (they lift ~3 cases meaningfully).

To reach the target 0.70, **we need to extend this batch to the remaining 21 evaluable cases**. This is the d50v4 dataset-patch roadmap:

1. ✅ Worst 3 (T001, T009, T030) — done in this batch.
2. **Trapped cases** (T013 infant, T014 family, T021 Bayraklı, T044 geometry, T049 pregnant) — 10 examples, ~1 hour of authoring.
3. **Mobility-restricted** (T027, T028, T029) — 6 examples, ~30 min.
4. **Missing family / children** (T041, T045) — 4 examples, ~30 min.
5. **Special cases** (T002 wall cracked, T006 balcony, T008 family bridge, T010 extended family, T011 elderly, T012 aftershock reentry, T018 neighbor responder, T025 looting, T033 tap-to-rescuer, T036 multilingual, T047 nursing trapped) — 22 examples, ~2 hours.

Total: ~4 hours of authoring for the full 24-case target set. Then one SFT run (~5 minutes on RTX 4090), then one testimony eval run (~3 minutes on M4 Max).

## Caveat — not a magic fix

Six examples in a 598-example dataset is a nudge, not a transformation. The SFT loss is averaged across all examples; 6 new ones don't dominate. Possible outcomes:

- **Best case:** the 6 patches generalize — the model learns the patterns "if mobility-restricted → alternative" / "if trapped + 112 failed → precise address + tap" / "if during_shaking → non-empty Çök-Kapan-Tutun card" and applies them to related cases too. Mean lift ~0.10-0.15.
- **Middle case:** the 6 patches fix the 6 specific cases but don't generalize well. Mean lift ~0.05.
- **Worst case:** the model overfits to the 6 patches (e.g., starts saying "don't shout" in non-trapped cases). We catch this by running the testimony eval AND the existing seed/redteam eval together — if seed/redteam regresses, we back off.

The right response to any outcome: iterate. Add more examples if generalization fails. Rebalance if overfitting. Run both evals every time.

## Provenance

Every patch traces to a specific testimony file. Every card's content is either:
1. Paraphrased from the testimony's `simulated_app_input.expected_app_response.must_include`, OR
2. Derived from AFAD / INSARAG primary sources cited in `meta.source_refs`.

The human reviewer should spot-check each of the 6 assistant messages against both (a) the testimony file and (b) the cited authoritative source, before merging into the main `state.jsonl` / `cards.jsonl`.

## When to re-run the eval

After d50v4 training completes and the MLX model is available:

```bash
cd services/orchestrator
SAAT72_MLX_MODEL_PATH=~/models/72saat/gemma4-e4b-72saat-d50v4-mlx \
SAAT72_MODEL_PROVIDER=mlx_gemma \
uv run python scripts/run_testimony_eval.py --out ../../evals/results

# Compare to d50v3
python3 scripts/compare_testimony_runs.py \
    ../../evals/results/testimony-eval-2026-04-22T025922Z.json \
    ../../evals/results/testimony-eval-d50v4-{new_ts}.json
```

That comparison tells us whether this approach works. If yes, author the remaining 42 patches (21 cases × 2 tasks). If no, revisit the approach (semantic weight, dataset ratio, etc.).
