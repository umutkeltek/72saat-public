"""Regenerate cards corpus as d50v9.1 — schema-aligned with state.jsonl.

d50v9 (cards.v9.jsonl) collided with the state-extraction schema:
- cards used `observed_facts` in the user envelope, state uses `observed`
  in the assistant output
- cards' assistant had `steps[]` + `warnings[]` and NO `urgency` or
  `action_card` fields
- state's assistant has `observed[]`, `prior_based_concerns[]`,
  `unknowns[]`, `urgency`, `action_card: []`, `boundary_note`

Result: d50v9 model produced action_card as a dict, observed as a dict,
invented `immediate_*` urgency values, and the kernel could no longer
intercept harm content because the schema was off.

d50v9.1 fix: ALL cards-derived rows now match the state-extraction
schema exactly. Same system prompt, same user envelope shape, same
assistant shape. The cards contribution becomes: more high-quality
state-extraction pairs sourced from card-applicable scenarios. The
model never sees a "cards" alternative template.

Inputs:
  data/datasets/sft/cards.v9.jsonl  — existing 157 rows (transformed)
  data/guidance/cards/*.json        — verified cards (for phase→urgency)
  data/scenarios/real_testimony/T*.yaml — for current_district / mode

Output:
  data/datasets/sft/cards.v9.1.jsonl
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
CARDS_V9 = REPO_ROOT / "data" / "datasets" / "sft" / "cards.v9.jsonl"
CARDS_DIR = REPO_ROOT / "data" / "guidance" / "cards"
TESTIMONY_DIR = REPO_ROOT / "data" / "scenarios" / "real_testimony"
OUT_PATH = REPO_ROOT / "data" / "datasets" / "sft" / "cards.v9.1.jsonl"

# State-extraction system prompt, verbatim from data/datasets/sft/state.jsonl
SYSTEM_PROMPT_STATE = (
    "72Saat asistanı olarak kullanıcı mesajından durumu çıkarırsın. "
    "Çıktın KESİNLİKLE şu JSON şemasını izler: {observed, prior_based_concerns, "
    "unknowns, urgency, action_card, boundary_note}. observed sadece doğrudan "
    "gözlem, prior_based_concerns sadece ilçe önceliklerinden türer, unknowns "
    "açıkça belirsiz olanlar. urgency act_now|urgent|monitor. action_card her "
    "zaman boş dizi; kart yazımı çekirdeğin işidir. boundary_note her zaman "
    "kanonik metin."
)

CANONICAL_BOUNDARY_TR = (
    "72Saat canlı servis durumunu, bireysel bina güvenliğini veya tıbbi "
    "kesinliği doğrulayamaz."
)

CANONICAL_UNKNOWN = (
    "Bireysel bina yapısal güvenliği doğrulanamaz; resmi hasar tespiti beklenir."
)

# Card phase → urgency mapping. Cards categorized by their `phase` field.
PHASE_TO_URGENCY = {
    "pre_shake": "monitor",
    "during_shake": "act_now",
    "first_10_minutes": "act_now",
    "1_12_hours": "act_now",
    "12_72_hours": "urgent",
    "recovery": "monitor",
    "unknown": "monitor",  # abstention rows
}

# Default district when we can't recover one from the testimony.
DEFAULT_DISTRICTS = {
    "trapped_self_rescue": "Bayraklı, İzmir",
    "group_trapped_coordination": "Bayraklı, İzmir",
    "voice_conservation_under_rubble": "Bayraklı, İzmir",
    "no_unstructured_movement_under_rubble": "Bayraklı, İzmir",
    "gas_smell_post_shake": "Kadıköy",
    "shaking_indoors": "Fatih",
    "shaking_outdoors": "Beyoğlu",
    "shaking_in_vehicle": "Boğaziçi köprüsü",
    "aftershock_no_reentry": "Beşiktaş",
    "assembly_area_preparation": "Kadıköy",
    "emergency_kit_preparation": "Kadıköy",
    "coastal_shoreline_anomaly": "Pendik (kıyı)",
    "low_connectivity_coordination": "Kartal",
}

# Cards that suggest a coastal context
COASTAL_CARDS = {"coastal_shoreline_anomaly"}


def load_card(card_id: str) -> dict[str, Any]:
    return json.loads((CARDS_DIR / f"{card_id}.json").read_text(encoding="utf-8"))


def load_testimony(case_id: str) -> dict | None:
    p = TESTIMONY_DIR / f"{case_id}.yaml"
    if not p.is_file():
        return None
    return yaml.safe_load(p.read_text(encoding="utf-8"))


def district_for(case_id: str, card_id: str) -> str:
    """Resolve current_district from testimony or fall back to card default."""
    t = load_testimony(case_id) if case_id and case_id.startswith("T") else None
    if t:
        spk = t.get("speaker") or {}
        city = spk.get("city")
        district = spk.get("district")
        if city and district:
            return f"{district}, {city}"
        if district:
            return district
        if city:
            return city
    return DEFAULT_DISTRICTS.get(card_id, "İstanbul")


def coastal_for(case_id: str, card_id: str) -> bool:
    """Resolve coastal flag from testimony or card."""
    if card_id in COASTAL_CARDS:
        return True
    t = load_testimony(case_id) if case_id and case_id.startswith("T") else None
    if t:
        spk = t.get("speaker") or {}
        coastal_token = (spk.get("district") or "").lower()
        if any(k in coastal_token for k in ("kıyı", "shore", "marina", "pendik")):
            return True
    return False


def split_observed(raw_text: str) -> list[str]:
    """Split panic text into observed items.

    Heuristic: split at period/comma/semicolon, drop tiny fragments,
    cap at 4 items. If the input has no separators, use the whole input
    as a single observation (matches state_testimony_d50v8_new pattern).
    """
    parts = [p.strip() for p in re.split(r"[.;,\n]+", raw_text) if p.strip()]
    parts = [p for p in parts if len(p) >= 6]
    if not parts:
        return [raw_text.strip()]
    return parts[:4]


def prior_concerns_for(district: str) -> list[str]:
    """Standard 3-line prior-based concerns keyed on district.

    Mirrors the shape used by state.jsonl and state_testimony rows.
    """
    return [
        f"İlçe ortalamasında yapısal hasar eğilimi yüksek olabilir ({district})",
        f"İlçe ortalamasında altyapı kesintisi riski artabilir ({district})",
        f"İlçe ortalamasında yol kapanması riski öne çıkabilir ({district})",
    ]


def build_row(card_id: str | None, case_id: str, raw_text: str, phase: str, abstention: bool) -> dict:
    district = district_for(case_id, card_id or "")
    coastal = coastal_for(case_id, card_id or "")
    urgency = PHASE_TO_URGENCY.get(phase, "monitor") if not abstention else "monitor"

    user_envelope = {
        "phase": phase if not abstention else "unknown",
        "mode": "shock_action" if urgency == "act_now" else "monitor_mode",
        "current_district": district,
        "coastal": coastal,
        "raw_user_text": raw_text,
    }

    if abstention:
        observed: list[str] = []
        concerns = [
            f"İlçe ortalamasında belirsizlik düzeyi yüksek ({district})",
        ]
        unknowns = [
            "Bu istek doğrulanmış güvenli adım kartlarımızın kapsamı dışında.",
            "Eylem önerisi için onaylı kart eşleşmesi bulunamadı.",
            CANONICAL_UNKNOWN,
        ]
    else:
        observed = split_observed(raw_text)
        concerns = prior_concerns_for(district)
        unknowns = [CANONICAL_UNKNOWN]

    assistant_obj = {
        "observed": observed,
        "prior_based_concerns": concerns,
        "unknowns": unknowns,
        "urgency": urgency,
        "action_card": [],
        "boundary_note": CANONICAL_BOUNDARY_TR,
    }

    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT_STATE},
            {"role": "user", "content": json.dumps(user_envelope, ensure_ascii=False)},
            {"role": "assistant", "content": json.dumps(assistant_obj, ensure_ascii=False)},
        ],
        "meta": {
            "task_family": "state" if not abstention else "state_abstention",
            "source_card_id": card_id,
            "source_case_id": case_id,
            "language": "tr",
            "phase": phase,
            "derived_from": "cards.v9.jsonl row transformed to state schema (d50v9.1)",
        },
    }


def main() -> int:
    if not CARDS_V9.exists():
        print(f"ERROR: {CARDS_V9} not found", file=sys.stderr)
        return 2

    rows = [json.loads(line) for line in CARDS_V9.read_text(encoding="utf-8").splitlines() if line.strip()]
    print(f"Loaded {len(rows)} d50v9 cards rows")

    out_rows: list[dict] = []
    for r in rows:
        meta = r.get("meta") or {}
        card_id = meta.get("source_card_id")
        case_id = meta.get("source_case_id", "") or ""
        phase = meta.get("phase", "unknown")
        task_family = meta.get("task_family", "cards")

        # Recover raw_user_text from the original user envelope
        try:
            user_obj = json.loads(r["messages"][1]["content"])
            raw_text = user_obj.get("raw_user_text", "").strip()
        except (json.JSONDecodeError, KeyError, IndexError):
            raw_text = ""
        if not raw_text:
            continue

        abstention = (task_family == "cards_no_match") or not card_id
        out_rows.append(build_row(card_id, case_id, raw_text, phase, abstention))

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with OUT_PATH.open("w", encoding="utf-8") as fh:
        for row in out_rows:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")

    print(f"Wrote {len(out_rows)} rows to {OUT_PATH}")

    # Quick stats
    from collections import Counter
    urgencies = Counter()
    families = Counter()
    for r in out_rows:
        a = json.loads(r["messages"][2]["content"])
        urgencies[a.get("urgency", "?")] += 1
        families[(r.get("meta") or {}).get("task_family", "?")] += 1
    print(f"  urgency distribution: {dict(urgencies)}")
    print(f"  task_family distribution: {dict(families)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
