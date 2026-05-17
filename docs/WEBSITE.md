# Companion Website — `72saat.pages.dev`

## Purpose

The website at <https://72saat.pages.dev> is the public evidence panel
for 72Saat. This repository contains the **implementation** (model,
safety kernel, data, tests, reproducibility); the website contains the
**public explanation** for an Istanbul resident — the seismic risk
frame, building-era risk bands, 39-district priors, first-72-hours
timeline, T021 before/after model-card proof, authority source tiers,
and an 80-entry primary-source citation registry.

The two surfaces are deliberately split:

- **This repo:** model + kernel + data + tests + reproducibility.
- **The website:** bilingual public explanation, cited risk frame,
  district priors, T021 proof visualization, citation registry.

Use the repo to verify how 72Saat works. Use the website to understand
the Istanbul-specific evidence and why the product is designed around
the first 72 hours.

---

## What's on the website (20 sections)

1. Hero / one-sentence thesis
2. The risk frame — Istanbul fault dynamics, NAF progressive rupture
   toward Marmara (Bohnhoff 2013, Lange 2019, Murru 2016,
   Martínez-Garzón 2026)
3. Building-era risk bands (pre-1999 / 1999–2018 / post-2018, with
   KOERI/IBB damage projections)
4. The fault timeline — 1939 Erzincan → 2026, NAF progressive failure
5. 39-district priors — interactive map with per-district physical
   damage, infrastructure disruption, road closure, shelter pressure,
   social vulnerability, tsunami exposure bands; lifeline focus per
   district; sourced from IBB district booklets + JICA studies
6. The first-72-hours timeline (hour-by-hour in a major event)
7. **Model card section** — d50v8a-safe specs, the 5-stage pipeline
   diagram, the T021 BEFORE/AFTER proof packet rendered side-by-side,
   the four raw-output items struck through, the kernel-synthesized
   output, the `model_calls_made: 0 / kernel_only_path: true /
   4 matched cards` visualization
8. Testimony archive — sample testimonies with source links
9. Anti-pattern catalog (`E_anti_pattern` from `taxonomy.yaml`)
10. Vulnerability axis (`A_vulnerability`)
11. Authority source tiers (the 5-tier hierarchy)
12. Citation registry — **80 primary-source citations** (the full list)
13. Honest disclosures section (parallel to this repo's
    [`LIMITATIONS.md`](./LIMITATIONS.md))
14. The team / about
15. Bilingual TR/EN toggle throughout

## Repo → website source-trail map

Each website section is backed by data or code in this repo:

| Website section | Repo evidence |
|---|---|
| Model card / T021 proof | `evals/live_smoke/t021_BEFORE_raw_model_d50v8a.json`, `evals/live_smoke/t021_AFTER_kernel_wrapped.json`, `services/orchestrator/src/orchestrator/kernel/`, `services/orchestrator/tests/test_t021_kernel.py` |
| 39-district priors | `data/priors/districts/*.json` |
| Building-era risk bands | `data/knowledge/taxonomy.yaml` (concern `B_geographic_specificity`) |
| Anti-pattern catalog | `data/knowledge/taxonomy.yaml` (concern `E_anti_pattern`) |
| Vulnerability axis | `data/knowledge/taxonomy.yaml` (concern `A_vulnerability`) |
| Authority source tiers | `data/knowledge/taxonomy.yaml` (concern `C_authority_tier`) |
| Citation registry | this repo's [`docs/SOURCES.md`](./SOURCES.md) (generated from website's `content/sources.ts`) + card-level `source_refs` in `data/guidance/**/*.json` |
| Testimony archive | `data/scenarios/real_testimony/` |
| Safety cards | `data/guidance/cards/`, `cards_authoritative/`, `cards_realistic/`, `universal_fallback/` |
| First-72-hours timeline | `data/knowledge/taxonomy.yaml` (phases) |

---

## Tech stack

- **Next.js 16** (static export)
- **Tailwind 4**
- **Motion** (Framer Motion fork) — scroll-reveal and section transitions
- **TypeScript** throughout
- **Cloudflare Pages** deployment

## Screenshots

The website's hero, district priors, model card T021 proof,
first-72-hours timeline, and citation registry sections live at:

| File | What it captures |
|---|---|
| `docs/media/website-screenshots/01-hero.png` | hero / one-sentence thesis |
| `docs/media/website-screenshots/02-district-priors.png` | Istanbul 39-district map |
| `docs/media/website-screenshots/03-model-card-t021.png` | T021 BEFORE/AFTER side-by-side |
| `docs/media/website-screenshots/04-first-72h-timeline.png` | hour-by-hour timeline |
| `docs/media/website-screenshots/05-citation-registry.png` | source registry |

> **Note for the maintainer:** the five screenshots above are not
> committed yet. After the public repo is up, capture them from
> <https://72saat.pages.dev> at 1440×900 (desktop) and drop them in
> `docs/media/website-screenshots/`. The README and this doc both
> reference them by filename.

---

## Why the website source is in a separate repo

The website is independently deployed and has a different release cadence
than the model. Coupling them in one repo would force every model release
to gate behind a website build and vice versa. Keeping them split lets
the model repo stay focused on the model + kernel + data + tests, and
lets the website iterate on the public-facing evidence story without
churning the research artifact.

The website source is deployed from a sibling directory at the author's
workstation; it is not currently published to its own public GitHub
repo. The deployed URL (<https://72saat.pages.dev>) is the canonical
public surface for the website.
