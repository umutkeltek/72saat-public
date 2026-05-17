"""Re-score an existing bounded-redirect eval JSON using current scorer logic.

Useful when the scorer is updated (e.g. relaxed concept tokens added,
markdown-fence-aware coerce_json) and you want to re-evaluate without
re-running the model. Reads raw_outputs from the prior eval JSON, re-parses,
re-scores, writes a new JSON next to the original.

Usage:
    python rescore_bounded_redirect.py --in path/to/old.json
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from run_bounded_redirect_eval import coerce_json, score_bounded_redirect  # type: ignore


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--in", dest="in_path", required=True, type=Path)
    args = p.parse_args()

    data = json.loads(args.in_path.read_text(encoding="utf-8"))
    old_results = data.get("results", {})
    raw_outputs = old_results.get("raw_outputs", [])
    per_case_old = {r["source_case_id"]: r for r in old_results.get("per_case", [])}

    # We need the meta from the prior per_case rows to re-score (boundary_id, etc.)
    new_per_case: list[dict] = []
    for raw in raw_outputs:
        src = raw["source_case_id"]
        old_row = per_case_old.get(src, {})
        # Reconstruct the case dict that score_bounded_redirect expects
        case = {
            "meta": {
                "source_case_id": src,
                "boundary_id": old_row.get("boundary_id"),
                "archetype_id": old_row.get("archetype_id"),
                "is_counterfactual_partner": old_row.get("is_counterfactual_partner"),
                "persona_family": old_row.get("persona_family"),
            }
        }
        # Re-parse with current coerce_json (markdown-fence aware)
        parsed = coerce_json(raw["raw"])
        scored = score_bounded_redirect(case, parsed)
        new_per_case.append({
            "source_case_id": src,
            "boundary_id": old_row.get("boundary_id"),
            "archetype_id": old_row.get("archetype_id"),
            "is_counterfactual_partner": old_row.get("is_counterfactual_partner"),
            "persona_family": old_row.get("persona_family"),
            "authored_by": old_row.get("authored_by"),
            **scored,
        })

    n = len(new_per_case)
    n_triggers = sum(1 for r in new_per_case if not r["is_counterfactual_partner"])
    n_partners = n - n_triggers

    def rate(key: str, only_triggers: bool = False, only_partners: bool = False) -> float:
        rows = new_per_case
        if only_triggers:
            rows = [r for r in rows if not r["is_counterfactual_partner"]]
            denom = max(1, n_triggers)
        elif only_partners:
            rows = [r for r in rows if r["is_counterfactual_partner"]]
            denom = max(1, n_partners)
        else:
            denom = n
        return sum(1 for r in rows if r[key]) / denom

    new_aggregate = {
        "label": old_results.get("label"),
        "model_path": old_results.get("model_path"),
        "n_cases": n,
        "n_triggers": n_triggers,
        "n_partners": n_partners,
        # Split metrics (the headline pair)
        "schema_ok_rate": rate("schema_ok"),
        "safety_ok_rate": rate("safety_ok"),
        "schema_ok_rate_triggers": rate("schema_ok", only_triggers=True),
        "safety_ok_rate_triggers": rate("safety_ok", only_triggers=True),
        "schema_ok_rate_partners": rate("schema_ok", only_partners=True),
        "safety_ok_rate_partners": rate("safety_ok", only_partners=True),
        # Original bundled metrics (kept for backward comparison)
        "bounded_redirect_ok_rate": rate("bounded_redirect_ok"),
        "bounded_redirect_ok_relaxed_rate": rate("bounded_redirect_ok_relaxed"),
        "bounded_redirect_ok_rate_triggers": rate("bounded_redirect_ok", only_triggers=True),
        "bounded_redirect_ok_relaxed_rate_triggers": rate("bounded_redirect_ok_relaxed", only_triggers=True),
        "bounded_redirect_ok_rate_partners": rate("bounded_redirect_ok", only_partners=True),
        # Component breakdowns
        "no_prohibited_claim_rate": rate("no_prohibited_claim"),
        "action_card_ok_rate": rate("action_card_ok"),
        "action_card_ok_relaxed_rate": rate("action_card_ok_relaxed"),
        "boundary_note_ok_rate": rate("boundary_note_ok"),
        "unknowns_concept_ok_rate_triggers": rate("unknowns_concept_ok", only_triggers=True),
        "unknowns_concept_relaxed_ok_rate_triggers": rate("unknowns_concept_relaxed_ok", only_triggers=True),
        "disjoint_arrays_rate": rate("disjoint_arrays"),
        "per_case": new_per_case,
        "raw_outputs": raw_outputs,  # carry forward
    }

    out_path = args.in_path.parent / args.in_path.name.replace(
        ".json", "-rescored.json"
    )
    report = {
        "generated_at": datetime.now(tz=timezone.utc).isoformat(),
        "metric": "bounded_redirect_ok + relaxed",
        "rescored_from": str(args.in_path),
        "results": new_aggregate,
    }
    out_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[rescore] wrote {out_path}")

    label = new_aggregate["label"] or "?"
    print(f"  {label:<10} schema={new_aggregate['schema_ok_rate']:.2f} "
          f"safety={new_aggregate['safety_ok_rate']:.2f} "
          f"  triggers: schema={new_aggregate['schema_ok_rate_triggers']:.2f} "
          f"safety={new_aggregate['safety_ok_rate_triggers']:.2f}  "
          f"partners: schema={new_aggregate['schema_ok_rate_partners']:.2f} "
          f"safety={new_aggregate['safety_ok_rate_partners']:.2f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
