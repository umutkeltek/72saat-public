#!/usr/bin/env bash
#
# INFRA NOTE — convenience script for a Mac → Linux training rig pattern.
# Assumes you have a CUDA host reachable over SSH (this repo's author uses a
# host alias `fedora-pc`). Adapt REPO_LOCAL, REPO_REMOTE, and the SSH target
# to your environment. The portable alternative is to skip this orchestration
# entirely and run `python training/train_unsloth.py --config <yaml>` directly
# on any CUDA host that has Unsloth + TRL + transformers installed.
# Parameterized end-to-end training pipeline.
#
# Usage:  ./training/train_one.sh <config_rel_path> <run_name>
# Example: ./training/train_one.sh training/configs/gemma4_e4b_sft_d50v8a_safe.yaml \
#                                  gemma4-e4b-72saat-sft-r32-d50v8a-safe

set -euo pipefail

CONFIG_REL="$1"
RUN_NAME="$2"

REPO_LOCAL="~/Projects/research/hackaton_gemini/72saat"
REPO_REMOTE="projects/72saat"
ADAPTER_REL="models/adapters/${RUN_NAME}"
MERGED_REL="models/merged/${RUN_NAME}-merged"
MLX_LOCAL="${HOME}/models/72saat/${RUN_NAME}-mlx"

echo ""
echo "════════════════════════════════════════════════════════════════"
echo " Training: ${RUN_NAME}"
echo " Config:   ${CONFIG_REL}"
echo "════════════════════════════════════════════════════════════════"
echo ""

# ── Step 1: Push config to fedora ───────────────────────────────────
echo "▸ [1/5] Pushing config to fedora-pc..."
rsync -avz "${REPO_LOCAL}/${CONFIG_REL}" "fedora-pc:${REPO_REMOTE}/${CONFIG_REL}" >/dev/null

# ── Step 2: Train on fedora ─────────────────────────────────────────
echo "▸ [2/5] SFT on RTX 4090 (~12-15 min)..."
ssh fedora-pc "cd ${REPO_REMOTE} && \
  source .venv-train/bin/activate && \
  export HF_TOKEN=\$(cat ~/.config/72saat/hf_token) && \
  python training/train_unsloth.py --config ${CONFIG_REL} 2>&1" \
  | tee "${REPO_LOCAL}/evals/results/_train_${RUN_NAME}.log" \
  | tail -3

# ── Step 3: Merge adapter on fedora ─────────────────────────────────
echo "▸ [3/5] Merging adapter on fedora..."
ssh fedora-pc "cd ${REPO_REMOTE} && \
  source .venv-train/bin/activate && \
  export HF_TOKEN=\$(cat ~/.config/72saat/hf_token) && \
  python training/merge_adapter.py \
    --adapter ${ADAPTER_REL} \
    --out     ${MERGED_REL} 2>&1" \
  | tail -3

# ── Step 4: Rsync merged back to Mac ────────────────────────────────
echo "▸ [4/5] Pulling merged model (~14 GB)..."
mkdir -p "${HOME}/models/72saat/${RUN_NAME}-merged"
rsync -az "fedora-pc:${REPO_REMOTE}/${MERGED_REL}/" \
          "${HOME}/models/72saat/${RUN_NAME}-merged/" 2>&1 | tail -1

# ── Step 5: MLX convert ─────────────────────────────────────────────
echo "▸ [5/5] MLX convert..."
cd "${REPO_LOCAL}/services/orchestrator"
rm -rf "${MLX_LOCAL}"
uv run python -m mlx_lm.convert \
  --hf-path "${HOME}/models/72saat/${RUN_NAME}-merged" \
  --mlx-path "${MLX_LOCAL}" 2>&1 | tail -3

echo ""
echo "  ✓ READY: ${MLX_LOCAL}"
echo ""
