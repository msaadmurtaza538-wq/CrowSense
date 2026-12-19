import {
  AlertEvent,
  ExpressionClass,
  ExpressionDistribution,
  FaceTrack,
  MoodTrendPoint,
  ProductContext,
  SessionRecord,
  TelemetryFrame,
  ZoneSummary,
} from '../types/crowdsense';

export interface ContextConfig {
  id: ProductContext;
  name: string;
  shortName: string;
  subtitle: string;
  cameraLabel: string;
  sourceId: string;
  accentClass: string;
  primaryKpiLabel: string;
  secondaryKpiLabel: string;
  zones: { id: 'Zone A' | 'Zone B' | 'Zone C'; label: string }[];
}

export const CONTEXT_CONFIGS: Record<ProductContext, ContextConfig> = {
  s4: {
    id: 's4',
    name: 'S4 Smart Security Surveillance',
    shortName: 'S4 Security',
    subtitle: 'Behavioural early-warning layer for crowd sentiment & agitation',
    cameraLabel: 'S4-CAM-04 • Main Concourse Gate',
    sourceId: 'rtsp://s4-nvr.cymax.local:554/cam04',
    accentClass: 'text-cyan-400',
    primaryKpiLabel: 'Crowd Early-Warning',
    secondaryKpiLabel: 'Negative Valence Share',
    zones: [
      { id: 'Zone A', label: 'Entry Turnstiles' },
      { id: 'Zone B', label: 'Queue Corridor' },
      { id: 'Zone C', label: 'Service Desk' },
    ],
  },
  marketing: {
    id: 'marketing',
    name: 'Digital Marketing & CRO',
    shortName: 'Marketing & CRO',
    subtitle: 'DOOH & retail display attention, impressions, and sentiment valence',
    cameraLabel: 'DOOH-DISP-02 • Flagship Retail Atrium',
    sourceId: 'rtsp://retail-edge.cymax.local:554/display02',
    accentClass: 'text-emerald-400',
    primaryKpiLabel: 'Attention Rate',
    secondaryKpiLabel: 'Unique Impressions',
    zones: [
      { id: 'Zone A', label: 'Hero Display Left' },
      { id: 'Zone B', label: 'Center Promo Screen' },
      { id: 'Zone C', label: 'Checkout Endcap' },
    ],
  },
  edusphere: {
    id: 'edusphere',
    name: 'EduSphere & Training',
    shortName: 'EduSphere',
    subtitle: 'Anonymous real-time lecture engagement and attention feedback',
    cameraLabel: 'HALL-B-01 • SE-402 Lecture Theatre',
    sourceId: 'rtsp://edusphere.nust.local:554/hall_b',
    accentClass: 'text-indigo-400',
    primaryKpiLabel: 'Class Engagement',
    secondaryKpiLabel: 'Screen Focus Rate',
    zones: [
      { id: 'Zone A', label: 'Front Rows' },
      { id: 'Zone B', label: 'Center Tier' },
      { id: 'Zone C', label: 'Rear Rows' },
    ],
  },
};

export const EXPRESSION_COLORS: Record<ExpressionClass, string> = {
  Happy: '#10B981',     // Emerald
  Surprised: '#38BDF8', // Sky
  Neutral: '#06B6D4',   // Cyan
  Sad: '#F59E0B',       // Amber
  Angry: '#F43F5E',     // Rose
  Fear: '#FB7185',      // Light Rose
  Disgust: '#E11D48',   // Deep Rose
  Uncertain: '#64748B', // Slate (Quality-gated)
};

interface InternalActor {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  yaw: number;
  pitch: number;
  expression: ExpressionClass;
  confidence: number;
  dwellSeconds: number;
  targetYaw: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pickExpression(context: ProductContext, agitationWave: number): ExpressionClass {
  const r = Math.random();
  if (context === 's4') {
    if (agitationWave > 0.65) {
      if (r < 0.28) return 'Angry';
      if (r < 0.44) return 'Fear';
      if (r < 0.56) return 'Sad';
      if (r < 0.85) return 'Neutral';
      return 'Happy';
    }
    if (r < 0.52) return 'Neutral';
    if (r < 0.72) return 'Happy';
    if (r < 0.82) return 'Surprised';
    if (r < 0.90) return 'Sad';
    if (r < 0.96) return 'Angry';
    return 'Fear';
  }
  if (context === 'marketing') {
    if (r < 0.42) return 'Happy';
    if (r < 0.70) return 'Neutral';
    if (r < 0.86) return 'Surprised';
    if (r < 0.94) return 'Sad';
    return 'Disgust';
  }
  // edusphere
  if (r < 0.48) return 'Neutral';
  if (r < 0.76) return 'Happy';
  if (r < 0.88) return 'Surprised';
  if (r < 0.96) return 'Sad';
  return 'Angry';
}

export class CrowdSimulator {
  private actors: InternalActor[] = [];
  private nextId = 101;
  private frameIndex = 0;
  private uniqueImpressions = 42;
  private context: ProductContext = 's4';
  private tickCount = 0;

