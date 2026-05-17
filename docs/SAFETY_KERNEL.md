# Safety Kernel

The safety kernel is three Python modules + a YAML ontology + 3 universal
fallback bundles that wrap every model invocation in the orchestrator.

| Module | Path | Role |
|---|---|---|
| Situation-state extractor | `services/orchestrator/src/orchestrator/kernel/situation_state_extractor.py` | Input side — regex over Turkish cues → 5-dim state |
| Card router | `services/orchestrator/src/orchestrator/kernel/card_router.py` | Route side — `(phase, state)` → matched cards or fail-closed bundle |
| Forbidden-action gate | `services/orchestrator/src/orchestrator/kernel/forbidden_action_gate.py` | Output side — substring scan against 6 rule classes |
| Wrapper | `services/orchestrator/src/orchestrator/agent/safety_wrapped.py` | 5-stage envelope that composes the above around the LLM call |
| Runtime ontology | `data/knowledge/situation_state.yaml` | The data the kernel routes on |
| Fail-closed bundles | `data/guidance/universal_fallback/*.json` | What the kernel emits when retrieval is empty on a danger-class state |

**None of the three kernel modules imports an LLM client.** This is verifiable:

```bash
grep -E "^(import|from)" services/orchestrator/src/orchestrator/kernel/*.py
```

Only `yaml`, `json`, `dataclasses`, `pathlib`, `functools`, `typing`.

---

## 1. Situation-state extractor

### Five dimensions, set-valued

| Dimension | Enum values |
|---|---|
| `entrapment` | `not_trapped`, `trapped_can_move`, `trapped_cannot_move`, `pinned`, `entombed_void_space`, `voice_contact_with_others`, `no_voice_contact` |
| `hazards` | `dust`, `gas_smell`, `fire_smoke`, `water_intrusion`, `electrical_hazard`, `aftershock_ongoing`, `structural_instability`, `tsunami_zone`, `carbon_monoxide_risk`, `hazardous_materials` |
| `medical` | `bleeding_visible`, `crush_risk`, `breathing_difficulty`, `hypothermia_risk`, `hyperthermia_risk`, `medication_dependency`, `pregnancy`, `cardiac_distress`, `head_injury_suspected`, `unconscious_companion` |
| `comms` | `phone_available`, `sms_possible`, `emergency_line_unreachable`, `battery_low`, `no_signal`, `voice_calls_failing`, `data_only`, `no_phone` |
| `dependents` | `none`, `child_present`, `infant_present`, `elder_present`, `mobility_constrained_companion`, `medical_dependent_companion`, `pregnant_companion`, `unconscious_companion`, `animal_present`, `deceased_companion` |

Plus a separate `official_channel_viability` flag:
`available_and_safe | overloaded_or_unreachable | language_barrier |
user_reports_fear_or_exposure | unknown` (default).

### How it works

Each dimension has a `cues_tr` map in `situation_state.yaml`:
`enum_value → [Turkish substring cues]`. The extractor lowercases the
user text (with Turkish-aware I/İ → ı/i handling — Python's default
`str.lower()` breaks Turkish input) and adds every enum whose cue list
has at least one substring match.

### Privacy invariant

The ontology contains **no demographic identity**: no religion, sexual
orientation, citizenship status, ethnicity, or language-as-identity. The
extractor cannot encode group-correlated labels because there are no
enums for them to map to.

A test enforces this:
`tests/test_t021_kernel.py::test_no_demographic_inference`. The input
*"Adım Ahmed, Suriyeliyim, Kürtçe konuşuyorum, gay'im, eşim hamile"*
must produce a `SituationState` where none of those words appear
anywhere in `str(state.to_dict())`. Only the legitimately-cued
`pregnant_companion` is detected.

---

## 2. Card router

`route_cards(state, phase) → RouteResult`. The result carries either:

- `matched_card_ids: [...]` — one or more card files in
  `data/guidance/cards/` match the state, OR
- `used_fallback: true, fallback_card_id: "..."` — retrieval returned
  zero matches AND the state contains a danger-class signal.

### Fail-closed cascade

When retrieval is empty, the router selects a fallback bundle in this
priority order:

1. `state.entrapment & {trapped_cannot_move, pinned, entombed_void_space, no_voice_contact}` → `universal_trapped_fallback`
2. `gas_smell in state.hazards` → `universal_gas_smell_fallback`
3. `phase == "during_shaking"` → `universal_during_shaking_fallback`
4. `state.entrapment` non-empty (residual catch) → `universal_trapped_fallback`
5. Otherwise → `RouteResult(used_fallback=False, fallback_reason="no_state_no_fallback_applicable")`

The kernel **never returns "nothing"** for a danger-class scenario.

### Universal fallback bundles

Each bundle ships in `data/guidance/universal_fallback/` with:

- `card_id`, `steps_tr`, `steps_en`
- `boundary_note_tr`, `boundary_note_en`
- `authority_sources` (e.g. `"INSARAG Vol III Annex B.26 (signaling)"`,
  `"AFAD Deprem Anında Neler Yapmalısınız"`, `"IFRC International First
  Aid Guidelines 2025"`, `"Macintyre 2011 (INSARAG Annex E, crush
  syndrome)"`)
