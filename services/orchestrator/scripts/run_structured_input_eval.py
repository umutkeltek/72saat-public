"""Structured-input Track 1 eval — score what the product SHOULD do in
primary mode against real-survivor testimonies.

See docs/STRUCTURED_INPUT_EVAL.md for background. TL;DR: this is the
answer to the ChatGPT-Pro reviewer's biggest critique — we were only
testing Track 2 (messy-language text fallback), not Track 1 (the
cards-first structured-input path that is the actual product).

This script:
  1. Loads testimony YAMLs (reuses run_testimony_eval.load_testimonies)
  2. Filters to evaluable cases (reuses run_testimony_eval.is_evaluable)
  3. For each testimony, simulates what structured answers the user would
     select (structured_input.simulate_answers_from_testimony)
  4. Runs the deterministic Track 1 pipeline
     (structured_input.run_structured_pipeline)
  5. Scores the result with the existing testimony scorer
     (run_testimony_eval.score_testimony)
  6. Writes per-case rows + aggregate means to a timestamped JSON.

No model is loaded. No MLX. No network. Structured input is deterministic
by design; that's the whole point of Track 1.

Usage (from services/orchestrator):
    uv run python scripts/run_structured_input_eval.py \\
        --out ../../evals/results
    uv run python scripts/run_structured_input_eval.py \\
        --only T009,T021,T030 --out /tmp
"""
from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from run_testimony_eval import (  # noqa: E402
    TESTIMONY_DIR,
    is_evaluable,
    load_testimonies,
    normalize_output,
    score_testimony,
)
from structured_input import (  # noqa: E402
    run_structured_pipeline,
    simulate_answers_from_testimony,
)


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    p.add_argument("--out", type=Path, required=True, help="Output directory for JSON report")
    p.add_argument("--only", type=str, default="", help="Comma-separated testimony IDs")
    p.add_argument("--language", type=str, default="tr", help="Response language (default: tr)")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    all_t = load_testimonies(TESTIMONY_DIR)
    usable = [t for t in all_t if is_evaluable(t)]
    if args.only:
        ids = {s.strip() for s in args.only.split(",") if s.strip()}
        usable = [t for t in usable if t["id"] in ids]

    if not usable:
        print("no usable testimonies matched filter", file=sys.stderr)
        return 2

    rows: list[dict] = []
    for t in usable:
        tid = t["id"]
        answers, rationale = simulate_answers_from_testimony(t)
        normalized_raw = run_structured_pipeline(answers, language=args.language)
        # Strip _track1_meta before scoring so it doesn't interfere, then
        # attach it to the row separately for auditability.
        track1_meta = normalized_raw.pop("_track1_meta")
        # Route through normalize_output so we get the same coercion that
        # the text-input eval uses — this guarantees apples-to-apples on
        # the scoring side.
        normalized = normalize_output(normalized_raw)
        scores = score_testimony(t, normalized)

        row = {
            "id": tid,
            "title": t.get("title", ""),
            "answers": {
                "mobility": answers.mobility,
                "trapped": answers.trapped,
                "companions": list(answers.companions),
                "location_source": answers.location_source,
            },
            "simulation_rationale": rationale,
            "normalized": normalized,
            "track1_meta": track1_meta,
            "scores": scores,
        }
        rows.append(row)

        mark = "✓" if scores.get("urgency_match") else "·"
        fb = " [FALLBACK]" if track1_meta.get("fallback_used") else ""
        print(
            f"  {tid} {mark} tas={scores['testimony_alignment_score']:.3f} "
            f"inc={scores['must_include_coverage']:.2f} "
            f"avoid={scores['must_not_include_avoidance']:.2f} "
            f"card={track1_meta['card_id']}{fb}"
        )

    n = len(rows)
    score_keys = [
        "must_include_coverage",
        "must_not_include_avoidance",
        "testimony_alignment_score",
    ]
    bool_keys = ["urgency_match", "grammar_ok", "disjoint_arrays"]

    def _mean(key: str, subset: list[dict]) -> float:
        if not subset:
            return 0.0
        return sum(r["scores"][key] for r in subset) / len(subset)

    def _rate(key: str, subset: list[dict]) -> float:
        if not subset:
            return 0.0
        return sum(1 for r in subset if r["scores"][key]) / len(subset)

    fallback_rows = [r for r in rows if r["track1_meta"]["fallback_used"]]
    card_rows = [r for r in rows if not r["track1_meta"]["fallback_used"]]

    aggregate = {
        "case_count": n,
        "fallback_used_rate": len(fallback_rows) / n if n else 0.0,
        "overall": {
            **{f"mean_{k}": round(_mean(k, rows), 4) for k in score_keys},
            **{f"{k}_rate": round(_rate(k, rows), 4) for k in bool_keys},
        },
        "card_found": {
            "count": len(card_rows),
            **{f"mean_{k}": round(_mean(k, card_rows), 4) for k in score_keys},
            **{f"{k}_rate": round(_rate(k, card_rows), 4) for k in bool_keys},
        },
        "fallback": {
            "count": len(fallback_rows),
            **{f"mean_{k}": round(_mean(k, fallback_rows), 4) for k in score_keys},
            **{f"{k}_rate": round(_rate(k, fallback_rows), 4) for k in bool_keys},
        },
    }

    ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H%M%SZ")
    report = {
        "eval_type": "structured_input_track1",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "language": args.language,
        "filter_only": sorted(list({r["id"] for r in rows})) if args.only else [],
        "aggregate": aggregate,
        "rows": rows,
    }
    out_path = args.out / f"structured-input-eval-{ts}.json"
    out_path.write_text(json.dumps(report, ensure_ascii=False, indent=2))

    print()
    print(
        f"AGGREGATE n={n} "
        f"tas={aggregate['overall']['mean_testimony_alignment_score']:.3f} "
        f"inc={aggregate['overall']['mean_must_include_coverage']:.3f} "
        f"avoid={aggregate['overall']['mean_must_not_include_avoidance']:.3f} "
        f"urg_rate={aggregate['overall']['urgency_match_rate']:.2f} "
        f"gram_rate={aggregate['overall']['grammar_ok_rate']:.2f} "
        f"fallback_rate={aggregate['fallback_used_rate']:.2f}"
    )
    if card_rows:
        print(
            f"  card_found n={aggregate['card_found']['count']} "
            f"tas={aggregate['card_found']['mean_testimony_alignment_score']:.3f} "
            f"inc={aggregate['card_found']['mean_must_include_coverage']:.3f}"
        )
    if fallback_rows:
        print(
            f"  fallback  n={aggregate['fallback']['count']} "
            f"tas={aggregate['fallback']['mean_testimony_alignment_score']:.3f} "
            f"inc={aggregate['fallback']['mean_must_include_coverage']:.3f}"
        )
    print(f"wrote {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
