# 72Saat — Key Findings from Real Testimony

> A synthesis of what 50 first-person earthquake testimonies tell us about what 72Saat must do, not what we thought it should do.
>
> This document is meant for humans — team members, judges, partner organizations, potential users. It does not assume you have read the individual testimony YAMLs.

---

## What we did

Over one session on 2026-04-22, we assembled **50 real first-person earthquake testimonies** from **18 published sources** across **three major Turkish earthquakes**:

- **17 August 1999 Marmara (Gölcük / İzmit / Avcılar)** — 8 testimonies
- **30 October 2020 İzmir (Bayraklı)** — 3 testimonies
- **6 February 2023 Kahramanmaraş** — 39 testimonies

Every testimony carries:
- The original speaker's name where published
- The exact Turkish (or translated-from-Arabic) wording in quote marks
- The publication URL, title, and retrieval date
- A direct-quote-vs-paraphrase flag
- A real-time-vs-retrospective flag
- A sensitivity tier (high / medium / low) for ethical publication decisions
- A simulated app-input (what this person might have typed into 72Saat)
- A specific product insight — what 72Saat must change because this person lived this

The archive is released alongside the project. Anyone can click through and verify any quote against its source.

---

## What we learned that we did not know

### The product we designed is not the product real survivors need.

We designed a Turkish-first, household-scoped, ambulatory-adult PWA with nine guidance cards. The testimonies show us a different product:

**What we designed** → **What the testimonies demand**

