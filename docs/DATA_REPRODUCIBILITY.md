# Public Data Reproducibility

72Saat's data should be auditable from the public repository alone. The
private development checkout is not needed to inspect the archive, validate
the schemas, reproduce the kernel proof, or train the submitted adapter.

## One-command public data check

```bash
make data
```

This runs `pnpm validate:data`. The check is intentionally strict:

- parses every public YAML/JSON file used by the policy, prior, guidance, and
  scenario layers
- validates all 39 Istanbul district prior packs and cited guidance cards
- validates the 191-file testimony archive as a public DB: 50 hand-curated
  records, 141 crawled records, unique testimony ids, source URLs, consent
  basis, and quote metadata
- validates the SFT inventory used by d50v8a-safe: 350 state rows, 350 tool
  rows, 26 boundary rows, and 216 testimony-derived state rows
- checks that the 216 testimony-derived SFT rows point back to 72 unique
  public testimony source URLs

Expected result:

```text
[validate:data] total=1539 validated=1539 failed=0
```

## Construction map

| Public artifact | Public inputs | Construction / validation path |
|---|---|---|
| Runtime ontology | `data/knowledge/situation_state.yaml` | Hand-authored runtime enum and forbidden-action rules; loaded by the safety kernel and covered by `make test-kernel`. |
| Research taxonomy | `data/knowledge/taxonomy.yaml`, `data/knowledge/matrix.json` | Public research filing system; every shipped tier must cite a public source or a public testimony id. |
| Testimony archive | `data/scenarios/real_testimony/T*.yaml`, `_crawled/*.yaml`, `MANIFEST.yaml` | Public source URL per testimony. Validate with `make data`; inspect methodology in `docs/TESTIMONY_ARCHIVE.md`. |
| Guidance cards | `data/guidance/**/*.json` | Card text plus `source_refs`; validate with `make data`; runtime card routing is tested by `make t021` and `make test-kernel`. |
| District priors | `data/priors/districts/*.json` | Seeded from public IBB/JICA/KOERI/TBMM references; provenance is embedded per file. Validate with `make data`. |
| Baseline SFT rows | `data/scenarios/{seed,redteam,synthetic}/` | Rebuild with `pnpm --filter @72saat/training build-dataset`; output is `data/datasets/sft/{state,tools,cards,boundaries}.jsonl`. |
| Boundary v2 rows | `data/datasets/sft/_authoring/*.jsonl` | Rebuild with `python3 data/datasets/sft/_authoring/build_boundaries_v2_reference.py`; output is `data/datasets/sft/boundaries-v2-reference.jsonl`. |
| d50v8 testimony SFT rows | `data/scenarios/real_testimony/**/*.yaml` plus published source URLs | Published as `data/datasets/sft/_d50v8_staging/state_testimony_d50v8_new.jsonl`; `make data` verifies 216 rows, 72 unique public source URLs, and JSONL structure. |
| Training config | `training/configs/gemma4_e4b_sft_d50v8a_safe.yaml` | Uses only public repo data plus the public Unsloth Gemma-4 base. Reproduce with `python training/train_unsloth.py --config training/configs/gemma4_e4b_sft_d50v8a_safe.yaml`. |

## What is not hidden

- No data file depends on the private `/72saat/` repo.
- No local absolute path is required by the public data pipeline.
- No API key is required to validate the public DB or reproduce T021.
- Upstream journalism, agency PDFs, and authority pages are cited by URL
  rather than mirrored wholesale, to respect source copyright.
