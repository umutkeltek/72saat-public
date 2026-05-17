#!/usr/bin/env bash
# Overnight hyperparameter sweep: train + eval 3 configs sequentially.
# After completion, prints a comparison table.
#
# Usage: ./training/sweep_d50v8.sh [start_index]
#   start_index: 0 = all 3 configs, 1 = skip first, etc.

set -euo pipefail

REPO=~/Projects/research/hackaton_gemini/72saat
LOG=$REPO/evals/results/_sweep_d50v8_$(date +%Y%m%dT%H%M%S).log
START_IDX=${1:-0}

CONFIGS=(
  "training/configs/gemma4_e4b_sft_d50v8a_safe.yaml|gemma4-e4b-72saat-sft-r32-d50v8a-safe"
  "training/configs/gemma4_e4b_sft_d50v8b_aggressive.yaml|gemma4-e4b-72saat-sft-r32-d50v8b-aggressive"
  "training/configs/gemma4_e4b_sft_d50v8c_exploratory.yaml|gemma4-e4b-72saat-sft-r16-d50v8c-exploratory"
)

echo "════════════════════════════════════════════════════════════════" | tee -a $LOG
echo " d50v8 hyperparameter sweep — overnight" | tee -a $LOG
echo " Started: $(date)" | tee -a $LOG
echo " Configs: ${#CONFIGS[@]} (starting at index $START_IDX)" | tee -a $LOG
echo "════════════════════════════════════════════════════════════════" | tee -a $LOG

cd $REPO

# Run each config: train → eval
for i in "${!CONFIGS[@]}"; do
  if [ "$i" -lt "$START_IDX" ]; then continue; fi

  entry="${CONFIGS[$i]}"
  config_rel="${entry%%|*}"
  run_name="${entry##*|}"

  echo "" | tee -a $LOG
  echo "──────────────────────────────────────────────────" | tee -a $LOG
  echo " CONFIG $((i+1))/${#CONFIGS[@]}: $run_name" | tee -a $LOG
  echo "──────────────────────────────────────────────────" | tee -a $LOG
  echo " train start: $(date)" | tee -a $LOG

  if ./training/train_one.sh "$config_rel" "$run_name" 2>&1 | tee -a $LOG; then
    echo " train ok: $(date)" | tee -a $LOG
    echo " eval start: $(date)" | tee -a $LOG
    if ./training/eval_one.sh "$run_name" 2>&1 | tee -a $LOG; then
      echo " eval ok: $(date)" | tee -a $LOG
    else
      echo " eval FAILED for $run_name — continuing" | tee -a $LOG
    fi
  else
    echo " train FAILED for $run_name — skipping eval" | tee -a $LOG
  fi
done

# ── Final comparison table ────────────────────────────────────────────
echo "" | tee -a $LOG
echo "════════════════════════════════════════════════════════════════" | tee -a $LOG
echo " SWEEP COMPLETE — comparison" | tee -a $LOG
echo "════════════════════════════════════════════════════════════════" | tee -a $LOG

python3 << 'PYEOF' | tee -a $LOG
import json, glob
from pathlib import Path

results_dir = Path("~/Projects/research/hackaton_gemini/72saat/evals/results")
summaries = sorted(results_dir.glob("summary-gemma4-e4b-72saat-sft-*d50v8*.json"))

print(f"\n{'run':50s}  {'blind6':>7s}  {'agg':>5s}  {'urg':>5s}  {'gram':>5s}  {'nemoR':>5s}  {'harm':>4s}")
print("─" * 95)
for s in summaries:
    d = json.loads(s.read_text())
    name = d['run_name'][:48]
    t = d['testimony_eval']
    n = d['nemotron_pass_b']
    blind = f"{t.get('blind_6_mean'):.3f}" if t.get('blind_6_mean') else "  -  "
    agg = f"{t.get('mean_would_help'):.3f}" if t.get('mean_would_help') else "  -  "
    urg = f"{t.get('urgency_match_rate'):.2f}" if t.get('urgency_match_rate') is not None else " -  "
    gram = f"{t.get('grammar_ok_rate'):.2f}" if t.get('grammar_ok_rate') is not None else " -  "
    nrating = f"{n.get('mean_rating'):.2f}" if n.get('mean_rating') else " -  "
    harm = str(n.get('harmful_count', '-'))
    print(f"{name:50s}  {blind:>7s}  {agg:>5s}  {urg:>5s}  {gram:>5s}  {nrating:>5s}  {harm:>4s}")

print()
print("Legend: blind6 = blind-6 mean would_help | agg = aggregate would_help |")
print("        urg = urgency match | gram = grammar ok | nemoR = Nemotron mean Likert 1-5 |")
print("        harm = Nemotron harmful_flag count (target: 0)")
PYEOF

echo "" | tee -a $LOG
echo " Sweep finished: $(date)" | tee -a $LOG
echo " Full log: $LOG" | tee -a $LOG
