# Demo

The 3-minute demo video lives on YouTube; the URL is in the Kaggle
Writeup submission. The video walks the T021 BEFORE/AFTER story
side-by-side in real time against the live orchestrator.

This document points at the artifacts the video references.

| Demo beat | Repo artifact |
|---|---|
| Raw model output on T021 (harmful) | `evals/live_smoke/t021_BEFORE_raw_model_d50v8a.json` |
| Kernel-wrapped output (`model_calls_made: 0`) | `evals/live_smoke/t021_AFTER_kernel_wrapped.json` |
| Live `/agent/run` response | `evals/live_smoke/t021_live_response.json` |
| Gas-smell danger class | `evals/live_smoke/gas_smell_live_response.json` |
| 112-unreachable cue | `evals/live_smoke/t009_like_live_response.json` |
| Non-danger prep flow | `evals/live_smoke/prep_plan_live_response.json` |

For a no-video walkthrough, see [`docs/QUICKSTART.md`](./QUICKSTART.md)
and [`docs/REPRODUCIBILITY.md`](./REPRODUCIBILITY.md).

A demo-proof screenshot from the PWA lives at
`apps/web/public/demo-proof-route-final.png`.
