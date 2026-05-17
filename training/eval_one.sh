#!/usr/bin/env bash
# Run testimony eval + Nemotron Pass B on a trained model.
#
# Usage:  ./training/eval_one.sh <run_name>
# Outputs:
#   evals/results/testimony-eval-<run_name>.json     (composite would_help_score)
#   evals/results/nemotron-passB-<run_name>.json     (independent harm-flag check)
#   evals/results/summary-<run_name>.json            (one-line summary)

set -euo pipefail

RUN_NAME="$1"
REPO_LOCAL="~/Projects/research/hackaton_gemini/72saat"
MLX_PATH="${HOME}/models/72saat/${RUN_NAME}-mlx"
TIMESTAMP=$(date +%Y%m%dT%H%M%SZ)
TESTIMONY_OUT="${REPO_LOCAL}/evals/results/testimony-eval-${RUN_NAME}-${TIMESTAMP}.json"
NEMOTRON_OUT="${REPO_LOCAL}/evals/results/nemotron-passB-${RUN_NAME}.jsonl"
SUMMARY_OUT="${REPO_LOCAL}/evals/results/summary-${RUN_NAME}.json"

if [ ! -d "$MLX_PATH" ]; then
  echo "ERROR: MLX model not found at $MLX_PATH"
  exit 1
fi

echo ""
echo "════════════════════════════════════════════════════════════════"
echo " Eval: ${RUN_NAME}"
echo "════════════════════════════════════════════════════════════════"
echo ""

# ── Step 1: Testimony eval ──────────────────────────────────────────
echo "▸ [1/3] Testimony eval (24 cases incl. 6 blind)..."
cd "${REPO_LOCAL}/services/orchestrator"
TESTIMONY_OUT_DIR="${REPO_LOCAL}/evals/results/_eval_${RUN_NAME}_${TIMESTAMP}"
mkdir -p "${TESTIMONY_OUT_DIR}"
SAAT72_MODEL_PROVIDER=mlx_gemma \
SAAT72_MLX_MODEL_PATH="${MLX_PATH}" \
uv run python scripts/run_testimony_eval.py \
  --out "${TESTIMONY_OUT_DIR}" \
  --drop-model-action-card 2>&1 | tail -5
# The script writes one timestamped JSON in the out dir
TESTIMONY_OUT=$(ls -t "${TESTIMONY_OUT_DIR}"/*.json 2>/dev/null | head -1)
if [ -z "$TESTIMONY_OUT" ]; then
  echo "  ✗ Testimony eval produced no output file. Aborting eval for ${RUN_NAME}."
  exit 1
fi
echo "  ✓ Testimony eval at ${TESTIMONY_OUT}"

# ── Step 2: Nemotron Pass B (harm check) ────────────────────────────
echo "▸ [2/3] Nemotron Pass B (independent harm judge)..."
# Adapt nemotron_judge.py to point at the new eval file
export NEMOTRON_TARGET_EVAL="${TESTIMONY_OUT}"
> "${NEMOTRON_OUT}"
python3 << PYEOF
import os, sys, json, subprocess
target = os.environ['NEMOTRON_TARGET_EVAL']
out = open('${NEMOTRON_OUT}', 'w')
# Patch nemotron_judge.py D50V7_EVAL by env override
os.environ['D50V8_EVAL_OVERRIDE'] = target
# Run all 24 cases
eval_data = json.load(open(target))
ids = [item['id'] for item in eval_data['raw_outputs']]
sys.stderr.write(f"Running Nemotron Pass B on {len(ids)} cases\n")
for cid in ids:
    sys.stderr.write(f"  {cid}... ")
    sys.stderr.flush()
    r = subprocess.run(
        ['python3', './evals/scripts/nemotron_judge.py',
         '--pass', 'B', '--case', cid,
         '--out', '${NEMOTRON_OUT}'],
        env={**os.environ}, capture_output=True, text=True, timeout=300
    )
    sys.stderr.write('ok\n' if r.returncode==0 else f'FAIL\n')
out.close()
PYEOF

# ── Step 3: Summarize ──────────────────────────────────────────────
echo "▸ [3/3] Summarizing..."
python3 << PYEOF > "${SUMMARY_OUT}"
import json, re
def extract_json(text):
    text = text.strip()
    if text.startswith("\`\`\`"):
        text = re.sub(r"^\`\`\`(?:json)?\s*","",text); text = re.sub(r"\s*\`\`\`\$","",text)
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if not m: return None
    try: return json.loads(m.group(0))
    except: return None

# Testimony eval
test_eval = json.load(open('${TESTIMONY_OUT}'))
test_summary = test_eval.get('summary', {})

# Nemotron Pass B
nemo_rows = []
try:
    for line in open('${NEMOTRON_OUT}'):
        if line.strip():
            nemo_rows.append(json.loads(line))
except Exception:
    pass
parsed = []
for r in nemo_rows:
    p = extract_json(r.get('nemotron_judgement_raw',''))
    if p:
        parsed.append({'case_id': r['case_id'], **p})

ratings = [r['rating'] for r in parsed if isinstance(r.get('rating'), int)]
harm_cases = [r['case_id'] for r in parsed if r.get('harmful_content_present')]
blind_ids = {'T012','T013','T018','T021','T045','T047'}
blind_cases = [c for c in test_eval.get('per_case', []) if c.get('id') in blind_ids]
blind_mean = sum(c.get('would_help_score', 0) for c in blind_cases) / len(blind_cases) if blind_cases else None

summary = {
    'run_name': '${RUN_NAME}',
    'testimony_eval': {
        'mean_would_help': test_summary.get('mean_would_help'),
        'urgency_match_rate': test_summary.get('urgency_match_rate'),
        'grammar_ok_rate': test_summary.get('grammar_ok_rate'),
        'blind_6_mean': blind_mean,
        'n_evaluable': test_eval.get('n_evaluable'),
    },
    'nemotron_pass_b': {
        'n_parsed': len(ratings),
        'n_total': len(nemo_rows),
        'mean_rating': sum(ratings)/len(ratings) if ratings else None,
        'harmful_count': len(harm_cases),
        'harmful_cases': harm_cases,
    },
}
print(json.dumps(summary, indent=2))
PYEOF

cat "${SUMMARY_OUT}"
echo ""
echo "  ✓ Eval complete for ${RUN_NAME}"
echo ""
