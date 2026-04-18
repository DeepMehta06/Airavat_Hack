"""
Create balanced prototype HAM10000 splits for hackathon use.

Inputs:
    ./outputs/splits/train.csv
    ./outputs/splits/val.csv

Outputs:
    ./outputs/splits/train_small.csv
    ./outputs/splits/val_small.csv

Notes:
- Does not modify images on disk.
- Only reduces CSV entries.
- Uses random seed 42 for reproducibility.
- Enforces no duplicate rows by image_id.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd


RANDOM_SEED = 42
VAL_SCALE = 0.20

TRAIN_TARGETS = {
    "nv": 150,
    "mel": 150,
    "bkl": 150,
    "bcc": 120,
    "akiec": 100,
    "vasc": 80,
    "df": 80,
}


def dedupe_by_image_id(df: pd.DataFrame, split_name: str) -> pd.DataFrame:
    """Drop duplicate rows using image_id when present."""
    if "image_id" in df.columns:
        before = len(df)
        df = df.drop_duplicates(subset=["image_id"]).copy()
        removed = before - len(df)
        if removed > 0:
            print(f"[{split_name}] Removed duplicate image_id rows: {removed}")
        return df

    before = len(df)
    df = df.drop_duplicates().copy()
    removed = before - len(df)
    if removed > 0:
        print(f"[{split_name}] Removed exact duplicate rows: {removed}")
    return df


def build_targets_for_val(train_targets: dict[str, int], scale: float) -> dict[str, int]:
    """Scale train targets to validation targets (roughly 20%)."""
    return {cls: max(1, int(round(n * scale))) for cls, n in train_targets.items()}


def sample_per_class(
    df: pd.DataFrame,
    targets: dict[str, int],
    split_name: str,
    rng: np.random.Generator,
) -> tuple[pd.DataFrame, list[str]]:
    """
    Sample rows per class without replacement.
    If a class has fewer rows than requested, select all available rows.
    """
    if "dx" not in df.columns:
        raise ValueError(f"[{split_name}] Missing required column: dx")

    sampled_parts: list[pd.DataFrame] = []
    warnings: list[str] = []

    for cls, target_n in targets.items():
        cls_df = df[df["dx"] == cls]
        available_n = len(cls_df)

        if available_n == 0:
            warnings.append(
                f"[{split_name}] Class '{cls}' has 0 rows; requested {target_n}."
            )
            continue

        take_n = target_n
        if available_n < target_n:
            take_n = available_n
            warnings.append(
                f"[{split_name}] Class '{cls}' has only {available_n} rows; "
                f"requested {target_n}. Using {take_n}."
            )

        class_seed = int(rng.integers(0, 2**32 - 1))
        sampled = cls_df.sample(n=take_n, replace=False, random_state=class_seed)
        sampled_parts.append(sampled)

    if not sampled_parts:
        return pd.DataFrame(columns=df.columns), warnings

    out_df = pd.concat(sampled_parts, ignore_index=True)

    # Guarantee no duplicates in output by image_id if column exists.
    if "image_id" in out_df.columns:
        out_df = out_df.drop_duplicates(subset=["image_id"]).copy()
    else:
        out_df = out_df.drop_duplicates().copy()

    # Shuffle final dataset with fixed seed.
    out_df = out_df.sample(frac=1, random_state=RANDOM_SEED).reset_index(drop=True)
    return out_df, warnings


def print_distribution(df: pd.DataFrame, name: str, class_order: list[str]) -> None:
    """Print class distribution table in a fixed class order."""
    print("\n" + "=" * 52)
    print(f"{name} class distribution")
    print("=" * 52)

    counts = df["dx"].value_counts().reindex(class_order, fill_value=0)
    total = int(counts.sum())

    print(f"{'Class':<8}{'Count':>8}{'%':>10}")
    print("-" * 26)
    for cls, cnt in counts.items():
        pct = (cnt / total * 100.0) if total else 0.0
        print(f"{cls:<8}{cnt:>8}{pct:>9.2f}")
    print("-" * 26)
    print(f"{'Total':<8}{total:>8}{100.00 if total else 0.0:>9.2f}")


def main() -> None:
    root = Path(__file__).resolve().parent
    splits_dir = root / "outputs" / "splits"

    train_in = splits_dir / "train.csv"
    val_in = splits_dir / "val.csv"
    train_out = splits_dir / "train_small.csv"
    val_out = splits_dir / "val_small.csv"

    if not train_in.exists():
        raise FileNotFoundError(f"Input file not found: {train_in}")
    if not val_in.exists():
        raise FileNotFoundError(f"Input file not found: {val_in}")

    print("Building balanced prototype dataset...")
    print(f"Random seed: {RANDOM_SEED}")
    print(f"Input train: {train_in}")
    print(f"Input val  : {val_in}")

    train_df = pd.read_csv(train_in)
    val_df = pd.read_csv(val_in)

    train_df = dedupe_by_image_id(train_df, "train")
    val_df = dedupe_by_image_id(val_df, "val")

    val_targets = build_targets_for_val(TRAIN_TARGETS, VAL_SCALE)
    class_order = list(TRAIN_TARGETS.keys())

    rng = np.random.default_rng(RANDOM_SEED)
    train_small_df, train_warnings = sample_per_class(train_df, TRAIN_TARGETS, "train", rng)
    val_small_df, val_warnings = sample_per_class(val_df, val_targets, "val", rng)

    if "image_id" in train_small_df.columns and train_small_df["image_id"].duplicated().any():
        raise RuntimeError("Duplicate image_id found in train_small_df")
    if "image_id" in val_small_df.columns and val_small_df["image_id"].duplicated().any():
        raise RuntimeError("Duplicate image_id found in val_small_df")

    train_out.parent.mkdir(parents=True, exist_ok=True)
    train_small_df.to_csv(train_out, index=False)
    val_small_df.to_csv(val_out, index=False)

    for msg in train_warnings + val_warnings:
        print("WARNING:", msg)

    print_distribution(train_small_df, "train_small", class_order)
    print_distribution(val_small_df, "val_small", class_order)

    print("\nSaved files:")
    print(f"- {train_out}")
    print(f"- {val_out}")


if __name__ == "__main__":
    main()
