"""
Pillar 5 — Dataset Loader
Loads HAM10000 metadata + builds image-path map.
Loads wound image/mask file lists.
"""

import glob
import os
from pathlib import Path

import pandas as pd

from config import (
    HAM_IMG_DIRS,
    HAM_LABEL_MAP,
    HAM_META_CSV,
    WOUND_TEST_IMG,
    WOUND_TEST_MSK,
    WOUND_TRAIN_IMG,
    WOUND_TRAIN_MSK,
)


def load_ham_metadata() -> pd.DataFrame:
    """
    Load HAM10000 metadata CSV and attach an absolute file path column.
    If the CSV is not present, fall back to scanning the image directories
    and building a minimal dataframe from filenames only.
    """
    # Build image_id → absolute path map across all image directories
    path_map: dict[str, str] = {}
    for img_dir in HAM_IMG_DIRS:
        for img_path in glob.glob(os.path.join(img_dir, "*.jpg")):
            image_id = Path(img_path).stem
            path_map[image_id] = img_path

    print(f"[HAM10000] Found {len(path_map)} images on disk.")

    if os.path.exists(HAM_META_CSV):
        df = pd.read_csv(HAM_META_CSV)
        df["path"] = df["image_id"].map(path_map)
        df["label"] = df["dx"].map(HAM_LABEL_MAP)
        found = df["path"].notna().sum()
        missing = len(df) - found
        print(f"[HAM10000] Metadata loaded: {found} matched, {missing} missing paths.")
    else:
        print(f"[HAM10000] WARNING: Metadata CSV not found at {HAM_META_CSV}")
        print("[HAM10000] Falling back to image-only dataframe (no class labels).")
        df = pd.DataFrame({
            "image_id": list(path_map.keys()),
            "path": list(path_map.values()),
            "dx": "unknown",
            "label": "Unknown",
        })

    return df


def load_wound_file_lists() -> dict:
    """
    Return sorted lists of (image_filename, mask_filename) pairs for
    both the train and test splits.
    """
    def _paired(img_dir: str, msk_dir: str) -> list[tuple[str, str]]:
        imgs = sorted(os.listdir(img_dir))
        msks = sorted(os.listdir(msk_dir))
        return list(zip(imgs, msks))

    train_pairs = _paired(WOUND_TRAIN_IMG, WOUND_TRAIN_MSK)
    test_pairs  = _paired(WOUND_TEST_IMG,  WOUND_TEST_MSK)

    print(f"[Wound] Train pairs: {len(train_pairs)} | Test pairs: {len(test_pairs)}")
    return {
        "train": train_pairs,
        "test":  test_pairs,
    }
