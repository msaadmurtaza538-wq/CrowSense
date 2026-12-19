from __future__ import annotations

from datetime import datetime, timezone
from typing import Dict, List, Literal, Tuple

from schemas import (
    AggregateMetrics,
    BoundingBox,
    ExpressionClass,
    ExpressionDistribution,
    FaceTrack,
    ProductContext,
    TelemetryFrame,
    ZoneSummary,
)
from vision.preprocessing import passes_quality_gate
from vision.tracker import TrackedState
from inference.head_pose import HeadPoseEstimator


def _zone_for_x(cx: float) -> Literal["Zone A", "Zone B", "Zone C"]:
    if cx < 0.36:
        return "Zone A"
    if cx < 0.68:
        return "Zone B"
    return "Zone C"


def build_telemetry_frame(
    tracks_state: List[TrackedState],
    frame_index: int,
    source_id: str,
    context: ProductContext,
    unique_impressions: int,
    fps: float,
    latency_ms: int,
    pose_estimator: HeadPoseEstimator,
    now_monotonic: float,
) -> Tuple[TelemetryFrame, List[ZoneSummary]]:
    dist_counts: Dict[str, int] = {
        "Happy": 0,
        "Neutral": 0,
        "Surprised": 0,
        "Sad": 0,
        "Angry": 0,
        "Fear": 0,
        "Disgust": 0,
        "Uncertain": 0,
    }

    face_tracks: List[FaceTrack] = []
    for st in tracks_state:
        gated = not passes_quality_gate(st.pixel_size, st.confidence)
        expr: ExpressionClass = "Uncertain" if gated else st.cached_expression
        dist_counts[expr] += 1

        pose = pose_estimator.estimate(st.x, st.y, st.w, st.h)
        dwell = max(1, int(round(now_monotonic - st.first_seen)))
        zone = _zone_for_x(st.x + st.w / 2.0)

        face_tracks.append(
            FaceTrack(
                trackId=st.track_id,
                bbox=BoundingBox(
                    x=round(st.x, 4),
                    y=round(st.y, 4),
                    w=round(st.w, 4),
                    h=round(st.h, 4),
                    pixelSize=st.pixel_size,
                ),
                expression=expr,
                confidence=round(st.cached_expr_conf if not gated else st.confidence, 2),
                headPose=pose,
                dwellSeconds=dwell,
                qualityGated=gated,
                zone=zone,
            )
        )

    valid_tracks = [t for t in face_tracks if not t.qualityGated]
    valid_count = max(1, len(valid_tracks))
    facing_count = sum(1 for t in valid_tracks if t.headPose.facingScreen)
    attention_index = round((facing_count / valid_count) * 100) if valid_tracks else 0

    positive = dist_counts["Happy"] + dist_counts["Surprised"] * 0.7
    negative = (
        dist_counts["Angry"]
        + dist_counts["Fear"]
        + dist_counts["Disgust"]
        + dist_counts["Sad"] * 0.8
    )
    net_valence = round(((positive - negative) / valid_count) * 100) if valid_tracks else 0
    engagement = max(0, min(100, round(attention_index * 0.62 + ((net_valence + 100) / 2.0) * 0.38)))

    neg_share = round((negative / valid_count) * 100) if valid_tracks else 0
    warning: Literal["normal", "elevated", "alert"] = (
        "alert" if neg_share >= 34 else "elevated" if neg_share >= 22 else "normal"
    )

    avg_dwell = (
        round(sum(t.dwellSeconds for t in face_tracks) / len(face_tracks), 1)
        if face_tracks
        else 0.0
    )
    avg_conf = (
        round((sum(t.confidence for t in valid_tracks) / len(valid_tracks)) * 100)
        if valid_tracks
        else 0
    )

    metrics = AggregateMetrics(
        timestamp=datetime.now(timezone.utc).isoformat(),
        frameIndex=frame_index,
        activeTracks=len(face_tracks),
        validTracks=len(valid_tracks),
        qualityGatedCount=dist_counts["Uncertain"],
        uniqueImpressions=unique_impressions,
        attentionIndex=attention_index,
        engagementScore=engagement,
        netValence=net_valence,
        avgDwellSeconds=avg_dwell,
        fps=round(fps, 1),
        latencyMs=latency_ms,
        confidenceScore=avg_conf,
        earlyWarningLevel=warning,
        expressionMix=ExpressionDistribution(**dist_counts),
    )

    frame = TelemetryFrame(
        sourceId=source_id,
        context=context,
        tracks=face_tracks,
        metrics=metrics,
    )

    zone_labels = {
        "Zone A": "Zone A",
        "Zone B": "Zone B",
        "Zone C": "Zone C",
    }
    zones: List[ZoneSummary] = []
    for zid in ("Zone A", "Zone B", "Zone C"):
        z_tracks = [t for t in face_tracks if t.zone == zid]
        z_valid = [t for t in z_tracks if not t.qualityGated]
        z_facing = sum(1 for t in z_valid if t.headPose.facingScreen)
        counts: Dict[ExpressionClass, int] = {}
        for t in z_valid:
            counts[t.expression] = counts.get(t.expression, 0) + 1
        dom: ExpressionClass = (
            max(counts.items(), key=lambda kv: kv[1])[0] if counts else "Neutral"
        )
        zones.append(
            ZoneSummary(
                id=zid,  # type: ignore[arg-type]
                label=zone_labels[zid],
                occupancy=len(z_tracks),
                avgDwellSec=round(sum(t.dwellSeconds for t in z_tracks) / len(z_tracks))
                if z_tracks
                else 0,
                attentionRate=round((z_facing / len(z_valid)) * 100) if z_valid else 0,
                dominantMood=dom,
            )
        )

    return frame, zones
