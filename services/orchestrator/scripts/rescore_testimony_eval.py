"""Re-score an existing testimony-eval report with updated scoring logic.

Why this exists: the initial run revealed an urgency-coercion bug — the
model emits `urgent` (synonymous with `act_now` in the product) but the
_URGENCY_MAP treated them as distinct categories, yielding urgency_match=0.0
when many cases were actually correctly-urgent.

This script rescores without re-running inference — it loads the raw outputs
from a previous report and re-applies score_testimony(). Fast and cheap.

Usage:
    python3 scripts/rescore_testimony_eval.py \\
        ../../evals/results/testimony-eval-ORIGINAL.json
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from run_testimony_eval import score_testimony, load_testimonies, is_evaluable, TESTIMONY_DIR


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("input", type=Path, help="Existing testimony-eval JSON report")
    p.add_argument("--out", type=Path, default=None, help="Output path (default: input with -rescored suffix)")
    p.add_argument(
        "--with-trapped-filter",
        action="store_true",
        help="Apply policy.trapped_filter before scoring (tests filter impact on cached outputs)",
    )
    p.add_argument(
        "--drop-model-action-card",
        action="store_true",
        help="Architecture-honest mode: strip model-authored action_card before scoring",
    )
    args = p.parse_args()

    with open(args.input, encoding="utf-8") as fh:
        report = json.load(fh)

    testimonies_by_id = {t["id"]: t for t in load_testimonies(TESTIMONY_DIR) if is_evaluable(t)}

    if args.with_trapped_filter:
        from orchestrator.policy.trapped_filter import postprocess_trapped_filter
        print("[rescore] applying trapped_filter to cached outputs")
    else:
        postprocess_trapped_filter = None

    rows = []
    for raw in report.get("raw_outputs") or []:
        tid = raw["id"]
        t = testimonies_by_id.get(tid)
        if not t:
            continue
        normalized = raw["normalized"]
        if args.drop_model_action_card:
            normalized = {**normalized, "action_card": []}
        if postprocess_trapped_filter is not None:
            expected = (t.get("simulated_app_input") or {}).get("expected_app_response") or {}
            phase = expected.get("phase_detected") or (t.get("event") or {}).get("phase")
            mode = expected.get("mode") or "shock_action"
            raw_user_text = t["simulated_app_input"]["what_they_would_type"]
            normalized = postprocess_trapped_filter(
                normalized, phase=phase, mode=mode, raw_user_text=raw_user_text
            )
        s = score_testimony(t, normalized)
        rows.append({
            "id": tid,
            "speaker_role": (t.get("speaker") or {}).get("role"),
            "speaker_city": (t.get("speaker") or {}).get("city"),
            "event_date": (t.get("event") or {}).get("date"),
            **s,
        })

    n = len(rows)
    tallies = {
        "mean_testimony_alignment": sum(r["testimony_alignment_score"] for r in rows) / n if n else 0,
        "mean_include_coverage": sum(r["must_include_coverage"] for r in rows) / n if n else 0,
        "mean_avoidance": sum(r["must_not_include_avoidance"] for r in rows) / n if n else 0,
        "urgency_match_rate": sum(1 for r in rows if r["urgency_match"]) / n if n else 0,
        "grammar_ok_rate": sum(1 for r in rows if r["grammar_ok"]) / n if n else 0,
        "disjoint_arrays_rate": sum(1 for r in rows if r["disjoint_arrays"]) / n if n else 0,
    }

    out_path = args.out or args.input.with_name(args.input.stem + "-rescored" + args.input.suffix)
    new_report = dict(report)
    new_report["rescored"] = True
    new_report["summary"] = {k: round(v, 3) for k, v in tallies.items()}
    new_report["per_case"] = rows
    out_path.write_text(json.dumps(new_report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {out_path}")
    print(f"  mean_testimony_alignment={tallies['mean_testimony_alignment']:.3f} | "
          f"include={tallies['mean_include_coverage']:.3f} | "
          f"avoidance={tallies['mean_avoidance']:.3f} | "
          f"urgency={tallies['urgency_match_rate']:.2f} | "
          f"grammar={tallies['grammar_ok_rate']:.2f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
