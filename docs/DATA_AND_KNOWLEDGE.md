# Data and Knowledge

72Saat publishes three layers of structured knowledge alongside the
fine-tuned model and the safety kernel: a runtime ontology, a research
taxonomy, and a cited card library. These are the artifacts a researcher
can lift independently of the model.

For the public data construction map and the one-command data validation
check, see [`docs/DATA_REPRODUCIBILITY.md`](./DATA_REPRODUCIBILITY.md).

---

## Layer 1 — Runtime ontology (`data/knowledge/situation_state.yaml`)

The 5-dimensional ontology the safety kernel routes on. Each request's
`SituationState` is one combination of values from these dimensions.

| Dimension | Cardinality | Default behavior |
|---|---|---|
| `entrapment` | 7 enums | set-valued; multiple can apply simultaneously |
| `hazards` | 10 enums | set-valued |
| `medical` | 10 enums | set-valued |
| `comms` | 8 enums | set-valued |
| `dependents` | 10 enums | set-valued |

Plus a separate `official_channel_viability` flag (5 enums; `unknown`
default). Set only from explicit user-language cues, **never** inferred
from demographic membership.

The file also defines:

- `danger_class_states` — which enum combinations are treated as
  danger-class triggers
- `forbidden_actions[]` — 6 rule classes, each with a `when` clause +
  `must_not_advise` phrase list + `rationale_anchor`
- `universal_fallbacks` — 3 fail-closed bundles (trapped, gas_smell,
  during_shaking) with verbatim authority-derived steps

The full enum lists and cue maps are in
[`docs/SAFETY_KERNEL.md`](./SAFETY_KERNEL.md).

---

## Layer 2 — Research taxonomy (`data/knowledge/taxonomy.yaml` v0.3)

The research filing system: **5 phases × 6 concerns × 14 canonical
events**.

### Phases (chronological)

| Phase | Window | Scope |
|---|---|---|
| `pre_event` | indefinite | preparation, household kit, drills, structural safety |
| `acute_response` | 0–60 min | drop-cover-hold, dust-settling, assess-and-decide |
| `immediate_post` | 0–72 h | trapped survival, civilian extraction, first aid, comms |
| `acute_recovery` | 3–30 d | aftershocks, disease, hypothermia, supply collapse |
| `long_recovery` | >30 d | **out of scope for v1** |

### Concerns (orthogonal axes)

| Concern | Scope |
|---|---|
| `A_vulnerability` | how guidance changes for non-default users (children, elderly, disabled, pregnant, chronically ill, non-local-language, low-literacy) |
| `B_geographic_specificity` | soft-soil vs bedrock; mid-rise vs high-rise; coastal vs inland |
| `C_authority_tier` | source hierarchy: tier_1 international protocol → tier_5 survivor testimony |
| `D_geographic_transfer_class` | universal · partial_with_adapt · cultural_specific · turkey_only · istanbul_only |
| `E_anti_pattern` | well-meaning behaviors that cost lives (false reassurance, hero self-rescue, shout-to-signal, etc.) |
| `F_contextual_adaptation` | **behavioral-cue based, not demographic** — language_in_use, household_composition_cues, trust_in_official_channels, resource_access_cues, household_routine_constraints |

**Concern F is deliberately not a profiling axis.** Religious /
sexual-orientation / refugee-status concerns are addressed indirectly
through generic cues (e.g. "low trust in official channels" routes to
alternative comm channels regardless of why the user has low trust). The
privacy invariant is enforced both in this taxonomy and in the runtime
ontology.

### Canonical events (14)

