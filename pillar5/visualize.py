"""
Pillar 5 — Visualizer
- HAM10000 class distribution bar chart
- 5 random images per class grid
- Wound image + mask + overlay grid
"""

import os
import random

import cv2
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from PIL import Image

from config import (
    HAM_LABEL_MAP,
    WOUND_TEST_MSK,
    WOUND_TRAIN_IMG,
    WOUND_TRAIN_MSK,
)

sns.set_theme(style="whitegrid")


def plot_class_distribution(df: pd.DataFrame) -> None:
    """Bar chart of sample counts per HAM10000 diagnostic class."""
    class_counts = df["dx"].value_counts()

    plt.figure(figsize=(12, 5))
    ax = sns.barplot(
        x=class_counts.index,
        y=class_counts.values,
        hue=class_counts.index,
        palette="Spectral",
        legend=False,
    )
    for bar, val in zip(ax.patches, class_counts.values):
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + 30,
            str(val),
            ha="center",
            va="bottom",
            fontsize=10,
        )
    plt.title("HAM10000 — Skin Lesion Class Distribution", fontsize=15, fontweight="bold")
    plt.xlabel("Diagnostic Class (dx)")
    plt.ylabel("Sample Count")
    plt.xticks(rotation=15)
    plt.tight_layout()
    plt.savefig("outputs/ham_class_distribution.png", dpi=150)
    plt.show()
    print("[Saved] outputs/ham_class_distribution.png")


def plot_ham_samples(df: pd.DataFrame, samples_per_class: int = 5) -> None:
    """
    Display a grid of `samples_per_class` random images per HAM10000 class.
    """
    classes = df["dx"].unique()
    n_classes = len(classes)

    fig, axes = plt.subplots(n_classes, samples_per_class, figsize=(samples_per_class * 3, n_classes * 3))

    for row_idx, cls in enumerate(classes):
        subset = df[df["dx"] == cls].dropna(subset=["path"])
        samples = subset.sample(min(samples_per_class, len(subset)), replace=len(subset) < samples_per_class)

        for col_idx in range(samples_per_class):
            ax = axes[row_idx, col_idx]
            if col_idx < len(samples):
                img_path = samples.iloc[col_idx]["path"]
                try:
                    ax.imshow(Image.open(img_path))
                except Exception:
                    ax.text(0.5, 0.5, "Error", ha="center", va="center")
            ax.axis("off")
            if col_idx == 0:
                full_label = HAM_LABEL_MAP.get(cls, cls.upper())
                ax.set_title(f"{cls.upper()}\n{full_label}", fontsize=9, fontweight="bold", loc="left")

    plt.suptitle(f"HAM10000 — {samples_per_class} Samples per Class", fontsize=14, y=1.01)
    plt.tight_layout()
    plt.savefig("outputs/ham_samples_grid.png", dpi=120, bbox_inches="tight")
    plt.show()
    print("[Saved] outputs/ham_samples_grid.png")


def plot_wound_overlays(wound_data: dict, n: int = 4) -> None:
    """
    Display n wound image + mask + blended overlay rows from the training set.
    """
    train_pairs = wound_data["train"]
    selected = random.sample(train_pairs, min(n, len(train_pairs)))

    fig, axes = plt.subplots(n, 3, figsize=(14, n * 4))
    col_titles = ["Original Image", "Ground Truth Mask", "Overlay (50% blend)"]

    for i, (img_fname, msk_fname) in enumerate(selected):
        img_path = os.path.join(WOUND_TRAIN_IMG, img_fname)
        msk_path = os.path.join(WOUND_TRAIN_MSK, msk_fname)

        img_arr = np.array(Image.open(img_path).convert("RGB"))
        msk_arr = np.array(Image.open(msk_path).convert("L"))

        # Build a red-tint overlay
        overlay = img_arr.copy()
        overlay[msk_arr > 128] = [220, 40, 40]
        blended = cv2.addWeighted(overlay, 0.5, img_arr, 0.5, 0)

        for j, (data, cmap) in enumerate([(img_arr, None), (msk_arr, "gray"), (blended, None)]):
            ax = axes[i, j]
            ax.imshow(data, cmap=cmap)
            ax.axis("off")
            if i == 0:
                ax.set_title(col_titles[j], fontsize=11, fontweight="bold")

    plt.suptitle("Wound Segmentation — Image · Mask · Overlay", fontsize=14, fontweight="bold")
    plt.tight_layout()
    plt.savefig("outputs/wound_overlay_grid.png", dpi=120, bbox_inches="tight")
    plt.show()
    print("[Saved] outputs/wound_overlay_grid.png")
