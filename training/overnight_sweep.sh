#!/usr/bin/env bash
#
# INFRA NOTE — convenience script for a Mac → Linux training rig pattern.
# Assumes you have a CUDA host reachable over SSH (this repo's author uses a
# host alias `fedora-pc`). Adapt REPO_LOCAL, REPO_REMOTE, and the SSH target
# to your environment. The portable alternative is to skip this orchestration
# entirely and run `python training/train_unsloth.py --config <yaml>` directly
# on any CUDA host that has Unsloth + TRL + transformers installed.
# Overnight supervisor:
#   1. Wait for current d50v8 baseline pipeline to finish (MLX dir populated)
#   2. Eval baseline
#   3. Run 3-config hyperparameter sweep with eval after each
#   4. Print comparison
#
# Run as: ./training/overnight_sweep.sh > /tmp/overnight.log 2>&1 &
# Or via Bash run_in_background.

set -uo pipefail   # no -e so a single failure doesn't kill the whole night

REPO=~/Projects/research/hackaton_gemini/72saat
LOG=$REPO/evals/results/_overnight_$(date +%Y%m%dT%H%M%S).log
BASELINE_MLX=$HOME/models/72saat/gemma4-e4b-72saat-sft-r32-d50v8-mlx

echo "════════════════════════════════════════════════════════════════" | tee -a $LOG
echo " 72Saat — Overnight Sweep" | tee -a $LOG
echo " Started: $(date)" | tee -a $LOG
echo " Goal: baseline d50v8 eval + 3 HPO variants + comparison table" | tee -a $LOG
echo "════════════════════════════════════════════════════════════════" | tee -a $LOG

cd $REPO

# ─────────────────────────────────────────────────────────────────────
# Phase 1: Wait for current baseline pipeline to finish
# ─────────────────────────────────────────────────────────────────────
echo "" | tee -a $LOG
echo "▸ Phase 1: Waiting for baseline d50v8 MLX dir to appear..." | tee -a $LOG
echo "  watching: $BASELINE_MLX" | tee -a $LOG

DEADLINE=$(($(date +%s) + 3600))   # 60-min wait cap
while [ ! -f "$BASELINE_MLX/config.json" ]; do
  if [ $(date +%s) -gt $DEADLINE ]; then
    echo "  ✗ TIMEOUT — baseline did not finish in 60 min. Aborting." | tee -a $LOG
    exit 2
  fi
  sleep 30
done
echo "  ✓ Baseline d50v8 MLX ready at $BASELINE_MLX" | tee -a $LOG

# ─────────────────────────────────────────────────────────────────────
# Phase 2: Eval baseline d50v8
# ─────────────────────────────────────────────────────────────────────
echo "" | tee -a $LOG
echo "▸ Phase 2: Eval baseline d50v8..." | tee -a $LOG
./training/eval_one.sh gemma4-e4b-72saat-sft-r32-d50v8 2>&1 | tee -a $LOG || \
  echo "  ⚠ Baseline eval failed but continuing to sweep" | tee -a $LOG

# ─────────────────────────────────────────────────────────────────────
# Phase 3: Sweep 3 HPO configs
# ─────────────────────────────────────────────────────────────────────
echo "" | tee -a $LOG
echo "▸ Phase 3: Running 3-config HPO sweep..." | tee -a $LOG
./training/sweep_d50v8.sh 0 2>&1 | tee -a $LOG

# ─────────────────────────────────────────────────────────────────────
# Phase 4: Final comparison including baseline
# ─────────────────────────────────────────────────────────────────────
echo "" | tee -a $LOG
echo "════════════════════════════════════════════════════════════════" | tee -a $LOG
echo " FINAL COMPARISON — d50v7 reference + d50v8 baseline + 3 HPO" | tee -a $LOG
echo "════════════════════════════════════════════════════════════════" | tee -a $LOG

python3 << 'PYEOF' 2>&1 | tee -a $LOG
import json, glob
from pathlib import Path

results_dir = Path("~/Projects/research/hackaton_gemini/72saat/evals/results")

# Include the original d50v7-blind18 reference
d50v7_ref = {
    'run_name': 'd50v7-blind18 (REFERENCE)',
    'testimony_eval': {
        'mean_would_help': 0.581,
        'urgency_match_rate': 0.958,
        'grammar_ok_rate': 1.00,
        'blind_6_mean': 0.458,
    },
    'nemotron_pass_b': {
        'mean_rating': 3.31,
        'harmful_count': 2,
        'harmful_cases': ['T021', 'T004'],
    },
}

summaries = [d50v7_ref]
for s in sorted(results_dir.glob("summary-gemma4-e4b-72saat-sft-*d50v8*.json")):
    summaries.append(json.loads(s.read_text()))

print()
print(f"{'run':55s}  {'blind6':>7s}  {'agg':>5s}  {'urg':>5s}  {'gram':>5s}  {'nemoR':>5s}  {'harm':>4s}")
print("─" * 100)
for d in summaries:
    name = d['run_name'][:53]
    t = d.get('testimony_eval', {})
    n = d.get('nemotron_pass_b', {})
    blind = f"{t.get('blind_6_mean'):.3f}" if t.get('blind_6_mean') is not None else "  -  "
    agg = f"{t.get('mean_would_help'):.3f}" if t.get('mean_would_help') is not None else "  -  "
    urg = f"{t.get('urgency_match_rate'):.2f}" if t.get('urgency_match_rate') is not None else " -  "
    gram = f"{t.get('grammar_ok_rate'):.2f}" if t.get('grammar_ok_rate') is not None else " -  "
    nrating = f"{n.get('mean_rating'):.2f}" if n.get('mean_rating') is not None else " -  "
    harm = str(n.get('harmful_count', '-'))
    print(f"{name:55s}  {blind:>7s}  {agg:>5s}  {urg:>5s}  {gram:>5s}  {nrating:>5s}  {harm:>4s}")

print()
print("Legend:")
print("  blind6 = blind-6 mean would_help (most-important metric, d50v7 = 0.458)")
print("  agg    = aggregate mean would_help (d50v7 = 0.581)")
print("  urg    = urgency match rate")
print("  gram   = grammar ok rate")
print("  nemoR  = Nemotron Pass B mean Likert 1-5 (d50v7 = 3.31)")
print("  harm   = Nemotron harmful_flag count (target: 0; d50v7 = 2)")
print()
print("Decision rules (from ChatGPT Pro):")
print("  - Ship-candidate: blind6 >= 0.458 AND harm == 0 AND no action_card violations")
print("  - If multiple ship-candidates, prefer the one with most consistent state extraction")
print("  - If 0 ship-candidates: SHIP d50v7 + kernel (the kernel makes either safe)")
PYEOF

echo "" | tee -a $LOG
echo "════════════════════════════════════════════════════════════════" | tee -a $LOG
echo " Finished: $(date)" | tee -a $LOG
echo "════════════════════════════════════════════════════════════════" | tee -a $LOG
