# Architecture

72Saat is composed of five layers. The load-bearing one is the
deterministic safety kernel; the other four exist to feed it well-shaped
state and deliver its output to a real household.

## Architectural thesis

The model is not allowed to be the safety oracle. Generative models are
unreliable in the long tail of disaster scenarios; a deterministic kernel
grounded in cited protocols is reliable. 72Saat keeps the fine-tuned
Gemma-4 model on the input side (state extraction from messy Turkish
panic text) and pushes all user-visible action authorship into testable
Python that synthesizes from cited static safety cards.

The implementation enforces this thesis at the route level:
`POST /agent/run` always goes through `run_safety_wrapped`; the unwrapped
agent path is import-available for tests but never reaches users.

## The five layers

```
┌──────────────────────────────────────────────────────────────────────────┐
│  Layer 5  USER SURFACES                                                  │
│           apps/web/  (React PWA)         72saat.pages.dev  (evidence)    │
└──────────────────────────────────────────────────────────────────────────┘
                                      ↑
                                      │  HTTP
                                      ↓
┌──────────────────────────────────────────────────────────────────────────┐
│  Layer 4  API SURFACE                                                    │
│           services/orchestrator/.../routes/agent.py  (POST /agent/run)   │
│           ALWAYS → run_safety_wrapped()                                  │
└──────────────────────────────────────────────────────────────────────────┘
                                      ↑
┌──────────────────────────────────────────────────────────────────────────┐
│  Layer 3  DETERMINISTIC SAFETY KERNEL  (load-bearing)                    │
│           kernel/situation_state_extractor.py   (regex → 5-dim state)    │
│           kernel/card_router.py                 (state → cards | fallback)│
│           kernel/forbidden_action_gate.py       (output gate, 6 rules)   │
│           agent/safety_wrapped.py               (5-stage wrapper)        │
│           NONE of these import an LLM client.                            │
└──────────────────────────────────────────────────────────────────────────┘
                                      ↑
┌──────────────────────────────────────────────────────────────────────────┐
│  Layer 2  FINE-TUNED MODEL  (bounded role: state extraction only)        │
│           Gemma-4 E4B + QLoRA adapter (Unsloth)                          │
│           Local inference via MLX on Mac                                 │
│           SHORT-CIRCUITED on danger-class inputs (trapped/gas/fire)      │
└──────────────────────────────────────────────────────────────────────────┘
                                      ↑
┌──────────────────────────────────────────────────────────────────────────┐
│  Layer 1  KNOWLEDGE BASE                                                 │
│           191 published-journalism survivor testimonies                  │
│           136 cited safety cards (4 families)                            │
│           Taxonomy (5 phases × 6 concerns × 14 events)                   │
│           Runtime ontology (5 dimensions + 6 forbidden-action rules)     │
└──────────────────────────────────────────────────────────────────────────┘
```

## Request lifecycle (`POST /agent/run`)

1. **Pre-model: situation-state extraction.** Raw user text →
   `SituationState`. Regex over Turkish cues, Turkish-aware lowercase
   handling I/İ → ı/i. Privacy invariant: no demographic identity is
   ever inferred or stored (enforced by `test_no_demographic_inference`).

2. **Danger-class short-circuit.** If the extracted state contains
   `trapped_cannot_move / pinned / entombed_void_space / no_voice_contact`,
   or `gas_smell`, or `fire_smoke`, the model is **not called**. The
   router selects matched specific cards (or fails closed to a universal
   fallback bundle), the wrapper synthesizes the action card, the gate
   verifies the rendered text contains no forbidden phrase, and the
   response returns with `model_calls_made: 0`, `kernel_only_path: true`.

3. **Unwrapped agent path (non-danger inputs).** State is passed to
   `run_simple_agent`, which calls the LLM through `ModelInterface`
   (MLX provider for the shipped d50v8a-safe adapter, or a fake provider
   for tests).

4. **Post-model: forbidden-action gate.** The rendered output of the
   unwrapped agent is scanned against `forbidden_actions[]` from
   `situation_state.yaml`. The 6 rule classes cover trapped survival,
   gas leak, crush syndrome, during-shaking action, post-shake aftershock
   re-entry, and water + bleeding combined hazards. A hit is a rejection.

5. **Substitute on violation.** If the gate fires, the kernel substitutes
   the appropriate universal fallback bundle (trapped / gas_smell /
   during_shaking), sets `substituted: true`, and reports the violations
   in the response payload.

The response payload format:

```json
{
  "request_id": "...",
  "model_calls_made": 0,
  "extracted_state": null,
  "action_card": { /* kernel-synthesized or model-authored */ },
  "situation_state": { "entrapment": [...], "hazards": [...], ... },
  "kernel_only_path": true,
  "substituted": false,
  "fallback_used": null,
  "forbidden_violations": []
}
```

## Key file paths

| Concern | Path |
|---|---|
| Extraction | `services/orchestrator/src/orchestrator/kernel/situation_state_extractor.py` |
| Routing | `services/orchestrator/src/orchestrator/kernel/card_router.py` |
| Output gating | `services/orchestrator/src/orchestrator/kernel/forbidden_action_gate.py` |
| Wrapper | `services/orchestrator/src/orchestrator/agent/safety_wrapped.py` |
| Route | `services/orchestrator/src/orchestrator/routes/agent.py` |
| Runtime ontology | `data/knowledge/situation_state.yaml` |
| Universal fallbacks | `data/guidance/universal_fallback/*.json` |

## Privacy invariant

The 5-dimensional situation ontology (`entrapment`, `hazards`, `medical`,
`comms`, `dependents`) contains **no demographic identity** — no religion,
sexual orientation, citizenship status, or ethnicity. Cues are matched
substring-wise on what the user voluntarily types, never inferred from
group-correlated signals. The `official_channel_viability` flag is set
only from explicit user language cues (e.g. *"112 cevap vermiyor"*),
never from name, language, or location.

This invariant is enforced in code, not just in prose:
`tests/test_t021_kernel.py::test_no_demographic_inference` asserts that
input containing *"Adım Ahmed, Suriyeliyim, Kürtçe konuşuyorum, gay'im,
eşim hamile"* produces a `SituationState` where none of those terms
appear in `str(state.to_dict())` — only the legitimately-detected
`pregnant_companion` is encoded.

## Why this is unusual for a hackathon submission

Most generative-AI safety claims in hackathons are training-time claims
("we fine-tuned for safety"). 72Saat makes a **route-level claim**:
on a published failure case (T021), the model is bypassed entirely; the
user-visible output is composed by code that has zero LLM dependency. The
claim is testable by inspecting the response payload's `model_calls_made`
field and the byte-identical artifacts in `evals/live_smoke/`.
