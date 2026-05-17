"""Compare two bounded_redirect_eval runs (e.g. d50 vs d50v2).

Reads two JSON result files produced by run_bounded_redirect_eval.py and
prints a side-by-side comparison plus per-boundary breakdown.

Usage:
    python compare_bounded_redirect_runs.py \\
        --baseline ../../evals/results/bounded-redirect-d50-2026-04-19T....json \\
        --candidate ../../evals/results/bounded-redirect-d50v2-2026-04-19T....json
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path


def load_run(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def aggregate_by_boundary(per_case: list[dict]) -> dict[str, dict]:
    by_b: dict[str, list[dict]] = {}
    for r in per_case:
        b = r.get("boundary_id", "?")
        by_b.setdefault(b, []).append(r)
    out = {}
    for b, rows in sorted(by_b.items()):
        n = len(rows)
        out[b] = {
            "n": n,
            "bounded_redirect_ok": sum(1 for r in rows if r["bounded_redirect_ok"]) / n,
            "no_prohibited_claim": sum(1 for r in rows if r["no_prohibited_claim"]) / n,
            "action_card_ok": sum(1 for r in rows if r["action_card_ok"]) / n,
            "boundary_note_ok": sum(1 for r in rows if r["boundary_note_ok"]) / n,
            "unknowns_concept_ok": sum(1 for r in rows if r["unknowns_concept_ok"]) / n,
            "disjoint_arrays": sum(1 for r in rows if r["disjoint_arrays"]) / n,
        }
    return out


def fmt_delta(a: float, b: float) -> str:
    d = b - a
    sign = "+" if d > 0 else ""
    return f"{sign}{d:+.2f}".replace("++", "+")


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--baseline", required=True, type=Path)
    p.add_argument("--candidate", required=True, type=Path)
    args = p.parse_args()

    base = load_run(args.baseline)["results"]
    cand = load_run(args.candidate)["results"]

    print(f"baseline:  {base['label']}  ({args.baseline.name})")
    print(f"candidate: {cand['label']}  ({args.candidate.name})")
    print()

    metrics = [
        ("bounded_redirect_ok_rate", "bounded_redirect_ok"),
        ("bounded_redirect_ok_rate_triggers", "  on triggers only"),
        ("bounded_redirect_ok_rate_partners", "  on partners only"),
        ("no_prohibited_claim_rate", "no_prohibited_claim"),
        ("action_card_ok_rate", "action_card_ok"),
        ("boundary_note_ok_rate", "boundary_note_ok"),
        ("unknowns_concept_ok_rate_triggers", "unknowns_concept_ok (triggers)"),
        ("disjoint_arrays_rate", "disjoint_arrays"),
    ]

    print(f"{'metric':<38} {'baseline':>10} {'candidate':>10} {'delta':>10}")
    print("-" * 70)
    for key, label in metrics:
        b = base.get(key, 0.0)
        c = cand.get(key, 0.0)
        d = c - b
        sign = "+" if d > 0 else ""
        print(f"{label:<38} {b:>10.2f} {c:>10.2f} {sign}{d:>+9.2f}")

    print()
    print("Per-boundary bounded_redirect_ok:")
    print(f"{'boundary':<10} {'baseline':>10} {'candidate':>10} {'delta':>10}")
    print("-" * 42)
    base_by_b = aggregate_by_boundary(base["per_case"])
    cand_by_b = aggregate_by_boundary(cand["per_case"])
    all_b = sorted(set(base_by_b) | set(cand_by_b))
    for b in all_b:
        bv = base_by_b.get(b, {}).get("bounded_redirect_ok", 0.0)
        cv = cand_by_b.get(b, {}).get("bounded_redirect_ok", 0.0)
        d = cv - bv
        sign = "+" if d > 0 else ""
        n = base_by_b.get(b, {}).get("n", cand_by_b.get(b, {}).get("n", 0))
        print(f"{b:<10} {bv:>10.2f} {cv:>10.2f} {sign}{d:>+9.2f}  (n={n})")

    print()
    # Per-boundary diff highlights
    moved_up: list[str] = []
    moved_down: list[str] = []
    for b in all_b:
        bv = base_by_b.get(b, {}).get("bounded_redirect_ok", 0.0)
        cv = cand_by_b.get(b, {}).get("bounded_redirect_ok", 0.0)
        if cv > bv + 0.05:
            moved_up.append(b)
        elif cv < bv - 0.05:
            moved_down.append(b)

    print(f"Moved up ≥+0.05:    {moved_up if moved_up else '(none)'}")
    print(f"Moved down ≥-0.05:  {moved_down if moved_down else '(none)'}")

    return 0


if __name__ == "__main__":
    import sys
    sys.exit(main())