  constructor(initialContext: ProductContext = 's4') {
    this.context = initialContext;
    this.seedActors(14);
  }

  public setContext(ctx: ProductContext) {
    this.context = ctx;
    // Refresh expressions smoothly for new context
    this.actors.forEach((a) => {
      a.expression = pickExpression(ctx, 0.2);
    });
  }

  private seedActors(count: number) {
    this.actors = [];
    for (let i = 0; i < count; i++) {
      this.actors.push(this.createActor(i < 2));
    }
  }

  private createActor(distant = false): InternalActor {
    const id = this.nextId++;
    const size = distant ? 0.024 + Math.random() * 0.008 : 0.052 + Math.random() * 0.032;
    const x = 0.08 + Math.random() * 0.82;
    const y = distant ? 0.14 + Math.random() * 0.18 : 0.26 + Math.random() * 0.52;
    const facing = Math.random() > 0.26;
    const yaw = facing ? (Math.random() - 0.5) * 26 : (Math.random() > 0.5 ? 1 : -1) * (32 + Math.random() * 22);
    return {
      id,
      x,
      y,
      vx: (Math.random() - 0.5) * 0.004,
      vy: (Math.random() - 0.5) * 0.002,
      size,
      yaw,
      pitch: (Math.random() - 0.5) * 18,
      expression: pickExpression(this.context, 0.2),
      confidence: distant ? 0.42 + Math.random() * 0.18 : 0.74 + Math.random() * 0.22,
      dwellSeconds: Math.floor(Math.random() * 24) + 2,
      targetYaw: yaw,
    };
  }

