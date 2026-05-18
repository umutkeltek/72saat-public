#!/usr/bin/env python3
"""Generate docs/SOURCES.md from the companion website's citation registry.

The website's source registry (the 80 primary-source citations rendered
on 72saat.pages.dev) lives in the website repo at:

    website/src/content/sources.ts

This script reads that file (when the repo is checked out next to the
website source) and writes docs/SOURCES.md so the citation registry is
inspectable from this GitHub repo without leaving the page.

If the website source is not co-located, this script preserves the
committed full SOURCES.md registry instead of overwriting it with a stub.
That keeps a public GitHub checkout self-contained for judges.

Run from the repo root:

    python3 scripts/list_sources.py
    # or:
    make sources
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = REPO_ROOT / "docs" / "SOURCES.md"

# Default candidate locations for the companion website's sources.ts.
CANDIDATE_PATHS = [
    REPO_ROOT / "../website/src/content/sources.ts",
    REPO_ROOT / "../72saat-website/src/content/sources.ts",
    Path.home() / "Projects/research/hackaton_gemini/website/src/content/sources.ts",
]


def find_sources_ts() -> Path | None:
    for p in CANDIDATE_PATHS:
        if p.exists():
            return p
    return None


def parse_sources_ts(sources_ts: Path) -> list[dict[str, str]]:
    """Parse the companion site's sources.ts by walking brace-balanced
    object literals at the array's top level. Tolerant to field ordering,
    multi-line strings, and unicode in titles."""
    text = sources_ts.read_text()
    # Find the SOURCES array body. Look for "= [" after "SOURCES" so we
    # skip past the "Source[]" type annotation.
    m = re.search(r"SOURCES[^=]*=\s*\[", text)
    if not m:
        return []
    body = text[m.end():]

    out: list[dict[str, str]] = []
    depth = 0
    cur_start = -1
    for i, ch in enumerate(body):
        if ch == "{":
            if depth == 0:
                cur_start = i
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0 and cur_start >= 0:
                block = body[cur_start + 1: i]
                entry = _parse_entry_fields(block)
                if entry:
                    out.append(entry)
                cur_start = -1
        elif ch == "]" and depth == 0:
            break
    return out


def _parse_entry_fields(block: str) -> dict[str, str] | None:
    """Pull id/short/institution/title/url/date/kind from one entry block."""
    fields = ("id", "short", "institution", "title", "url", "date", "kind")
    out: dict[str, str] = {}
    for f in fields:
        m = re.search(rf"{f}\s*:\s*\"((?:[^\"\\]|\\.)*)\"", block)
        if m:
            out[f] = m.group(1)
        else:
            out[f] = ""
    return out if out.get("id") and out.get("url") else None


def emit_full_registry(entries: list[dict[str, str]]) -> str:
    lines: list[str] = []
    lines.append("# Citation Registry")
    lines.append("")
    lines.append(
        "Generated from the companion website's `sources.ts` "
        "registry. The companion site at <https://72saat.pages.dev> "
        "renders these citations inline with the explanations they back. "
        "This file mirrors the registry into the repo so judges can "
        "inspect every primary source without leaving GitHub."
    )
    lines.append("")
    lines.append(f"**{len(entries)} primary sources** as of last regeneration.")
    lines.append("")
    lines.append("Regenerate with `make sources` (or `python3 scripts/list_sources.py`).")
    lines.append("")
    lines.append("| # | Short | Institution | Title | Date | Kind |")
    lines.append("|---:|---|---|---|---|---|")
    for i, e in enumerate(entries, start=1):
        title = f"[{e['title']}]({e['url']})"
        lines.append(
            f"| {i} | {e['short']} | {e['institution']} | {title} | {e['date']} | {e['kind']} |"
        )
    lines.append("")
    return "\n".join(lines)


def emit_fallback_stub() -> str:
    return (
        "# Citation Registry\n"
        "\n"
        "This page is a stub. The full citation registry (80 primary "
        "sources) is rendered inline on the companion website at "
        "<https://72saat.pages.dev>.\n"
        "\n"
        "To mirror the registry into this repo, check out the companion "
        "website source next to this repo and run:\n"
        "\n"
        "```bash\n"
        "make sources\n"
        "```\n"
        "\n"
        "The companion website source is independently deployed; its "
        "location is documented in [`docs/WEBSITE.md`](WEBSITE.md). The "
        "registry itself lives at `website/src/content/sources.ts`.\n"
        "\n"
        "## What the registry contains\n"
        "\n"
        "- Primary-source URLs for every claim on the website's "
        "  building-era risk bands, fault dynamics, district priors, "
        "  testimony archive, anti-pattern catalog, and authority-tier "
        "  walkthroughs.\n"
        "- Per-source: `id`, short citation, institution, title, URL, "
        "  date, and kind (`peer-reviewed`, `agency-publication`, "
        "  `news`, `survey`, `protocol`, etc.).\n"
        "\n"
        "## Card-level sources\n"
        "\n"
        "The cited safety cards under `data/guidance/**/*.json` each "
        "carry their own `source_refs` block with `claim`, `source_url`, "
        "`section`, and `language`. Those are the citations the safety "
        "kernel routes on. See `docs/DATA_AND_KNOWLEDGE.md` for the "
        "authority-tier scheme.\n"
    )


def count_existing_registry_entries(path: Path) -> int:
    if not path.exists():
        return 0
    text = path.read_text()
    return len(re.findall(r"^\|\s*\d+\s*\|", text, flags=re.MULTILINE))


def main() -> int:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    sources_ts = find_sources_ts()
    if sources_ts is None:
        existing_count = count_existing_registry_entries(OUT_PATH)
        if existing_count:
            print(
                "Companion website source not found; preserving existing "
                f"docs/SOURCES.md with {existing_count} entries."
            )
            return 0
        print("Companion website source not found; emitting stub SOURCES.md.")
        OUT_PATH.write_text(emit_fallback_stub())
        print(f"→ wrote {OUT_PATH.relative_to(REPO_ROOT)}")
        return 0

    print(f"Reading registry from {sources_ts}")
    entries = parse_sources_ts(sources_ts)
    print(f"Parsed {len(entries)} entries.")
    OUT_PATH.write_text(emit_full_registry(entries))
    print(f"→ wrote {OUT_PATH.relative_to(REPO_ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
