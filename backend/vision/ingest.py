from __future__ import annotations

from typing import Optional, Tuple, Union

try:
    import cv2
except ImportError:  # pragma: no cover
    cv2 = None  # type: ignore[assignment]
import numpy as np


class VideoIngestor:
    """
    Layer A video source reader supporting RTSP streams, video files, and webcams.
    Falls back to synthetic 720p frames when no physical camera/stream is open.
    """

    def __init__(self, source: Optional[Union[str, int]] = None, width: int = 1280, height: int = 720) -> None:
        self.source = source
        self.width = width
        self.height = height
        self.cap = None
        if source is not None and cv2 is not None:
            self.cap = cv2.VideoCapture(source)

    def read_frame(self) -> Tuple[bool, np.ndarray]:
        if self.cap is not None and self.cap.isOpened():
            ok, frame = self.cap.read()
            if ok and frame is not None:
                if frame.shape[1] != self.width or frame.shape[0] != self.height:
                    frame = cv2.resize(frame, (self.width, self.height))
                return True, frame
            # Loop video file if ended
            if isinstance(self.source, str) and not self.source.startswith("rtsp://"):
                self.cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                ok, frame = self.cap.read()
                if ok and frame is not None:
                    return True, cv2.resize(frame, (self.width, self.height))

        # Synthetic 720p dark frame fallback (when running headless without camera)
        blank = np.zeros((self.height, self.width, 3), dtype=np.uint8)
        blank[:, :] = (18, 13, 9)
        return False, blank

    def release(self) -> None:
        if self.cap is not None:
            self.cap.release()
            self.cap = None
