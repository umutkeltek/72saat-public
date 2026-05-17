# 72Saat — ChatGPT Pro Review Brief (Taxonomy + Open Questions)

> **Purpose:** I'm submitting this project to the Kaggle Gemma 4 Good hackathon on **2026-05-18**. The project is **72Saat** — an offline first-72-hours earthquake copilot for Istanbul households. I've spent the last hours designing a structured knowledge taxonomy for the project. Before I commit to it and start the systematic crawl + retrain, I want an outside review from you. Please push back hard.

---

## 1. Project context in 5 paragraphs

**What 72Saat is.** A bilingual (Turkish-first, English subtitles) offline-capable copilot that helps an Istanbul household survive the first 72 hours after a major earthquake. The architecture is *"the model parses panic, deterministic kernel authors action."* A fine-tuned Gemma-4 E4B extracts structured state from messy panic input (`{observed, prior_based_concerns, unknowns, urgency, action_card, boundary_note}`), and deterministic static cards (sourced from AFAD/IFRC/INSARAG) are retrieved by the orchestrator to provide the actual safety steps. The model is **NOT** supposed to author action cards — that's the kernel's job.

**Where we are now.** d50v7-blind18 is the current best model. Trained on ~1,328 SFT rows (530 state, 350 tools, 422 cards, 26 boundaries). 50 published-journalism survivor testimonies in the eval set; 24 evaluable; 6 held BLIND. Composite `would_help_score` 0.581 aggregate, 0.458 on blind. Memorization gap +0.163 disclosed. Urgency match rate: 96% on blind.