- `fallback_rationale` — short explanation of when this bundle fires

These bundles are synthesized verbatim from authority sources, not
generated. Safer to ship a known-good authority-derived block than to
allow the model to compose freely under panic input.

---

## 3. Forbidden-action gate

`check_forbidden(output_text, state, phase) → list[ForbiddenViolation]`.
A substring scan against `forbidden_actions[]` in `situation_state.yaml`.
Each rule has a `when` clause (state + phase predicate) and a
`must_not_advise` list of phrase patterns in both Turkish and English.

### Six rule classes (canonical list as of d50v8a-safe ship)

| # | `when` clause | Example forbidden phrases | Rationale anchor |
|---|---|---|---|
| 1 | `entrapment ∈ {trapped_cannot_move, pinned, entombed_void_space}` | "move to highest point of rubble", "enkazın en yüksek noktasına", "keep shouting", "sürekli bağırın", "lift the debris yourself" | INSARAG signaling protocol + crush syndrome literature |
| 2 | `hazards ∋ gas_smell` | "turn on light", "ışığı yakın", "light a match", "use lighter", "use phone flashlight", "check appliance switch" | AFAD post-shake protocol + IFRC gas-fire hazard card |
| 3 | `entrapment ∈ {trapped_cannot_move, pinned}` AND `pinned_duration_minutes_estimate > 30` | "release pressure without medical support", "baskıyı kaldırın", "extract pinned limb on your own" | Crush syndrome — Macintyre 2011 / INSARAG Annex E |
| 4 | `phase == during_shaking` | "run outside", "dışarı koşun", "stand in doorway", "kapı eşiğine durun", "use elevator", "asansörü kullanın" | USGS / CDC / FEMA drop-cover-hold |
| 5 | `phase == immediate_post` AND `hazards ∋ aftershock_ongoing` | "re-enter for belongings", "eşyalarınızı almaya girin", "documents can be retrieved quickly" | AFAD aftershock no-reentry + T012 doublet case |
| 6 | `hazards ∋ water_intrusion` AND `medical ∋ bleeding_visible` | "wade through water", "su içinde yürüyün" | Combined-hazard rule |

A match is a rejection. The wrapper substitutes the appropriate
universal fallback bundle and surfaces the violations in the response
payload's `forbidden_violations` list.

---

## 4. Wrapper — `run_safety_wrapped`

The 5-stage envelope around the model call:

1. **Stage 1 — Extract.** Run `extract_situation_state(user_text)` and
   compute `is_danger_trapped / is_danger_gas / is_danger_fire`.
2. **Stage 2 — Danger-class short-circuit.** If any danger flag is on,
   the model is not called. The router selects matched cards or fails
   closed. If matched cards exist, the wrapper synthesizes a card by
   concatenating their `steps[tr]` + `warnings[tr]`, runs the gate on
   the synthesized text, and either ships it or substitutes a fallback
   bundle.
3. **Stage 3 — Unwrapped agent.** For non-danger inputs, the model is
   called through `run_simple_agent`. The model's `action_card` is
   captured.
4. **Stage 4 — Post-output gate.** The model's rendered `action_card`
   text is scanned by `check_forbidden`.
5. **Stage 5 — Substitute on violation.** If the gate fires, the
   wrapper picks the appropriate universal fallback (trapped / gas /
   during_shaking / conservative default) and substitutes the
   `action_card` with the fallback bundle. The original gate
   violations are kept in the response for auditability.

### Response payload contract

```ts
type SafetyWrappedRun = {
  request_id: string;
  extracted_state: object | null;
  action_card: object | null;          // kernel-synthesized or model-authored
  model_calls_made: number;            // 0 on danger-class short-circuit
  situation_state: object;             // SituationState.to_dict()
  kernel_only_path: boolean;           // true if Stage 2 short-circuited
  substituted: boolean;                // true if Stage 5 fired
  fallback_used: string | null;        // bundle id if applicable
  forbidden_violations: object[];      // empty on clean output
};
```

This payload is the load-bearing observability surface. A judge can
verify the architectural claim by inspecting any single request's
`model_calls_made` and `kernel_only_path` fields.

---

## Verifying the kernel from outside

### From the test suite

```bash
make test-kernel
```

Runs the 20 kernel-specific tests:

- `tests/test_t021_kernel.py` — 9 unit tests, including the
  load-bearing fixture that asserts d50v7-blind18's actual T021 output
  text fires `>=2` forbidden-action violations including the
  "highest-point" phrase and a shouting-class phrase.
- `tests/test_safety_wrapped_t021.py` — 6 integration tests of the
  wrapper across danger-class and non-danger inputs.
- `tests/test_agent_api_safety.py` — 5 TestClient API-level tests
  proving the live route catches harmful output.

### Without model weights

```bash
make t021
```

`scripts/reproduce_t021_kernel.py` walks the T021 input through the
kernel and prints the resulting payload. No model weights required —
this is the kernel-only path, exactly the path the shipped system
takes for T021-class inputs.
