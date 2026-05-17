# @72saat/web

React PWA shell for 72Saat — offline bilingual Istanbul earthquake copilot
(Phase 1). Cards-first home, four modes (Prepare, Shock, Packet/Share Status,
Coordinator), no chat input anywhere.

## Stack

- Vite 5 + React 18 + TypeScript (strict)
- React Router 6 (HashRouter — works on static hosts / `file://`)
- Dexie (IndexedDB) for household profile, packets, imported packets, follow-ups
- Workbox via `vite-plugin-pwa` — precaches `/data/**/*` for offline-first
- Tailwind CSS — high-contrast, large tap targets, mobile-first
- Zod validation at every data boundary (fetch, import JSON, form save)

Depends on workspace packages `@72saat/contracts` and `@72saat/domain`.

## Scripts

```sh
# from repo root, install once
pnpm install

# dev server — http://localhost:5173 (proxies /api → :8000)
pnpm -F @72saat/web dev

# typecheck, build, preview
pnpm -F @72saat/web typecheck
pnpm -F @72saat/web build
pnpm -F @72saat/web preview

# unit tests
pnpm -F @72saat/web test

# e2e smoke (boots a production build via `vite preview`)
pnpm -F @72saat/web test:e2e:install    # first run only
pnpm -F @72saat/web test:e2e
```

## Model-disabled gate (Phase 1)

The default `VITE_MODEL_ENABLED=false`. Every route still produces useful
output via the `@72saat/domain` deterministic fallback path:

- `/shock` composes an `ActionCard` via `buildDeterministicActionCard()` from a
  guidance card template + `IncidentContext`. If the JSON guidance card is not
  yet produced by the M3 data agent, a graceful in-code stub is used so the app
  never crashes.
- `/packet` builds packets with `buildStatusPacket()`.
- `/coordinator` sorts imported packets with `prioritizePacket()`.

## Data

At build time, `vite-plugin-static-copy` mirrors `../../data/` to
`public/data/`. Workbox precaches the copied tree under runtime cache
`72saat-data`.

## Hard rules enforced at runtime / tests

- Home has zero `<input>`, `<textarea>`, or `<form>` elements (vitest guard).
- Every rendered `ActionCard` displays: `why_chosen`, `observed_facts`,
  `prior_based_concerns`, `unknowns`, steps, warnings, source refs as popovers,
  and a fallback banner when `fallback_used === true`.
- All user-facing copy is bilingual (tr/en); default language is Turkish.
- No live maps, GPS, push notifications, or WebSockets.
