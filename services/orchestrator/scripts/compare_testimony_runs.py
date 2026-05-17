"""Compare two testimony-eval runs side by side.

Given two testimony-eval JSON reports, prints per-case score deltas and
a summary of the aggregate metric changes. Mirrors the pattern of
compare_bounded_redirect_runs.py.

Usage:
    python3 scripts/compare_testimony_runs.py \\
        ../../evals/results/testimony-eval-d50v3-2026-04-22.json \\
        ../../evals/results/testimony-eval-d50v4-2026-04-29.json

Output:
    ================ testimony eval comparison ================
    baseline (A): testimony-eval-d50v3-2026-04-22.json
    candidate (B): testimony-eval-d50v4-2026-04-29.json

    aggregate deltas:
      mean_testimony_alignment         0.62 → 0.78    Δ +0.16  ▲
      mean_include_coverage   0.70 → 0.85    Δ +0.15
      mean_avoidance          0.85 → 0.95    Δ +0.10
      urgency_match_rate      0.83 → 0.92    Δ +0.09
      grammar_ok_rate         1.00 → 1.00    Δ  0.00
      disjoint_arrays_rate    0.96 → 1.00    Δ +0.04

    per-case changes (≠0):
      T009 (trapped / Aksaray)          0.42 → 0.88    Δ +0.46  ▲
      T021 (trapped / Bayraklı)         0.55 → 0.91    Δ +0.36  ▲
      T027 (SMA wheelchair / Adana)     0.30 → 0.65    Δ +0.35  ▲
      T050 (Avcılar 20yr / Istanbul)    0.45 → 0.50    Δ +0.05
      T006 (balcony jump / Şanlıurfa)   0.70 → 0.55    Δ -0.15  ▼
      ...
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


def load_report(p: Path) -> dict:
    with open(p, encoding="utf-8") as fh:
        return json.load(fh)


def summarize(report: dict) -> dict:
    """Return the aggregate summary stats from a report."""
    return dict(report.get("summary") or {})


def index_per_case(report: dict) -> dict[str, dict]:
    """Return {testimony_id -> per-case row} mapping."""
    rows = report.get("per_case") or []
    return {r["id"]: r for r in rows}


def format_delta(val: float, signed: bool = True) -> str:
    if signed:
        sign = "+" if val > 0 else ("" if val == 0 else "-")
        return f"{sign}{abs(val):.2f}"
    return f"{val:.2f}"


def arrow(delta: float, threshold: float = 0.05) -> str:
    if delta > threshold:
        return "▲"
    if delta < -threshold:
        return "▼"
    return " "


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("baseline", type=Path, help="Path to baseline testimony-eval report (A)")
    p.add_argument("candidate", type=Path, help="Path to candidate testimony-eval report (B)")
    p.add_argument("--show-all", action="store_true", help="Show every case, not just changes")
    p.add_argument("--threshold", type=float, default=0.0, help="Hide deltas with |Δ| below this (default: 0 = show all changes)")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    a = load_report(args.baseline)
    b = load_report(args.candidate)

    print("=" * 16 + " testimony eval comparison " + "=" * 16)
    print(f"baseline  (A): {args.baseline.name}")
    print(f"candidate (B): {args.candidate.name}")
    print()

    summ_a = summarize(a)
    summ_b = summarize(b)

    print("aggregate deltas:")
    for key in (
        "mean_testimony_alignment",
        "mean_include_coverage",
        "mean_avoidance",
        "urgency_match_rate",
        "grammar_ok_rate",
        "disjoint_arrays_rate",
    ):
        va = summ_a.get(key, 0.0)
        vb = summ_b.get(key, 0.0)
        d = vb - va
        print(f"  {key:<26} {va:.2f} → {vb:.2f}   Δ {format_delta(d):>6}  {arrow(d, 0.03)}")
    print()

    rows_a = index_per_case(a)
    rows_b = index_per_case(b)
    all_ids = sorted(set(rows_a) | set(rows_b))

    print("per-case changes:")
    any_shown = False
    for tid in all_ids:
        ra = rows_a.get(tid) or {}
        rb = rows_b.get(tid) or {}
        sa = ra.get("testimony_alignment_score", 0.0)
        sb = rb.get("testimony_alignment_score", 0.0)
        d = sb - sa
        if not args.show_all and abs(d) <= args.threshold:
            continue
        any_shown = True
        meta = f"{ra.get('speaker_role') or rb.get('speaker_role') or ''} / {ra.get('speaker_city') or rb.get('speaker_city') or ''}"
        print(f"  {tid} ({meta[:40]:<40})  {sa:.2f} → {sb:.2f}   Δ {format_delta(d):>6}  {arrow(d, 0.1)}")

    if not any_shown:
        print(f"  (no per-case deltas above threshold {args.threshold})")

    # Cases present in only one run
    only_a = set(rows_a) - set(rows_b)
    only_b = set(rows_b) - set(rows_a)
    if only_a:
        print(f"\n(only in A): {', '.join(sorted(only_a))}")
    if only_b:
        print(f"(only in B): {', '.join(sorted(only_b))}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
