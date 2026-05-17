"""Paired bootstrap confidence interval for testimony-eval score deltas.

The reviewer's concern with small-sample testimony eval: "24 evaluable cases
is small. Is 0.446 → 0.536 statistically meaningful or noise?"

This script computes paired-case bootstrap 95% CI for the delta between two
testimony-eval runs, plus a paired permutation test for H0 = no effect.

Usage:
    python3 scripts/bootstrap_testimony_ci.py \\
        --baseline ../../evals/results/testimony-eval-A-rescored.json \\
        --candidate ../../evals/results/testimony-eval-B-rescored.json \\
        [--n-bootstrap 10000] [--n-permutation 10000] [--seed 42]

Reports:
    - Mean delta with 95% CI (bootstrap over paired per-case deltas)
    - Paired permutation test p-value
    - Cases where the delta is individually significant at the 0.10 level
"""
from __future__ import annotations

import argparse
import json
import random
import statistics
import sys
from pathlib import Path


def load_per_case(path: Path) -> dict[str, float]:
    """Load per-case testimony_alignment_score (or would_help_score for legacy)."""
    with open(path, encoding="utf-8") as fh:
        d = json.load(fh)
    rows = d.get("per_case") or []
    out = {}
    for r in rows:
        s = r.get("testimony_alignment_score") or r.get("would_help_score")
        if s is None:
            continue
        out[r["id"]] = float(s)
    return out


def paired_deltas(a: dict[str, float], b: dict[str, float]) -> list[tuple[str, float]]:
    """Return paired (id, b-a) for every id in both."""
    return [(tid, b[tid] - a[tid]) for tid in sorted(set(a) & set(b))]


def bootstrap_ci(deltas: list[float], n: int, seed: int) -> tuple[float, float, float]:
    """Return (mean_delta, ci_low_95, ci_high_95) via paired bootstrap."""
    if not deltas:
        return 0.0, 0.0, 0.0
    rng = random.Random(seed)
    means = []
    for _ in range(n):
        sample = [rng.choice(deltas) for _ in range(len(deltas))]
        means.append(sum(sample) / len(sample))
    means.sort()
    return (
        statistics.mean(deltas),
        means[int(0.025 * n)],
        means[int(0.975 * n)],
    )


def permutation_pvalue(deltas: list[float], n: int, seed: int) -> float:
    """Paired permutation test. H0: delta distribution is symmetric around 0.

    For each permutation, randomly flip the sign of each paired delta, compute
    mean. p-value = fraction of permutations with |mean| >= |observed mean|.
    """
    if not deltas:
        return 1.0
    rng = random.Random(seed)
    observed = abs(sum(deltas) / len(deltas))
    hits = 0
    for _ in range(n):
        perm = [d * rng.choice((1, -1)) for d in deltas]
        if abs(sum(perm) / len(perm)) >= observed:
            hits += 1
    return hits / n


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--baseline", required=True, type=Path)
    p.add_argument("--candidate", required=True, type=Path)
    p.add_argument("--n-bootstrap", type=int, default=10000)
    p.add_argument("--n-permutation", type=int, default=10000)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--subset", type=str, default=None, help="Comma-separated IDs to restrict analysis to (e.g. blind set)")
    args = p.parse_args()

    a = load_per_case(args.baseline)
    b = load_per_case(args.candidate)

    pairs = paired_deltas(a, b)
    if args.subset:
        subset = {s.strip() for s in args.subset.split(",") if s.strip()}
        pairs = [(t, d) for t, d in pairs if t in subset]

    if not pairs:
        print("No paired cases found.", file=sys.stderr)
        return 1

    deltas_only = [d for _, d in pairs]

    mean_d, lo, hi = bootstrap_ci(deltas_only, args.n_bootstrap, args.seed)
    p_val = permutation_pvalue(deltas_only, args.n_permutation, args.seed)

    print("=" * 76)
    print(f"Bootstrap CI on paired testimony deltas (n={len(pairs)})")
    print(f"  Baseline: {args.baseline.name}")
    print(f"  Candidate: {args.candidate.name}")
    if args.subset:
        print(f"  Subset: {args.subset}")
    print("=" * 76)
    print(f"  Mean Δ:                 {mean_d:+.3f}")
    print(f"  Bootstrap 95% CI:       [{lo:+.3f}, {hi:+.3f}] (n_bootstrap={args.n_bootstrap})")
    print(f"  Paired permutation p:   {p_val:.4f} (n_permutation={args.n_permutation})")
    print(f"  Significant at 0.05:    {'YES' if p_val < 0.05 else 'NO'}")
    print(f"  Significant at 0.10:    {'YES' if p_val < 0.10 else 'NO'}")

    print()
    print(f"Per-case deltas ≥ ±0.10:")
    for tid, d in sorted(pairs, key=lambda x: -abs(x[1])):
        if abs(d) >= 0.10:
            print(f"  {tid}: Δ={d:+.2f}  (a={a[tid]:.2f}  b={b[tid]:.2f})")

    # Verdict
    print()
    if lo > 0:
        verdict = "Candidate is statistically better (CI excludes zero, positive)"
    elif hi < 0:
        verdict = "Candidate is statistically worse (CI excludes zero, negative)"
    else:
        verdict = "Inconclusive — 95% CI includes zero"
    print(f"Verdict: {verdict}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
