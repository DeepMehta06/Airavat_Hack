from typing import Dict

import cv2


BLUR_THRESHOLD = 100.0
BRIGHTNESS_THRESHOLD = 50.0
CONTRAST_THRESHOLD = 30.0


def check_image_quality(image) -> Dict[str, bool]:
    if image is None:
        return {
            "is_blurry": True,
            "is_dark": True,
            "is_low_contrast": True,
            "valid": False,
        }

    if len(image.shape) == 3:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    else:
        gray = image

    laplacian_variance = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness_mean = float(gray.mean())
    contrast_std = float(gray.std())

    is_blurry = laplacian_variance < BLUR_THRESHOLD
    is_dark = brightness_mean < BRIGHTNESS_THRESHOLD
    is_low_contrast = contrast_std < CONTRAST_THRESHOLD
    valid = not (is_blurry or is_dark or is_low_contrast)

    return {
        "is_blurry": is_blurry,
        "is_dark": is_dark,
        "is_low_contrast": is_low_contrast,
        "valid": valid,
    }
