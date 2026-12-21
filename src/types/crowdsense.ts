export type ExpressionClass =
  | 'Happy'
  | 'Neutral'
  | 'Surprised'
  | 'Sad'
  | 'Angry'
  | 'Fear'
  | 'Disgust'
  | 'Uncertain';

export type ProductContext = 's4' | 'marketing' | 'edusphere';

export type CameraSourceMode = 'demo' | 'webcam' | 'video';

export type NavTab = 'live' | 'reports' | 'upscaler';

export interface HeadPose {
  /** Pitch in degrees (-45 to +45) */
  pitch: number;
  /** Yaw in degrees (-60 to +60) */
  yaw: number;
  /** True when subject is within the screen/ROI attention cone */
  facingScreen: boolean;
}

export interface BoundingBox {
  /** Normalized 0..1 coordinates for responsive canvas scaling */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Estimated pixel width at 720p for quality gate (<20px => Uncertain) */
  pixelSize: number;
}

export interface FaceTrack {
  /** Ephemeral ByteTrack ID (never linked to identity) */
  trackId: string;
  bbox: BoundingBox;
  expression: ExpressionClass;
  confidence: number;
  headPose: HeadPose;
  /** Dwell duration in seconds inside current camera view */
  dwellSeconds: number;
  /** Quality gate flag when face < 20x20px or detector confidence < threshold */
  qualityGated: boolean;
  /** Zone label A | B | C */
  zone: 'Zone A' | 'Zone B' | 'Zone C';
  /** Normalized velocity (units/sec) & estimated ground speed (m/s) */
  velocity?: {
    vx: number;
    vy: number;
    speedMps: number;
  };
}

export interface ExpressionDistribution {
  Happy: number;
  Neutral: number;
  Surprised: number;
  Sad: number;
  Angry: number;
  Fear: number;
  Disgust: number;
  Uncertain: number;
}

export interface AggregateMetrics {
  timestamp: string;
  frameIndex: number;
  activeTracks: number;
  validTracks: number;
  qualityGatedCount: number;
  uniqueImpressions: number;
  attentionIndex: number; // 0-100%
  engagementScore: number; // 0-100%
  netValence: number; // -100 to +100
  avgDwellSeconds: number;
  fps: number;
  latencyMs: number;
  confidenceScore: number; // 0-100%
  earlyWarningLevel: 'normal' | 'elevated' | 'alert';
  expressionMix: ExpressionDistribution;
}

export interface TelemetryFrame {
  schemaVersion: '1.0.0';
  sourceId: string;
  context: ProductContext;
  tracks: FaceTrack[];
  metrics: AggregateMetrics;
}

export interface MoodTrendPoint {
  time: string;
  engagement: number;
  attention: number;
  valence: number;
  negativeShare: number;
  activeFaces: number;
}

export interface ZoneSummary {
  id: 'Zone A' | 'Zone B' | 'Zone C';
  label: string;
  occupancy: number;
  avgDwellSec: number;
  attentionRate: number;
  dominantMood: ExpressionClass;
}

export interface AlertEvent {
  id: string;
  timestamp: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'S4 Early Warning' | 'CRO Signal' | 'Quality Gate' | 'System';
  message: string;
}

export interface SessionRecord {
  id: string;
  title: string;
  context: ProductContext;
  cameraLabel: string;
  startedAt: string;
  durationMinutes: number;
  uniqueImpressions: number;
  avgEngagement: number;
  avgAttention: number;
  netValence: number;
  avgDwellSec: number;
  avgFps: number;
  avgLatencyMs: number;
  idSwitches: number;
  qualityGatedPct: number;
  dominantExpression: ExpressionClass;
  expressionShare?: Partial<Record<ExpressionClass, number>>;
  notes: string;
  trend: MoodTrendPoint[];
}
