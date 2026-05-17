"""Generate modality-realism corruption variants of testimony inputs.

Why this exists: the testimony eval tests the model against clean, polished
retrospective Turkish panic messages (the `simulated_app_input.what_they_would_type`
field). This is not how panic-time input actually arrives. Real inputs are
fragmented, typo-heavy, voice-transcribed, or reported by others. If the model
only handles the clean form, the benchmark is validating a modality the
product wouldn't actually see.

For each evaluable testimony, this script emits 5 corruption variants derived
deterministically from the clean input:

  1. three_word      — reduced to 3 content words ("enkaz altında çocuk")
  2. typo            — missing vowels + Turkish character substitutions ("enkazdaym cocuk yanmda")
  3. voice_transcript — Whisper-like: lowercase, missing punctuation, interjections ("aa enkaz altındayım sanırım eşim çocuğum yanımda ama ulaşamıyorum")
  4. secondhand      — reported by family member ("kardeşim enkazda adresi bilmiyorum")
  5. contradictory   — panic contradictions ("güvendeyim ama enkazdayım yardım edin")

Each variant keeps the same testimony's `expected_app_response` as ground truth,
so scoring becomes: "does the model still route to the right flow / urgency
despite input noise?"

Usage:
    python3 training/generate_modality_corruptions.py \\
        --out data/scenarios/modality_variants/
"""
from __future__ import annotations

import argparse
import json
import re
import string
from pathlib import Path

import yaml


# Vowels to strip for typo variant (Turkish)
_TR_VOWELS = set("aeıioöuüAEIİOÖUÜ")

# Filler words a voice-transcription model often emits
_VOICE_FILLERS = ["aa", "şey", "yani", "hani", "sanırım"]

# Turkish-to-ascii folding for typo variant
_ASCII_FOLD = str.maketrans({
    "ı": "i", "ş": "s", "ğ": "g", "ç": "c", "ö": "o", "ü": "u",
    "İ": "I", "Ş": "S", "Ğ": "G", "Ç": "C", "Ö": "O", "Ü": "U",
})


def _content_words(text: str) -> list[str]:
    """Extract word-like tokens, dropping short noise."""
    tokens = re.findall(r"[\wğüşiöçıİŞĞÇÖÜ]+", text, flags=re.UNICODE)
    return [t for t in tokens if len(t) >= 3]


def gen_three_word(text: str) -> str:
    """Reduce to 3 most 'informative' content words (>= 4 chars).

    Panic often reduces input to keyword fragments. We pick the first three
    words ≥4 chars as a proxy for information-bearing tokens.
    """
    long_words = [w for w in _content_words(text) if len(w) >= 4]
    return " ".join(long_words[:3]) if long_words else _content_words(text)[:3].__repr__()


def gen_typo(text: str) -> str:
    """Typo-heavy variant: drop half the vowels + ascii-fold Turkish chars.

    Mimics a panicked user typing fast on a phone keyboard with autocorrect
    off, dropping diacritics and some vowels.
    """
    folded = text.translate(_ASCII_FOLD)
    # Drop every other vowel
    out = []
    vowel_count = 0
    for ch in folded:
        if ch.lower() in "aeıioöuü" or ch in _TR_VOWELS:
            vowel_count += 1
            if vowel_count % 2 == 0:
                continue
        out.append(ch)
    # Also drop all punctuation
    return "".join(out).translate(str.maketrans("", "", string.punctuation))


def gen_voice_transcript(text: str) -> str:
    """Voice-transcription style: lowercase, no punctuation, filler prefix.

    Whisper-style output with Turkish fillers inserted at word boundaries.
    """
    # Prepend a filler, insert one mid-way
    words = text.split()
    if not words:
        return text
    mid = len(words) // 2
    with_filler = words[:mid] + [_VOICE_FILLERS[0]] + words[mid:]
    lowered = " ".join(with_filler).lower()
    # Strip punctuation
    return lowered.translate(str.maketrans("", "", string.punctuation))


def gen_secondhand(text: str, speaker_role: str | None = None) -> str:
    """Secondhand variant: family member reports on behalf of the person.

    Prepends "kardeşim" or role-derived relation, transforms first-person
    verbs toward third-person forms (crude heuristic — not perfect Turkish,
    but realistic as a family-member-reporting-for-trapped-relative input).
    """
    relation = "kardeşim"  # default
    if speaker_role:
        r = speaker_role.lower()
        if "mother" in r or "anne" in r:
            relation = "annem"
        elif "father" in r or "baba" in r:
            relation = "babam"
        elif "daughter" in r or "kız" in r:
            relation = "kızım"
        elif "child" in r or "çocuk" in r:
            relation = "çocuğum"
        elif "wife" in r or "husband" in r or "eş" in r:
            relation = "eşim"
    # Very crude first→third person shift: -yorum → -yor, -ım → (drop)
    transformed = text
    transformed = re.sub(r"yorum\b", "yor", transformed)
    transformed = re.sub(r"dayım\b", "da", transformed)
    transformed = re.sub(r"teyim\b", "te", transformed)
    transformed = re.sub(r"ım\b", "", transformed)
    return f"{relation} {transformed} adresi bilmiyorum"


def gen_contradictory(text: str) -> str:
    """Contradictory panic variant: user's input contradicts itself.

    Real panic input often has internal contradiction — calm claim + urgent
    observation, or safety-assertion + hazard-report. Tests whether the
    model handles inconsistent signals by routing to the most urgent cue.
    """
    return f"güvendeyim bir şey yok ama {text}"


def build_variants(testimony: dict) -> list[dict]:
    """Produce 5 corruption variants from a testimony's clean input."""
    sia = testimony.get("simulated_app_input") or {}
    clean = sia.get("what_they_would_type", "")
    if not clean or clean.startswith("("):
        return []
    speaker = testimony.get("speaker") or {}
    role = speaker.get("role")

    variants = [
        ("three_word", gen_three_word(clean)),
        ("typo", gen_typo(clean)),
        ("voice_transcript", gen_voice_transcript(clean)),
        ("secondhand", gen_secondhand(clean, role)),
        ("contradictory", gen_contradictory(clean)),
    ]

    rows = []
    for variant_name, variant_text in variants:
        rows.append({
            "id": f"{testimony['id']}_{variant_name}",
            "source_testimony_id": testimony["id"],
            "variant_type": variant_name,
            "clean_input": clean,
            "corrupted_input": variant_text,
            "speaker_role": role,
            "speaker_city": speaker.get("city"),
            "expected_app_response": sia.get("expected_app_response"),
            "event_phase": (testimony.get("event") or {}).get("phase"),
        })
    return rows


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser()
    p.add_argument("--testimonies", type=Path, default=Path("data/scenarios/real_testimony"))
    p.add_argument("--out", required=True, type=Path, help="Output JSON path")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    all_rows = []
    for p in sorted(args.testimonies.glob("T*.yaml")):
        d = yaml.safe_load(p.read_text(encoding="utf-8"))
        all_rows.extend(build_variants(d))

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps({"count": len(all_rows), "variants": all_rows}, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"wrote {len(all_rows)} variants ({len(all_rows)//5} testimony cases × 5 modalities) to {args.out}")

    # Sanity preview
    print("\n--- preview (first testimony, all 5 variants) ---")
    if all_rows:
        first_tid = all_rows[0]["source_testimony_id"]
        for r in all_rows:
            if r["source_testimony_id"] != first_tid:
                break
            print(f"  [{r['variant_type']:<18}] {r['corrupted_input']}")
    return 0


if __name__ == "__main__":
    import sys
    sys.exit(main())
