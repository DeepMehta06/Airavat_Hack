"""
Pillar 5 — Skin Cancer & Wound Dataset Intelligence
Configuration: Paths and constants for both datasets.

Run all scripts from inside  pillar5/  e.g.
    cd pillar5 && python phase1_complete.py
"""

import os

# ======================================================
# All paths are relative to pillar5/ (the working dir)
# ======================================================

# HAM10000 — Part 1 is required; Part 2 is optional (add when downloaded)
HAM_PART1 = os.getenv("HAM_PART1", "./data/wound/ham100")
HAM_PART2 = os.getenv("HAM_PART2", "./data/wound/HAM10000_images_part_2")   # may not exist yet

# Metadata CSV — columns: lesion_id, image_id, dx, dx_type, age, sex, localization
HAM_META_CSV = os.getenv("HAM_META_CSV", "./data/wound/HAM10000_metadata.csv")

# All image dirs that exist on disk (Part 2 added automatically when present)
HAM_IMG_DIRS = [d for d in [HAM_PART1, HAM_PART2] if os.path.isdir(d)]

# Wound segmentation dataset
WOUND_ROOT      = os.getenv("WOUND_ROOT", "./data/wound/data_wound_seg")
WOUND_TRAIN_IMG = os.path.join(WOUND_ROOT, "train_images")
WOUND_TRAIN_MSK = os.path.join(WOUND_ROOT, "train_masks")
WOUND_TEST_IMG  = os.path.join(WOUND_ROOT, "test_images")
WOUND_TEST_MSK  = os.path.join(WOUND_ROOT, "test_masks")

# Output directories (created at runtime)
OUTPUTS_DIR = "./outputs"
SPLITS_DIR  = "./outputs/splits"

# ======================================================
# Phase 2 preprocessing targets (reference only)
# ======================================================
CLASSIFICATION_IMG_SIZE = (224, 224)   # EfficientNet / ResNet input
SEGMENTATION_IMG_SIZE   = (512, 512)   # Maintain native wound mask size

IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD  = [0.229, 0.224, 0.225]

# HAM10000 full label map
HAM_LABEL_MAP = {
    "mel":   "Melanoma",
    "nv":    "Melanocytic Nevi",
    "bcc":   "Basal Cell Carcinoma",
    "akiec": "Actinic Keratoses",
    "bkl":   "Benign Keratosis",
    "df":    "Dermatofibroma",
    "vasc":  "Vascular Lesions",
}

# Numeric class index for training
HAM_CLASS_INDEX = {k: i for i, k in enumerate(HAM_LABEL_MAP)}
