from __future__ import annotations

import cv2
import numpy as np
import torch
from PIL import Image
from torchvision import transforms

IMAGE_SIZE = (224, 224)
IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]

BLUR_THRESHOLD = 100.0
BRIGHTNESS_THRESHOLD = 50.0
CONTRAST_THRESHOLD = 30.0


def get_inference_transform() -> transforms.Compose:
    return transforms.Compose(
        [
            transforms.Resize(IMAGE_SIZE),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )


_TRANSFORM = get_inference_transform()


def preprocess_image(image: Image.Image) -> torch.Tensor:
    if not isinstance(image, Image.Image):
        raise ValueError("Input must be a PIL image")

    image_rgb = image.convert("RGB")
    return _TRANSFORM(image_rgb)


def assess_image_quality(image: Image.Image) -> tuple[str, bool]:
    if not isinstance(image, Image.Image):
        raise ValueError("Input must be a PIL image")

    image_rgb = np.array(image.convert("RGB"))
    image_bgr = cv2.cvtColor(image_rgb, cv2.COLOR_RGB2BGR)
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)

    laplacian_variance = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness_mean = float(gray.mean())
    contrast_std = float(gray.std())

    is_blurry = laplacian_variance < BLUR_THRESHOLD
    is_dark = brightness_mean < BRIGHTNESS_THRESHOLD
    is_low_contrast = contrast_std < CONTRAST_THRESHOLD

    valid = not (is_blurry or is_dark or is_low_contrast)
    quality = "good" if valid else "poor"
    return quality, valid
