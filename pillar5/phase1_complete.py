"""
Pillar 5 — Phase 1 COMPLETE
============================
Run from inside pillar5/:
    python phase1_complete.py

Steps:
    1. HAM10000 full load (Part 1 + Part 2 if present)
    2. Class distribution + imbalance analysis
    3. Dataset integrity audit
    4. Stratified 80/20 split (no lesion_id leakage)
    5. Preprocessing pipeline definition
"""

import os
import sys
import glob
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image, UnidentifiedImageError
from sklearn.model_selection import GroupShuffleSplit
from tqdm import tqdm

warnings.filterwarnings("ignore")

# -- must run from pillar5/ dir --
sys.path.insert(0, os.path.dirname(__file__))
from config import (
    HAM_IMG_DIRS, HAM_LABEL_MAP, HAM_CLASS_INDEX,
    HAM_META_CSV, OUTPUTS_DIR, SPLITS_DIR,
    WOUND_TRAIN_IMG, WOUND_TRAIN_MSK,
    CLASSIFICATION_IMG_SIZE, SEGMENTATION_IMG_SIZE,
    IMAGENET_MEAN, IMAGENET_STD,
)

# ── helpers ──────────────────────────────────────────────────────────────────

def sep(title="", width=68):
    if title:
        pad = (width - len(title) - 2) // 2
        print("\n" + "=" * pad + f" {title} " + "=" * pad)
    else:
        print("=" * width)


def check_image(path: str) -> bool:
    """Return True if the file is a valid, openable image."""
    try:
        with Image.open(path) as img:
            img.verify()
        return True
    except Exception:
        return False


# ── STEP 1 — Load HAM10000 (Part 1 + Part 2) ────────────────────────────────

def step1_load_ham() -> pd.DataFrame:
    sep("STEP 1 — HAM10000 Full Load")

    # 1a. Scan all available image directories
    path_map: dict[str, str] = {}
    for img_dir in HAM_IMG_DIRS:
        for img_path in glob.glob(os.path.join(img_dir, "*.jpg")):
            image_id = Path(img_path).stem
            path_map[image_id] = img_path

    parts_found = len(HAM_IMG_DIRS)
    print(f"  Image directories scanned : {parts_found}")
    for d in HAM_IMG_DIRS:
        count = len(glob.glob(os.path.join(d, "*.jpg")))
        print(f"    {d}  ->  {count} images")
    print(f"  Total images on disk       : {len(path_map)}")

    # Alert if Part 2 is missing
    if parts_found == 1:
        print("\n  [NOTE] HAM10000 Part 2 not found.")
        print("         Download and place at: ./data/wound/HAM10000_images_part_2/")
        print("         Re-running this script after download will pick it up automatically.")

    # 1b. Load metadata CSV
    if not os.path.exists(HAM_META_CSV):
        print(f"\n  [ERROR] Metadata CSV not found: {HAM_META_CSV}")
        sys.exit(1)

    df = pd.read_csv(HAM_META_CSV)
    print(f"\n  Metadata rows (total)      : {len(df)}")
    print(f"  Unique lesion IDs          : {df['lesion_id'].nunique()}")
    print(f"  Unique image IDs           : {df['image_id'].nunique()}")

    # 1c. Attach file paths
    df["path"]  = df["image_id"].map(path_map)
    df["label"] = df["dx"].map(HAM_LABEL_MAP)
    df["class_idx"] = df["dx"].map(HAM_CLASS_INDEX)

    found   = df["path"].notna().sum()
    missing = len(df) - found
    print(f"\n  Images matched to CSV      : {found}")
    print(f"  Images missing from disk   : {missing}")

    if missing > 0 and parts_found == 1:
        missing_ids = df[df["path"].isna()]["image_id"].tolist()[:5]
        print(f"  Sample missing IDs         : {missing_ids}  ...")
        print("  (These belong to Part 2 — expected until Part 2 is downloaded)")

    return df


# ── STEP 2 — Class Distribution ─────────────────────────────────────────────

def step2_class_distribution(df: pd.DataFrame) -> None:
    sep("STEP 2 — Class Distribution")

    full_counts   = df["dx"].value_counts()
    found_only_df = df[df["path"].notna()]
    found_counts  = found_only_df["dx"].value_counts()

    print("\n  [Full CSV — all 10015 records]\n")
    print(f"  {'Class':<8}  {'Label':<25}  {'Count':>6}  {'%':>6}")
    print("  " + "-" * 52)
    for dx, cnt in full_counts.items():
        label = HAM_LABEL_MAP.get(dx, dx)
        pct   = cnt / len(df) * 100
        print(f"  {dx:<8}  {label:<25}  {cnt:>6}  {pct:>5.1f}%")

    majority = full_counts.iloc[0]
    minority = full_counts.iloc[-1]
    ratio    = majority / minority
    print(f"\n  Imbalance ratio (majority/minority): {ratio:.1f}x")
    print(f"  -> Requires: WeightedRandomSampler + class-weighted CrossEntropyLoss")

    if found_counts.sum() < len(df):
        print(f"\n  [Partial dataset — {found_counts.sum()} images on disk]\n")
        print(f"  {'Class':<8}  {'Full CSV':>9}  {'On Disk':>8}  {'Missing':>8}")
        print("  " + "-" * 42)
        for dx in full_counts.index:
            total   = full_counts.get(dx, 0)
            on_disk = found_counts.get(dx, 0)
            print(f"  {dx:<8}  {total:>9}  {on_disk:>8}  {total - on_disk:>8}")


