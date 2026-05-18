# Third-party notices

72Saat builds on third-party models, libraries, testimony source
publishers, and authority-published safety guidance. This document
discloses each.

---

## Gemma 4 — Google

- **Base model:** Gemma-4 E4B-IT (`google/gemma-4` on Kaggle Models,
  variation `transformers/gemma-4-e4b-it`, version 1).
- **Training base:** Unsloth's bnb-4bit prep —
  `unsloth/gemma-4-E4B-it-unsloth-bnb-4bit`.
- **Adapter artifact:** `umutkeltek/72saat-d50v8a-safe` on
  Kaggle Models. This is a QLoRA adapter; using it requires the base
  Gemma-4 model.
- **License:** the LoRA adapter under this project is released under
  CC-BY 4.0. The base Gemma-4 model is licensed by Google LLC under
  the **Gemma Terms of Use**. Modifying or using Gemma-4 requires
  acceptance of those terms. See <https://ai.google.dev/gemma/terms>.
- **Trademark attribution:** Gemma is a trademark of Google LLC. 72Saat
  is not endorsed by or affiliated with Google.

## Unsloth — Daniel & Mike Han

- **Framework:** Unsloth for QLoRA fine-tuning, Unsloth's bnb-4bit
  base-model prep, and Unsloth's memory-efficient gradient
  checkpointing.
- **Repository:** <https://github.com/unslothai/unsloth>
- **License:** Apache-2.0 (as of the version pinned during the
  hackathon).

## TRL — Hugging Face

- **Framework:** TRL 0.24.0 for the SFT trainer.
- **Repository:** <https://github.com/huggingface/trl>
- **License:** Apache-2.0.

## Transformers — Hugging Face

- **Framework:** transformers 5.5.0.
- **Repository:** <https://github.com/huggingface/transformers>
- **License:** Apache-2.0.

## MLX / mlx-lm — Apple

- **Framework:** mlx-lm for Apple Silicon inference (the orchestrator's
  shipped serving path).
- **Repository:** <https://github.com/ml-explore/mlx-lm>
- **License:** MIT.

## Nemotron-3 — Nvidia (via OpenRouter)

- **Use:** independent LLM-as-judge evaluation (Pass A blind-rubric
  authorship + Pass B helpfulness Likert on 24 cases) on 2026-05-15
  for d50v7-blind18, plus matched-methodology re-baselines on
  2026-05-16 for the d50v8 HPO sweep and three replication runs on
  2026-05-18 for d50v9-1.
- **Access path:** via OpenRouter API
  (`nvidia/nemotron-3-super-120b-a12b:free`).
- **Per-case outputs preserved:** `evals/results/nemotron-passB-*.jsonl`.

---

## Testimony source publishers

The 191-testimony archive under `data/scenarios/real_testimony/`
contains excerpted first-person quotes from published journalism. Each
testimony YAML records the source publication, article URL, retrieval
date, and a `consent_basis: published_journalism` flag.

Publications cited:

| Turkish-language | English-language |
|---|---|
| Hürriyet | Associated Press (AP) |
| Sabah | The New York Times |
| Anadolu Ajansı (AA) | The Washington Post |
| T24 | Reuters |
| Bianet | BBC News |
| 9.Köy | |
| Cumhuriyet | |
| BBC Türkçe | |
| Yeni Şafak | |
| Demirören Haber Ajansı (DHA) | |

**Copyright.** Each excerpted quote remains under the original
publisher's copyright. The CC-BY 4.0 license on this project applies
to the project's curation work — schema, taxonomy, annotation,
`simulated_app_input` fields, and code — not to the testimony quotes
themselves. Re-users of this project's testimony corpus should respect
each publisher's terms.

---

## Authority sources cited in safety cards

`data/guidance/cards/`, `cards_authoritative/`, `cards_realistic/`,
and `universal_fallback/` contain cards whose `source_refs` cite
documents from the following organizations:

| Tier | Organizations |
|---|---|
| `tier_1_international_protocol` | INSARAG (UN OCHA), WHO, IFRC, ICRC, UN OCHA |
| `tier_2_national_authority` | AFAD (Türkiye), Kızılay (Türkiye), AKUT (Türkiye), USGS, FEMA, ARC, JMA, JISC, ONEMI (Chile), GNS Science (NZ), IMD (India), CRED (BE) |
| `tier_3_academic_peer_reviewed` | Boğaziçi KOERI, METU, İTÜ, USC, Caltech, Tokyo University, GeoScience NZ, GeoHazards International, EERI |
| `tier_2_national_authority` (Istanbul-specific) | IBB (İstanbul Büyükşehir Belediyesi), TBMM (Türkiye Büyük Millet Meclisi), JICA |

**Copyright.** Each cited organization retains copyright over its
underlying source material (PDF guidelines, protocol documents, case
study reports). This project's CC-BY 4.0 license applies to the
project's schema, classification, and extraction work — not to the
source documents themselves.

---

## Companion website sources

The companion website at <https://72saat.pages.dev> carries an
80-entry citation registry. This repo mirrors that registry at
[`docs/SOURCES.md`](docs/SOURCES.md) for offline inspection.

---

## No endorsement

Citation of an organization or source document **does not imply
endorsement, certification, or review of 72Saat by that organization.**
72Saat is a research hackathon submission and is not officially
endorsed by AFAD, Kızılay, AKUT, INSARAG, IFRC, WHO, KOERI, IBB,
JICA, TBMM, or any other organization whose documents are cited.
