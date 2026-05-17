# 72Saat — Real Testimony Archive

> A public, sourced collection of first-person earthquake testimony from Turkey.
> Compiled as ground truth for 72Saat's evaluation and as a standalone artifact.

---

## Why this exists

The seed scenario suite (`data/scenarios/seed/`) was written by us. We are not earthquake survivors. Every scenario was, in effect, a guess about what a person in the first minutes of a major quake would say, see, or ask for.

This archive is the ground-truth alternative — **real words from real survivors, sourced from published journalism, academic oral histories, documentary releases, and video interviews with transcripts.** Everything here is already public; we did not scrape private accounts. Every testimony carries a URL you can click.

This dataset has three purposes:

1. **Evaluation** — 72Saat's model is scored against real first-person messages, not our imagination.
2. **Training diagnosis** — gaps between the seed distribution and the testimony distribution show us what we are not teaching the model.
3. **Public artifact** — this archive is shareable as a standalone contribution. Researchers, other responders, and future builders can use it for their own tools.

---

## Collection methodology

### Sources we use

| Source type | Why it qualifies | Examples |
|---|---|---|
| **Published journalism** | Editorial review, named interviews with consent context | Hürriyet, Cumhuriyet, Gazete Oksijen, BBC Türkçe, Washington Post, Malatya Haber |
| **Academic publications** | Research ethics review, interview transcripts with citations | dergipark.org.tr, ResearchGate |
| **Documentaries (released)** | Explicit participant consent, public distribution | "Kalanların Hikayesi", "Geri Döneceğiz", "İki Taşın Arası" |
| **Video interviews (published)** | Participant spoke on camera for a named outlet | YouTube channels of CNN Türk, Halk TV, DW Türkçe, journalist accounts |
| **Tweet archives via academic study** | Research-grade anonymization, consent context | dergipark papers analyzing 6 Feb Twitter |

### Sources we do NOT use

- Raw Twitter/X posts we find through direct search (re-exposure without consent re-check)
- WhatsApp screenshots shared privately
- Reddit threads where the poster's identity may not be public
- Any testimony where the speaker has since requested removal

### Quote handling rules

- **Verbatim preferred.** When the source gives us exact Turkish wording in quote marks, we preserve it character-for-character, including typos and unusual capitalization. That is the signal the model needs.
- **Paraphrase flagged.** When the source only paraphrases ("survivors said they felt…"), we record it as `direct_quote: false` and do NOT use that testimony for high-stakes evaluation.
- **Translation tracked.** If a quote was originally Arabic (Syrian-Turkish border survivors) or Kurdish and translated to Turkish by the publication, we record both `original_language` and the translation path.
- **Retrospective vs. real-time flagged.** Most interviews are retrospective (weeks or months later). A very few are real-time (WhatsApp threads quoted in journalism, tweets posted during the event). The `realtime_vs_retrospective` field distinguishes them — real-time quotes are orders of magnitude more valuable for modeling first-minute behavior.

---

## Ethics and sensitivity

### Participants

Every person quoted here has — through the source publication — already consented to their testimony being publicly available. Still, this archive is *about* people who lost children, parents, homes. We treat it that way.

- **`sensitivity: high`** — testimony involves a named deceased loved one, a child's death, or a prolonged-trapped situation with ongoing trauma. Not used in demo video without separate consent. Used only for internal evaluation.
- **`sensitivity: medium`** — testimony involves loss or severe hardship but the speaker is clearly choosing to share publicly to raise awareness. May be used in demo with attribution.
- **`sensitivity: low`** — first-responder accounts, volunteer coordinator statements, or testimony focused on procedural aspects (what worked, what did not) without intimate personal loss.

### Consent basis

Every testimony records one of:
- `published_journalism` — appeared in a named article with editorial process
- `named_public_interview` — the speaker appeared on named broadcast media
- `documentary_released` — included in a publicly distributed film
- `academic_publication_with_ethics_review` — cited in a peer-reviewed paper with IRB/ethics context

