"""72Saat — Gemma-4 E4B QLoRA SFT runner (Phase 3, step 5).

Runs Unsloth QLoRA fine-tuning of Gemma-4 E4B on the 270-example synthetic
dataset under data/datasets/sft/. CUDA-only (Unsloth + bitsandbytes).

Usage (from repo root, on a CUDA box):
    pip install "unsloth[cu121-torch260]" trl datasets pyyaml
    python training/train_unsloth.py --config training/configs/gemma4_e4b_sft.yaml

Unsloth, trl, datasets, and torch are imported lazily inside main() so that
`--help` works on a Mac without these deps installed.
"""
from __future__ import annotations

import argparse
import hashlib
import inspect
import json
import os
import sys
from pathlib import Path
from typing import Any

import yaml

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parent

# Reproducible held-out split sizes per family.
# Chosen to keep boundaries representation meaningful (5 out of 29 = 17%)
# without decimating tiny families.
HOLDOUT_PER_FAMILY: dict[str, int] = {
    "state": 10,
    "tools": 10,
    "cards": 5,
    "boundaries": 5,
}


def load_config(path: Path) -> dict[str, Any]:
    with open(path, encoding="utf-8") as fh:
        cfg = yaml.safe_load(fh)
    # ${run_name} is the only variable we expand — keep it dead simple.
    run_name = cfg.get("run_name", "run")
    out_dir = cfg["output"]["dir"].replace("${run_name}", run_name)
    cfg["output"]["dir"] = out_dir
    return cfg


def _holdout_key(family: str, idx: int) -> int:
    """Stable 64-bit-ish hash over (family, idx) — reproducible split."""
    digest = hashlib.sha256(f"{family}:{idx}".encode()).digest()
    return int.from_bytes(digest[:8], "big")