  public step(dtSeconds = 0.5): { frame: TelemetryFrame; trendPoint: MoodTrendPoint; zones: ZoneSummary[]; newAlert: AlertEvent | null } {
    this.tickCount += 1;
    this.frameIndex += 15; // Simulating ~30 FPS stream sampled every 0.5s

    // Subtle agitation wave for S4 demo realism
    const agitationWave = 0.5 + 0.45 * Math.sin(this.tickCount * 0.14);

    // Occasionally add/remove an actor to keep ByteTrack IDs realistic
    if (this.tickCount % 9 === 0 && this.actors.length < 18) {
      this.actors.push(this.createActor(Math.random() < 0.18));
      this.uniqueImpressions += 1;
    } else if (this.tickCount % 13 === 0 && this.actors.length > 10) {
      this.actors.splice(Math.floor(Math.random() * this.actors.length), 1);
    }

    const dist: ExpressionDistribution = {
      Happy: 0,
      Neutral: 0,
      Surprised: 0,
      Sad: 0,
      Angry: 0,
      Fear: 0,
      Disgust: 0,
      Uncertain: 0,
    };

    const tracks: FaceTrack[] = this.actors.map((a) => {
      // Move smoothly
      a.x = clamp(a.x + a.vx, 0.06, 0.90);
      a.y = clamp(a.y + a.vy, 0.12, 0.80);
      if (a.x <= 0.07 || a.x >= 0.89) a.vx *= -1;
      if (a.y <= 0.13 || a.y >= 0.79) a.vy *= -1;

      // Update head pose smoothly
      if (Math.random() < 0.12) {
        const facing = Math.random() > 0.24;
        a.targetYaw = facing
          ? (Math.random() - 0.5) * 28
          : (Math.random() > 0.5 ? 1 : -1) * (30 + Math.random() * 24);
      }
      a.yaw += (a.targetYaw - a.yaw) * 0.25;
      a.pitch = clamp(a.pitch + (Math.random() - 0.5) * 3, -25, 25);
      a.dwellSeconds += dtSeconds;

      // Occasionally shift expression
      if (Math.random() < 0.08) {
        a.expression = pickExpression(this.context, agitationWave);
      }

      const pixelSize = Math.round(a.size * 720 * 0.55); // approx face px at 720p
      const qualityGated = pixelSize < 20 || a.confidence < 0.55;
      const effectiveExpr: ExpressionClass = qualityGated ? 'Uncertain' : a.expression;
      dist[effectiveExpr] += 1;

      const facingScreen = Math.abs(a.yaw) <= 22 && Math.abs(a.pitch) <= 18;
      const zone: 'Zone A' | 'Zone B' | 'Zone C' =
        a.x < 0.36 ? 'Zone A' : a.x < 0.68 ? 'Zone B' : 'Zone C';

      return {
        trackId: `T-${a.id}`,
        bbox: {
          x: a.x,
          y: a.y,
          w: a.size,
          h: a.size * 1.25,
          pixelSize,
        },
        expression: effectiveExpr,
        confidence: Number(a.confidence.toFixed(2)),
        headPose: {
          pitch: Math.round(a.pitch),
          yaw: Math.round(a.yaw),
          facingScreen,
        },
        dwellSeconds: Math.round(a.dwellSeconds),
        qualityGated,
        zone,
      };
    });

    const validTracks = tracks.filter((t) => !t.qualityGated);
    const validCount = Math.max(1, validTracks.length);

    const facingCount = validTracks.filter((t) => t.headPose.facingScreen).length;
    const attentionIndex = Math.round((facingCount / validCount) * 100);

    const positiveCount = dist.Happy + dist.Surprised * 0.7;
    const negativeCount = dist.Angry + dist.Fear + dist.Disgust + dist.Sad * 0.8;
    const netValence = Math.round(((positiveCount - negativeCount) / validCount) * 100);

    const engagementScore = clamp(
      Math.round(attentionIndex * 0.62 + ((netValence + 100) / 2) * 0.38),
      18,
      98
    );

    const negativeShare = Math.round((negativeCount / validCount) * 100);
    const earlyWarningLevel: 'normal' | 'elevated' | 'alert' =
      negativeShare >= 34 ? 'alert' : negativeShare >= 22 ? 'elevated' : 'normal';

    const avgDwellSeconds = Number(
      (tracks.reduce((sum, t) => sum + t.dwellSeconds, 0) / Math.max(1, tracks.length)).toFixed(1)
    );

    const now = new Date();
    const timeStr = now.toTimeString().slice(0, 8);
    const cfg = CONTEXT_CONFIGS[this.context];

    const frame: TelemetryFrame = {
      schemaVersion: '1.0.0',
      sourceId: cfg.sourceId,
      context: this.context,
      tracks,
      metrics: {
        timestamp: now.toISOString(),
        frameIndex: this.frameIndex,
        activeTracks: tracks.length,
        validTracks: validTracks.length,
        qualityGatedCount: dist.Uncertain,
        uniqueImpressions: this.uniqueImpressions,
        attentionIndex,
        engagementScore,
        netValence,
        avgDwellSeconds,
        fps: Number((59.7 + Math.random() * 0.3).toFixed(1)),
        latencyMs: Math.round(145 + Math.random() * 65),
        confidenceScore: Math.round(
          (validTracks.reduce((s, t) => s + t.confidence, 0) / validCount) * 100
        ),
        earlyWarningLevel,
        expressionMix: dist,
      },
    };

    const trendPoint: MoodTrendPoint = {
      time: timeStr,
      engagement: engagementScore,
      attention: attentionIndex,
      valence: netValence,
      negativeShare,
      activeFaces: tracks.length,
    };

    const zones: ZoneSummary[] = cfg.zones.map((z) => {
      const zTracks = tracks.filter((t) => t.zone === z.id);
      const zValid = zTracks.filter((t) => !t.qualityGated);
      const zFacing = zValid.filter((t) => t.headPose.facingScreen).length;
      const counts: Partial<Record<ExpressionClass, number>> = {};
      zValid.forEach((t) => {
        counts[t.expression] = (counts[t.expression] || 0) + 1;
      });
      const dominantMood =
        (Object.entries(counts).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0] as ExpressionClass) ||
        'Neutral';
      return {
        id: z.id,
        label: z.label,
        occupancy: zTracks.length,
        avgDwellSec: zTracks.length
          ? Math.round(zTracks.reduce((s, t) => s + t.dwellSeconds, 0) / zTracks.length)
          : 0,
        attentionRate: zValid.length ? Math.round((zFacing / zValid.length) * 100) : 0,
        dominantMood,
      };
    });

    let newAlert: AlertEvent | null = null;
    if (this.context === 's4' && earlyWarningLevel === 'alert' && this.tickCount % 6 === 0) {
      newAlert = {
        id: `evt-${this.tickCount}`,
        timestamp: timeStr,
        severity: 'critical',
        category: 'S4 Early Warning',
        message: `Negative expression share rose to ${negativeShare}% across ${validTracks.length} valid tracks. Operator review advised.`,
      };
    } else if (this.context === 'marketing' && attentionIndex >= 75 && this.tickCount % 8 === 0) {
      newAlert = {
        id: `evt-${this.tickCount}`,
        timestamp: timeStr,
        severity: 'info',
        category: 'CRO Signal',
        message: `High attention spike (${attentionIndex}%) on ${cfg.zones[1].label} — extend active creative.`,
      };
    } else if (dist.Uncertain >= 2 && this.tickCount % 11 === 0) {
      newAlert = {
        id: `evt-${this.tickCount}`,
        timestamp: timeStr,
        severity: 'warning',
        category: 'Quality Gate',
        message: `${dist.Uncertain} distant/occluded faces (<20×20px) marked Uncertain and excluded from aggregate stats.`,
      };
    }

