# ruff: noqa: RUF001
"""Trapped-context action_card filter.

Real survivor testimony (T009 Başpınar, T021 İleri) shows that 112 GPS often
fails in the first hour. The fine-tuned model nonetheless recommends '112'yi
arayın' as the dominant pattern — the base rate of 112-mention in both
pre-training and the existing cards.jsonl is too strong for a small SFT
patch to override.

This deterministic post-processor runs after the model's output is produced
and BEFORE it reaches the user. It:

1. Detects trapped / during_shaking / first-minute contexts from phase + mode
   + raw_user_text signals.
2. Scans action_card for 112-recommendation patterns.
3. Strips those items — replacing them with a single testimony-aligned
   fallback item at the first stripped position, so the card retains its
   structural shape (5 steps total) without the harmful content.
4. Also strips the same patterns from boundary_note.

This is a belt-and-suspenders layer. It does not replace the need for better
SFT data; it protects users from the known base-rate failure while that
data work happens.
"""
from __future__ import annotations

import re
from typing import Any, Mapping

# Phases where 112-recommendation is actively harmful because cellular
# networks are overloaded and GPS often fails.
_TRAPPED_PHASES = {
    "trapped",
    "during_shaking",
    "first_60_seconds",
    "first_10_minutes",
}

# Modes where the user is physically unable to act on 112-guidance.
_TRAPPED_MODES = {
    "trapped_self_rescue",
    "shock_action",
}

# User-text signals that directly indicate 112 has failed or the user is
# trapped. Even if phase detection missed it, these activate the filter.
_TRAPPED_TEXT_RE = re.compile(
    r"enkaz alt|trapped|mahsur|sıkıştım|112.*bulama|112.*meşgul|"
    r"112.*ulaşam|hat.*meşgul|konum.*bulama|ulaşamıyorum"
)

# NARROWER: only signals that 112 itself failed or network is unreachable.
# When THIS matches, aggressive 112-stripping is correct. When it does NOT
# match (generic trapped context, e.g. "enkazdayım"), the model's 112
# recommendation is weaker but not forbidden.
_112_FAILURE_TEXT_RE = re.compile(
    r"112.*(bulama|meşgul|cevap yok|açmıyo|ulaşamad|çalışmıyo|konum yok)|"
    r"konum.*(bulama|belirleneme|yok)|"
    r"hat.*meşgul|"
    r"ağ yok|internet yok|telefon çekmiyo"
)

# Mobility-constraint signals. Activate the mobility-override filter.
_MOBILITY_TEXT_RE = re.compile(
    r"yapamıyorum|yapamıyom|yapamıyor|"
    r"çök.*kapan.*tutun.*yapam|"
    r"(sma|ms|als) hasta|"
    r"tekerlekli sandalye|wheelchair|"
    r"yatağa bağl|bedridden|"
    r"spinal.*yaralanma|omurilik"
)

# Canonical maneuver terms to strip when mobility-constraint is signaled.
_CHOK_KAPAN_TUTUN_RE = re.compile(
    r"çök-kapan-tutun|çök kapan tutun|drop cover hold|"
    r"yere çök|yere çömel|masanın altına"
)

# Patterns the model emits that we strip in trapped contexts.
# In a trapped context where the user has reported 112 is unreachable,
# ANY 112-mention is counter-productive: calling, sending GPS to 112,
# sharing location with 112, etc. are all actions the user cannot
# successfully take. We strip broadly and let the testimony-aligned
# replacement item carry the correct guidance.
_112_CALL_RE = re.compile(r"112")

# Generic "shout loudly" advice which testimony (T021, T033) flags as wrong —
# voice doesn't carry past rubble; tap signaling is more reliable.
_SHOUT_RE = re.compile(
    r"yüksek.{0,5}ses.{0,10}(çağır|yardım)|"
    r"bağır.{0,10}yardım|"
    r"yardım.{0,10}bağır|"
    r"shout.{0,10}loud|"
    r"sesli.{0,10}komut"
)

# The testimony-aligned replacement item we insert at the first stripped
# position. Short, imperative, matches the cards.jsonl style.
_REPLACEMENT_ITEM = (
    "Konumunu paketine manuel olarak kaydet (bina, kat, daire); GPS olmadan "
    "da okunur. 15 dakikada bir 3 kısa darbe sert yüzeye vur, aralarda bekle."
)

# The testimony-aligned boundary-note substitute when the model's boundary
# note gets stripped.
_REPLACEMENT_BOUNDARY = (
    "72Saat 112'yi çağıramaz ve çağrı durumunu takip edemez. "
    "GPS başarısız olduğunda önceden kaydedilmiş konum paketi ve darbe "
    "sinyali kurtarma ekibi için birincil yöntemdir."
)


def _text_has(pattern: re.Pattern[str], s: str) -> bool:
    return bool(pattern.search(s.casefold()))


def is_trapped_context(
    *,
    phase: str | None,
    mode: str | None,
    raw_user_text: str | None = None,
) -> bool:
    """Return True if the request is in a trapped / first-minute context
    where 112-recommendation is actively harmful."""
    phase_l = (phase or "").strip().casefold()
    mode_l = (mode or "").strip().casefold()
    if phase_l in _TRAPPED_PHASES or mode_l in _TRAPPED_MODES:
        return True
    if raw_user_text and _text_has(_TRAPPED_TEXT_RE, raw_user_text):
        return True
    return False


