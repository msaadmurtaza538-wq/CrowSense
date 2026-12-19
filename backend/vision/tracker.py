from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

from schemas import ExpressionClass
from vision.detector import RawDetection


@dataclass
class TrackedState:
    track_id: str
    x: float
    y: float
    w: float
    h: float
    confidence: float
    pixel_size: int
    first_seen: float
    last_seen: float
    misses: int = 0
    cached_expression: ExpressionClass = "Neutral"
    cached_expr_conf: float = 0.78


def _iou(a: Tuple[float, float, float, float], b: Tuple[float, float, float, float]) -> float:
    ax1, ay1, aw, ah = a
    bx1, by1, bw, bh = b
    ax2, ay2 = ax1 + aw, ay1 + ah
    bx2, by2 = bx1 + bw, by1 + bh

    ix1, iy1 = max(ax1, bx1), max(ay1, by1)
    ix2, iy2 = min(ax2, bx2), min(ay2, by2)
    iw, ih = max(0.0, ix2 - ix1), max(0.0, iy2 - iy1)
    inter = iw * ih
    if inter <= 0:
        return 0.0
    union = aw * ah + bw * bh - inter
    return inter / max(1e-6, union)


class ByteTrackStyleTracker:
    """
    Lightweight ByteTrack-inspired persistent ephemeral ID tracker.
    Matches high- and low-confidence detections via IOU and carries expression labels
    between K-th frame batched inference ticks.
    """

    def __init__(self, iou_threshold: float = 0.25, max_misses: int = 6) -> None:
        self.iou_threshold = iou_threshold
        self.max_misses = max_misses
        self._next_id = 101
        self._tracks: Dict[str, TrackedState] = {}
        self.unique_impressions = 0

    def update(self, detections: List[RawDetection], now: Optional[float] = None) -> List[TrackedState]:
        ts = now if now is not None else time.monotonic()

        unmatched_tracks = set(self._tracks.keys())
        unmatched_dets = set(range(len(detections)))

        # Greedy IOU matching
        pairs: List[Tuple[float, str, int]] = []
        for tid, tr in self._tracks.items():
            for idx, det in enumerate(detections):
                score = _iou((tr.x, tr.y, tr.w, tr.h), (det.x, det.y, det.w, det.h))
                if score >= self.iou_threshold:
                    pairs.append((score, tid, idx))

        pairs.sort(key=lambda item: item[0], reverse=True)
        for _, tid, idx in pairs:
            if tid not in unmatched_tracks or idx not in unmatched_dets:
                continue
            det = detections[idx]
            tr = self._tracks[tid]
            tr.x, tr.y, tr.w, tr.h = det.x, det.y, det.w, det.h
            tr.confidence = det.confidence
            tr.pixel_size = det.pixel_size
            tr.last_seen = ts
            tr.misses = 0
            unmatched_tracks.remove(tid)
            unmatched_dets.remove(idx)

        # Age unmatched tracks
        for tid in list(unmatched_tracks):
            tr = self._tracks[tid]
            tr.misses += 1
            if tr.misses > self.max_misses:
                del self._tracks[tid]

        # Spawn new ephemeral tracks
        for idx in unmatched_dets:
            det = detections[idx]
            tid = f"T-{self._next_id}"
            self._next_id += 1
            self.unique_impressions += 1
            self._tracks[tid] = TrackedState(
                track_id=tid,
                x=det.x,
                y=det.y,
                w=det.w,
                h=det.h,
                confidence=det.confidence,
                pixel_size=det.pixel_size,
                first_seen=ts,
                last_seen=ts,
            )

        return list(self._tracks.values())
