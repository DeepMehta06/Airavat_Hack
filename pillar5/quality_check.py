"""
Pillar 5 — Data Quality Checker
- Image-mask pairing validation
- Corruption detection
- Size/channel audit
- Mask type identification (binary vs multiclass)
"""

import os
from pathlib import Path

import numpy as np
from PIL import Image
from tqdm import tqdm

from config import (
    WOUND_TEST_IMG,
    WOUND_TEST_MSK,
    WOUND_TRAIN_IMG,
    WOUND_TRAIN_MSK,
)


def verify_wound_pairings(img_dir: str, msk_dir: str) -> dict:
    """
    Verify a 1:1 basename match between image and mask directories.
    Returns a dict with match status and any unmatched filenames.
    """
    img_basenames = {Path(f).stem for f in os.listdir(img_dir)}
    msk_basenames = {Path(f).stem for f in os.listdir(msk_dir)}

    unmatched_imgs = img_basenames - msk_basenames
    unmatched_msks = msk_basenames - img_basenames

    ok = not unmatched_imgs and not unmatched_msks
    status = "OK" if ok else "MISMATCH"

    result = {
        "split": os.path.basename(img_dir),
        "total_images": len(img_basenames),
        "total_masks": len(msk_basenames),
        "status": status,
        "missing_masks": sorted(unmatched_imgs),
        "orphan_masks": sorted(unmatched_msks),
    }

    icon = "[OK]" if ok else "[MISMATCH]"
    print(f"{icon} [{result['split']}] Images: {result['total_images']}  "
          f"Masks: {result['total_masks']}  Status: {status}")
    if unmatched_imgs:
        print(f"   Missing masks for: {sorted(unmatched_imgs)[:5]} ...")
    if unmatched_msks:
        print(f"   Orphan masks: {sorted(unmatched_msks)[:5]} ...")

    return result


def audit_images(file_paths: list[str], sample_size: int = None) -> dict:
    """
    Scan a list of image paths for:
    - Corrupted / unreadable files
    - Unique spatial dimensions
    - Unique channel counts
    """
    if sample_size and len(file_paths) > sample_size:
        rng = np.random.default_rng(42)
        file_paths = rng.choice(file_paths, sample_size, replace=False).tolist()

    corrupted: list[str] = []
    shapes: set[tuple] = set()
    channels: set[int] = set()

    for fp in tqdm(file_paths, desc=f"Auditing {len(file_paths)} files"):
        try:
            with Image.open(fp) as img:
                img.verify()
            with Image.open(fp) as img:
                arr = np.array(img)
            shapes.add(arr.shape[:2])
            channels.add(arr.shape[2] if arr.ndim == 3 else 1)
        except Exception:
            corrupted.append(fp)

    result = {
        "total_scanned": len(file_paths),
        "corrupted": len(corrupted),
        "corrupted_paths": corrupted,
        "unique_spatial_shapes": sorted(shapes),
        "unique_channels": sorted(channels),
    }
    print(f"   Corrupted: {result['corrupted']}  "
          f"Shapes: {result['unique_spatial_shapes']}  "
          f"Channels: {result['unique_channels']}")
    return result


def identify_mask_type(mask_path: str) -> str:
    """
    Identify whether a mask is binary (0/255) or multiclass.
    """
    mask = np.array(Image.open(mask_path).convert("L"))
    unique_vals = np.unique(mask).tolist()

    if unique_vals == [0, 255] or unique_vals == [0] or unique_vals == [255]:
        mask_type = "BINARY"
    else:
        mask_type = "MULTICLASS"

    print(f"   Unique pixel values in mask: {unique_vals}  ->  {mask_type}")
    return mask_type


def run_all_quality_checks(ham_df, wound_data: dict) -> None:
    """Run all quality checks in sequence and print a summary."""
    print("\n" + "=" * 60)
    print("STEP 3: DATA QUALITY CHECKS")
    print("=" * 60)

    # --- Wound pairing validation ---
    print("\n[Wound] Pairing Verification:")
    verify_wound_pairings(WOUND_TRAIN_IMG, WOUND_TRAIN_MSK)
    verify_wound_pairings(WOUND_TEST_IMG,  WOUND_TEST_MSK)

    # --- HAM10000 image audit (sample 2500 for speed) ---
    print("\n[HAM10000] Image Audit (sampling 2500):")
    audit_images(ham_df["path"].dropna().tolist(), sample_size=2500)

    # --- Wound mask audit ---
    train_msk_dir = WOUND_TRAIN_MSK
    train_msk_paths = [
        os.path.join(train_msk_dir, f) for f in os.listdir(train_msk_dir)
    ]
    print("\n[Wound] Mask Audit:")
    audit_images(train_msk_paths)

    # --- Mask type ---
    sample_msk = train_msk_paths[0]
    print("\n[Wound] Mask Type Detection:")
    identify_mask_type(sample_msk)