**What changed in the last 12 hours.** I ran independent Nemotron-3 Super 120B as an LLM-as-judge on d50v7 outputs. Pass A (rubric authorship independence on 6 blind testimonies): 58% include-overlap, 83% exclude-overlap, **100% urgency agreement** vs my own rubric. Pass B (helpfulness Likert on 24 cases): mean 3.3/5, **2 harmful flags (T021, T004)**. T021 is the most important finding — for a Bayraklı 2020-style trapped scenario (Rıza Bey Apartment 9 hours, voice-doesn't-carry-outside), the model hallucinated dangerous advice: *"move to highest point of rubble," "continue shouting,"* etc. Root-causes I identified: (a) model trained on cards.jsonl learned to author 5-step action_card freely, contradicting the architecture; (b) static card phase enum (`1_12_hours`) doesn't match testimony phase enum (`trapped`, `first_hour`...) so retrieval returned zero cards for trapped scenarios — the model had nothing to ground on; (c) `trapped_filter` didn't catch the contextual 112-call output.

**The pivot I'm now making.** Instead of just patching the model, I'm building a **structured knowledge taxonomy** so all earthquake knowledge in the system has clear classification, provenance, and authority. The taxonomy is the file below. I've spawned parallel research agents to crawl (a) testimonies from Turkish + international press, (b) authoritative protocols from AFAD/Kızılay/INSARAG/IFRC/WHO, (c) "hard-truth" statistical context cards from KOERI/IBB/JICA. Current artifact count: ~259 (163 testimonies + 96 cards) — roughly 3.3× the original dataset.

**Why I'm asking ChatGPT Pro to review.** I built this taxonomy in 3 iterations under deadline pressure. I want a senior-engineer-with-knowledge-graph-experience review before I commit. Specifically: is the abstraction right? Are there obvious holes? Should I simplify? Is the privacy framing actually privacy-protecting or am I fooling myself?

---

## 2. The taxonomy.yaml file (full content)

```yaml
# 72Saat Knowledge Taxonomy v0.3 — 2026-05-16
# ──────────────────────────────────────────────────────────────────
# Structured schema for all earthquake-preparedness knowledge in the project.
# Every card, testimony, statistic, and protocol must classify into:
#   - exactly one phase
#   - one or more concerns
#   - one or more events (or "universal")
#   - exactly one authority tier
#   - exactly one geographic_transfer_class

version: "0.3"
last_updated: "2026-05-16"
maintainer: "Umut Keltek"

# ──────────────────────────────────────────────────────────────────
# PHASE AXIS — chronological ordering of earthquake-related knowledge
# ──────────────────────────────────────────────────────────────────

phases:
  - id: pre_event
    time_window: "indefinite — anytime before quake"
    subdomains:
      - structural_safety
      - household_preparedness
      - community_preparedness
      - infrastructure_preparedness
      - psychological_preparedness
      - early_warning_systems

  - id: acute_response
    time_window: "0 to 60 minutes"
    description: |
      Three sub-windows:
        1. shaking (0-60 sec) — drop/cover/hold
        2. dust_settling (60 sec - 10 min) — silence, listen, no stairwell, sniff gas
        3. assess_and_decide (10-60 min) — go-bag, neighbor survey, evacuate-vs-stay
    subdomains:
      - drop_cover_hold
      - dust_settling_protocols
      - location_specific_response
      - sensory_recognition
      - panic_management
      - protecting_vulnerable_others
      - evacuate_vs_stay_decision

  - id: immediate_post
    time_window: "0 to 72 hours"
    description: |
      The lethal window. ~80% of survivors pulled by neighbors (INSARAG retrospectives),
      not by professional teams. This phase is where this product lives.
    subdomains:
      - trapped_survival
      - first_aid_no_medical_support
      - civilian_rescue
      - crush_syndrome_awareness
      - communication_relay
      - family_reunification
      - immediate_shelter
      - water_food_initial
      - safe_evacuation
      - aftershock_doublet_alertness

  - id: acute_recovery
    time_window: "3 to 30 days"
    description: |
      The slow-burn phase. Most preventable secondary deaths happen here.
    subdomains:
      - aftershock_management
      - sanitation_and_disease
      - water_purification
      - mental_health_acute
      - government_response_reality
      - international_response
      - logistics_collapse
      - building_re_entry_assessment
      - vulnerable_population_care

  - id: long_recovery
    time_window: ">30 days, indefinite"
    subdomains:
      - temporary_housing
      - reconstruction_economics
      - livelihood_continuity
      - mental_health_chronic
      - identity_of_place_loss
      - child_development_impact
      - institutional_response
      - urban_planning_learnings

# ──────────────────────────────────────────────────────────────────
# CROSS-CUTTING CONCERNS — orthogonal axes that overlay every phase
# ──────────────────────────────────────────────────────────────────

concerns:
  - id: A_vulnerability
    categories:
      - children_under_12
      - elderly_with_mobility_aids
      - mobility_disabled
      - sensory_disabled
      - cognitive_disabled
      - pregnant
      - chronically_ill
      - non_local_language
      - low_literacy

  - id: B_geographic_specificity
    categories:
      - soft_soil_alluvial
      - bedrock
      - coastal_tsunami_risk
      - mid_rise_5_to_10
      - high_rise_above_10
      - low_rise_1_to_4
      - rural_low_density
      - dense_urban_high_density
      - heritage_unreinforced

  - id: C_authority_tier
    description: "Source-hierarchy attribute attached to every artifact"
    tiers:
      - tier_1_international_protocol    # INSARAG, WHO, IFRC, ICRC, UN OCHA
      - tier_2_national_authority        # AFAD, Kızılay, FEMA, USGS, JMA
      - tier_3_academic_peer_reviewed    # KOERI, METU, USC, Tokyo, EERI
      - tier_4_documented_case_study     # TBMM commissions, post-event reports
      - tier_5_survivor_testimony        # Published first-person journalism
      - tier_X_uncited                   # Never ships into product
      - tier_X_propaganda                # State-narrative-distorted; meta-finding only

  - id: D_geographic_transfer_class
    classes:
      - universal             # human-physiology level
      - partial_with_adapt    # protocol valid but needs local resource swap
      - cultural_specific     # low transfer
      - turkey_only           # AFAD/Kızılay/TR-specific
      - istanbul_only         # Istanbul building stock / infrastructure

  - id: F_contextual_adaptation
    privacy_invariant: |
      No cell requires the model to label the user. Every cue is observable
      from what the user voluntarily types or from environmental context.
      Does NOT support classifying users into demographic groups.
    categories:
      language_in_use:
        - turkish_primary
        - turkish_secondary
        - non_turkish_primary
      household_composition_cues:
        - solo
        - with_young_children
        - with_elderly
        - with_mobility_constraint
        - with_medical_constraint
        - with_pregnant_member
        - multigenerational_extended
      trust_in_official_channels:
        - high                   # default; push 112, AFAD, 183
        - low                    # cue: "112 cevap vermiyor", "kayıt dışıyım"
        - unknown                # safe default
      resource_access_cues:
        - has_apartment_management
        - independent_household
        - informal_or_temporary
      household_routine_constraints:
        - fasting_period
        - dietary_medical
        - shift_work

  - id: E_anti_pattern
    categories:
      - false_reassurance
      - hero_self_rescue
      - shout_to_signal
      - re_entry_for_belongings
      - call_overloaded_emergency
      - run_during_shaking
      - light_for_gas_check
      - centralize_under_doorframe
      - boil_water_assumption
      - every_quake_is_marmara

# ──────────────────────────────────────────────────────────────────
# CANONICAL EVENTS — 14 reference earthquakes, cross-jurisdiction
# ──────────────────────────────────────────────────────────────────

canonical_events:
  - tangshan_1976       (M7.6, ~242k-700k dead, China, info-control + doublet)
  - mexico_city_1985    (M8.0, ~10k dead, soft-soil amplification at 400km, civilian brigades)
  - loma_prieta_1989    (M6.9, 63 dead, drop/cover/hold validated, post-disaster fires)
  - kobe_1995           (M6.9, 6.4k dead, neighbor extraction >80%, winter hypothermia)
  - marmara_1999        (M7.4, ~17k dead, soft-soil NAF, Düzce doublet 3mo later)
  - bam_2003            (M6.6, ~26k dead, adobe failure, mental-health onset)
  - sichuan_2008        (M7.9, ~87k dead, school collapse, crush syndrome lessons)
  - haiti_2010          (M7.0, 100k-316k disputed, slow international response)
  - tohoku_2011         (M9.1, ~20k dead, tsunami amplification, drill culture)
  - christchurch_2011   (M6.3, 185 dead, liquefaction, mid-rise CBD collapse)
  - nepal_2015          (M7.8, ~9k dead, rural access, heritage masonry)
  - kermanshah_2017     (M7.3, ~640 dead, Mehr Housing program collapse)
  - izmir_bayrakli_2020 (M6.6, 117 dead, mid-rise + soft-soil, Ayda Gezgin 91h)
  - turkiye_2023        (M7.8+7.5 doublet at 9h, ~53k+6k dead, urban-scale failure)

# ──────────────────────────────────────────────────────────────────
# REQUIRED EVIDENCE PER CELL — phase × concern, evidence floor
# ──────────────────────────────────────────────────────────────────

required_evidence_per_cell:
  international_protocol: { min: 1, target: 2 }
  national_authority:     { min: 1, target: 2 }
  academic_peer_reviewed: { min: 1, target: 2 }
  documented_case_study:  { min: 1, target: 2 }
  survivor_testimony:     { min: 3, target: 5 }
  anti_pattern:           { min: 1, target: 2 }

# ──────────────────────────────────────────────────────────────────
# PER-ARTIFACT REQUIRED FIELDS (the validation contract)
# Every card, testimony, statistic in the system MUST declare these:
# ──────────────────────────────────────────────────────────────────

artifact_contract:
  required:
    - domain                       # {phase, concerns[]}
    - authority_tier               # tier_1 ... tier_5
    - geographic_origin            # <event_id> | universal
    - geographic_transfer_class    # universal | partial_with_adapt | ...
    - anti_pattern_paired          # <anti_pattern_id> | null
    - provenance                   # {url, retrieval_date, page_or_section}
    - data_quality                 # high | medium | low | disputed | state_narrative_distorted
  optional:
    - contextual_cues              # privacy: BEHAVIORAL CUES only, no demographic labels
    - testimony_corrects_protocol  # boolean | null

invariant: |
  Artifact missing any required field → quarantines to _quarantine/, does NOT ship.
  Artifacts with data_quality: state_narrative_distorted are studied as meta-findings, never cited as protocol.
```

---

## 3. Current artifact inventory (after the crawl)

| Source | Count | Type |
|---|---|---|
| Existing pre-hackathon testimonies | 50 | survivor_testimony |
| Crawled — Hürriyet/Sabah/AA (agent 1) | 25 | survivor_testimony |
| Crawled — independent Turkish press (agent 2) | 24 | survivor_testimony |
| Crawled — marginalized perspectives (agent 3) | 12 | testimony (needs normalization) |
| Crawled — 1999 Gölcük retrospective (agent 4) | 20 | survivor_testimony |
| Crawled — 2020 İzmir Bayraklı (agent 5) | 16 | testimony (needs normalization) |
| Crawled — English-language international press (agent 8) | 16 | survivor_testimony |
| Crawled — AFAD/Kızılay protocols (agent 6) | 21 | static_safety_card |
| Crawled — INSARAG/IFRC/WHO/CDC/FEMA (agent 7) | 24 | static_safety_card |
| Crawled — KOERI/IBB district mortality (agent 9) | 28 | realistic_context_card |
| Crawled — post-incident mortality (agent 10) | 22 | realistic_context_card |
| Crawled — Istanbul logistics (agent 11) | ~15 | realistic_context_card |
| Existing static safety cards | 10 | static_safety_card |
| New static cards I wrote (group_trapped, voice_conservation, no_movement) | 3 | static_safety_card |
| **Total** | **~286** | |

### Matrix-mapping results (mechanical first pass)

After mapping 259 of the artifacts into the 30 cells:

| Cell | Evidence count | Notes |
|---|---|---|
| `immediate_post.B_geographic_specificity` | 76 | Saturated |
| `immediate_post.A_vulnerability` | 52 | Saturated |
| `pre_event.B_geographic_specificity` | 47 | Saturated (KOERI district data) |
| `immediate_post.D_geographic_transfer_class` | 24 | Solid |
| `acute_recovery.A_vulnerability` | 12 | Thin |
| `immediate_post.E_anti_pattern` | 11 | Solid |
| All 5 `*.C_authority_tier` cells | 0 | Structural issue — C is attribute, not domain |
| All 6 `long_recovery.*` cells | 0 | We have no long-recovery content |
| All 5 `*.F_contextual_adaptation` cells | 0 | No contextual-cue content yet |
| `pre_event.A_vulnerability` | 4 | Undercovered |
| `pre_event.E_anti_pattern` | 0 | Empty |

---

## 4. Questions for ChatGPT Pro

Please answer as many as you can. Push back hard on anything that seems wrong. If you think the whole approach is misguided, say so directly.

### Section A — Taxonomy structure

1. **Is the 5-phase × 6-concern × 14-event structure right?** Or is there an obviously better decomposition I'm missing?
2. **The 5 `*.C_authority_tier` cells are empty by design** (authority is an attribute, not a content domain). Should I drop these 5 cells entirely from the matrix, or repurpose them?
3. **Are the 6 concerns orthogonal?** A and F overlap when vulnerability is contextually inferred (e.g., "yaşlı yanımda"). E and F overlap when an anti-pattern is conditional on context.
4. **Is `acute_response` (0-60 min) with three sub-windows the right granularity?** Or should I merge into immediate_post?
5. **Is `long_recovery` worth keeping?** For a hackathon focused on first 72h, the 6 long_recovery cells will stay empty. Mark as out-of-scope or remove entirely?
6. **The 14 canonical events — right set?** I included Tangshan 1976 specifically as a "what info-control looks like" meta-finding, not as a protocol source. Is this defensible or confused?
7. **The artifact contract has 7 required fields + 2 optional.** Is that the right balance? Too strict? Too loose?

### Section B — The privacy-conscious behavioral-cue framing

8. **The `F_contextual_adaptation` concern explicitly avoids demographic enumeration** (no religious sect, no sexual orientation, no citizenship status, no ethnic-language labels). It uses 5 behavioral-cue axes instead. **Is this actually privacy-protecting, or am I just renaming the problem?** Specifically: if I record that an artifact applies when "trust_in_official_channels: low", that doesn't directly label refugees, but anyone reading the public DB can infer which subpopulations have low trust. Does the behavioral-cue framing actually buy us privacy, or is it a fig leaf?
9. **Is the `trust_in_official_channels` axis well-designed?** Three levels (high/low/unknown) might be too coarse. But more granularity invites profiling.
10. **Should religious/LGBTQ+/refugee concerns be addressed through generic context cues alone, or do some concerns inevitably require direct accommodation?** (E.g., mixed-shelter dignity for trans/queer people — can a "generic privacy plan" card really cover this without naming it?)

### Section C — Architectural fix for T021

11. **Given T021 finding (model hallucinated dangerous "highest point of rubble" advice because: (a) cards.jsonl SFT trained authoring, (b) phase-enum mismatch broke retrieval, (c) trapped_filter didn't fire), my proposed fix is: drop cards.jsonl from SFT, enable `completion_only_loss=true`, retrain d50v8. Defer phase-enum fix to post-hackathon. Is this the right priority order?**
12. **Should I pivot to retrieval-only (no fine-tuning) instead of d50v8?** The argument: 0.581 → 0.458 (blind) suggests fine-tuning didn't generalize well. Maybe better to ship a pure retrieval system with the static cards we have and skip the model entirely.
13. **Is Gemma-4 E4B the right model size?** With 158 testimonies × 3× upsample = 474 testimony pairs + 530 state + 350 tools + 26 boundaries = ~1380 SFT rows, would a 9B or 26B model overfit less? Or am I better off with the 4B for inference-cost reasons (this is supposed to run on-device eventually)?

### Section D — Eval methodology

14. **Is Nemotron-3 Super 120B as LLM-as-judge defensible?** Pass A showed 100% urgency agreement on blind cases — feels good. Pass B 3.3/5 mean with 2 harmful flags. What systemic blind spots does Nemotron likely have? Should I cross-check with GPT-5.4 or Claude as a third judge?
15. **The composite `would_help_score` formula (0.45*include + 0.30*avoidance + 0.15*urgency + 0.10*grammar) is my own.** What's wrong with this formula? Should weights shift?
16. **Should I write a modality-corruption eval?** Take each testimony, generate 5 noisy variants (3-word input, typo-heavy, voice-transcript style, secondhand reporting, contradictory). Score d50v8 on 120 noisy inputs.
17. **For the public DB release** — what additional safety/methodology measures should I add? GDPR-like rights for testimony subjects (they're already published-journalism but their stories are sensitive)?

### Section E — Hackathon strategy

18. **With 3 days left, what's the highest-leverage work?** Options: (a) finish the systematic taxonomy + crawl + retrain + multi-judge eval (~24h work); (b) simpler — just ship d50v7 with the 3 new static cards + honest T021 disclosure in writeup (4h); (c) pure retrieval pivot with public knowledge graph as primary deliverable (8h).
19. **Is the "we built the world's first cross-event cross-jurisdiction earthquake knowledge graph" framing actually compelling to Kaggle judges?** Or are they primarily interested in the Gemma-4 fine-tune story?
20. **What honest disclosures should the writeup contain?** Current draft will mention:
    - T021 + T004 harmful flags + root cause + fix
    - Memorization gap +0.163
    - 12 canonical events I drew from
    - Behavioral-cue framing for privacy
    
    What am I missing that judges will catch if I don't disclose?

### Section F — Things I want you to specifically push back on

21. **Have I made the taxonomy unnecessarily complex?** 5 phases × 6 concerns × 14 events = 420 possible knowledge slots. Realistic target ~150-200 populated cells. Is this over-engineering for a 3-day hackathon submission?
22. **Am I trying to ship too many deliverables** (model + taxonomy + matrix + video + writeup + public knowledge graph)? What should I cut?
23. **Is the behavioral-cue framing actually privacy-protecting or am I performing privacy theater?**
24. **The product thesis is "politeness costs lives, we refuse to be polite when the data isn't."** Is this defensible as a product philosophy or alarmist?
25. **Have I missed any earthquake-specific knowledge domain entirely?** Things that should be in the taxonomy and aren't?
26. **What's the strongest counter-argument to my approach?** The thing I'm not seeing.

---

## 5. What I'd like back from you

Please structure your response as:

1. **Three things you'd change immediately** (ranked, most important first)
2. **Three things that are right and I should keep** (so I know what not to over-correct)
3. **Direct answers to as many of the 26 questions as you can address** (skip ones you don't have a strong view on rather than fabricate)
4. **The strongest counter-argument to my whole approach** (Question 26 — don't skip this)
5. **One sentence on whether I should submit on Monday or skip** the hackathon and publish as research instead

I'm under time pressure (deadline Monday 2026-05-18 23:59 UTC) so directness > diplomacy. If something is wrong, say it bluntly. Thanks.

— Umut