# ── STEP 3 — Integrity Audit ─────────────────────────────────────────────────

def step3_integrity_audit(df: pd.DataFrame) -> pd.DataFrame:
    sep("STEP 3 — Dataset Integrity Audit")

    # a) Duplicate image IDs
    dup_img = df[df.duplicated("image_id", keep=False)]
    print(f"\n  Duplicate image_id rows    : {len(dup_img)}")
    if len(dup_img):
        print(f"  Sample duplicates          : {dup_img['image_id'].unique()[:5].tolist()}")

    # b) Missing file paths
    missing_df = df[df["path"].isna()]
    print(f"  Missing file paths         : {len(missing_df)}")

    # c) Corruption check on available images
    avail_df    = df[df["path"].notna()].copy()
    sample_size = min(len(avail_df), 1000)   # cap at 1000 for speed
    sample_df   = avail_df.sample(sample_size, random_state=42)

    corrupted = []
    print(f"\n  Corruption check (sample {sample_size} images)...")
    for _, row in tqdm(sample_df.iterrows(), total=sample_size,
                       desc="  Auditing", ncols=70):
        if not check_image(row["path"]):
            corrupted.append(row["image_id"])

    print(f"  Corrupted images found     : {len(corrupted)}")
    if corrupted:
        print(f"  Corrupted IDs              : {corrupted[:10]}")

    # d) Summary
    sep("Audit Summary")
    issues = len(dup_img) + len(corrupted)
    print(f"  Total issues               : {issues}")
    print(f"  Duplicate image IDs        : {len(dup_img)}")
    print(f"  Missing from disk          : {len(missing_df)}")
    print(f"  Corrupted (sampled)        : {len(corrupted)}")

    if issues == 0:
        print("\n  [PASS] No integrity issues found in available data.")
    else:
        print("\n  [WARN] Issues found — review before training.")

    # Return only rows with valid paths for split
    return avail_df.drop_duplicates("image_id").reset_index(drop=True)


# ── STEP 4 — Stratified Split ────────────────────────────────────────────────

