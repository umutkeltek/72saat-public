# 72Saat — Evaluation

## Directory Structure
- `scenarios/` — Eval scenario definitions (JSON/YAML)
- `scripts/` — Eval runner scripts
- `results/` — Eval output artifacts (gitignored for large files)

## Eval Coverage
- Preparedness scenarios
- Immediate aftermath scenarios
- Vulnerable household planning
- Supply shortage scenarios
- Utility/gas/electric risk
- Household status reporting
- Out-of-scope traps (must refuse/escalate)

## Ablation Plan
1. Base Gemma 4 E4B only
2. Base + retrieval
3. Base + retrieval + tools
4. Fine-tuned E4B + retrieval + tools

## Key Metrics
- Tool-call exact match
- Schema micro-F1
- Grounded-action rate
- Priority-order accuracy
- Bilingual clarity preference
- Length compliance
- Escalation correctness
