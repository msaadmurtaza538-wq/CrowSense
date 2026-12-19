from __future__ import annotations

from typing import Tuple

try:
    import cv2
except ImportError:  # pragma: no cover
    cv2 = None  # type: ignore[assignment]
import numpy as np

MIN_FACE_PIXEL_SIZE = 20
MIN_DETECTOR_CONFIDENCE = 0.55


def apply_clahe_bgr(crop_bgr: np.ndarray, clip_limit: float = 2.0, tile_grid: int = 4) -> np.ndarray:
    """
    CLAHE contrast normalisation on face crops before expression classification.
    Operates on the L channel in LAB space to preserve colour balance.
    """
    if cv2 is None or crop_bgr.size == 0:
        return crop_bgr
    lab = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=clip_limit, tileGridSize=(tile_grid, tile_grid))
    l_norm = clahe.apply(l_ch)
    merged = cv2.merge((l_norm, a_ch, b_ch))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)


def passes_quality_gate(
    pixel_size: int,
    confidence: float,
    min_px: int = MIN_FACE_PIXEL_SIZE,
    min_conf: float = MIN_DETECTOR_CONFIDENCE,
) -> bool:
    """Faces below 20x20px or low detector confidence are marked Uncertain and excluded."""
    return pixel_size >= min_px and confidence >= min_conf


def extract_normalized_crop(
    frame_bgr: np.ndarray,
    x: float,
    y: float,
    w: float,
    h: float,
    target_size: Tuple[int, int] = (224, 224),
) -> np.ndarray:
    """Crop normalized [0..1] face box, apply CLAHE, and resize for MobileNetV3."""
    h_img, w_img = frame_bgr.shape[:2]
    x1 = max(0, int(x * w_img))
    y1 = max(0, int(y * h_img))
    x2 = min(w_img, int((x + w) * w_img))
    y2 = min(h_img, int((y + h) * h_img))
    if x2 <= x1 or y2 <= y1:
        return np.zeros((target_size[1], target_size[0], 3), dtype=np.uint8)
    if cv2 is None:
        return np.zeros((target_size[1], target_size[0], 3), dtype=np.uint8)
    crop = frame_bgr[y1:y2, x1:x2]
    norm = apply_clahe_bgr(crop)
    return cv2.resize(norm, target_size, interpolation=cv2.INTER_LINEAR)
