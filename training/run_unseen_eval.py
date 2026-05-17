"""SFT evaluation on the generated unseen blueprint suite.

Generate the suite first from the repo root:

    pnpm -F @72saat/promptkit generate -- --count 80 --seed 7777 \\
        --out ../../data/scenarios/_unseen_eval/ \\
        --contradiction-fraction 0.4

Then run this script with the same arguments as `training/run_sft_eval.py`.
"""
from __future__ import annotations

import sys

import run_sft_eval as sft_eval


UNSEEN_DIR = sft_eval.REPO_ROOT / "data" / "scenarios" / "_unseen_eval"

sft_eval.EVAL_CASE_DIRS = (("unseen", UNSEEN_DIR),)
sft_eval.EVAL_SUITE_LABEL = "unseen blueprint suite"
sft_eval.OUTPUT_PREFIX = "sft-unseen-eval"
sft_eval.REPORT_NOTE = (
    "Post-SFT unseen eval: Gemma-4 E4B + 72Saat adapter on generated "
    "blueprints excluded from the seed/redteam training/eval overlap check."
)


if __name__ == "__main__":
    sys.exit(sft_eval.main())
