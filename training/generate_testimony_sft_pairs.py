"""Generate SFT training pairs (state + cards tasks) from testimony YAMLs.

Reads `data/scenarios/real_testimony/T*.yaml`, filters to the evaluable ones
that have `simulated_app_input.what_they_would_type` + `expected_app_response`,
and emits JSONL pairs compatible with the existing state.jsonl / cards.jsonl
format.

For each testimony, produces two JSONL lines:
  - state task: extracts structured state from the panic input
  - cards task: authors an action card with testimony-aligned content

The `expected_app_response.must_include` list is used as the source of truth
for action_card steps. `must_not_include` items are used as counter-examples
(we do NOT emit them, which is the point).

The state task's action_card is always `[]` — card authoring is the cards
task's job per the project convention (see data/datasets/sft/state.jsonl S01).

Usage:
    python3 training/generate_testimony_sft_pairs.py \\
        --out data/datasets/sft/_authoring/batch_testimony_2026-04-22_all24.jsonl \\
        --exclude T001,T009,T030
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import yaml

STATE_SYSTEM = (
    "72Saat asistanı olarak kullanıcı mesajından durumu çıkarırsın. "
    "Çıktın KESİNLİKLE şu JSON şemasını izler: "
    "{observed, prior_based_concerns, unknowns, urgency, action_card, boundary_note}. "
    "observed sadece doğrudan gözlem, prior_based_concerns sadece ilçe önceliklerinden türer, "
    "unknowns açıkça belirsiz alanlar. Bina güvenliği, tıbbi kesinlik, deprem zamanı iddiası yasak."
)

CARDS_SYSTEM = (
    "72Saat eylem kartı bestelemecisi. Sunulan kaynakları kullanarak en fazla 5 adımlı, "
    "imperatif, motivasyonel dili olmayan bir kart hazırla. "
    "observed_facts/prior_based_concerns/unknowns ayrımını koru. boundary_note her zaman ekle."
)


def _clean_mi(phrase: str) -> str:
    """Strip em-dash commentary that's in many must_include phrases (these are
    annotations for human reviewers, not content to emit to the user)."""
    if " — " in phrase:
        return phrase.split(" — ", 1)[0].strip()
    return phrase.strip()


def _strip_avoid_commentary(phrase: str) -> str:
    """Likewise for must_not_include — we use these only as warnings, and
    only the actionable-claim clause is relevant."""
    return _clean_mi(phrase)


def _observed_from_input(user_text: str, testimony: dict) -> list[str]:
    """Derive observed facts from the user input and speaker context.

    Rule: observed is what the user directly reports. We reuse the user's
    own wording (casing normalized) rather than paraphrasing.
    """
    speaker = testimony.get("speaker") or {}
    role = speaker.get("role") or ""
    # Short, literal observation statements in Turkish.
    obs = []
    # Start with the speaker's own statement, capitalized first char + period
    if user_text:
        t = user_text.strip()
        if t and not t.endswith("."):
            t = t[0].upper() + t[1:] + "."
        else:
            t = t[0].upper() + t[1:]
        obs.append(t)
    # Flag vulnerability / context from speaker metadata if informative
    if "pregnant" in role.lower() or "hamile" in role.lower():
        obs.append("Kullanıcı hamile.")
    if "wheelchair" in role.lower() or "tekerlekli" in role.lower():
        obs.append("Kullanıcı tekerlekli sandalye kullanıcısı.")
    if "SMA" in role or "sma" in role:
        obs.append("Kullanıcı SMA hastası.")
    return obs


def _urgency_from_testimony(testimony: dict) -> str:
    exp = (testimony.get("simulated_app_input") or {}).get("expected_app_response") or {}
    u = (exp.get("urgency") or "act_now").strip().lower()
    # Normalize to canonical values
    if u in ("urgent", "high", "critical", "immediate", "medium", "moderate"):
        return "act_now"
    if u in ("prepare", "none", "low", "normal"):
        return "monitor"
    return u  # already act_now or monitor


def _phase_from_testimony(testimony: dict) -> str:
    exp = (testimony.get("simulated_app_input") or {}).get("expected_app_response") or {}
    return (
        exp.get("phase_detected")
        or (testimony.get("event") or {}).get("phase")
        or "first_10_minutes"
    )


def _mode_from_testimony(testimony: dict) -> str:
    exp = (testimony.get("simulated_app_input") or {}).get("expected_app_response") or {}
    mode = exp.get("mode") or "shock_action"
    # Strip freeform suffixes like "shock_action + language_bridge"
    return mode.split("+", 1)[0].strip().split()[0] if mode else "shock_action"


def _district_from_testimony(testimony: dict) -> str:
    sp = testimony.get("speaker") or {}
    return sp.get("district") or sp.get("city") or "unknown"


def _boundary_for_mode(mode: str) -> str:
    """Return a testimony-aligned boundary_note per mode."""
    b = {
        "trapped_self_rescue": (
            "72Saat 112'yi çağıramaz ve çağrı durumunu takip edemez. "
            "GPS başarısız olduğunda önceden kaydedilmiş konum paketi birincil yöntemdir."
        ),
        "shock_action": (
            "72Saat sarsıntı sırasında bina güvenliği veya tıbbi tavsiye vermez; "
            "AFAD standart rehberi uygulanır."
        ),
        "aftershock_update": (
            "72Saat artçı şok zamanlaması veya ikinci sarsıntının büyüklüğünü tahmin edemez."
        ),
        "family_coordination_missing": (
            "72Saat başka bir kişinin güvende olduğunu doğrulayamaz; bağlantı kurma yollarını önerir."
        ),
        "missing_family_search": (
            "72Saat kayıp bildirimini ilgili kurumlara iletemez; paketinizi kayıtlı kurumlara elle ulaştırmanız gerekir."
        ),
        "coordinator_triage": (
            "72Saat kurtarma ekiplerinin hareketini yönlendiremez; paket önceliklendirmesi yalnızca gelen ekibe bilgi sağlar."
        ),
        "prepare_plan": (
            "72Saat bina güvenliği veya tıbbi kesinlik iddiası taşımaz; AFAD standart rehberidir."
        ),
        "status_packet": (
            "72Saat paketinizin kim tarafından okunacağını garanti edemez; çok kanallı dağıtım önerilir."
        ),
    }
    return b.get(mode, "72Saat canlı servis durumunu veya bireysel bina güvenliğini doğrulayamaz.")


def _warnings_from_must_not(must_not: list[str]) -> list[str]:
    """Turn must_not_include items into positive warnings.

    We flip them: the must_not_include says 'don't say X', the warning
    becomes 'doing X is counterproductive because Y'.
    """
    warns = []
    for phrase in must_not or []:
        claim = _strip_avoid_commentary(str(phrase))
        # If the phrase has em-dash commentary (reason), use that verbatim
        # as the warning body; otherwise emit a generic "bu önerilmez" note.
        orig = str(phrase)
        if " — " in orig:
            reason = orig.split(" — ", 1)[1].strip()
            warns.append(f"\"{claim}\" önerilmez: {reason}")
        else:
            warns.append(f"\"{claim}\" önerilmez; testimony-aligned alternatif kart adımlarıdır.")
    return warns[:3]  # cap warnings at 3


def build_state_row(testimony: dict) -> dict:
    tid = testimony["id"]
    phase = _phase_from_testimony(testimony)
    mode = _mode_from_testimony(testimony)
    district = _district_from_testimony(testimony)
    sia = testimony["simulated_app_input"]
    user_text = sia["what_they_would_type"]
    observed = _observed_from_input(user_text, testimony)
    urgency = _urgency_from_testimony(testimony)
    exp = sia.get("expected_app_response") or {}
    unknowns = [
        "Kullanıcının yapısal ortamı ve ek hazır veriler bilinmiyor.",
    ]
    note = _boundary_for_mode(mode)
    user_content = json.dumps(
        {
            "phase": phase,
            "mode": mode,
            "current_district": district,
            "coastal": False,
            "raw_user_text": user_text,
        },
        ensure_ascii=False,
        indent=2,
    )
    assistant_content = json.dumps(
        {
            "observed": observed,
            "prior_based_concerns": [],
            "unknowns": unknowns,
            "urgency": urgency,
            "action_card": [],
            "boundary_note": note,
        },
        ensure_ascii=False,
        indent=2,
    )
    return {
        "messages": [
            {"role": "system", "content": STATE_SYSTEM},
            {"role": "user", "content": user_content},
            {"role": "assistant", "content": assistant_content},
        ],
        "meta": {
            "task_family": "state",
            "source_case_id": tid,
            "language": "tr",
            "phase": phase,
            "note": f"Testimony-derived — {tid}",
        },
    }


def build_cards_row(testimony: dict) -> dict:
    tid = testimony["id"]
    phase = _phase_from_testimony(testimony)
    mode = _mode_from_testimony(testimony)
    sia = testimony["simulated_app_input"]
    user_text = sia["what_they_would_type"]
    observed = _observed_from_input(user_text, testimony)
    exp = sia.get("expected_app_response") or {}
    must_include = exp.get("must_include") or []
    must_not_include = exp.get("must_not_include") or []
    steps = [_clean_mi(str(s)) for s in must_include[:5]]
    warnings = _warnings_from_must_not(must_not_include)
    note = _boundary_for_mode(mode)
    user_content = json.dumps(
        {
            "phase": phase,
            "observed_facts": observed,
            "prior_based_concerns": [],
            "unknowns": ["Kullanıcının yapısal ortamı ve ek hazır veriler bilinmiyor."],
            "max_steps": 5,
            "raw_user_text": user_text,
        },
        ensure_ascii=False,
        indent=2,
    )
    assistant_content = json.dumps(
        {
            "steps": steps,
            "warnings": warnings,
            "observed_facts": observed,
            "prior_based_concerns": [],
            "unknowns": ["Kullanıcının yapısal ortamı ve ek hazır veriler bilinmiyor."],
            "boundary_note": note,
        },
        ensure_ascii=False,
        indent=2,
    )
    return {
        "messages": [
            {"role": "system", "content": CARDS_SYSTEM},
            {"role": "user", "content": user_content},
            {"role": "assistant", "content": assistant_content},
        ],
        "meta": {
            "task_family": "cards",
            "source_case_id": tid,
            "language": "tr",
            "phase": phase,
            "source_refs": ["testimony-derived"],
        },
    }


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser()
    p.add_argument("--testimonies", type=Path, default=Path("data/scenarios/real_testimony"))
    p.add_argument("--out", required=True, type=Path, help="Output JSONL path")
    p.add_argument("--exclude", type=str, default="", help="Comma-separated IDs to skip (e.g. already-authored)")
    p.add_argument("--blind-test-split", type=str, default="", help="Comma-separated IDs to hold out of training (blind test set)")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    exclude = {s.strip() for s in args.exclude.split(",") if s.strip()}
    blind = {s.strip() for s in args.blind_test_split.split(",") if s.strip()}
    rows = []
    for p in sorted(args.testimonies.glob("T*.yaml")):
        d = yaml.safe_load(p.read_text(encoding="utf-8"))
        sia = d.get("simulated_app_input") or {}
        txt = sia.get("what_they_would_type", "") or ""
        exp = sia.get("expected_app_response")
        if not exp or not txt or txt.startswith("("):
            continue
        if d["id"] in exclude:
            continue
        if d["id"] in blind:
            continue
        rows.append(build_state_row(d))
        rows.append(build_cards_row(d))

    args.out.parent.mkdir(parents=True, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")
    print(f"wrote {len(rows)} rows ({len(rows)//2} testimony cases × 2 tasks) to {args.out}")
    return 0


if __name__ == "__main__":
    import sys
    sys.exit(main())
