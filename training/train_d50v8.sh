#!/usr/bin/env bash
#
# INFRA NOTE — convenience script for a Mac → Linux training rig pattern.
# Assumes you have a CUDA host reachable over SSH (this repo's author uses a
# host alias `fedora-pc`). Adapt REPO_LOCAL, REPO_REMOTE, and the SSH target
# to your environment. The portable alternative is to skip this orchestration
# entirely and run `python training/train_unsloth.py --config <yaml>` directly
# on any CUDA host that has Unsloth + TRL + transformers installed.
# Train d50v8 end-to-end: Mac → fedora-pc → SFT → merge → rsync → MLX.
#
# Run from the repo root:
#   ./training/train_d50v8.sh
#
# Prereqs:
#   - fedora-pc reachable via SSH
#   - ~/projects/72saat on fedora exists with .venv-train and HF_TOKEN configured
#   - mlx_lm installed in the orchestrator's uv env
#
# Expected wall time: ~30-45 min (rsync ~2 min, training ~20-25 min, merge ~3 min,
# rsync back ~5 min, MLX convert ~5 min).

set -euo pipefail

REPO_LOCAL="~/Projects/research/hackaton_gemini/72saat"
REPO_REMOTE="projects/72saat"
RUN_NAME="gemma4-e4b-72saat-sft-r32-d50v8"
CONFIG_REL="training/configs/gemma4_e4b_sft_d50v8.yaml"
ADAPTER_REL="models/adapters/${RUN_NAME}"
MERGED_REL="models/merged/${RUN_NAME}-merged"
MLX_LOCAL="${HOME}/models/72saat/${RUN_NAME}-mlx"

echo "════════════════════════════════════════════════════════════════"
echo " d50v8 Training Pipeline"
echo "════════════════════════════════════════════════════════════════"
echo ""

# ─────────────────────────────────────────────────────────────────────
# Step 1 — Rsync new data + config to fedora
# ─────────────────────────────────────────────────────────────────────
echo "▸ Step 1/5: Pushing new SFT data + config to fedora-pc..."
rsync -avz --progress \
  "${REPO_LOCAL}/data/datasets/sft/_d50v8_staging/" \
  "fedora-pc:${REPO_REMOTE}/data/datasets/sft/_d50v8_staging/"
rsync -avz --progress \
  "${REPO_LOCAL}/${CONFIG_REL}" \
  "fedora-pc:${REPO_REMOTE}/${CONFIG_REL}"

# Also push the training script in case it changed
rsync -avz --progress \
  "${REPO_LOCAL}/training/train_unsloth.py" \
  "fedora-pc:${REPO_REMOTE}/training/train_unsloth.py"
rsync -avz --progress \
  "${REPO_LOCAL}/training/merge_adapter.py" \
  "fedora-pc:${REPO_REMOTE}/training/merge_adapter.py"

echo "  ✓ data + config staged on fedora"
echo ""

# ─────────────────────────────────────────────────────────────────────
# Step 2 — Run SFT on fedora
# ─────────────────────────────────────────────────────────────────────
echo "▸ Step 2/5: Running SFT on fedora-pc (RTX 4090, ~20-25 min)..."
ssh fedora-pc "cd ${REPO_REMOTE} && \
  source .venv-train/bin/activate && \
  export HF_TOKEN=\$(cat ~/.config/72saat/hf_token) && \
  python training/train_unsloth.py --config ${CONFIG_REL}"
echo "  ✓ SFT complete"
echo ""

# ─────────────────────────────────────────────────────────────────────
# Step 3 — Merge LoRA into bf16 base on fedora
# ─────────────────────────────────────────────────────────────────────
echo "▸ Step 3/5: Merging LoRA adapter into base on fedora-pc..."
ssh fedora-pc "cd ${REPO_REMOTE} && \
  source .venv-train/bin/activate && \
  export HF_TOKEN=\$(cat ~/.config/72saat/hf_token) && \
  python training/merge_adapter.py \
    --adapter ${ADAPTER_REL} \
    --out     ${MERGED_REL}"
echo "  ✓ Adapter merged"
echo ""

# ─────────────────────────────────────────────────────────────────────
# Step 4 — Rsync merged model back to Mac
# ─────────────────────────────────────────────────────────────────────
echo "▸ Step 4/5: Pulling merged model to Mac (~14 GB)..."
mkdir -p "${HOME}/models/72saat/${RUN_NAME}-merged"
rsync -avz --progress \
  "fedora-pc:${REPO_REMOTE}/${MERGED_REL}/" \
  "${HOME}/models/72saat/${RUN_NAME}-merged/"
echo "  ✓ Merged model pulled"
echo ""

# ─────────────────────────────────────────────────────────────────────
# Step 5 — Convert HF → MLX
# ─────────────────────────────────────────────────────────────────────
echo "▸ Step 5/5: Converting to MLX format on Mac..."
cd "${REPO_LOCAL}/services/orchestrator"
uv run python -m mlx_lm.convert \
  --hf-path "${HOME}/models/72saat/${RUN_NAME}-merged" \
  --mlx-path "${MLX_LOCAL}"
echo "  ✓ MLX conversion complete"
echo ""

# ─────────────────────────────────────────────────────────────────────
# Summary
# ─────────────────────────────────────────────────────────────────────
echo "════════════════════════════════════════════════════════════════"
echo " d50v8 READY"
echo "════════════════════════════════════════════════════════════════"
echo ""
echo " Local MLX model:   ${MLX_LOCAL}"
echo ""
echo " To use in orchestrator:"
echo "   export SAAT72_MODEL_PROVIDER=mlx_gemma"
echo "   export SAAT72_MLX_MODEL_PATH=${MLX_LOCAL}"
echo ""
echo " To eval against testimony set:"
echo "   cd ${REPO_LOCAL}/services/orchestrator"
echo "   uv run python scripts/run_testimony_eval.py \\"
echo "     --model-path ${MLX_LOCAL} \\"
echo "     --out ../../evals/results/testimony-eval-d50v8-\$(date +%Y%m%dT%H%M%SZ).json"
echo ""