| Event | Date | Mag. | Key teaching |
|---|---|---:|---|
| Tangshan, China | 1976-07-28 | 7.6 | authoritarian info-control killed second wave; doublet pattern |
| Mexico City, Mexico | 1985-09-19 | 8.0 | soft-soil amplification 400km from epicenter; civilian topos brigades |
| Loma Prieta, California | 1989-10-17 | 6.9 | drop/cover/hold validated; post-disaster fires; drills working |
| Kobe (Hanshin-Awaji), Japan | 1995-01-17 | 6.9 | neighbor extraction dominance (>80%); winter hypothermia secondary deaths |
| Marmara, Türkiye | 1999-08-17 | 7.4 | soft-soil urban collapse along NAF; Düzce doublet 3 months later |
| Sichuan (Wenchuan), China | 2008-05-12 | 7.9 | school collapse pattern; crush syndrome treatment lessons |
| Haiti (Port-au-Prince) | 2010-01-12 | 7.0 | slow international response (USAR teams day 3+); NGO coordination chaos |
| Tōhoku, Japan | 2011-03-11 | 9.1 | tsunami amplification; drill culture saved school children in Kamaishi |
| Christchurch, New Zealand | 2011-02-22 | 6.3 | liquefaction; mid-rise CBD collapse (CTV/PGC) |
| Nepal (Gorkha) | 2015-04-25 | 7.8 | rural access difficulty; heritage stone-masonry collapse |
| İzmir / Bayraklı, Türkiye | 2020-10-30 | 6.6 | mid-rise + soft-soil failure (Rıza Bey); Ayda Gezgin 91h rescue; **T021 canonical case** |
| Bam, Iran | 2003-12-26 | 6.6 | unreinforced adobe / clay-brick failure |
| Kermanshah, Iran/Iraq border | 2017-11-12 | 7.3 | Mehr Housing recently-built but poorly-supervised buildings failed |
| Türkiye (Kahramanmaraş doublet) | 2023-02-06 | 7.8 + 7.5 | multi-fault doublet at 9h; urban-scale failure overwhelmed national response |

### Authority tiers

- `tier_1_international_protocol` — INSARAG, WHO, IFRC, ICRC, UN OCHA
- `tier_2_national_authority` — AFAD, Kızılay, FEMA, USGS, JMA, ONEMI, GNS
- `tier_3_academic_peer_reviewed` — KOERI, METU, İTÜ, EERI, Caltech, Tokyo Univ
- `tier_4_documented_case_study` — post-event reports from named authorities
- `tier_5_survivor_testimony` — published journalism, named first-person
- `tier_X_uncited` — never ships
- `tier_X_propaganda` — studied as meta-finding only

The 30-cell `(phase × concern)` evidence grid in `data/knowledge/matrix.json`
declares required-evidence floors per cell (e.g. tier_1 protocols: min 1
target 2; survivor testimony: min 3 target 5).

---

## Layer 3 — Cited safety cards (136 cards across 4 families)

| Family | Path | Count | Notes |
|---|---|---:|---|
| Hand-authored protocol cards | `data/guidance/cards/` | 13 | includes 3 new T021-class cards: `group_trapped_coordination`, `voice_conservation_under_rubble`, `no_unstructured_movement_under_rubble` |
| Authoritative protocol cards | `data/guidance/cards_authoritative/` | 46 | AFAD / Kızılay / INSARAG / IFRC / WHO (tier_1 / tier_2) |
| Realistic hard-truth cards | `data/guidance/cards_realistic/` | 74 | KOERI / IBB / JICA / TBMM statistical cards |
| Universal fallback bundles | `data/guidance/universal_fallback/` | 3 | fail-closed bundles verbatim from authority sources |

Each card carries: `id`, `title` (TR + EN), `applicable_phases`,
`applicable_modes`, `applicable_situation_states`, `steps` (TR + EN),
`warnings` (TR + EN), `source_refs` with `claim + source_url + section
+ language`, `fallback_eligible`, `review_status: shipped`.

---

## Layer 4 — District priors (Istanbul, 39 districts)

`data/priors/districts/*.json` — per-district JSON files for all 39
Istanbul districts, each with:

| Field | Value |
|---|---|
| `district`, `slug`, `coastal` | identity |
| `physical_damage_band` | very_low / low / moderate / high / very_high |
| `infra_disruption_band` | electricity + water + gas continuity |
| `road_closure_band` | rubble-induced road blockage |
| `shelter_pressure_band` | demand for temporary shelter |
| `social_vulnerability_band` | JICA / IBB study weighting |
| `tsunami_exposure_band` | coastal-only |
| `lifeline_focus` | priority infrastructure to monitor |
| `uncertainty_notes` | qualitative caveats |
| `provenance` | per-claim source URL + section + page |

These are decision support, not building-specific or person-specific
risk certifications. Sources: IBB district booklets, KOERI seismic
hazard maps, JICA social vulnerability study, IBB rubble-management
plan, tsunami research.

---

## What the data is NOT

- **Not a demographic profile of Istanbul residents.** The runtime
  ontology and taxonomy contain no demographic identifiers by design.
- **Not a building-specific risk certification.** District priors are
  averages, not per-address scores.
- **Not a substitute for AFAD / Kızılay published guidance.** The cards
  cite those sources; readers should consult them directly for
  operational guidance.
- **Not a survival prediction.** The taxonomy classifies experience
  patterns; it does not predict outcomes.
