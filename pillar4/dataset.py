from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple

from PIL import Image, UnidentifiedImageError
import torch
from torch.utils.data import Dataset
from torchvision import transforms


IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]
IMAGE_SIZE = (224, 224)
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff", ".webp"}


def get_default_transform() -> transforms.Compose:
    return transforms.Compose(
        [
            transforms.Resize(IMAGE_SIZE),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )


class DFUClassificationDataset(Dataset):
    def __init__(
        self,
        root: str,
        split: str,
        transform: Optional[Callable] = None,
    ) -> None:
        if split not in {"train", "valid", "test"}:
            raise ValueError("split must be one of: train, valid, test")

        self.root = Path(root)
        self.split = split
        self.split_dir = self.root / split

        if not self.split_dir.exists():
            raise FileNotFoundError(f"Split directory not found: {self.split_dir}")

        class_source_dir = self.root / "train"
        if not class_source_dir.exists():
            class_source_dir = self.split_dir

        class_names = sorted(
            [p.name for p in class_source_dir.iterdir() if p.is_dir()]
        )

        if not class_names:
            raise ValueError("No class directories found.")

        self.class_to_idx: Dict[str, int] = {
            class_name: idx for idx, class_name in enumerate(class_names)
        }
        print(f"class_to_idx: {self.class_to_idx}")

        self.transform = transform if transform is not None else get_default_transform()

        self.samples: List[Tuple[Path, int]] = []
        for class_name in class_names:
            class_dir = self.split_dir / class_name
            if not class_dir.exists() or not class_dir.is_dir():
                continue

            label_idx = self.class_to_idx[class_name]
            for image_path in sorted(class_dir.rglob("*")):
                if not image_path.is_file():
                    continue
                if image_path.suffix.lower() not in IMAGE_EXTENSIONS:
                    continue
                if self._is_valid_image(image_path):
                    self.samples.append((image_path, label_idx))
                else:
                    print(f"[WARNING] Skipping corrupted image: {image_path}")

        if not self.samples:
            raise ValueError(f"No valid images found in split: {self.split}")

        print(f"[INFO] Total samples: {len(self.samples)}")
        class_dist: Dict[str, int] = {name: 0 for name in class_names}
        for _, label_idx in self.samples:
            class_dist[class_names[label_idx]] += 1
        for class_name, count in class_dist.items():
            print(f"[INFO] Class {self.class_to_idx[class_name]} ({class_name}): {count} samples")

        # Imbalance warning: flag any class below 50% of the average count
        avg_count = len(self.samples) / max(1, len(class_names))
        for class_name, count in class_dist.items():
            if count < avg_count * 0.5:
                print(
                    f"[WARNING] Class {self.class_to_idx[class_name]} ({class_name}) "
                    f"has only {count} samples — significantly below average ({avg_count:.0f}). "
                    "Consider augmentation or resampling."
                )

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, index: int) -> Tuple[torch.Tensor, int]:
        if index < 0 or index >= len(self.samples):
            raise IndexError("Index out of range")

        start_index = index
        while True:
            image_path, label_idx = self.samples[index]
            try:
                with Image.open(image_path) as img:
                    image = img.convert("RGB")
                image_tensor = self.transform(image)
                return image_tensor, label_idx
            except (UnidentifiedImageError, OSError, ValueError):
                index = (index + 1) % len(self.samples)
                if index == start_index:
                    raise RuntimeError("No readable images available in dataset")

    @staticmethod
    def _is_valid_image(image_path: Path) -> bool:
        try:
            with Image.open(image_path) as img:
                img.verify()
            return True
        except (UnidentifiedImageError, OSError, ValueError):
            return False
