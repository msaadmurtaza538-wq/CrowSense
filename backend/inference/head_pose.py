from __future__ import annotations

from schemas import HeadPose


class HeadPoseEstimator:
    """
    Estimates pitch/yaw and Attention Index (facingScreen) from face bounding box
    geometry (and facial landmarks when available).
    """

    def __init__(self, max_yaw_deg: int = 22, max_pitch_deg: int = 18) -> None:
        self.max_yaw_deg = max_yaw_deg
        self.max_pitch_deg = max_pitch_deg

    def estimate(self, x: float, y: float, w: float, h: float) -> HeadPose:
        cx = x + w / 2.0
        cy = y + h / 2.0
        # Approximate yaw/pitch relative to camera optical center
        yaw = int(round((cx - 0.5) * 45.0))
        pitch = int(round((cy - 0.42) * 35.0))
        facing = abs(yaw) <= self.max_yaw_deg and abs(pitch) <= self.max_pitch_deg
        return HeadPose(pitch=pitch, yaw=yaw, facingScreen=facing)