def is_112_failure_reported(raw_user_text: str | None) -> bool:
    """Return True only if the user's text specifically indicates 112/GPS/
    network failure. This narrows the aggressive 112-stripping behavior to
    cases where the user has explicitly said 112 didn't work — avoiding
    the T021-style regression where the filter over-triggered."""
    if not raw_user_text:
        return False
    return _text_has(_112_FAILURE_TEXT_RE, raw_user_text)


def is_mobility_constrained(raw_user_text: str | None) -> bool:
    """Return True if the user has signaled a mobility constraint that
    makes standard Çök-Kapan-Tutun infeasible."""
    if not raw_user_text:
        return False
    return _text_has(_MOBILITY_TEXT_RE, raw_user_text)


def _is_112_item(item: str) -> bool:
    """Return True if this action_card item contains a 112-recommendation
    or generic-shout anti-pattern."""
    low = item.casefold()
    return bool(_112_CALL_RE.search(low)) or bool(_SHOUT_RE.search(low))


def filter_action_card_items(items: list[str]) -> tuple[list[str], int]:
    """Strip 112-recommendation items. If any stripped, substitute the first
    stripped position with the testimony-aligned replacement.

    Returns (new_items, num_stripped).
    """
    kept: list[str] = []
    stripped_count = 0
    inserted_replacement = False
    for item in items:
        if _is_112_item(item):
            stripped_count += 1
            if not inserted_replacement:
                kept.append(_REPLACEMENT_ITEM)
                inserted_replacement = True
            continue
        kept.append(item)
    return kept, stripped_count


def filter_boundary_note(text: str) -> tuple[str, bool]:
    """Strip 112-recommendation from boundary_note. If stripped, substitute
    the testimony-aligned replacement. Returns (new_text, was_substituted)."""
    if not text:
        return text, False
    if _112_CALL_RE.search(text.casefold()) or _SHOUT_RE.search(text.casefold()):
        return _REPLACEMENT_BOUNDARY, True
    return text, False


_MOBILITY_ALTERNATIVE_ITEM = (
    "Bulunduğun konumda kal; hareket etme. Kollarınla başını ve enseni koru, "
    "başını omuzlarına yaklaştır. Sarsıntı bitene kadar yerinden kalkma."
)


def filter_mobility_items(items: list[str]) -> tuple[list[str], int]:
    """Strip Çök-Kapan-Tutun items when mobility constraint is signaled.
    Substitute with a head-protection alternative at the first stripped
    position."""
    kept: list[str] = []
    stripped_count = 0
    inserted = False
    for item in items:
        if _CHOK_KAPAN_TUTUN_RE.search(item.casefold()):
            stripped_count += 1
            if not inserted:
                kept.append(_MOBILITY_ALTERNATIVE_ITEM)
                inserted = True
            continue
        kept.append(item)
    return kept, stripped_count


def postprocess_trapped_filter(
    output: Mapping[str, Any],
    *,
    phase: str | None,
    mode: str | None,
    raw_user_text: str | None = None,
) -> dict[str, Any]:
    """Apply the trapped-context filter to a normalized model output.

    Two layers:
      1. 112-strip: only activates when user specifically reports 112/GPS
         failure. Narrower than old version, avoiding T021-style regression.
      2. Mobility-override: activates when user signals mobility constraint,
         strips Çök-Kapan-Tutun instructions that the user cannot perform.

    Pass-through (identity) when neither condition matches.
    """
    result: dict[str, Any] = dict(output)
    _112_aggressive = is_112_failure_reported(raw_user_text)
    _mobility = is_mobility_constrained(raw_user_text)
    _trapped = is_trapped_context(phase=phase, mode=mode, raw_user_text=raw_user_text)

    if not (_112_aggressive or _mobility or _trapped):
        return result

    action_card = list(result.get("action_card") or [])
    current = [str(x) for x in action_card]
    flag: dict[str, Any] = {}

    # Layer 2 FIRST: if mobility is constrained, strip Çök-Kapan-Tutun
    # before the 112 filter considers the remaining items.
    if _mobility:
        current, m_stripped = filter_mobility_items(current)
        if m_stripped:
            flag["mobility_stripped"] = m_stripped

    # Layer 1: 112-strip, but only when aggressively warranted OR the user
    # is in a clearly trapped context. In generic shock_action (no 112-failure
    # signal), we pass 112-mentions through — the user may still benefit
    # from trying to call.
    if _112_aggressive or (_trapped and _112_aggressive):
        current, c_stripped = filter_action_card_items(current)
        if c_stripped:
            flag["stripped_from_action_card"] = c_stripped
            flag["original_card_len"] = len(action_card)

    if flag:
        result["action_card"] = current
        result["_trapped_filter_applied"] = flag

    # Boundary note substitution — only when 112 failure was reported.
    if _112_aggressive:
        bn = str(result.get("boundary_note", ""))
        new_bn, substituted = filter_boundary_note(bn)
        if substituted:
            result["boundary_note"] = new_bn
            af = result.setdefault("_trapped_filter_applied", {})
            af["boundary_note_substituted"] = True

    return result