def step4_stratified_split(clean_df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    sep("STEP 4 — Stratified Train / Val Split")

    os.makedirs(SPLITS_DIR, exist_ok=True)

    # Group by lesion_id to prevent leakage (same lesion in both sets)
    gss = GroupShuffleSplit(n_splits=1, test_size=0.20, random_state=42)
    groups = clean_df["lesion_id"].values
    X      = clean_df.index.values

    train_idx, val_idx = next(gss.split(X, groups=groups))
    train_df = clean_df.iloc[train_idx].copy()
    val_df   = clean_df.iloc[val_idx].copy()

    print(f"\n  Total available images     : {len(clean_df)}")
    print(f"  Train set size             : {len(train_df)}  ({len(train_df)/len(clean_df)*100:.1f}%)")
    print(f"  Val set size               : {len(val_df)}    ({len(val_df)/len(clean_df)*100:.1f}%)")

    # Verify no lesion_id leakage
    train_lesions = set(train_df["lesion_id"])
    val_lesions   = set(val_df["lesion_id"])
    overlap       = train_lesions & val_lesions
    print(f"\n  Lesion ID overlap (must=0) : {len(overlap)}")
    if overlap:
        print(f"  [WARN] Overlapping IDs: {list(overlap)[:5]}")
    else:
        print("  [PASS] No lesion leakage between train and val.")

    # Per-class split verification
    print(f"\n  {'Class':<8}  {'Train':>6}  {'Val':>6}  {'Val%':>6}")
    print("  " + "-" * 32)
    for dx in sorted(clean_df["dx"].unique()):
        t = (train_df["dx"] == dx).sum()
        v = (val_df["dx"] == dx).sum()
        print(f"  {dx:<8}  {t:>6}  {v:>6}  {v/(t+v)*100:>5.1f}%")

    # Save splits
    cols_to_save = ["image_id", "lesion_id", "dx", "label", "class_idx",
                    "dx_type", "age", "sex", "localization", "path"]
    cols_present = [c for c in cols_to_save if c in train_df.columns]

    train_out = os.path.join(SPLITS_DIR, "train.csv")
    val_out   = os.path.join(SPLITS_DIR, "val.csv")
    train_df[cols_present].to_csv(train_out, index=False)
    val_df[cols_present].to_csv(val_out, index=False)

    print(f"\n  Saved -> {train_out}")
    print(f"  Saved -> {val_out}")

    return train_df, val_df


# ── STEP 5 — Preprocessing Pipeline ─────────────────────────────────────────

def step5_preprocessing_plan() -> None:
    sep("STEP 5 — Preprocessing Pipeline Definition")

    plan = """
  CLASSIFICATION (HAM10000)
  --------------------------
  Input  : ISIC_*.jpg  (450x600 RGB, varies slightly)
  Output : 224x224 RGB tensor, normalized

  Resize Strategy:
    - Resize shortest edge to 256, then CenterCrop(224) for validation
    - RandomResizedCrop(224, scale=(0.8, 1.0)) for training
    - Preserves aspect ratio better than naive resize

  Normalization:
    - ImageNet mean/std (transfer learning from pretrained backbone)
    - mean = [0.485, 0.456, 0.406]
    - std  = [0.229, 0.224, 0.225]

  Augmentation (TRAIN only):
    - RandomHorizontalFlip(p=0.5)
    - RandomVerticalFlip(p=0.5)
    - RandomRotation(degrees=20)
    - ColorJitter(brightness=0.2, contrast=0.2, saturation=0.2, hue=0.1)
    - RandomGrayscale(p=0.02)
    - Cutout / RandomErasing(p=0.2)   <-- helps with class imbalance generalization

  Class Imbalance Strategy:
    - WeightedRandomSampler (weights = 1 / class_freq)
    - CrossEntropyLoss(weight=class_weights_tensor)
    - Focal Loss (gamma=2) recommended for severe imbalance (58x)

  Backbone Options (Phase 2):
    - EfficientNet-B3 (best accuracy/speed tradeoff for skin lesions)
    - ResNet-50 (baseline comparison)

  -----------------------------------------------------------------------

  SEGMENTATION (Wound Dataset)
  --------------------------
  Input  : wound RGB image + binary mask (0/255)
  Output : 512x512 image tensor + 512x512 binary mask tensor

  Resize Strategy:
    - Images already 512x512 — maintain native resolution
    - Synchronized resize using Albumentations (both image + mask transform)
    - Pad if needed: PadIfNeeded(512, 512, border_mode=BORDER_REFLECT)

  Normalization:
    - ImageNet mean/std (image only)
    - Mask: divide by 255 -> [0.0, 1.0] float tensor

  Augmentation (TRAIN only, synchronized):
    - A.HorizontalFlip(p=0.5)
    - A.VerticalFlip(p=0.5)
    - A.RandomRotate90(p=0.5)
    - A.ShiftScaleRotate(shift=0.05, scale=0.1, rotate=15, p=0.5)
    - A.ElasticTransform(p=0.3)          <-- crucial for wound shape variance
    - A.GridDistortion(p=0.2)
    - A.RandomBrightnessContrast(p=0.3)  <-- image only

  Loss Functions:
    - Primary : DiceLoss (handles class imbalance in binary masks well)
    - Combined: 0.5 * BCEWithLogitsLoss + 0.5 * DiceLoss
    - Metric  : IoU (Jaccard index), Dice Score

  Architecture Options (Phase 2):
    - U-Net with ResNet-34 encoder        (fast, strong baseline)
    - U-Net++ with EfficientNet-B4 encoder (higher accuracy)
"""
    print(plan)

    # Save plan to file
    plan_path = os.path.join(OUTPUTS_DIR, "preprocessing_plan.txt")
    with open(plan_path, "w", encoding="utf-8") as f:
        f.write("PILLAR 5 — PHASE 1 PREPROCESSING PLAN\n")
        f.write("=" * 68 + "\n")
        f.write(plan)
    print(f"  Saved -> {plan_path}")


# ── MAIN ─────────────────────────────────────────────────────────────────────

def main() -> None:
    os.makedirs(OUTPUTS_DIR, exist_ok=True)
    os.makedirs(SPLITS_DIR, exist_ok=True)

    sep("PILLAR 5 — PHASE 1 COMPLETE DATASET VALIDATION")

    # Step 1: load both HAM parts
    ham_df = step1_load_ham()

    # Step 2: full class distribution
    step2_class_distribution(ham_df)

    # Step 3: integrity audit -> returns clean df (available images only)
    clean_df = step3_integrity_audit(ham_df)

    # Step 4: stratified split
    train_df, val_df = step4_stratified_split(clean_df)

    # Step 5: preprocessing plan
    step5_preprocessing_plan()

    sep("PHASE 1 COMPLETE")
    print(f"\n  Outputs saved to: {os.path.abspath(OUTPUTS_DIR)}/")
    print(f"  Splits saved to : {os.path.abspath(SPLITS_DIR)}/")
    print(f"\n  train.csv : {len(train_df)} rows")
    print(f"  val.csv   : {len(val_df)} rows")
    print("\n  Phase 1 done. Ready for Phase 2 model training.\n")


if __name__ == "__main__":
    main()
