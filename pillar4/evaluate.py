import argparse

import torch
from torch.utils.data import DataLoader

from dataset import DFUClassificationDataset
from model import create_model


NUM_CLASSES = 4


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-root", type=str, default="data")
    parser.add_argument("--model-path", type=str, default="outputs/models/best_model.pth")
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--num-workers", type=int, default=0)
    return parser.parse_args()


def load_checkpoint(model_path: str, device: torch.device) -> dict:
    checkpoint = torch.load(model_path, map_location=device, weights_only=False)
    if isinstance(checkpoint, dict) and "model_state_dict" in checkpoint:
        return checkpoint["model_state_dict"]
    return checkpoint


def compute_metrics(confusion_matrix: torch.Tensor) -> tuple[list[float], list[float]]:
    precisions: list[float] = []
    recalls: list[float] = []

    for class_idx in range(NUM_CLASSES):
        tp = confusion_matrix[class_idx, class_idx].item()
        fp = confusion_matrix[:, class_idx].sum().item() - tp
        fn = confusion_matrix[class_idx, :].sum().item() - tp

        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0

        precisions.append(precision)
        recalls.append(recall)

    return precisions, recalls


def print_classification_report(
    confusion_matrix: torch.Tensor,
    precisions: list[float],
    recalls: list[float],
) -> None:
    print("classification_report")
    print("class precision recall support")
    for class_idx in range(NUM_CLASSES):
        support = int(confusion_matrix[class_idx, :].sum().item())
        print(
            f"{class_idx} "
            f"{precisions[class_idx]:.6f} "
            f"{recalls[class_idx]:.6f} "
            f"{support}"
        )


def main() -> None:
    args = parse_args()
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    test_dataset = DFUClassificationDataset(root=args.data_root, split="test")
    test_loader = DataLoader(
        test_dataset,
        batch_size=args.batch_size,
        shuffle=False,
        num_workers=args.num_workers,
    )

    model = create_model(num_classes=NUM_CLASSES, pretrained=False).to(device)
    state_dict = load_checkpoint(args.model_path, device)
    model.load_state_dict(state_dict)
    model.eval()

    confusion_matrix = torch.zeros((NUM_CLASSES, NUM_CLASSES), dtype=torch.int64)
    total_correct = 0
    total_samples = 0

    with torch.no_grad():
        for images, labels in test_loader:
            images = images.to(device)
            labels = labels.to(device)

            logits = model(images)
            preds = torch.argmax(logits, dim=1)

            total_correct += (preds == labels).sum().item()
            total_samples += labels.size(0)

            for true_label, pred_label in zip(labels, preds):
                confusion_matrix[int(true_label.item()), int(pred_label.item())] += 1

    accuracy = total_correct / max(1, total_samples)
    precisions, recalls = compute_metrics(confusion_matrix)

    print(f"accuracy: {accuracy:.6f}")
    print("confusion_matrix:")
    for row in confusion_matrix.tolist():
        print(row)

    print("per_class_precision:")
    for class_idx, precision in enumerate(precisions):
        print(f"class_{class_idx}: {precision:.6f}")

    print("per_class_recall:")
    for class_idx, recall in enumerate(recalls):
        print(f"class_{class_idx}: {recall:.6f}")

    # --- Step 4: per-class accuracy ---
    print("per_class_accuracy:")
    for class_idx in range(NUM_CLASSES):
        class_total = int(confusion_matrix[class_idx, :].sum().item())
        class_correct = int(confusion_matrix[class_idx, class_idx].item())
        class_acc = class_correct / class_total if class_total > 0 else 0.0
        print(f"Class {class_idx} Accuracy: {class_acc:.6f}")

    # Identify weakest class by lowest recall
    weakest_class = int(recalls.index(min(recalls)))
    print(f"[INSIGHT] Weakest class: {weakest_class}")

    print_classification_report(confusion_matrix, precisions, recalls)


if __name__ == "__main__":
    main()
