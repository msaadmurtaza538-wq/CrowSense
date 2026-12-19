from __future__ import annotations

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field

ExpressionClass = Literal[
    "Happy",
    "Neutral",
    "Surprised",
    "Sad",
    "Angry",
    "Fear",
    "Disgust",
    "Uncertain",
]

ProductContext = Literal["s4", "marketing", "edusphere"]


class HeadPose(BaseModel):
    pitch: int
    yaw: int
    facingScreen: bool


class BoundingBox(BaseModel):
    x: float
    y: float
    w: float
    h: float
    pixelSize: int


class FaceTrack(BaseModel):
    trackId: str
    bbox: BoundingBox
    expression: ExpressionClass
    confidence: float
    headPose: HeadPose
    dwellSeconds: int
    qualityGated: bool
    zone: Literal["Zone A", "Zone B", "Zone C"]


class ExpressionDistribution(BaseModel):
    Happy: int = 0
    Neutral: int = 0
    Surprised: int = 0
    Sad: int = 0
    Angry: int = 0
    Fear: int = 0
    Disgust: int = 0
    Uncertain: int = 0


class AggregateMetrics(BaseModel):
    timestamp: str
    frameIndex: int
    activeTracks: int
    validTracks: int
    qualityGatedCount: int
    uniqueImpressions: int
    attentionIndex: int
    engagementScore: int
    netValence: int
    avgDwellSeconds: float
    fps: float
    latencyMs: int
    confidenceScore: int
    earlyWarningLevel: Literal["normal", "elevated", "alert"]
    expressionMix: ExpressionDistribution


class TelemetryFrame(BaseModel):
    schemaVersion: Literal["1.0.0"] = "1.0.0"
    sourceId: str
    context: ProductContext
    tracks: List[FaceTrack]
    metrics: AggregateMetrics


class MoodTrendPoint(BaseModel):
    time: str
    engagement: int
    attention: int
    valence: int
    negativeShare: int
    activeFaces: int


class ZoneSummary(BaseModel):
    id: Literal["Zone A", "Zone B", "Zone C"]
    label: str
    occupancy: int
    avgDwellSec: int
    attentionRate: int
    dominantMood: ExpressionClass


class AlertEvent(BaseModel):
    id: str
    timestamp: str
    severity: Literal["info", "warning", "critical"]
    category: Literal["S4 Early Warning", "CRO Signal", "Quality Gate", "System"]
    message: str


class SessionRecord(BaseModel):
    id: str
    title: str
    context: ProductContext
    cameraLabel: str
    startedAt: str
    durationMinutes: int
    uniqueImpressions: int
    avgEngagement: int
    avgAttention: int
    netValence: int
    avgDwellSec: float
    avgFps: float
    avgLatencyMs: int
    idSwitches: int
    qualityGatedPct: float
    dominantExpression: ExpressionClass
    notes: str
    trend: List[MoodTrendPoint] = Field(default_factory=list)


class S4WebhookPayload(BaseModel):
    sourceId: str
    timestamp: str
    earlyWarningLevel: Literal["normal", "elevated", "alert"]
    negativeSharePct: int
    activeTracks: int
    message: str
    metadata: Optional[Dict[str, str]] = None