def load_jsonl_datasets(
    files: list[str],
    holdout: dict[str, int] | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, int], dict[str, int]]:
    """Load JSONL files, carve a reproducible held-out split per family.

    Returns (train_rows, eval_rows, train_counts, eval_counts).
    Held-out selection: smallest _holdout_key per family → deterministic across re-runs.
    """
    train: list[dict[str, Any]] = []
    eval_rows: list[dict[str, Any]] = []
    train_counts: dict[str, int] = {}
    eval_counts: dict[str, int] = {}
    holdout = holdout or {}
    for rel in files:
        p = REPO_ROOT / rel
        family = p.stem
        rows: list[dict[str, Any]] = []
        with open(p, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                row = json.loads(line)
                if "messages" not in row:
                    raise ValueError(f"{p}:row missing 'messages' key")
                rows.append({"messages": row["messages"]})
        n_holdout = min(holdout.get(family, 0), max(0, len(rows) - 1))
        if n_holdout > 0:
            ranked = sorted(range(len(rows)), key=lambda i: _holdout_key(family, i))
            eval_idx = set(ranked[:n_holdout])
        else:
            eval_idx = set()
        for i, row in enumerate(rows):
            if i in eval_idx:
                eval_rows.append(row)
            else:
                train.append(row)
        train_counts[family] = len(rows) - len(eval_idx)
        eval_counts[family] = len(eval_idx)
    return train, eval_rows, train_counts, eval_counts


def build_peft_kwargs(lora_cfg: dict[str, Any]) -> dict[str, Any]:
    """Produce kwargs for FastLanguageModel.get_peft_model, preferring the
    Unsloth high-level finetune_* flags when present. Falls back to explicit
    target_modules if the flags are missing from an older Unsloth."""
    base = dict(
        r=lora_cfg["rank"],
        lora_alpha=lora_cfg["alpha"],
        lora_dropout=lora_cfg.get("dropout", 0.0),
        bias=lora_cfg.get("bias", "none"),
        random_state=lora_cfg.get("random_state", 42),
        use_gradient_checkpointing=lora_cfg.get("use_gradient_checkpointing", "unsloth"),
    )
    has_flags = all(k in lora_cfg for k in (
        "finetune_vision_layers",
        "finetune_language_layers",
        "finetune_attention_modules",
        "finetune_mlp_modules",
    ))
    if has_flags:
        base.update(
            finetune_vision_layers=lora_cfg["finetune_vision_layers"],
            finetune_language_layers=lora_cfg["finetune_language_layers"],
            finetune_attention_modules=lora_cfg["finetune_attention_modules"],
            finetune_mlp_modules=lora_cfg["finetune_mlp_modules"],
        )
    else:
        base["target_modules"] = lora_cfg["target_modules_fallback"]
    return base


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--config", required=True, type=Path, help="Path to SFT YAML config")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Load config + dataset + print plan; skip model download & training",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    cfg = load_config(args.config)

    holdout_cfg = cfg["data"].get("holdout_per_family", HOLDOUT_PER_FAMILY)
    train_rows, eval_rows, train_counts, eval_counts = load_jsonl_datasets(
        cfg["data"]["files"], holdout=holdout_cfg
    )
    total_train = len(train_rows)
    total_eval = len(eval_rows)
    effective_batch = (
        cfg["training"]["per_device_train_batch_size"]
        * cfg["training"]["gradient_accumulation_steps"]
    )
    steps_per_epoch = max(1, total_train // effective_batch)

    print(f"[train_unsloth] run_name:         {cfg['run_name']}")
    print(f"[train_unsloth] base_model:       {cfg['model']['base_id']}")
    print(f"[train_unsloth] lora_rank:        {cfg['lora']['rank']}")
    print(f"[train_unsloth] lr:               {cfg['optimizer']['learning_rate']}")
    print(f"[train_unsloth] num_epochs:       {cfg['training']['num_train_epochs']}")
    print(f"[train_unsloth] effective_batch:  {effective_batch}")
    print(f"[train_unsloth] steps/epoch:      {steps_per_epoch}")
    print(f"[train_unsloth] completion_loss:  {cfg['training'].get('completion_only_loss', False)}")
    print(f"[train_unsloth] per-family train/eval counts:")
    # Iterate actual families (filename stems) rather than a hardcoded list so
    # boundaries-v2-reference and any future families surface correctly.
    families = sorted(set(train_counts) | set(eval_counts))
    for family in families:
        print(f"    {family:<28} train={train_counts.get(family, 0):<4} eval={eval_counts.get(family, 0)}")
    print(f"[train_unsloth] total train:      {total_train}")
    print(f"[train_unsloth] total eval:       {total_eval}")
    print(f"[train_unsloth] output_dir:       {cfg['output']['dir']}")

    if args.dry_run:
        print("[train_unsloth] --dry-run: skipping model load and training")
        return 0

    # Lazy imports: keep --help / --dry-run usable on machines without CUDA.
    # Unsloth MUST be imported before trl/transformers/peft so its patches apply
    # (otherwise runs slower and can hit pickling issues during datasets.map).
    from unsloth import FastLanguageModel
    from unsloth.chat_templates import get_chat_template
    from datasets import Dataset
    from trl import SFTConfig, SFTTrainer

    hf_token = os.environ.get(cfg["model"].get("hf_token_env", "HF_TOKEN"))

    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=cfg["model"]["base_id"],
        max_seq_length=cfg["model"]["max_seq_length"],
        dtype=cfg["model"]["dtype"],
        load_in_4bit=cfg["model"]["load_in_4bit"],
        full_finetuning=cfg["model"].get("full_finetuning", False),
        token=hf_token,
    )
    tokenizer = get_chat_template(tokenizer, chat_template=cfg["model"]["chat_template"])

    model = FastLanguageModel.get_peft_model(model, **build_peft_kwargs(cfg["lora"]))

    # Unsloth's SFTTrainer wrapper probes with a SINGLE example first (a flat
    # message list), then switches to batched calls (list of message lists).
    # Detect which shape we got by looking at the first element.
    def formatting_func(examples: dict) -> list[str]:
        convos = examples["messages"]
        if convos and isinstance(convos[0], dict):
            # Single example — convos is a flat list of {role, content} dicts
            return [
                tokenizer.apply_chat_template(
                    convos, tokenize=False, add_generation_prompt=False
                )
            ]
        # Batched — convos is a list of conversation lists
        return [
            tokenizer.apply_chat_template(c, tokenize=False, add_generation_prompt=False)
            for c in convos
        ]

    shuffle_seed = cfg["data"].get("shuffle_seed", 42)
    train_ds = Dataset.from_list(train_rows).shuffle(seed=shuffle_seed)
    eval_ds = Dataset.from_list(eval_rows) if eval_rows else None

    out_dir = REPO_ROOT / cfg["output"]["dir"]
    out_dir.mkdir(parents=True, exist_ok=True)

    sft_kwargs = dict(
        output_dir=str(out_dir),
        num_train_epochs=cfg["training"]["num_train_epochs"],
        per_device_train_batch_size=cfg["training"]["per_device_train_batch_size"],
        gradient_accumulation_steps=cfg["training"]["gradient_accumulation_steps"],
        learning_rate=cfg["optimizer"]["learning_rate"],
        weight_decay=cfg["optimizer"]["weight_decay"],
        max_grad_norm=cfg["optimizer"]["max_grad_norm"],
        warmup_steps=cfg["training"]["warmup_steps"],
        lr_scheduler_type=cfg["training"]["lr_scheduler_type"],
        optim=cfg["optimizer"]["name"],
        logging_steps=cfg["training"]["logging_steps"],
        save_strategy=cfg["training"]["save_strategy"],
        eval_strategy=cfg["training"].get("eval_strategy", "epoch") if eval_ds is not None else "no",
        per_device_eval_batch_size=cfg["training"].get(
            "per_device_eval_batch_size",
            cfg["training"]["per_device_train_batch_size"],
        ),
        bf16=cfg["training"]["bf16"],
        packing=cfg["training"]["packing"],
        report_to=cfg["training"]["report_to"],
        seed=cfg["training"]["seed"],
        max_length=cfg["model"]["max_seq_length"],
        dataset_num_proc=1,
    )
    completion_only_loss = cfg["training"].get("completion_only_loss")
    if completion_only_loss is not None:
        if "completion_only_loss" in inspect.signature(SFTConfig).parameters:
            sft_kwargs["completion_only_loss"] = completion_only_loss
        else:
            print("[train_unsloth] completion_only_loss unsupported by installed TRL; ignoring")
    sft_cfg = SFTConfig(**sft_kwargs)

    trainer = SFTTrainer(
        model=model,
        processing_class=tokenizer,
        train_dataset=train_ds,
        eval_dataset=eval_ds,
        formatting_func=formatting_func,
        args=sft_cfg,
    )

    print("[train_unsloth] starting training…")
    trainer.train()
    print("[train_unsloth] training complete, saving adapter…")
    model.save_pretrained(str(out_dir))
    tokenizer.save_pretrained(str(out_dir))
    print(f"[train_unsloth] adapter saved to {out_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
