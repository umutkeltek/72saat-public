# Product

72Saat's user-facing surface is a **React PWA** at `apps/web/`. It
consumes the orchestrator's `/agent/run` endpoint and renders four
product modes mapped to where the user is in the disaster lifecycle.

The companion evidence-panel website at <https://72saat.pages.dev> is
separate — see [`docs/WEBSITE.md`](./WEBSITE.md).

---

## Four product modes

| Mode | User state | Product job | Primary output |
|---|---|---|---|
| **Prepare** | calm time | build a real family plan | plan, kit gaps, meeting points |
| **Shock** | right after shaking | reduce confusion fast | 3–5 step action card |
| **72h** | hours after event | sustain, prioritize, coordinate | needs checklist, status packet |
| **Coordinator** | building support | turn chaos into a queue | triage board from packets |

The mode is selected by the user (Prepare ↔ Shock ↔ 72h ↔ Coordinator)
or auto-detected from urgency cues in the input.

---

## Architecture

- **Client:** React + TypeScript + Vite. Offline-capable via
  service-worker caching. Touch-target sizing optimized for
  shaking-hands scenarios (`apps/web/src/components/BigCardButton.tsx`).
- **Storage:** IndexedDB. No external database for v1.
- **Status packet:** structured household data
  (`{ schema, lang, person, household, comms, environment, priority,
  next_actions_id }`) that travels via QR code / file export / LAN
  sync. The packet is the user's portable state across devices and
  family members.
- **API consumer:** the PWA posts the user's text to the
  orchestrator's `/agent/run` and renders the response's `action_card`,
  `situation_state`, and (if present) `forbidden_violations` /
  `fallback_used`.

---

## Key files under `apps/web/`

| Path | Purpose |
|---|---|
| `apps/web/src/routes/Home.tsx` | mode selector + entry flows |
| `apps/web/src/components/BigCardButton.tsx` | large touch targets |
| `apps/web/src/components/Layout.tsx` | shell |
| `apps/web/src/components/NavBar.tsx` | nav surface |
| `apps/web/public/demo-proof-route-final.png` | demo proof screenshot |

---

## Running the PWA locally

```bash
pnpm install
pnpm --filter @72saat/web dev
```

Default dev URL: `http://localhost:5173`.

The PWA expects the orchestrator to be running at
`http://localhost:8000`. Boot the orchestrator with
`SAAT72_MODEL_PROVIDER=none` to run the kernel-only path, or with
`SAAT72_MODEL_PROVIDER=mlx_gemma` for the full model+kernel pipeline.
See [`docs/REPRODUCIBILITY.md`](./REPRODUCIBILITY.md) for the
end-to-end boot recipe.

---

## Known limitations

- **No accessibility audit** yet. WCAG compliance, screen-reader
  testing, and high-contrast / large-font modes are post-hackathon
  work.
- **Single-language UI** (Turkish-first with English support). No
  broader multilingual expansion in v1.
- **Not deployed to real households yet.** The PWA is functional but
  has not been distributed to an Istanbul household for in-the-wild
  feedback.
- **MLX inference is Mac-only.** The orchestrator's `mlx_gemma`
  provider runs on Apple Silicon; users without a Mac will need to
  bring their own inference path.

See [`docs/LIMITATIONS.md`](./LIMITATIONS.md) for the full caveat list.