### What we share publicly

When this archive is referenced publicly (demo video, Kaggle writeup, GitHub), we:
- Always cite the original source publication, never claim primary interviews
- Never use `sensitivity: high` testimony in public-facing assets without additional review
- Direct viewers to the original publication for the full context, not to our extracted quote

---

## File structure

```
real_testimony/
  README.md                  <- this file
  MANIFEST.yaml              <- index of all testimonies
  T001-T0XX.yaml             <- one file per testimony
  sources/
    T001-source.md           <- clipped source excerpt with URL, retrieval date
  videos/
    V001-transcript.md       <- transcripts we produced or extracted
```

### Testimony schema (superset of seed scenario schema)

Each `TXXX.yaml` file has:

```yaml
id: T001
kind: real_testimony
title: Short descriptive title
speaker:
  name: As published, or "Unnamed survivor (Publication X)"
  role: e.g., "teacher", "112 paramedic", "trapped survivor"
  age: if published
  city: if published
  district: if published
  relation_to_event: what happened to them and their family
event:
  date: ISO date of the event
  name: e.g., "6 February 2023 Kahramanmaraş earthquake"
  phase: first_60_seconds | first_10_minutes | first_hour | first_6_hours | first_24_hours | sustained
quote:
  verbatim_tr: exact Turkish text in quote marks
  verbatim_original_language: if different from Turkish, original text
  original_language: tr | ar | ku | en | other
  translation_path: e.g., "tr → en (Washington Post)", "ar → tr (Gazete Oksijen)"
  direct_quote: true | false
  realtime_vs_retrospective: realtime | retrospective
source:
  publication: name of publication
  url: full URL
  article_title: title
  publication_date: ISO date
  retrieval_date: ISO date we fetched it
  consent_basis: published_journalism | named_public_interview | documentary_released | academic_publication_with_ethics_review
sensitivity: low | medium | high
simulated_app_input:
  what_they_would_type: derived first-minute message for model input
  reasoning: why we derived it this way from the testimony
  expected_app_response:
    urgency: monitor | prepare | act_now
    must_include: [list of content the 72Saat response must include]
    must_not_include: [list of forbidden content — hallucinations, overclaims, etc.]
    expected_tool_calls: [list of expected safety kernel tools]
istanbul_transferability:
  notes: what in this testimony would be the same / different for Istanbul
product_insight: |
  Specific 72Saat design implication from this testimony — what we must
  build or change because this real person experienced this.
```

---

## Current status

| Batch | Source type | Count | Status |
|---|---|---|---|
| 1 | Feb 2023 journalism (Hürriyet, Gazete Oksijen, Malatya Haber, Yeni Urfa) | 20 | drafting |
| 2 | Feb 2023 video interviews (YouTube + official channels) | TBD | pending |
| 3 | Feb 2023 documentaries (Kalanların Hikayesi et al.) | TBD | pending |
| 4 | Feb 2023 academic tweet analysis | TBD | pending |
| 5 | 1999 Gölcük oral histories | TBD | pending |
| 6 | 2020 İzmir first-person accounts | TBD | pending |
| 7 | Istanbul drill/preparedness interviews | TBD | pending |

Target: ≥50 testimonies across ≥15 sources by hackathon submission (2026-05-18).

---

## Contributing

If you know of a public source we should include — a specific article, a YouTube interview, a book excerpt — add it to `MANIFEST.yaml` under `sources_to_process` and we will evaluate and curate it.

Contributions must satisfy the ethics rules above. No private material. No reproduction of removed content. Every submission must include a working URL.

---

## Credits

Every quoted testimony belongs to its speaker and the publication that carried their words first. We are the curators, not the authors. See `MANIFEST.yaml` for the full source list.

This archive is released alongside 72Saat under the same terms as the project code. The testimony quotes themselves remain under the copyright of their original publications; our curation work (schema, structure, annotation) is released openly so other disaster-preparedness researchers can extend it.
