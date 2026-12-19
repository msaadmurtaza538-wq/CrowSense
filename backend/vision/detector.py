from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import List, Optional

try:
    import cv2
except ImportError:  # pragma: no cover
    cv2 = None  # type: ignore[assignment]
import numpy as np


@dataclass
class RawDetection:
    """Normalized bounding box [0..1] + detector confidence + pixel width."""
    x: float
    y: float
    w: float
    h: float
    confidence: float
    pixel_size: int


class BaseFaceDetector(ABC):
    """Swappable detector interface (allows replacing YOLOv8-Face without touching downstream)."""

    @abstractmethod
    def detect(self, frame_bgr: np.ndarray) -> List[RawDetection]:
        raise NotImplementedError


class OpenCVHaarDetector(BaseFaceDetector):
    """Zero-dependency OpenCV Haar Cascade detector used as immediate CPU fallback."""

    def __init__(self) -> None:
        self.cascade = None
        if cv2 is not None and hasattr(cv2, "CascadeClassifier") and hasattr(cv2, "data"):
            cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
            self.cascade = cv2.CascadeClassifier(cascade_path)

    def detect(self, frame_bgr: np.ndarray) -> List[RawDetection]:
        if cv2 is None or self.cascade is None:
            return []
        h_img, w_img = frame_bgr.shape[:2]
        gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY)
        faces = self.cascade.detectMultiScale(
            gray,
            scaleFactor=1.15,
            minNeighbors=4,
            minSize=(16, 16),
        )
        detections: List[RawDetection] = []
        for (x, y, w, h) in faces:
            detections.append(
                RawDetection(
                    x=float(x / w_img),
                    y=float(y / h_img),
                    w=float(w / w_img),
                    h=float(h / h_img),
                    confidence=0.82,
                    pixel_size=int(min(w, h)),
                )
            )
        return detections


class YOLOv8FaceDetector(BaseFaceDetector):
    """
    Ultralytics YOLOv8-Face detector.
    Falls back cleanly to OpenCVHaarDetector if ultralytics/weights are unavailable.
    """

    def __init__(self, weights_path: Optional[str] = None, conf_threshold: float = 0.35) -> None:
        self.conf_threshold = conf_threshold
        self.model = None
        self.fallback = OpenCVHaarDetector()

        if weights_path:
            try:
                from ultralytics import YOLO  # type: ignore

                self.model = YOLO(weights_path)
            except Exception:
                self.model = None

    def detect(self, frame_bgr: np.ndarray) -> List[RawDetection]:
        if self.model is None:
            return self.fallback.detect(frame_bgr)

        h_img, w_img = frame_bgr.shape[:2]
        results = self.model.predict(frame_bgr, conf=self.conf_threshold, verbose=False)
        detections: List[RawDetection] = []
        for res in results:
            if res.boxes is None:
                continue
            for box in res.boxes:
                x1, y1, x2, y2 = box.xyxy[0].tolist()
                conf = float(box.conf[0].item())
                bw = max(1.0, x2 - x1)
                bh = max(1.0, y2 - y1)
                detections.append(
                    RawDetection(
                        x=float(x1 / w_img),
                        y=float(y1 / h_img),
                        w=float(bw / w_img),
                        h=float(bh / h_img),
                        confidence=conf,
                        pixel_size=int(min(bw, bh)),
                    )
                )
        return detections
