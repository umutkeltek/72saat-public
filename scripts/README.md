# scripts/

Utilities that aren't part of the core orchestrator / training / PWA
codebases but are useful for verifying or maintaining the repo.

## Files

| File | Purpose |
|---|---|
| `reproduce_t021_kernel.py` | Walks the T021 input through the safety kernel without model weights. Prints a payload matching `evals/live_smoke/t021_AFTER_kernel_wrapped.json` shape. Invoked by `make t021`. |
| `list_sources.py` | Generates `docs/SOURCES.md` from the companion website's `sources.ts` registry (when the website source is checked out next to this repo). Invoked by `make sources`. |
| `validate_data.ts` | Validates policy, prior, guidance, and scenario data against `@72saat/contracts`. Run with `pnpm validate:data`. |
| `_seed_districts.mjs` | One-off script that seeded `data/priors/districts/*.json` from the JICA / IBB source materials. Preserved for provenance. |

## Public-repo hygiene scan

To verify no internal-tooling cruft, ephemeral paths, or absolute paths
re-entered the repo, run:

```bash
make scrub
```

Or directly:

```bash
# Absolute personal paths
grep -rln "/Users/" --include="*.md" --include="*.py" --include="*.sh" \
  --include="*.yaml" --include="*.json" --include="*.ts" --include="*.tsx" .

# Internal AI-assistant attribution
grep -rln "Nexus" --include="*.md" --include="*.yaml" .

# Ephemeral /tmp/ paths in shipping code (the redirect-log comment in
# overnight_sweep.sh is allowed — that's just a usage example)
grep -rln "/tmp/" --include="*.md" --include="*.py" --include="*.sh" .

# SSH operational commands embedded in docs
grep -rln "ssh fedora-pc" --include="*.md" .
```

All four should return zero hits (excluding the
`> /tmp/overnight.log 2>&1 &` redirect example in
`training/overnight_sweep.sh`).