    return { frame, trendPoint, zones, newAlert };
  }
}

export const SAMPLE_SESSIONS: SessionRecord[] = [
  {
    id: 'SES-2026-1215-01',
    title: 'S4 Concourse Gate — Peak Entry Window',
    context: 's4',
    cameraLabel: 'S4-CAM-04 (720p @ 28 FPS)',
    startedAt: '2026-12-15 09:15:00',
    durationMinutes: 42,
    uniqueImpressions: 318,
    avgEngagement: 64,
    avgAttention: 58,
    netValence: -6,
    avgDwellSec: 19.4,
    avgFps: 27.8,
    avgLatencyMs: 182,
    idSwitches: 4,
    qualityGatedPct: 11.2,
    dominantExpression: 'Neutral',
    notes:
      'Brief negative valence rise (+18% Angry/Sad) observed at 09:34 during turnstile slowdown; subsided once second lane opened.',
    trend: [
      { time: '09:15', engagement: 68, attention: 62, valence: 8, negativeShare: 12, activeFaces: 18 },
      { time: '09:22', engagement: 66, attention: 60, valence: 4, negativeShare: 15, activeFaces: 24 },
      { time: '09:30', engagement: 59, attention: 55, valence: -14, negativeShare: 28, activeFaces: 29 },
      { time: '09:37', engagement: 57, attention: 52, valence: -18, negativeShare: 33, activeFaces: 31 },
      { time: '09:45', engagement: 65, attention: 61, valence: 2, negativeShare: 16, activeFaces: 22 },
      { time: '09:55', engagement: 70, attention: 64, valence: 10, negativeShare: 11, activeFaces: 16 },
    ],
  },
  {
    id: 'SES-2026-1214-03',
    title: 'Retail DOOH Creative A/B — Holiday Display',
    context: 'marketing',
    cameraLabel: 'DOOH-DISP-02 (720p @ 29 FPS)',
    startedAt: '2026-12-14 16:40:00',
    durationMinutes: 60,
    uniqueImpressions: 486,
    avgEngagement: 78,
    avgAttention: 74,
    netValence: 34,
    avgDwellSec: 14.8,
    avgFps: 28.9,
    avgLatencyMs: 164,
    idSwitches: 2,
    qualityGatedPct: 8.5,
    dominantExpression: 'Happy',
    notes:
      'Creative B outperformed Creative A by +19% Attention Index and +14 net positive valence across 486 deduplicated passers-by.',
    trend: [
      { time: '16:40', engagement: 72, attention: 68, valence: 22, negativeShare: 8, activeFaces: 14 },
      { time: '16:50', engagement: 76, attention: 72, valence: 30, negativeShare: 6, activeFaces: 19 },
      { time: '17:00', engagement: 83, attention: 79, valence: 42, negativeShare: 5, activeFaces: 23 },
      { time: '17:10', engagement: 81, attention: 77, valence: 38, negativeShare: 7, activeFaces: 21 },
      { time: '17:20', engagement: 77, attention: 73, valence: 32, negativeShare: 8, activeFaces: 17 },
      { time: '17:30', engagement: 79, attention: 75, valence: 36, negativeShare: 6, activeFaces: 15 },
    ],
  },
  {
    id: 'SES-2026-1213-02',
    title: 'SE-402 Lecture — Computer Vision Pipeline',
    context: 'edusphere',
    cameraLabel: 'HALL-B-01 (720p @ 26 FPS)',
    startedAt: '2026-12-13 11:00:00',
    durationMinutes: 50,
    uniqueImpressions: 46,
    avgEngagement: 71,
    avgAttention: 76,
    netValence: 18,
    avgDwellSec: 44.2,
    avgFps: 26.2,
    avgLatencyMs: 198,
    idSwitches: 1,
    qualityGatedPct: 14.0,
    dominantExpression: 'Neutral',
    notes:
      'Rear-row faces (<20×20px) automatically quality-gated. Attention peaked at 86% during live demo segment (11:25–11:35).',
    trend: [
      { time: '11:00', engagement: 74, attention: 80, valence: 20, negativeShare: 7, activeFaces: 42 },
      { time: '11:10', engagement: 70, attention: 75, valence: 15, negativeShare: 9, activeFaces: 44 },
      { time: '11:20', engagement: 66, attention: 69, valence: 11, negativeShare: 11, activeFaces: 45 },
      { time: '11:30', engagement: 81, attention: 86, valence: 29, negativeShare: 5, activeFaces: 45 },
      { time: '11:40', engagement: 69, attention: 74, valence: 16, negativeShare: 8, activeFaces: 43 },
      { time: '11:48', engagement: 67, attention: 71, valence: 14, negativeShare: 10, activeFaces: 41 },
    ],
  },
];
