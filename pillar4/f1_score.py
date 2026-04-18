"""
Scratch script: compute per-class and macro/weighted F1 for the current DFU model.
Uses only existing pillar4 modules — no new dependencies.
Run from: pillar4/
    python f1_score.py --model outputs/models/best_model.pth --data-root data
"""
import argparse

import torch
from torch.utils.data import DataLoader

from dataset import DFUClassificationDataset
from model import create_model

NUM_CLASSES = 4


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", type=str, default="outputs/models/best_model.pth")
    parser.add_argument("--data-root", type=str, default="data")
    parser.add_argument("--split", type=str, default="test", choices=["train", "valid", "test"])
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--num-workers", type=int, default=0)
    return parser.parse_args()


def compute_f1(confusion: torch.Tensor) -> tuple[list[float], list[float], list[float], list[int]]:
    precisions, recalls, f1s, supports = [], [], [], []
    for i in range(NUM_CLASSES):
        tp = confusion[i, i].item()
        fp = confusion[:, i].sum().item() - tp
        fn = confusion[i, :].sum().item() - tp
        support = int(confusion[i, :].sum().item())

        p = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        r = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f = 2 * p * r / (p + r) if (p + r) > 0 else 0.0

        precisions.append(p)
        recalls.append(r)
        f1s.append(f)
        supports.append(support)
    return precisions, recalls, f1s, supports


def main() -> None:
    args = parse_args()
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[INFO] Device: {device}")
    print(f"[INFO] Split : {args.split}")
    print(f"[INFO] Model : {args.model}\n")

    dataset = DFUClassificationDataset(root=args.data_root, split=args.split)
    loader = DataLoader(dataset, batch_size=args.batch_size, shuffle=False, num_workers=args.num_workers)

    # Reverse map: idx → class name
    idx_to_class = {v: k for k, v in dataset.class_to_idx.items()}

    checkpoint = torch.load(args.model, map_location=device, weights_only=False)
    state_dict = checkpoint["model_state_dict"] if "model_state_dict" in checkpoint else checkpoint

    model = create_model(num_classes=NUM_CLASSES, pretrained=False).to(device)
    model.load_state_dict(state_dict)
    model.eval()

    confusion = torch.zeros((NUM_CLASSES, NUM_CLASSES), dtype=torch.int64)
    total_correct = 0
    total_samples = 0

    with torch.no_grad():
        for images, labels in loader:
            images = images.to(device)
            labels = labels.to(device)
            preds = torch.argmax(model(images), dim=1)
            total_correct += (preds == labels).sum().item()
            total_samples += labels.size(0)
            for t, p in zip(labels, preds):
                confusion[int(t.item()), int(p.item())] += 1

    accuracy = total_correct / max(1, total_samples)
    precisions, recalls, f1s, supports = compute_f1(confusion)

    # Macro F1 (unweighted average)
    macro_f1 = sum(f1s) / NUM_CLASSES

    # Weighted F1 (weighted by support)
    total_support = sum(supports)
    weighted_f1 = sum(f * s for f, s in zip(f1s, supports)) / max(1, total_support)

    # ── Report ──────────────────────────────────────────────────────────────
    col = 14
    print(f"{'Metric':<{col}} {'Precision':>10} {'Recall':>10} {'F1':>10} {'Support':>10}")
    print("-" * 58)
    for i in range(NUM_CLASSES):
        label = f"Class {i} ({idx_to_class.get(i, '?')})"
        print(f"{label:<{col}} {precisions[i]:>10.4f} {recalls[i]:>10.4f} {f1s[i]:>10.4f} {supports[i]:>10}")
    print("-" * 58)
    print(f"{'Macro avg':<{col}} {sum(precisions)/NUM_CLASSES:>10.4f} {sum(recalls)/NUM_CLASSES:>10.4f} {macro_f1:>10.4f} {total_support:>10}")
    print(f"{'Weighted avg':<{col}} {'':>10} {'':>10} {weighted_f1:>10.4f} {total_support:>10}")
    print(f"\nOverall Accuracy : {accuracy:.4f}")
    print(f"Macro F1         : {macro_f1:.4f}")
    print(f"Weighted F1      : {weighted_f1:.4f}")

    print("\nConfusion Matrix (rows=true, cols=pred):")
    header = "       " + "".join(f"  P{i}" for i in range(NUM_CLASSES))
    print(header)
    for i, row in enumerate(confusion.tolist()):
        print(f"  T{i}   " + "".join(f"{v:>4}" for v in row))


if __name__ == "__main__":
    main()
