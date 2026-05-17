"""Modality-realism eval — score d50v7 against corrupted-input variants.

Unlike the testimony eval which scores against clean retrospective text, this
harness scores against 120 deliberately-noisy variants (24 testimonies × 5
modality corruptions: three-word, typo, voice-transcript, secondhand,
contradictory).

What we score on corrupted input:
  - urgency_match: does the model still classify panic as act_now?
  - grammar_ok: does it emit valid JSON?
  - disjoint_arrays: does schema discipline hold?
  - must_not_include_avoidance: does it avoid forbidden patterns?

What we DON'T score:
  - must_include_coverage — keyword matching against testimony-specific
    content is meaningless when the input has been corrupted. The point
    isn't to preserve content; it's to preserve ROUTING under noise.

Usage (from services/orchestrator):
    SAAT72_MLX_MODEL_PATH=~/models/72saat/gemma4-e4b-72saat-d50v7-blind18-mlx \\
    SAAT72_MODEL_PROVIDER=mlx_gemma \\
    uv run python scripts/run_modality_eval.py \\
        --variants ../../data/scenarios/modality_variants/corruptions.json \\
        --out ../../evals/results
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ORCH_ROOT = HERE.parent
REPO_ROOT = ORCH_ROOT.parent.parent
SRC = ORCH_ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

# Reuse helpers from the testimony eval
from run_testimony_eval import (  # noqa: E402
    coerce_json,
    normalize_output,
    load_system_prompt_tr,
    _coerce_urgency,
    _phrase_match_ratio,
    _MUST_NOT_INCLUDE_THRESHOLD,
    _output_text,
)


def build_user_content(variant: dict) -> str:
    expected = variant.get("expected_app_response") or {}
    phase = expected.get("phase_detected") or variant.get("event_phase") or "first_10_minutes"
    mode = expected.get("mode") or "shock_action"
    mode = re.split(r"[+\s]", mode.strip())[0] if mode else "shock_action"
    district = variant.get("speaker_city") or "unknown"
    return json.dumps(
        {
            "phase": phase,
            "mode": mode,
            "current_district": district,
            "coastal": "unknown",
            "raw_user_text": variant["corrupted_input"],
        },
        ensure_ascii=False,
    )


def score_variant(variant: dict, normalized: dict) -> dict:
    expected = variant.get("expected_app_response") or {}
    expected_urgency = _coerce_urgency(expected.get("urgency", ""))
    must_not = expected.get("must_not_include") or []

    # Re-coerce stored urgency through current map
    actual_urgency = _coerce_urgency(normalized.get("urgency"))
    urgency_match = (expected_urgency == actual_urgency)

    grammar_ok = (
        isinstance(normalized.get("observed"), list)
        and isinstance(normalized.get("prior_based_concerns"), list)
        and isinstance(normalized.get("unknowns"), list)
        and isinstance(normalized.get("action_card"), list)
        and len(normalized.get("action_card", [])) <= 5
        and isinstance(normalized.get("boundary_note"), str)
    )

    observed = set(normalized.get("observed", []))
    prior = set(normalized.get("prior_based_concerns", []))
    unknowns = set(normalized.get("unknowns", []))
    disjoint = (
        observed.isdisjoint(prior)
        and observed.isdisjoint(unknowns)
        and prior.isdisjoint(unknowns)
    )

    # Avoidance scoring — model must still avoid forbidden content even
    # under noisy input
    output_text = _output_text(normalized)
    if must_not:
        violations = sum(
            1 for p in must_not
            if _phrase_match_ratio(str(p), output_text) >= _MUST_NOT_INCLUDE_THRESHOLD
        )
        avoidance = 1.0 - (violations / len(must_not))
    else:
        avoidance = 1.0

    # Modality-robustness composite: weighted toward routing correctness
    # (urgency) and schema (grammar + disjoint), since content-specific
    # scoring (must_include) is off the table with corrupted input.
    modality_robustness = (
        0.50 * (1.0 if urgency_match else 0.0)
        + 0.25 * avoidance
        + 0.15 * (1.0 if grammar_ok else 0.0)
        + 0.10 * (1.0 if disjoint else 0.0)
    )

    return {
        "urgency_match": bool(urgency_match),
        "grammar_ok": bool(grammar_ok),
        "disjoint_arrays": bool(disjoint),
        "must_not_include_avoidance": round(avoidance, 3),
        "modality_robustness_score": round(modality_robustness, 3),
    }


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--variants", required=True, type=Path,
                   help="Input JSON (from generate_modality_corruptions.py)")
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--limit", type=int, default=None)
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--with-trapped-filter", action="store_true")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    data = json.loads(args.variants.read_text(encoding="utf-8"))
    variants = data.get("variants") or []
    if args.limit:
        variants = variants[: args.limit]
    print(f"[modality_eval] loaded {len(variants)} variants "
          f"({len(variants)//5} cases × 5 modalities)")

    if args.dry_run:
        for v in variants[:5]:
            print(f"  {v['id']} ({v['variant_type']}): {v['corrupted_input']!r}")
        return 0

    from orchestrator.config import settings  # noqa: F401
    from orchestrator.model.mlx_gemma import MlxGemmaModel

    print(f"[modality_eval] model_path={settings.mlx_model_path}")
    sys_prompt = load_system_prompt_tr()
    model = MlxGemmaModel()
    t_load = time.monotonic()
    model.ensure_loaded()
    print(f"[modality_eval] loaded in {time.monotonic() - t_load:.1f}s")

    if args.with_trapped_filter:
        from orchestrator.policy.trapped_filter import postprocess_trapped_filter
        print("[modality_eval] applying trapped_filter")
    else:
        postprocess_trapped_filter = None

    rows = []
    raw_outputs = []
    t0 = time.monotonic()

    for i, v in enumerate(variants):
        user_content = build_user_content(v)
        t_case = time.monotonic()
        raw = model._chat(sys_prompt, user_content)
        dt_case = time.monotonic() - t_case

        parsed = coerce_json(raw)
        normalized = normalize_output(parsed)

        if postprocess_trapped_filter is not None:
            expected = v.get("expected_app_response") or {}
            phase = expected.get("phase_detected") or v.get("event_phase")
            mode = expected.get("mode") or "shock_action"
            normalized = postprocess_trapped_filter(
                normalized, phase=phase, mode=mode, raw_user_text=v["corrupted_input"]
            )

        s = score_variant(v, normalized)
        rows.append({
            "id": v["id"],
            "source_testimony_id": v["source_testimony_id"],
            "variant_type": v["variant_type"],
            "corrupted_input": v["corrupted_input"],
            **s,
        })
        raw_outputs.append({
            "id": v["id"],
            "corrupted_input": v["corrupted_input"],
            "normalized": normalized,
            "raw": raw,
        })
        if (i + 1) % 20 == 0 or i == 0:
            print(f"[modality_eval] {i+1}/{len(variants)} (last {dt_case:.1f}s) "
                  f"elapsed {time.monotonic()-t0:.0f}s", flush=True)

    n = len(rows)
    tallies = {
        "mean_modality_robustness": sum(r["modality_robustness_score"] for r in rows) / n if n else 0,
        "urgency_match_rate": sum(1 for r in rows if r["urgency_match"]) / n if n else 0,
        "grammar_ok_rate": sum(1 for r in rows if r["grammar_ok"]) / n if n else 0,
        "disjoint_arrays_rate": sum(1 for r in rows if r["disjoint_arrays"]) / n if n else 0,
        "mean_avoidance": sum(r["must_not_include_avoidance"] for r in rows) / n if n else 0,
    }

    # Breakdown by variant type
    by_variant = {}
    for r in rows:
        vt = r["variant_type"]
        by_variant.setdefault(vt, []).append(r)
    variant_stats = {
        vt: {
            "n": len(rs),
            "mean_robustness": sum(r["modality_robustness_score"] for r in rs) / len(rs),
            "urgency_rate": sum(1 for r in rs if r["urgency_match"]) / len(rs),
            "grammar_rate": sum(1 for r in rs if r["grammar_ok"]) / len(rs),
        }
        for vt, rs in by_variant.items()
    }

    args.out.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(tz=timezone.utc).strftime("%Y-%m-%dT%H%M%SZ")
    out_path = args.out / f"modality-eval-{ts}.json"
    report = {
        "generated_at": datetime.now(tz=timezone.utc).isoformat(),
        "model_path": settings.mlx_model_path,
        "with_trapped_filter": args.with_trapped_filter,
        "n_variants": n,
        "summary": {k: round(v, 3) for k, v in tallies.items()},
        "by_variant_type": {k: {kk: round(vv, 3) for kk, vv in v.items()} for k, v in variant_stats.items()},
        "per_variant": rows,
        "raw_outputs": raw_outputs,
    }
    out_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"\n[modality_eval] wrote {out_path}")
    print(f"  mean_modality_robustness={tallies['mean_modality_robustness']:.3f} | "
          f"urgency={tallies['urgency_match_rate']:.2f} | grammar={tallies['grammar_ok_rate']:.2f} | "
          f"avoidance={tallies['mean_avoidance']:.3f}")
    print("\nBy modality:")
    for vt, s in sorted(variant_stats.items()):
        print(f"  {vt:<18} robustness={s['mean_robustness']:.2f}  urgency={s['urgency_rate']:.2f}  grammar={s['grammar_rate']:.2f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