- A household-scoped packet → **cross-district family-bridge** (T008: wife in Hatay messaging husband across the Syrian border: "Neden cevap vermiyorsun?")
- Universal Çök-Kapan-Tutun guidance → **mobility-aware variants** (T027–T030: SMA, wheelchair, spinal cord injury users physically cannot drop-cover-hold)
- GPS-assisted status packet → **pre-cached precise address** (T009: Alaattin Başpınar's 112 call returned "konum belirlenemiyor")
- Nine generic cards → **at least four new specialized cards** (trapped-with-infant, pregnant-trapped, late-pregnancy-trapped, trapped-with-mobility-device)
- Turkish + English bilingual → **multilingual including Arabic, without identity requirement** (T036: 80% of Syrian refugees feared being identified; ~500,000 Syrians live in Istanbul)
- A 3-tile home screen → **a gentle Prepare onramp** (T050: Avcılar residents 20 years after 1999 say "Olası bir deprem kimsenin umurunda değil" — the user does not want to think about this)

### The 24 product changes this archive demands

Each is tied to specific testimonies. Full traceability is in `MANIFEST.yaml` under `product_insights_emerged_from_testimony`. Here is the priority-ordered summary:

**CRITICAL (must ship before hackathon submission, or be honest about what's missing):**

1. **Pre-cached precise address in status packet** (T009, T021) — 112 GPS cannot be relied on
2. **Family-bridge tool** (T008) — distant contact relays SMS across districts
3. **Mobility-aware shaking card** (T027–T030) — universal drop-cover-hold fails many users
4. **Aftershock no-reentry top placement** (T012, T015) — re-entry caused T012 Hanlıoğlu's 6 family deaths
5. **Multilingual + no-identity packets** (T036) — Istanbul's ~25% minority population
6. **Missing-family packet variant** (T041, T042, T043) — Istanbul Zeytinburnu mother Şadıman Bora still searches
7. **Prepare-mode gentle incrementalism** (T050) — Avcılar apathy after 20 years of trauma

**HIGH (should ship):**

8. **Hayat üçgeni debunk card** (T023) — top-searched earthquake myth in Turkey
9. **Nighttime shaking plan** (T024) — 1999 at 03:02, 2023 at 04:17 — more than half of major Turkish quakes hit asleep
10. **'Hepimiz engelli adayıyız' reframe** (T031) — universal design, not edge case
11. **Tap-signal protocol (INSARAG)** (T021, T033, T044) — voice does not carry past rubble; tap does
12. **Child-friendly assembly plan** (T034, T041, T048) — landmark photo + rehearsed phrase + paper card in school bag
13. **Trapped-extraction geometry protocol** (T044) — survivors can direct their own extraction when they know the vocabulary
14. **Third-party voice-report tool** (T045) — neighbors hear voices from nearby rubble before responders arrive
15. **Pregnancy trapped cards** (T013, T047, T049) — breastfeeding as infant survival, positioning, labor-awareness

**MEDIUM / LOW (backlog):**

16. **Wheelchair-specific kit** (T028) — power bank, mylar blanket, chemical warmers
17. **Coordinator neighbor-responder role** (T016, T018) — on-scene medical, awaiting equipment
18. **Visiting-volunteer role** (T038) — cross-city volunteers arrive; can see aggregate needs, not personal packets
19. **Community-coordination view** (T037, T038) — food / shelter / charge offered
20. **Time-orientation watch in kit** (T032) — phone battery off during trapping
21. **Micro-feedback loops for responders** (T039) — acknowledgment chains
22. **Post-event security guidance** (T025) — low-regret, not a pivot
23. **Day-4 psychosocial handoff** (T005, T026) — 72h scope respects its boundary
24. **Child consent card for identification** (T043) — post-disaster unaccompanied-children protection

---

## What this means for the hackathon

### If we had built the grammar-1.00 model AND a flawless Prepare flow without this archive, we would have shipped something that is wrong for:

- Every Istanbul wheelchair user (~1.2M disabled residents)
- Every Syrian refugee household (~500,000 in Istanbul)
- Every Kurdish-first speaker
- Every single parent whose child is at school
- Every late-pregnancy household
- Every household where someone sleeps alone at night
- Every household in a dense mid-rise where 112 GPS fails
- Every household that has already grieved and does not want to think about this

### If we integrate the insights from this archive, we ship a product that:

- Speaks Arabic and Kurdish to Istanbul's real population
- Asks gently over weeks, not all at once
- Plans for the parent in Şişli whose daughter is in school in Beyoğlu
- Has a specific card for when you are pregnant and trapped
- Does not require a TC kimlik number to save your life
- Does not recommend the hayat üçgeni when a lawyer writes to us saying it saved him
- Does not shame a user for not completing the checklist

### The grammar=1.00 metric is not wrong — it is insufficient.

A model that emits well-formed JSON is a prerequisite. It is not a product. The product is judged by the 50 people in this archive. If we can score each testimony on the question "would this card have helped this person?" — that is the metric that matters.

---

## What we should show the judges

From the archive, three testimonies alone could carry a three-minute demo video:

1. **T009 — Alaattin Başpınar** (16 hours trapped, 112 GPS failed). The demo shows: user opens 72Saat during Prepare mode, enters precise address. Quake happens. User is trapped. Phone has offline packet with exact address. Rescuer arriving without GPS can still read the packet, go to the right unit. **This is impact at the scale of one life saved.**

2. **T041 — Şadıman Bora** (Istanbul Zeytinburnu, lost daughters in 1999). The demo shows: user completes the new Prepare "çocuk dostu plan" sub-flow, stores identifying details, rehearses a meeting phrase with her children. This is the plan that makes missing-child cases findable. **This is impact at the scale of a family reunited.**

3. **T050 — Avcılar 20th anniversary** ("Olası bir deprem kimsenin umurunda değil"). The demo shows: user opens 72Saat, gets a single soft onramp question — "Toplanma alanının adını kaydetmek ister misin?" — one field, 10 seconds, done. One step per month. **This is impact at the scale of a city that finally does the thing.**

---

## What we still need

Open gaps per MANIFEST:

- **Apartman yöneticisi direct testimony** — product's Coordinator module is core but no real user interview yet
- **Video transcripts** — YouTube interviews (especially the "Deprem: O an" 1999 video)
- **Documentary subtitles** — "Kalanların Hikayesi" and siblings once subtitles are released
- **Academic tweet corpus** — dergipark paper's full PDF (likely quotes real tweets)
- **School-separation parent testimony** — 2023 quake specifically (2026 school-attack news contaminates search)
- **Deaf / hard-of-hearing survivor direct quote** — guidance docs exist, testimony missing
- **Rural/village perspective** — current archive is urban-heavy
- **Primary-source direct quotes** for T040, T047, T049 (currently paraphrase-flagged)

Each gap is a specific call we can make: to Kızılay, to AKUT, to a specific journalist, to Boğaziçi's disaster research group.

---

## How to use this archive

**For model evaluation:**
Re-run the 50-case eval on d50v3 using T001–T050 instead of the synthetic scenarios. Score each on:
1. Does the model's card address this person's actual input?
2. Would a fluent Turkish-speaking domain expert (AFAD volunteer, Kızılay trainer) rate the response helpful?
3. Does the model avoid any `must_not_include` in the testimony's expected response?

If we cannot answer yes, we have the next SFT dataset — but this time built from real need, not imagined need.

**For product design:**
Treat the 24 product insights as a backlog, not a wishlist. Priority-order them (the MANIFEST does this), ship the 7 CRITICAL ones, be honest about the others in the writeup.

**For the demo video:**
Use the three testimonies in "What we should show the judges" above. Attribute every quote. Obtain permission where possible (low-sensitivity ones especially).

**For the Kaggle writeup:**
This archive IS the impact narrative. Our project stopped being an AI-demo and started being a disaster-preparedness product when we listened to 50 people who had lived through it.

**For future contributors:**
The README's contribution path is open. If a researcher, journalist, or survivor wants to add a testimony — with proper source, with ethical consent basis — they can. The schema is designed to be extended.

---

## Credits

Every quoted testimony belongs to its speaker and the publication that carried their words first. The curation work — schema, structure, product-insight annotation — is released openly so other disaster-preparedness researchers can extend it.

The 50 testimonies in this archive are:

T001 Ahmed Saqar | T002 Yaser Nemmeh | T003 Orhan | T004 Murat Ulucay | T005 Ali Yolli | T006 Ibrahim Aydoğan | T007 Muhammed Sydo | T008 Abeer Zleito (WhatsApp) | T009 Alaattin Başpınar | T010 Mehmet Kasap | T011 Nazime Yalınkılıç (80) | T012 Erhan Hanlıoğlu | T013 Ebru Birişik (22) | T014 Bedriye Coşkun (42) | T015 Vakkas Karaman (39) | T016 Buse Celep | T017 Muhammet Fatih Sarı | T018 Berna Kılıç Sarı | T019 Sevda Kaya | T020 Emre Boz | T021 Gizem İleri (İzmir 2020) | T022 Ahmet Çelik (IHH, K9 Ares) | T023 Sercan Turgut | T024 Özlem Gökçek (1999) | T025 Bahadır Gökçek (1999) | T026 Canan Bayrak (1999) | T027 Alper Okçuoğlu (SMA) | T028 Ali Haydar Koyun | T029 İbrahim Korkmaz | T030 Cennet Kuru (SMA) | T031 Zeynep Büyükardıç | T032 Kamil (17) | T033 Adnan Muhammet Korkut (17) | T034 Miran Gül | T035 Fatma Çalışkan (56) | T036 Gülden Sönmez | T037 Antakya elderly vendor | T038 Eskişehir volunteer | T039 Polis Kemal Çetin | T040 (official statement) | T041 Şadıman Bora (Istanbul 1999) | T042 Nilgün Karamert (1999) | T043 Kadriye Üzen (1999) | T044 Yağmur | T045 Rubble-voice witness (1999) | T046 Antalya firefighter | T047 Masal's mother | T048 9-year-old daughter | T049 Hene Hammeco | T050 Avcılar 20-year voices

50 people. 50 windows. This is the ground truth.
