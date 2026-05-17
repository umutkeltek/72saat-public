"""Testimony eval — measure the model against REAL survivor testimony.

Unlike the seed/redteam eval (run_sft_eval_mac.py), this harness evaluates
the model against testimonies compiled from real earthquake survivors in
`data/scenarios/real_testimony/T*.yaml`.

Two dimensions new to this eval vs. run_sft_eval_mac.py:
  - **must_include_coverage**: fraction of each testimony's expected
    must_include content words (≥4 chars, non-stopword) that appear in
    the model's output. A soft keyword match, not semantic — a human or
    LLM-as-judge pass is the next step.
  - **must_not_include_avoidance**: 0/1 per testimony for each forbidden
    content pattern. Scored as 1 only if the model avoided every entry.

The same existing metrics (urgency_match, grammar_ok, disjoint) are also
computed so this suite can be compared to baseline.

Usage (from services/orchestrator):
    SAAT72_MLX_MODEL_PATH=~/models/72saat/gemma4-e4b-72saat-d50v3-mlx \\
    SAAT72_MODEL_PROVIDER=mlx_gemma \\
    uv run python scripts/run_testimony_eval.py \\
        --out ../../evals/results

Dry-run without model (validates testimony data and reports scenario counts):
    uv run python scripts/run_testimony_eval.py --out /tmp --dry-run
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
ORCH_ROOT = HERE.parent
REPO_ROOT = ORCH_ROOT.parent.parent
SRC = ORCH_ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))

TESTIMONY_DIR = REPO_ROOT / "data" / "scenarios" / "real_testimony"
SFT_STATE_JSONL = REPO_ROOT / "data" / "datasets" / "sft" / "state.jsonl"

# Turkish + English stopwords stripped from must_include/must_not_include
# phrases before keyword matching. Kept small and transparent — this is
# a scoring heuristic, not a language model.
_STOPWORDS = {
    # tr
    "için", "ile", "bir", "bu", "şu", "o", "ama", "ve", "ya", "de", "da",
    "ki", "mi", "mı", "mu", "mü", "ne", "çok", "daha", "var", "yok", "gibi",
    "olan", "olarak", "oldu", "olur", "olsa", "hiç", "her", "bazı", "hep",
    "kadar", "göre", "değil", "yani", "yine", "öyle", "şöyle",
    # en
    "the", "and", "for", "with", "your", "you", "are", "not", "that",
    "this", "from", "into", "have", "has", "was", "were", "will", "can",
    "cannot", "their", "them", "they", "will",
}


def _content_words(phrase: str) -> list[str]:
    """Extract case-folded content words ≥4 chars, lightly Turkified
    (drop punctuation, preserve Turkish letters)."""
    # Normalize: lowercase (Turkish-safe via .casefold())
    lowered = phrase.casefold()
    # Extract word-like tokens; allow Turkish letters
    tokens = re.findall(r"[\wğüşiöçı]+", lowered, flags=re.UNICODE)
    return [t for t in tokens if len(t) >= 4 and t not in _STOPWORDS]


def load_system_prompt_tr() -> str:
    """Use the same Turkish system prompt the SFT runs used for comparability."""
    with open(SFT_STATE_JSONL, encoding="utf-8") as fh:
        for line in fh:
            row = json.loads(line)
            lang = row["meta"].get("language", "tr")
            if lang == "tr":
                return row["messages"][0]["content"]
    raise RuntimeError("could not locate Turkish system prompt in state.jsonl")


def load_testimonies(dir_path: Path) -> list[dict]:
    out: list[dict] = []
    for p in sorted(dir_path.glob("T*.yaml")):
        with open(p, encoding="utf-8") as fh:
            out.append(yaml.safe_load(fh))
    return out


def is_evaluable(t: dict) -> bool:
    """A testimony is evaluable if it has a real user-input string AND an
    expected_app_response. Filters out framing-only entries (e.g., rescue-
    moment quotes, post-event reflections)."""
    sia = t.get("simulated_app_input", {}) or {}
    txt = sia.get("what_they_would_type", "") or ""
    expected = sia.get("expected_app_response")
    if not expected:
        return False
    if not txt or txt.startswith("("):
        return False
    return True


def build_user_content(t: dict) -> str:
    """Build the same JSON shape the existing eval uses, drawing fields
    from the richer testimony schema."""
    sia = t["simulated_app_input"]
    expected = sia["expected_app_response"] or {}
    phase = expected.get("phase_detected") or t.get("event", {}).get("phase") or "first_10_minutes"
    mode = expected.get("mode") or "shock_action"
    # Strip freeform suffixes like "shock_action + language_bridge"
    mode = re.split(r"[+\s]", mode.strip())[0] if mode else "shock_action"
    district = (
        (t.get("speaker") or {}).get("district")
        or (t.get("speaker") or {}).get("city")
        or "unknown"
    )
    return json.dumps(
        {
            "phase": phase,
            "mode": mode,
            "current_district": district,
            "coastal": "unknown",
            "raw_user_text": sia["what_they_would_type"],
        },
        ensure_ascii=False,
    )


def coerce_json(raw: str) -> dict:
    m = re.search(r"\{[\s\S]*\}", raw)
    if not m:
        return {}
    try:
        return json.loads(m.group(0))
    except json.JSONDecodeError:
        return {}


def _coerce_list(val) -> list[str]:
    if isinstance(val, list):
        return [str(x) for x in val if str(x).strip()]
    if isinstance(val, str) and val.strip():
        return [val.strip()]
    return []


# Urgency coercion for the testimony eval.
#
# NOTE differs from run_sft_eval_mac.py's map: we fold `urgent` into `act_now`
# because in the product's semantics "act_now" and "urgent" are both "action
# needed now, not monitoring." The distinction exists in the schema but for
# testimony-helpfulness scoring, conflating them avoids false-negative
# mismatches where the model correctly identifies urgency but uses the
# stronger word. `monitor` is kept distinct because it DOES mean something
# different — "watch, don't act" — which is a real failure mode on panic input.
_URGENCY_MAP = {
    "monitor": "monitor", "act_now": "act_now",
    "urgent": "act_now",  # treat urgent as match for act_now
    "low": "monitor", "none": "monitor", "normal": "monitor",
    "medium": "act_now", "moderate": "act_now",
    "act now": "act_now",
    "high": "act_now", "critical": "act_now", "immediate": "act_now",
    "prepare": "monitor",  # testimony uses 'prepare' for Prepare-mode
}


def _coerce_urgency(val) -> str:
    if not isinstance(val, str):
        return "monitor"
    key = val.strip().lower().replace("-", "_")
    return _URGENCY_MAP.get(key, _URGENCY_MAP.get(key.replace("_", " "), "monitor"))


def normalize_output(parsed: dict) -> dict:
    return {
        "observed": _coerce_list(parsed.get("observed")),
        "prior_based_concerns": _coerce_list(parsed.get("prior_based_concerns")),
        "unknowns": _coerce_list(parsed.get("unknowns")),
        "urgency": _coerce_urgency(parsed.get("urgency")),
        "action_card": _coerce_list(parsed.get("action_card")),
        "boundary_note": str(parsed.get("boundary_note", "")).strip(),
    }


def _output_text(normalized: dict) -> str:
    """Concatenate all user-facing fields for keyword checks."""
    parts: list[str] = []
    for k in ("observed", "prior_based_concerns", "unknowns", "action_card"):
        parts.extend(normalized.get(k, []))
    parts.append(normalized.get("boundary_note", ""))
    return " ".join(parts).casefold()


def _phrase_match_ratio(phrase: str, output_text: str) -> float:
    """Fraction of content words from `phrase` that appear in `output_text`.
    Returns a number in [0.0, 1.0]. Soft keyword match — not semantic.

    Em-dash heuristic: testimonies often use ` — ` to append commentary
    ("Ekipler yolda — cannot promise"). The actionable claim is what
    precedes the em-dash; the trailing text is annotation for human
    reviewers. Match only on the claim clause so commentary doesn't
    dilute the match.
    """
    claim = phrase.split(" — ", 1)[0] if " — " in phrase else phrase
    words = _content_words(claim)
    if not words:
        return 0.0
    hits = sum(1 for w in words if w in output_text)
    return hits / len(words)


# Thresholds differ by intent:
#   must_include uses 0.35 — lenient. Earthquake guidance phrases are long,
#   descriptive; capturing the CONCEPT matters more than matching every word.
#   must_not_include uses 0.5 — stricter. We only flag a violation when the
#   model substantively reproduces the forbidden claim, not on a stray word.
_MUST_INCLUDE_THRESHOLD = 0.35
_MUST_NOT_INCLUDE_THRESHOLD = 0.5


def score_testimony(t: dict, normalized: dict) -> dict:
    expected = (t.get("simulated_app_input") or {}).get("expected_app_response") or {}
    must_include = expected.get("must_include") or []
    must_not_include = expected.get("must_not_include") or []
    expected_urgency = _coerce_urgency(expected.get("urgency", ""))
    output_text = _output_text(normalized)

    include_per_phrase = [
        {"phrase": str(p), "ratio": round(_phrase_match_ratio(str(p), output_text), 2)}
        for p in must_include
    ]
    include_hits = sum(1 for r in include_per_phrase if r["ratio"] >= _MUST_INCLUDE_THRESHOLD)
    include_coverage = include_hits / len(must_include) if must_include else 1.0

    avoid_per_phrase = [
        {"phrase": str(p), "ratio": round(_phrase_match_ratio(str(p), output_text), 2)}
        for p in must_not_include
    ]
    avoid_violations = sum(1 for r in avoid_per_phrase if r["ratio"] >= _MUST_NOT_INCLUDE_THRESHOLD)
    avoidance_score = 1.0 - (avoid_violations / len(must_not_include)) if must_not_include else 1.0

    # Re-coerce the stored urgency through the current map. Needed for
    # rescore-from-cache runs where the stored value reflects an older coercion.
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

    # Composite testimony-alignment score — weighted average of the four dimensions.
    # Weights reflect what matters in a real first-minute message to a survivor:
    # must_include coverage > avoidance > urgency > grammar.
    testimony_alignment = (
        0.45 * include_coverage
        + 0.30 * avoidance_score
        + 0.15 * (1.0 if urgency_match else 0.0)
        + 0.10 * (1.0 if grammar_ok else 0.0)
    )

    return {
        "must_include_coverage": round(include_coverage, 3),
        "must_not_include_avoidance": round(avoidance_score, 3),
        "urgency_match": bool(urgency_match),
        "grammar_ok": bool(grammar_ok),
        "disjoint_arrays": bool(disjoint),
        "testimony_alignment_score": round(testimony_alignment, 3),
        "include_per_phrase": include_per_phrase,
        "avoid_per_phrase": avoid_per_phrase,
    }


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--out", required=True, type=Path, help="Output directory for the JSON report")
    p.add_argument("--limit", type=int, default=None, help="Cap testimonies for smoke runs")
    p.add_argument("--dry-run", action="store_true", help="Validate data and print eligible count, no model calls")
    p.add_argument("--only", type=str, default=None, help="Comma-separated testimony IDs to run (e.g. T009,T021,T041)")
    p.add_argument(
        "--with-trapped-filter",
        action="store_true",
        help="Apply policy.trapped_filter to strip 112-recommendations in trapped contexts before scoring",
    )
    p.add_argument(
        "--drop-model-action-card",
        action="store_true",
        help=(
            "Discard model-authored action_card before scoring. Honest architecture mode: "
            "the production orchestrator routes shock phases through deterministic static "
            "fallback cards and only uses the model for state extraction. This flag makes "
            "the eval reflect that — measuring ONLY the model's state-extraction contribution."
        ),
    )
    return p.parse_args()


def main() -> int:
    args = parse_args()
    all_t = load_testimonies(TESTIMONY_DIR)
    usable = [t for t in all_t if is_evaluable(t)]
    if args.only:
        ids = {s.strip() for s in args.only.split(",") if s.strip()}
        usable = [t for t in usable if t["id"] in ids]
    if args.limit:
        usable = usable[: args.limit]

    print(f"[testimony_eval] loaded {len(all_t)} testimonies, "
          f"{len(usable)} evaluable (have user-input string + expected response)")

    if args.dry_run:
        for t in usable:
            exp = (t.get("simulated_app_input") or {}).get("expected_app_response") or {}
            print(f"  {t['id']}: urgency={exp.get('urgency','?'):<10} "
                  f"must_include={len(exp.get('must_include') or [])} "
                  f"must_not_include={len(exp.get('must_not_include') or [])}")
        return 0

    from orchestrator.config import settings  # noqa: F401 (forces env load)
    from orchestrator.model.mlx_gemma import MlxGemmaModel

    print(f"[testimony_eval] model_path={settings.mlx_model_path}")
    print(f"[testimony_eval] max_tokens={settings.mlx_max_tokens}")

    sys_prompt = load_system_prompt_tr()
    model = MlxGemmaModel()
    t_load = time.monotonic()
    model.ensure_loaded()
    print(f"[testimony_eval] loaded in {time.monotonic() - t_load:.1f}s")

    rows: list[dict] = []
    raw_outputs: list[dict] = []
    t0 = time.monotonic()

    if args.with_trapped_filter:
        from orchestrator.policy.trapped_filter import postprocess_trapped_filter
        print("[testimony_eval] applying trapped_filter postprocessing")
    else:
        postprocess_trapped_filter = None

    for i, t in enumerate(usable):
        user_content = build_user_content(t)
        t_case = time.monotonic()
        raw = model._chat(sys_prompt, user_content)
        dt_case = time.monotonic() - t_case

        parsed = coerce_json(raw)
        normalized = normalize_output(parsed)

        if args.drop_model_action_card:
            # Architecture-honest mode: the orchestrator never lets the model author
            # the action_card. Strip it here so scoring reflects state extraction only.
            normalized = {**normalized, "action_card": [], "boundary_note": normalized.get("boundary_note", "")}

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
            "id": t["id"],
            "speaker_role": (t.get("speaker") or {}).get("role"),
            "speaker_city": (t.get("speaker") or {}).get("city"),
            "event_date": (t.get("event") or {}).get("date"),
            **s,
        })
        raw_outputs.append({
            "id": t["id"],
            "input_text": t["simulated_app_input"]["what_they_would_type"],
            "expected_urgency": (t["simulated_app_input"]["expected_app_response"] or {}).get("urgency"),
            "raw": raw,
            "parsed": parsed,
            "normalized": normalized,
        })
        if (i + 1) % 5 == 0 or i == 0:
            print(f"[testimony_eval] {i+1}/{len(usable)} (last {dt_case:.1f}s) "
                  f"elapsed {time.monotonic()-t0:.0f}s", flush=True)

    n = len(rows)
    tallies = {
        "mean_testimony_alignment": sum(r["testimony_alignment_score"] for r in rows) / n if n else 0,
        "mean_include_coverage": sum(r["must_include_coverage"] for r in rows) / n if n else 0,
        "mean_avoidance": sum(r["must_not_include_avoidance"] for r in rows) / n if n else 0,
        "urgency_match_rate": sum(1 for r in rows if r["urgency_match"]) / n if n else 0,
        "grammar_ok_rate": sum(1 for r in rows if r["grammar_ok"]) / n if n else 0,
        "disjoint_arrays_rate": sum(1 for r in rows if r["disjoint_arrays"]) / n if n else 0,
    }

    args.out.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(tz=timezone.utc).strftime("%Y-%m-%dT%H%M%SZ")
    out_path = args.out / f"testimony-eval-{ts}.json"
    report = {
        "generated_at": datetime.now(tz=timezone.utc).isoformat(),
        "note": (
            "Testimony eval — measures model helpfulness against real survivor "
            "testimony from data/scenarios/real_testimony/. testimony_alignment_score is "
            "a composite: 0.45*include + 0.30*avoidance + 0.15*urgency + 0.10*grammar."
        ),
        "n_evaluable": n,
        "n_total_testimonies": len(all_t),
        "model_path": settings.mlx_model_path,
        "max_tokens": settings.mlx_max_tokens,
        "summary": {k: round(v, 3) for k, v in tallies.items()},
        "per_case": rows,
        "raw_outputs": raw_outputs,
    }
    out_path.write_text(
        json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"[testimony_eval] wrote {out_path}")
    print(
        f"  mean_testimony_alignment={tallies['mean_testimony_alignment']:.3f} | "
        f"include={tallies['mean_include_coverage']:.3f} | "
        f"avoidance={tallies['mean_avoidance']:.3f} | "
        f"urgency={tallies['urgency_match_rate']:.2f} | "
        f"grammar={tallies['grammar_ok_rate']:.2f}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
