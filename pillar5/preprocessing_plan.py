"""
Pillar 5 — Preprocessing Plan
Documents and prints the complete preprocessing strategy
for both HAM10000 (classification) and Wound (segmentation).
No training, no model — planning only.
"""

from config import (
    CLASSIFICATION_IMG_SIZE,
    IMAGENET_MEAN,
    IMAGENET_STD,
    SEGMENTATION_IMG_SIZE,
)


PLAN = {
    "HAM10000 (Classification)": {
        "resize": CLASSIFICATION_IMG_SIZE,
        "normalization": {
            "method": "ImageNet statistics",
            "mean": IMAGENET_MEAN,
            "std": IMAGENET_STD,
        },
        "class_imbalance_strategy": [
            "WeightedRandomSampler in DataLoader to oversample minority classes",
            "OR switch CrossEntropyLoss to FocalLoss (alpha/gamma tuned per-class)",
        ],
        "augmentation": [
            "RandomHorizontalFlip(p=0.5)",
            "RandomVerticalFlip(p=0.5)",
            "RandomRotation(degrees=360)",
            "ColorJitter(brightness=0.2, contrast=0.2, saturation=0.1)",
            "GaussianBlur(kernel_size=3, p=0.2)",
        ],
        "notes": (
            "Standard classification pipeline. "
            "The extreme nv-class imbalance (>6000 samples vs <150 for vasc/df) "
            "MUST be addressed before training or recall on rare classes will be near 0."
        ),
    },
    "Wound (Segmentation)": {
        "resize": SEGMENTATION_IMG_SIZE,
        "normalization": {
            "method": "ImageNet statistics (same backbone assumptions)",
            "mean": IMAGENET_MEAN,
            "std": IMAGENET_STD,
        },
        "mask_preprocessing": [
            "Rescale pixel values from [0, 255] → [0, 1] (binary masks)",
            "Convert to torch.long (LongTensor) for CrossEntropyLoss",
            "OR keep as float32 for BCEWithLogitsLoss",
        ],
        "augmentation": [
            "CRITICAL: Image & mask must share identical random state per transform",
            "Albumentations library handles this natively (recommended)",
            "HorizontalFlip(p=0.5)",
            "VerticalFlip(p=0.5)",
            "RandomRotate90(p=0.5)",
            "ElasticTransform(p=0.2)  — simulates tissue deformation",
            "GridDistortion(p=0.2)",
        ],
        "loss_functions": [
            "DiceLoss — handles class imbalance in masks naturally",
            "BCEWithLogitsLoss — for binary segmentation",
            "Combo = DiceLoss + BCEWithLogitsLoss (most robust)",
        ],
        "notes": (
            "Segmentation pipelines differ from classification in one critical way: "
            "every spatial augmentation (flip, rotate, crop) applied to the image "
            "MUST be identically applied to its corresponding mask. "
            "Failure to synchronise breaks the pixel-to-label mapping and corrupts training."
        ),
    },
}


def print_preprocessing_plan() -> None:
    """Print the full preprocessing plan to console."""
    print("\n" + "=" * 70)
    print("STEP 5: PREPROCESSING PLAN (Phase 2 Reference — No Training)")
    print("=" * 70)

    for task, plan in PLAN.items():
        print(f"\n{'─' * 60}")
        print(f"  TASK: {task}")
        print(f"{'─' * 60}")

        print(f"  Resize Target    : {plan['resize']}  (H × W)")
        norm = plan["normalization"]
        print(f"  Normalization    : {norm['method']}")
        print(f"    Mean           : {norm['mean']}")
        print(f"    Std            : {norm['std']}")

        if "class_imbalance_strategy" in plan:
            print("  Class Imbalance Strategy:")
            for s in plan["class_imbalance_strategy"]:
                print(f"    • {s}")

        if "mask_preprocessing" in plan:
            print("  Mask Preprocessing:")
            for s in plan["mask_preprocessing"]:
                print(f"    • {s}")

        if "loss_functions" in plan:
            print("  Loss Functions:")
            for s in plan["loss_functions"]:
                print(f"    • {s}")

        print("  Augmentation Strategy:")
        for aug in plan["augmentation"]:
            print(f"    • {aug}")

        print(f"\n  [Note] {plan['notes']}")

    print("\n" + "=" * 70)
    print("End of Plan — Proceed to Phase 2 only after dataset audit is clean.")
    print("=" * 70)
