"""Merge a 72Saat QLoRA adapter into Gemma-4 E4B base in float precision.

Loads the adapter checkpoint via Unsloth (which knows how to dequantize the
underlying bnb-4bit base), then writes a merged fp16 HuggingFace model that
can be converted to MLX format on Apple Silicon.

Usage (on fedora-pc, from repo root):
    source .venv-train/bin/activate
    export HF_TOKEN=$(cat ~/.config/72saat/hf_token)
    python training/merge_adapter.py \\
        --adapter models/adapters/gemma4-e4b-72saat-sft-r32-lr2e4 \\
        --out     models/merged/gemma4-e4b-72saat-d50-merged
"""
from __future__ import annotations

import argparse
import os
import shutil
import sys
import time
import warnings
from pathlib import Path

warnings.filterwarnings("ignore", category=FutureWarning)
os.environ.setdefault("PYTHONWARNINGS", "ignore::FutureWarning")


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--adapter", required=True, type=Path, help="QLoRA adapter dir")
    p.add_argument("--out", required=True, type=Path, help="Where to write merged HF model")
    p.add_argument("--max-seq-length", type=int, default=2048)
    return p.parse_args()


def main() -> int:
    args = parse_args()

    if not args.adapter.exists():
        print(f"[merge] adapter not found: {args.adapter}", file=sys.stderr)
        return 2

    if args.out.exists():
        print(f"[merge] removing existing out dir: {args.out}")
        shutil.rmtree(args.out)
    args.out.mkdir(parents=True, exist_ok=True)

    from unsloth import FastLanguageModel

    hf_token = os.environ.get("HF_TOKEN")
    print(f"[merge] loading adapter + base from {args.adapter}")
    t0 = time.monotonic()
    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=str(args.adapter),
        max_seq_length=args.max_seq_length,
        dtype=None,
        load_in_4bit=True,
        token=hf_token,
    )
    print(f"[merge] loaded in {time.monotonic() - t0:.1f}s")

    print(f"[merge] saving merged fp16 model to {args.out}")
    t1 = time.monotonic()
    # Unsloth's saver dequantizes the bnb-4bit base, applies LoRA, writes fp16.
    model.save_pretrained_merged(
        str(args.out),
        tokenizer,
        save_method="merged_16bit",
    )
    print(f"[merge] saved in {time.monotonic() - t1:.1f}s")

    print("[merge] result tree:")
    for p in sorted(args.out.iterdir()):
        size_mb = p.stat().st_size / 1024 / 1024
        print(f"  {p.name:40s} {size_mb:>10.1f} MB")

    return 0


if __name__ == "__main__":
    sys.exit(main())
