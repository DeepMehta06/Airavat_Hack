import argparse
from pathlib import Path

import torch
from torch import nn
from torch.optim import Adam
from torch.utils.data import DataLoader, WeightedRandomSampler
from torchvision import transforms

from dataset import (
    DFUClassificationDataset,
    IMAGE_SIZE,
    IMAGENET_MEAN,
    IMAGENET_STD,
)
from model import create_model


NUM_CLASSES = 4


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-root", type=str, default="data")
    parser.add_argument("--epochs", type=int, default=20)
    parser.add_argument("--phase1-epochs", type=int, default=6)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--phase1-lr", type=float, default=3e-4)
    parser.add_argument("--phase2-lr", type=float, default=1e-5)
    # Use slightly higher default patience to avoid premature stopping.
    parser.add_argument("--patience", type=int, default=4)
    parser.add_argument("--num-workers", type=int, default=0)
    parser.add_argument(
        "--model-output",
        type=str,
        default="outputs/models/best_model.pth",
    )
    return parser.parse_args()


def get_train_transform() -> transforms.Compose:
    return transforms.Compose(
        [
            # RandomResizedCrop handles spatial resize/crop for train augmentation.
            transforms.RandomResizedCrop(IMAGE_SIZE, scale=(0.7, 1.0)),
            transforms.RandomHorizontalFlip(),
            transforms.RandomRotation(25),
            transforms.ColorJitter(
                brightness=0.4,
                contrast=0.4,
                saturation=0.3,
                hue=0.02,
            ),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )


def compute_class_weights(dataset: DFUClassificationDataset, num_classes: int) -> torch.Tensor:
    counts = torch.zeros(num_classes, dtype=torch.float32)
    for _, label in dataset.samples:
        if 0 <= label < num_classes:
            counts[label] += 1.0

    total_samples = float(counts.sum().item())
    if total_samples == 0:
        return torch.ones(num_classes, dtype=torch.float32)

    weights = torch.zeros(num_classes, dtype=torch.float32)
    for class_idx in range(num_classes):
        class_count = float(counts[class_idx].item())
        if class_count > 0:
            weights[class_idx] = total_samples / (num_classes * class_count)
        else:
            weights[class_idx] = 0.0

    return weights


def build_weighted_sampler(
    dataset: DFUClassificationDataset,
    num_classes: int,
) -> WeightedRandomSampler:
    class_counts = torch.zeros(num_classes, dtype=torch.float32)
    for _, label in dataset.samples:
        if 0 <= label < num_classes:
            class_counts[label] += 1.0

    # Inverse-frequency weights for sampling.
    class_sample_weights = torch.zeros(num_classes, dtype=torch.float32)
    for class_idx in range(num_classes):
        count = float(class_counts[class_idx].item())
        class_sample_weights[class_idx] = (1.0 / count) if count > 0 else 0.0

    sample_weights = [
        float(class_sample_weights[label].item())
        for _, label in dataset.samples
    ]

    sampler_weights = torch.tensor(sample_weights, dtype=torch.double)
    return WeightedRandomSampler(
        weights=sampler_weights,
        # Sample slightly more each epoch to improve minority class exposure.
        num_samples=int(len(sample_weights) * 1.2),
        replacement=True,
    )


def freeze_backbone(model: nn.Module) -> None:
    for param in model.features.parameters():
        param.requires_grad = False


def unfreeze_backbone(model: nn.Module) -> None:
    # Phase 2 requirement: unfreeze the entire MobileNetV2 backbone.
    for param in model.features.parameters():
        param.requires_grad = True


def set_classifier_trainable(model: nn.Module) -> None:
    for param in model.classifier.parameters():
        param.requires_grad = True


def get_trainable_parameters(model: nn.Module):
    return [p for p in model.parameters() if p.requires_grad]


def train_one_epoch(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    optimizer: Adam,
    device: torch.device,
) -> float:
    model.train()
    total_loss = 0.0
    total_samples = 0

    for images, labels in loader:
        images = images.to(device)
        labels = labels.to(device)

        optimizer.zero_grad()
        logits = model(images)
        loss = criterion(logits, labels)
        loss.backward()
        optimizer.step()

        batch_size = labels.size(0)
        total_loss += loss.item() * batch_size
        total_samples += batch_size

    return total_loss / max(1, total_samples)


def validate(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    device: torch.device,
) -> tuple[float, float]:
    model.eval()
    total_loss = 0.0
    total_correct = 0
    total_samples = 0

    with torch.no_grad():
        for images, labels in loader:
            images = images.to(device)
            labels = labels.to(device)

            logits = model(images)
            loss = criterion(logits, labels)

            preds = torch.argmax(logits, dim=1)
            batch_size = labels.size(0)

            total_loss += loss.item() * batch_size
            total_correct += (preds == labels).sum().item()
            total_samples += batch_size

    validation_loss = total_loss / max(1, total_samples)
    validation_accuracy = total_correct / max(1, total_samples)
    return validation_loss, validation_accuracy


def main() -> None:
    args = parse_args()

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[INFO] Device: {device}")

    phase1_epochs = min(max(0, args.phase1_epochs), args.epochs)
    phase2_epochs = max(0, args.epochs - phase1_epochs)

    train_dataset = DFUClassificationDataset(
        root=args.data_root,
        split="train",
        transform=get_train_transform(),
    )
    valid_dataset = DFUClassificationDataset(root=args.data_root, split="valid")

    # --- Step 7: pre-training safety guards ---
    if len(train_dataset) == 0:
        raise ValueError("Empty training dataset")

    actual_classes = len(train_dataset.class_to_idx)
    if actual_classes != NUM_CLASSES:
        raise ValueError(
            f"Dataset has {actual_classes} classes but NUM_CLASSES={NUM_CLASSES}"
        )

    print(f"[INFO] class_to_idx: {train_dataset.class_to_idx}")
    print(f"[INFO] Total train samples: {len(train_dataset)}")
    print(f"[INFO] Total validation samples: {len(valid_dataset)}")

    train_sampler = build_weighted_sampler(train_dataset, NUM_CLASSES)

    train_loader = DataLoader(
        train_dataset,
        batch_size=args.batch_size,
        sampler=train_sampler,
        shuffle=False,
        num_workers=args.num_workers,
    )
    valid_loader = DataLoader(
        valid_dataset,
        batch_size=args.batch_size,
        shuffle=False,
        num_workers=args.num_workers,
    )

    model = create_model(num_classes=NUM_CLASSES, pretrained=True).to(device)

    class_weights = compute_class_weights(train_dataset, NUM_CLASSES).to(device)
    criterion = nn.CrossEntropyLoss(weight=class_weights, label_smoothing=0.1)

    best_validation_loss = float("inf")
    epochs_without_improvement = 0
    should_stop = False

    model_output_path = Path(args.model_output)
    model_output_path.parent.mkdir(parents=True, exist_ok=True)

    freeze_backbone(model)
    set_classifier_trainable(model)
    optimizer = Adam(get_trainable_parameters(model), lr=args.phase1_lr)

    for epoch in range(1, phase1_epochs + 1):
        print(f"[INFO] Learning rate: {args.phase1_lr}")
        train_loss = train_one_epoch(model, train_loader, criterion, optimizer, device)
        validation_loss, validation_accuracy = validate(model, valid_loader, criterion, device)

        print(
            f"Phase 1 | lr={args.phase1_lr:.6f} | Epoch {epoch}/{args.epochs} "
            f"train_loss={train_loss:.6f} "
            f"validation_loss={validation_loss:.6f} "
            f"validation_accuracy={validation_accuracy:.6f}"
        )

        if validation_loss < best_validation_loss:
            best_validation_loss = validation_loss
            epochs_without_improvement = 0
            print("[INFO] Model improved, saving checkpoint")
            torch.save(
                {
                    "model_state_dict": model.state_dict(),
                    "class_to_idx": train_dataset.class_to_idx,
                },
                model_output_path,
            )
        else:
            epochs_without_improvement += 1
            if epochs_without_improvement >= args.patience:
                print("[INFO] Early stopping triggered")
                should_stop = True
                break

    if not should_stop and phase2_epochs > 0:
        # Reset early stopping counter before Phase 2
        epochs_without_improvement = 0

        unfreeze_backbone(model)
        set_classifier_trainable(model)
        optimizer = Adam(get_trainable_parameters(model), lr=args.phase2_lr)

        for phase2_epoch in range(1, phase2_epochs + 1):
            epoch = phase1_epochs + phase2_epoch
            print(f"[INFO] Learning rate: {args.phase2_lr}")
            train_loss = train_one_epoch(model, train_loader, criterion, optimizer, device)
            validation_loss, validation_accuracy = validate(
                model, valid_loader, criterion, device
            )

            print(
                f"Phase 2 | lr={args.phase2_lr:.6f} | Epoch {epoch}/{args.epochs} "
                f"train_loss={train_loss:.6f} "
                f"validation_loss={validation_loss:.6f} "
                f"validation_accuracy={validation_accuracy:.6f}"
            )

            if validation_loss < best_validation_loss:
                best_validation_loss = validation_loss
                epochs_without_improvement = 0
                print("[INFO] Model improved, saving checkpoint")
                torch.save(
                    {
                        "model_state_dict": model.state_dict(),
                        "class_to_idx": train_dataset.class_to_idx,
                    },
                    model_output_path,
                )
            else:
                epochs_without_improvement += 1
                if epochs_without_improvement >= args.patience:
                    print("[INFO] Early stopping triggered")
                    break


if __name__ == "__main__":
    main()
