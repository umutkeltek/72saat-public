# 72Saat — Makefile
#
# One-command paths for judges to reproduce the central claims.
# See docs/REPRODUCIBILITY.md for the long-form guide.

.PHONY: help test test-kernel t021 api-smoke web sources data scrub

help:
	@echo "72Saat — make targets"
	@echo ""
	@echo "  make t021         Reproduce the T021 kernel-only path (no model weights)"
	@echo "  make test-kernel  Run the 20 kernel-specific tests"
	@echo "  make test         Run the full 119-test orchestrator suite"
	@echo "  make api-smoke    Boot the orchestrator at 127.0.0.1:8000 (kernel-only)"
	@echo "  make web          Run the React PWA at http://localhost:5173"
	@echo "  make sources      Regenerate docs/SOURCES.md from the companion-site registry"
	@echo "  make data         Validate public data inventory + SFT provenance"
	@echo "  make scrub        Run the public-repo hygiene scan"

t021:
	cd services/orchestrator && uv run python ../../scripts/reproduce_t021_kernel.py

test-kernel:
	cd services/orchestrator && uv run pytest -q \
	  tests/test_t021_kernel.py \
	  tests/test_safety_wrapped_t021.py \
	  tests/test_agent_api_safety.py

test:
	cd services/orchestrator && uv run pytest -q

api-smoke:
	cd services/orchestrator && \
	  SAAT72_MODEL_PROVIDER=none \
	  uv run uvicorn orchestrator.app:app --host 127.0.0.1 --port 8000

web:
	pnpm install
	pnpm --filter @72saat/web dev

sources:
	python3 scripts/list_sources.py

data:
	pnpm validate:data

scrub:
	@echo "── scanning for absolute paths, dead refs, internal attributions ──"
	@! grep -rln "/Users/" --exclude-dir=scripts --exclude-dir=node_modules --exclude-dir=.venv \
	     --include="*.md" --include="*.py" --include="*.sh" \
	     --include="*.yaml" --include="*.json" --include="*.ts" --include="*.tsx" . \
	     2>/dev/null || (echo "  ❌ absolute /Users/ paths found"; exit 1)
	@! grep -rln "Nexus" --exclude-dir=scripts --exclude-dir=node_modules --exclude-dir=.venv \
	     --include="*.md" --include="*.yaml" . 2>/dev/null \
	     || (echo "  ❌ Nexus attribution found"; exit 1)
	@echo "  ✓ scrub clean"
