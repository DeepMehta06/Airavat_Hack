"""
Phase 2A prototype training for HAM10000 small balanced splits.

This script trains a transfer-learning classifier on CPU only,
with augmentation and regularization for better generalization.

Expected inputs:
    pillar5/outputs/splits/train_small.csv
    pillar5/outputs/splits/val_small.csv

Outputs:
    pillar5/outputs/best_model.pth
    pillar5/outputs/label_mapping.json
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Callable

import numpy as np
import pandas as pd
from PIL import Image
from sklearn.metrics import classification_report, confusion_matrix, f1_score, recall_score
import torch
from torch import nn
from torch.optim import Adam
from torch.optim.lr_scheduler import ReduceLROnPlateau
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms
from torchvision.models import ResNet18_Weights


RANDOM_SEED = 42

# Fixed label mapping requested by project spec.
LABEL_TO_INDEX = {
    "nv": 0,
    "mel": 1,
    "bkl": 2,
    "bcc": 3,
    "akiec": 4,
    "vasc": 5,
    "df": 6,
}
INDEX_TO_LABEL = {v: k for k, v in LABEL_TO_INDEX.items()}

# Fallback for CSVs that may store expanded class names in "label".
FULL_LABEL_TO_CODE = {
    "melanocytic nevi": "nv",
    "melanoma": "mel",
    "benign keratosis": "bkl",
    "basal cell carcinoma": "bcc",
    "actinic keratoses": "akiec",
    "vascular lesions": "vasc",
    "dermatofibroma": "df",
}


def set_seed(seed: int = RANDOM_SEED) -> None:
    """Set reproducible seeds for numpy and torch."""
    np.random.seed(seed)
    torch.manual_seed(seed)


def resolve_image_path(raw_path: str, candidate_roots: list[Path]) -> Path:
    """Resolve path strings from CSV across common working directories."""
    normalized = str(raw_path).strip().replace("\\", "/")
    raw = Path(normalized)

    candidates = [raw]
    candidates.extend(root / normalized for root in candidate_roots)

    for candidate in candidates:
        if candidate.is_file():
            return candidate.resolve()

    # Keep a deterministic fallback path to fail clearly in __getitem__.
    return (candidate_roots[0] / normalized).resolve()


class HAMSmallDataset(Dataset):
    """Dataset reading image paths and labels from HAM small split CSV files."""

    def __init__(
        self,
        csv_path: Path,
        label_to_index: dict[str, int],
        transform: Callable | None = None,
    ) -> None:
        self.csv_path = Path(csv_path)
        self.transform = transform
        self.label_to_index = label_to_index

        if not self.csv_path.exists():
            raise FileNotFoundError(f"CSV not found: {self.csv_path}")

        df = pd.read_csv(self.csv_path)
        if len(df) == 0:
            raise ValueError(f"CSV is empty: {self.csv_path}")

        if "image_id" in df.columns:
            df = df.drop_duplicates(subset=["image_id"]).copy()
        else:
            df = df.drop_duplicates().copy()

        self.path_column = self._detect_path_column(df)
        label_codes = self._extract_label_codes(df)

        script_dir = Path(__file__).resolve().parent
        repo_root = script_dir.parent
        candidate_roots = [self.csv_path.parent, script_dir, repo_root, Path.cwd()]

        resolved_paths = [
            resolve_image_path(path_value, candidate_roots)
            for path_value in df[self.path_column].tolist()
        ]

        df = df.copy()
        df["_resolved_path"] = [str(p) for p in resolved_paths]
        df["_label_idx"] = [self.label_to_index[c] for c in label_codes]

        exists_mask = [Path(p).is_file() for p in df["_resolved_path"].tolist()]
        missing_count = int((~np.array(exists_mask)).sum())
        if missing_count > 0:
            print(f"WARNING: {self.csv_path.name} missing image files: {missing_count}. Dropping them.")

        df = df.loc[exists_mask].reset_index(drop=True)
        if len(df) == 0:
            raise ValueError(f"No readable image paths remain after filtering: {self.csv_path}")

        self.df = df
        self.image_paths = self.df["_resolved_path"].tolist()
        self.targets = self.df["_label_idx"].astype(int).tolist()

    @staticmethod
    def _detect_path_column(df: pd.DataFrame) -> str:
        for candidate in ["image_path", "path", "image"]:
            if candidate in df.columns:
                return candidate
        raise ValueError("CSV must include one of: image_path, path, image")

    @staticmethod
    def _extract_label_codes(df: pd.DataFrame) -> list[str]:
        """Extract class codes in expected set: nv, mel, bkl, bcc, akiec, vasc, df."""
        if "dx" in df.columns:
            codes = [str(v).strip().lower() for v in df["dx"].tolist()]
            if all(code in LABEL_TO_INDEX for code in codes):
                return codes

        if "label" in df.columns:
            labels = [str(v).strip().lower() for v in df["label"].tolist()]
            if all(label in LABEL_TO_INDEX for label in labels):
                return labels
            if all(label in FULL_LABEL_TO_CODE for label in labels):
                return [FULL_LABEL_TO_CODE[label] for label in labels]

        raise ValueError("Unable to find valid class labels in CSV. Expected dx or label.")

    def __len__(self) -> int:
        return len(self.df)

    def __getitem__(self, index: int) -> tuple[torch.Tensor, int]:
        image_path = self.image_paths[index]
        label = self.targets[index]

        image = Image.open(image_path).convert("RGB")
        if self.transform is not None:
            image = self.transform(image)

        return image, label


def load_data(
    train_csv: Path,
    val_csv: Path,
    batch_size: int = 32,
) -> tuple[DataLoader, DataLoader, dict[str, int], torch.Tensor]:
    """Create datasets, dataloaders, and normalized class weights from train split."""
    train_transform = transforms.Compose(
        [
            transforms.RandomResizedCrop(224, scale=(0.8, 1.0)),
            transforms.RandomHorizontalFlip(p=0.5),
            transforms.RandomRotation(20),
            transforms.ColorJitter(brightness=0.2, contrast=0.2, saturation=0.2),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ]
    )
    val_transform = transforms.Compose(
        [
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ]
    )

    train_dataset = HAMSmallDataset(train_csv, LABEL_TO_INDEX, transform=train_transform)
    val_dataset = HAMSmallDataset(val_csv, LABEL_TO_INDEX, transform=val_transform)

    generator = torch.Generator()
    generator.manual_seed(RANDOM_SEED)

    train_loader = DataLoader(
        train_dataset,
        batch_size=batch_size,
        shuffle=True,
        num_workers=0,
        generator=generator,
    )
    val_loader = DataLoader(
        val_dataset,
        batch_size=batch_size,
        shuffle=False,
        num_workers=0,
    )

    train_targets = np.array(train_dataset.targets)
    class_counts = np.bincount(train_targets, minlength=len(LABEL_TO_INDEX))
    total = class_counts.sum()
    safe_counts = np.maximum(class_counts, 1)
    inverse_freq = 1.0 / safe_counts
    class_weights_np = inverse_freq / inverse_freq.mean()
    class_weights = torch.tensor(class_weights_np, dtype=torch.float32)

    print("\nTrain class counts:")
    for idx, count in enumerate(class_counts.tolist()):
        print(f"  {INDEX_TO_LABEL[idx]}: {count}")

    print("Normalized class weights:")
    for idx, weight in enumerate(class_weights_np.tolist()):
        print(f"  {INDEX_TO_LABEL[idx]}: {weight:.4f}")

    return train_loader, val_loader, LABEL_TO_INDEX, class_weights


def _freeze_resnet_front(model: nn.Module, freeze_first_n_residual_layers: int = 2) -> None:
    """Freeze stem + first N residual stages for stable transfer learning."""
    for param in model.conv1.parameters():
        param.requires_grad = False
    for param in model.bn1.parameters():
        param.requires_grad = False

    residual_stages = [model.layer1, model.layer2, model.layer3, model.layer4]
    for stage in residual_stages[:freeze_first_n_residual_layers]:
        for param in stage.parameters():
            param.requires_grad = False


def build_model(
    num_classes: int = 7,
    dropout_p: float = 0.4,
    freeze_first_n_residual_layers: int = 2,
) -> nn.Module:
    """Build pretrained ResNet18 with dropout classifier head."""
    model = models.resnet18(weights=ResNet18_Weights.DEFAULT)
    _freeze_resnet_front(model, freeze_first_n_residual_layers=freeze_first_n_residual_layers)

    in_features = model.fc.in_features
    model.fc = nn.Sequential(
        nn.Dropout(p=dropout_p),
        nn.Linear(in_features, num_classes),
    )
    return model


def train_one_epoch(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    optimizer: torch.optim.Optimizer,
    device: torch.device,
) -> tuple[float, float]:
    """Run one training epoch and return average loss and accuracy."""
    model.train()
    running_loss = 0.0
    running_correct = 0
    total_samples = 0

    for images, labels in loader:
        images = images.to(device)
        labels = labels.to(device)

        optimizer.zero_grad()
        logits = model(images)
        loss = criterion(logits, labels)
        loss.backward()
        optimizer.step()

        batch_size = images.size(0)
        running_loss += loss.item() * batch_size
        preds = logits.argmax(dim=1)
        running_correct += (preds == labels).sum().item()
        total_samples += batch_size

    avg_loss = running_loss / max(total_samples, 1)
    avg_acc = running_correct / max(total_samples, 1)
    return avg_loss, avg_acc


def validate(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    device: torch.device,
) -> tuple[float, float, float, dict[str, float], list[int], list[int]]:
    """Run validation and return loss, accuracy, macro-F1, recalls, and predictions."""
    model.eval()
    running_loss = 0.0
    total_samples = 0
    y_true: list[int] = []
    y_pred: list[int] = []

    with torch.no_grad():
        for images, labels in loader:
            images = images.to(device)
            labels = labels.to(device)

            logits = model(images)
            loss = criterion(logits, labels)

            batch_size = images.size(0)
            running_loss += loss.item() * batch_size
            preds = logits.argmax(dim=1)
            total_samples += batch_size

            y_true.extend(labels.cpu().numpy().tolist())
            y_pred.extend(preds.cpu().numpy().tolist())

    avg_loss = running_loss / max(total_samples, 1)
    labels_order = list(range(len(LABEL_TO_INDEX)))
    avg_acc = float(np.mean(np.array(y_true) == np.array(y_pred))) if y_true else 0.0
    macro_f1 = f1_score(y_true, y_pred, average="macro", labels=labels_order, zero_division=0)
    recalls = recall_score(y_true, y_pred, labels=labels_order, average=None, zero_division=0)
    recall_by_class = {
        INDEX_TO_LABEL[idx]: float(recalls[idx]) for idx in labels_order
    }
    return avg_loss, avg_acc, float(macro_f1), recall_by_class, y_true, y_pred


def parse_args() -> argparse.Namespace:
    script_dir = Path(__file__).resolve().parent
    default_train = script_dir / "outputs" / "splits" / "train_small.csv"
    default_val = script_dir / "outputs" / "splits" / "val_small.csv"
    default_model = script_dir / "outputs" / "best_model.pth"
    default_mapping = script_dir / "outputs" / "label_mapping.json"

    parser = argparse.ArgumentParser(description="Train HAM10000 classifier on small split (CPU-only).")
    parser.add_argument("--train-csv", type=Path, default=default_train)
    parser.add_argument("--val-csv", type=Path, default=default_val)
    parser.add_argument("--epochs", type=int, default=15)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--weight-decay", type=float, default=1e-4)
    parser.add_argument("--dropout", type=float, default=0.4)
    parser.add_argument("--freeze-first-residual-layers", type=int, default=2)
    parser.add_argument("--early-stop-patience", type=int, default=3)
    parser.add_argument("--model-out", type=Path, default=default_model)
    parser.add_argument("--mapping-out", type=Path, default=default_mapping)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    set_seed(RANDOM_SEED)

    device = torch.device("cpu")
    print(f"Using device: {device}")

    train_loader, val_loader, label_mapping, class_weights = load_data(
        train_csv=args.train_csv,
        val_csv=args.val_csv,
        batch_size=args.batch_size,
    )

    model = build_model(
        num_classes=len(label_mapping),
        dropout_p=args.dropout,
        freeze_first_n_residual_layers=args.freeze_first_residual_layers,
    ).to(device)
    criterion = nn.CrossEntropyLoss(weight=class_weights.to(device))
    optimizer = Adam(
        [p for p in model.parameters() if p.requires_grad],
        lr=args.lr,
        weight_decay=args.weight_decay,
    )
    scheduler = ReduceLROnPlateau(
        optimizer,
        mode="max",
        factor=0.5,
        patience=1,
        threshold=1e-4,
        min_lr=1e-6,
    )

    print("\nTraining started...")
    best_val_f1 = -1.0
    best_epoch = 0
    no_improve_epochs = 0

    for epoch in range(1, args.epochs + 1):
        train_loss, train_acc = train_one_epoch(
            model=model,
            loader=train_loader,
            criterion=criterion,
            optimizer=optimizer,
            device=device,
        )

        val_loss, val_acc, val_macro_f1, recall_by_class, y_true, y_pred = validate(
            model=model,
            loader=val_loader,
            criterion=criterion,
            device=device,
        )

        scheduler.step(val_macro_f1)
        current_lr = optimizer.param_groups[0]["lr"]
        mel_recall = recall_by_class.get("mel", 0.0)

        per_class_recall_str = " | ".join(
            [f"{cls}:{recall_by_class.get(cls, 0.0):.2f}" for cls in LABEL_TO_INDEX]
        )

        print(
            f"Epoch {epoch:02d}/{args.epochs} | "
            f"lr: {current_lr:.6f} | "
            f"train_loss: {train_loss:.4f} | "
            f"train_acc: {train_acc:.4f} | "
            f"val_loss: {val_loss:.4f} | "
            f"val_acc: {val_acc:.4f} | "
            f"val_macro_f1: {val_macro_f1:.4f} | "
            f"mel_recall: {mel_recall:.4f}"
        )
        print(f"  Recall by class -> {per_class_recall_str}")

        if val_macro_f1 > best_val_f1 + 1e-6:
            best_val_f1 = val_macro_f1
            best_epoch = epoch
            no_improve_epochs = 0
            args.model_out.parent.mkdir(parents=True, exist_ok=True)
            torch.save(model.state_dict(), args.model_out)
            print(f"  [BEST] Saved checkpoint at epoch {epoch} with val_macro_f1={best_val_f1:.4f}")
        else:
            no_improve_epochs += 1
            print(f"  [EARLY-STOP CHECK] No improvement for {no_improve_epochs}/{args.early_stop_patience} epochs")
            if no_improve_epochs >= args.early_stop_patience:
                print("  [EARLY-STOP] Stopping training.")
                break

    if not args.model_out.exists():
        raise RuntimeError("Best model checkpoint was not saved.")

    model.load_state_dict(torch.load(args.model_out, map_location=device))
    val_loss, val_acc, val_macro_f1, recall_by_class, y_true, y_pred = validate(
        model=model,
        loader=val_loader,
        criterion=criterion,
        device=device,
    )

    labels_order = list(range(len(label_mapping)))
    target_names = [INDEX_TO_LABEL[idx] for idx in labels_order]

    cm = confusion_matrix(y_true, y_pred, labels=labels_order)
    report = classification_report(
        y_true,
        y_pred,
        labels=labels_order,
        target_names=target_names,
        digits=4,
        zero_division=0,
    )
    overall_acc = val_acc

    print(f"\nBest checkpoint epoch: {best_epoch}")
    print(f"Best val macro F1: {best_val_f1:.4f}")
    print("\nValidation Confusion Matrix (rows=true, cols=pred):")
    print(cm)
    print("\nValidation Classification Report:")
    print(report)
    print("Per-class Recall:")
    for cls in LABEL_TO_INDEX:
        print(f"  {cls}: {recall_by_class.get(cls, 0.0):.4f}")
    print(f"Overall Validation Accuracy: {overall_acc:.4f}")
    print(f"Overall Validation Macro F1: {val_macro_f1:.4f}")

    args.mapping_out.parent.mkdir(parents=True, exist_ok=True)
    with open(args.mapping_out, "w", encoding="utf-8") as f:
        json.dump(label_mapping, f, indent=2)

    print("\nSaved artifacts:")
    print(f"  Best model weights: {args.model_out}")
    print(f"  Label mapping: {args.mapping_out}")


if __name__ == "__main__":
    main()
