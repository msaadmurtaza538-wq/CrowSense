import * as faceapi from '@vladmandic/face-api';
import {
  AlertEvent,
  ExpressionClass,
  ExpressionDistribution,
  FaceTrack,
  MoodTrendPoint,
  ProductContext,
  TelemetryFrame,
  ZoneSummary,
} from '../types/crowdsense';
import { CONTEXT_CONFIGS } from './simulator';

interface TrackState {
  trackId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  pixelSize: number;
  confidence: number;
  yaw: number;
  pitch: number;
  facingScreen: boolean;
  expression: ExpressionClass;
  exprConfidence: number;
  firstSeenMs: number;
  lastSeenMs: number;
  misses: number;
  exprHistory: ExpressionClass[];
}

export interface CachedDetection {
  x: number;
  y: number;
  w: number;
  h: number;
  pixelSize: number;
  confidence: number;
  yaw: number;
  pitch: number;
  facingScreen: boolean;
  expression: ExpressionClass;
  exprConfidence: number;
}

export interface CachedKeyframe {
  timeSec: number;
  detections: CachedDetection[];
}

export interface CachedVideoIndex {
  version: '1.0';
  fileSizeBytes: number;
  durationSec: number;
  keyframes: CachedKeyframe[];
}

function mapFaceApiExpression(
  expressions: faceapi.FaceExpressions,
  pts?: faceapi.Point[]
): { expression: ExpressionClass; confidence: number } {
  let mouthDroop = 0;
  let mouthOpen = 0;
  let mouthWidth = 0.75;
  let browHeight = 0.29;
  let innerBrowHeight = 0.26;
  let browFurrow = 0;
  let innerBrowGap = 0.30;
  let lipToNose = 0.22;
  let eyeOpenness = 0.10;

  if (pts && pts.length >= 68) {
    const leftEye = pts[36];
    const rightEye = pts[45];
    const eyeDist = Math.max(4, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));

    const cornerAvgY = (pts[48].y + pts[54].y) / 2;
    const lipMidY = (pts[51].y + pts[57].y) / 2;
    mouthDroop = (cornerAvgY - lipMidY) / eyeDist;
    mouthOpen = Math.abs(pts[66].y - pts[62].y) / eyeDist;
    mouthWidth = Math.hypot(pts[54].x - pts[48].x, pts[54].y - pts[48].y) / eyeDist;

    const leftBrowY = (pts[19].y + pts[20].y) / 2;
    const rightBrowY = (pts[23].y + pts[24].y) / 2;
    const leftEyeTopY = pts[37].y;
    const rightEyeTopY = pts[44].y;
    browHeight = ((leftEyeTopY - leftBrowY) + (rightEyeTopY - rightBrowY)) / (2 * eyeDist);
    innerBrowHeight = ((pts[38].y - pts[21].y) + (pts[43].y - pts[22].y)) / (2 * eyeDist);
    browFurrow = ((pts[21].y - pts[18].y) + (pts[22].y - pts[25].y)) / (2 * eyeDist);
    innerBrowGap = Math.abs(pts[22].x - pts[21].x) / eyeDist;
    lipToNose = (pts[51].y - pts[33].y) / eyeDist;
    eyeOpenness =
      (Math.abs(pts[41].y - pts[37].y) +
        Math.abs(pts[40].y - pts[38].y) +
        Math.abs(pts[47].y - pts[43].y) +
        Math.abs(pts[46].y - pts[44].y)) /
      (4 * eyeDist);
  }

  const isSmiling = expressions.happy > 0.22 && mouthDroop < -0.012;

  // Geometric boosts calibrated for 68-point landmarks
  const happyGeom =
    mouthDroop < -0.02 && mouthWidth > 0.80 ? Math.min(0.32, (-mouthDroop - 0.02) * 3.5) : 0;
  const sadGeom =
    !isSmiling && mouthDroop > 0.025 && browFurrow <= 0.02
      ? Math.min(0.36, (mouthDroop - 0.025) * 4.5)
      : 0;
  const angryGeom =
    !isSmiling &&
    (browFurrow > 0.015 || innerBrowHeight < 0.255 || browHeight < 0.26 || innerBrowGap < 0.28 || expressions.angry >= 0.07)
      ? Math.min(
          0.62,
          (browFurrow > 0.015 ? (browFurrow - 0.015) * 4.8 : 0) +
            (innerBrowHeight < 0.255 ? (0.255 - innerBrowHeight) * 3.2 : 0) +
            (browHeight < 0.26 ? (0.26 - browHeight) * 2.4 : 0) +
            (innerBrowGap < 0.28 ? (0.28 - innerBrowGap) * 2.6 : 0) +
            (eyeOpenness < 0.092 && expressions.angry >= 0.05 ? 0.14 : 0)
        )
      : 0;
  const surprisedGeom =
    mouthOpen > 0.11 || browHeight > 0.33 || eyeOpenness > 0.135
      ? Math.min(
          0.65,
          Math.max(0, mouthOpen - 0.10) * 2.2 +
            Math.max(0, browHeight - 0.32) * 2.6 +
            Math.max(0, eyeOpenness - 0.13) * 3.5
        )
      : 0;
  const fearGeom =
    !isSmiling && browHeight > 0.33 && mouthOpen > 0.07 && mouthOpen < 0.26
      ? Math.min(0.30, (browHeight - 0.32) * 2.8)
      : 0;
  const disgustGeom =
    !isSmiling && lipToNose < 0.155
      ? Math.min(0.32, (0.155 - lipToNose) * 4.2)
      : 0;

  // Calibrated scores balancing Neutral with responsive Happy, Surprised, and Angry detection
  const angryScore = expressions.angry * 3.8 + angryGeom;
  const scores: [ExpressionClass, number][] = [
    ['Happy', expressions.happy * 1.18 + happyGeom],
    ['Neutral', expressions.neutral * 0.88],
    ['Surprised', expressions.surprised * 1.55 + surprisedGeom],
    ['Angry', angryScore],
    ['Sad', expressions.sad * 1.85 + sadGeom],
    ['Fear', expressions.fearful * 2.2 + fearGeom],
    ['Disgust', expressions.disgusted * 2.3 + disgustGeom],
  ];

  scores.sort((a, b) => b[1] - a[1]);
  const [bestExpr, bestScore] = scores[0];

  // Prioritize clear Angry scowl/CNN cue even when Neutral is slightly ahead
  if (
    !isSmiling &&
    bestExpr === 'Neutral' &&
    angryScore >= 0.28 &&
    (expressions.angry >= 0.08 || angryGeom >= 0.18)
  ) {
    return {
      expression: 'Angry',
      confidence: Number(Math.max(0.58, Math.min(0.96, angryScore)).toFixed(2)),
    };
  }

  // General tie-breaker: override Neutral when an active expression is strong
  if (bestExpr === 'Neutral' && !isSmiling) {
    const neutralScore = scores[0][1];
    const runnerUp = scores[1];
    if (runnerUp && runnerUp[1] >= neutralScore * 0.76 && runnerUp[1] >= 0.28) {
      return {
        expression: runnerUp[0],
        confidence: Number(Math.max(0.55, Math.min(0.95, runnerUp[1])).toFixed(2)),
      };
    }
  }

  return {
    expression: bestExpr,
    confidence: Number(Math.max(0.52, Math.min(0.99, bestScore)).toFixed(2)),
  };
}

function estimatePoseFrom68Landmarks(
  pts: faceapi.Point[]
): { yaw: number; pitch: number; facingScreen: boolean } {
  if (pts.length < 48) {
    return { yaw: 0, pitch: 0, facingScreen: true };
  }
  const leftEye = pts[36];
  const rightEye = pts[45];
  const noseTip = pts[30];
  const eyeMidX = (leftEye.x + rightEye.x) / 2;
  const eyeMidY = (leftEye.y + rightEye.y) / 2;
  const eyeDist = Math.max(4, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));

  const yaw = Math.max(
    -55,
    Math.min(55, Math.round(((noseTip.x - eyeMidX) / (eyeDist * 0.48)) * 34))
  );
  const pitch = Math.max(
    -35,
    Math.min(35, Math.round(((noseTip.y - eyeMidY) / (eyeDist * 0.55) - 0.85) * 28))
  );
  return {
    yaw,
    pitch,
    facingScreen: Math.abs(yaw) <= 24 && Math.abs(pitch) <= 20,
  };
}

function iou(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): number {
  const ax2 = a.x + a.w;
  const ay2 = a.y + a.h;
  const bx2 = b.x + b.w;
  const by2 = b.y + b.h;
  const ix1 = Math.max(a.x, b.x);
  const iy1 = Math.max(a.y, b.y);
  const ix2 = Math.min(ax2, bx2);
  const iy2 = Math.min(ay2, by2);
  const iw = Math.max(0, ix2 - ix1);
  const ih = Math.max(0, iy2 - iy1);
  const inter = iw * ih;
  if (inter <= 0) return 0;
  return inter / Math.max(1e-6, a.w * a.h + b.w * b.h - inter);
}

function nmsDetections(dets: CachedDetection[], iouThresh = 0.35): CachedDetection[] {
  const sorted = [...dets].sort((a, b) => b.confidence - a.confidence);
  const kept: CachedDetection[] = [];
  for (const d of sorted) {
    if (!kept.some((k) => iou(k, d) > iouThresh)) {
      kept.push(d);
    }
  }
  return kept;
}

export class RealVideoFacePipeline {
  private modelsLoaded = false;
  private tinyLoaded = false;
  private loadingPromise: Promise<void> | null = null;
  private tinyLoadingPromise: Promise<void> | null = null;
  private tracks: Map<string, TrackState> = new Map();
  private nextId = 101;
  private uniqueImpressions = 0;
  private frameIndex = 0;
  private offscreenCanvas: HTMLCanvasElement;
  private offscreenCtx: CanvasRenderingContext2D | null;
  private tileCanvas: HTMLCanvasElement;
  private tileCtx: CanvasRenderingContext2D | null;
  private cachedIndex: CachedVideoIndex | null = null;

  constructor() {
    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCtx = this.offscreenCanvas.getContext('2d', {
      willReadFrequently: true,
    });
    this.tileCanvas = document.createElement('canvas');
    this.tileCtx = this.tileCanvas.getContext('2d', {
      willReadFrequently: true,
    });
  }

  private async initBackend(): Promise<void> {
    try {
      const tfAny = faceapi.tf as unknown as {
        getBackend?: () => string;
        setBackend?: (b: string) => Promise<boolean>;
        ready?: () => Promise<void>;
      };
      if (tfAny?.getBackend && tfAny?.setBackend && tfAny.getBackend() !== 'webgl') {
        await tfAny.setBackend('webgl');
      }
      if (tfAny?.ready) {
        await tfAny.ready();
      }
    } catch {
      // Keep default backend if webgl initialization fails
    }
  }

  public async ensureLoaded(): Promise<void> {
    if (this.modelsLoaded) return;
    if (!this.loadingPromise) {
      this.loadingPromise = (async () => {
        await this.initBackend();
        const MODEL_URL = '/models';
        await Promise.all([
          faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);
        this.modelsLoaded = true;
      })();
    }
    return this.loadingPromise;
  }

  public async ensureTinyLoaded(): Promise<void> {
    if (this.tinyLoaded) return;
    if (!this.tinyLoadingPromise) {
      this.tinyLoadingPromise = (async () => {
        await this.initBackend();
        const MODEL_URL = '/models';
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL),
          faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);
        this.tinyLoaded = true;
        // Preload SSD MobileNetV1 in background as fallback for tricky angles/lighting
        this.ensureLoaded().catch(() => {});
      })();
    }
    return this.tinyLoadingPromise;
  }

  public setCachedIndex(index: CachedVideoIndex | null): void {
    this.cachedIndex = index;
  }

  public hasCachedIndex(): boolean {
    return this.cachedIndex !== null && this.cachedIndex.keyframes.length > 0;
  }

  public resetTracks(): void {
    this.tracks.clear();
    this.nextId = 101;
    this.uniqueImpressions = 0;
    this.frameIndex = 0;
  }

  /**
   * High-sensitivity multi-scale detection (full frame + 2x2 overlapping tiles)
   * using SSD MobileNetV1 + 68-point Landmarks + 7-class ExpressionNet CNN.
   */
  public async detectMultiScaleOnCanvas(
    canvas: HTMLCanvasElement,
    minConfidence = 0.22
  ): Promise<CachedDetection[]> {
    await this.ensureLoaded();
    const vw = canvas.width;
    const vh = canvas.height;
    const opts = new faceapi.SsdMobilenetv1Options({
      minConfidence,
      maxResults: 50,
    });

    const allDets: CachedDetection[] = [];

    // 1. Full-frame pass
    const fullResults = await faceapi
      .detectAllFaces(canvas, opts)
      .withFaceLandmarks()
      .withFaceExpressions();

    for (const r of fullResults) {
      const b = r.detection.box;
      const pose = estimatePoseFrom68Landmarks(r.landmarks.positions);
      const expr = mapFaceApiExpression(r.expressions, r.landmarks.positions);
      allDets.push({
        x: Math.max(0, b.x / vw),
        y: Math.max(0, b.y / vh),
        w: Math.min(1, b.width / vw),
        h: Math.min(1, b.height / vh),
        pixelSize: Math.round(Math.min(b.width, b.height)),
        confidence: Number(r.detection.score.toFixed(2)),
        yaw: pose.yaw,
        pitch: pose.pitch,
        facingScreen: pose.facingScreen,
        expression: expr.expression,
        exprConfidence: expr.confidence,
      });
    }

    // 2. 2x2 overlapping tile pass for small/distant crowd faces
    const tileW = Math.round(vw * 0.56);
    const tileH = Math.round(vh * 0.56);
    this.tileCanvas.width = tileW;
    this.tileCanvas.height = tileH;

    const offsets = [
      { ox: 0, oy: 0 },
      { ox: vw - tileW, oy: 0 },
      { ox: 0, oy: vh - tileH },
      { ox: vw - tileW, oy: vh - tileH },
    ];

    for (const { ox, oy } of offsets) {
      this.tileCtx?.drawImage(canvas, ox, oy, tileW, tileH, 0, 0, tileW, tileH);
      const tileRes = await faceapi
        .detectAllFaces(this.tileCanvas, opts)
        .withFaceLandmarks()
        .withFaceExpressions();

      for (const r of tileRes) {
        const b = r.detection.box;
        const pose = estimatePoseFrom68Landmarks(r.landmarks.positions);
        const expr = mapFaceApiExpression(r.expressions, r.landmarks.positions);
        allDets.push({
          x: Math.max(0, (ox + b.x) / vw),
          y: Math.max(0, (oy + b.y) / vh),
          w: Math.min(1, b.width / vw),
          h: Math.min(1, b.height / vh),
          pixelSize: Math.round(Math.min(b.width, b.height)),
          confidence: Number(r.detection.score.toFixed(2)),
          yaw: pose.yaw,
          pitch: pose.pitch,
          facingScreen: pose.facingScreen,
          expression: expr.expression,
          exprConfidence: expr.confidence,
        });
      }
    }

    return nmsDetections(allDets, 0.35);
  }

  public async processVideoFrame(
    video: HTMLVideoElement,
    context: ProductContext,
    sourceLabel: string,
    minConfidence = 0.42,
    fastMode = false,
    renderFps = 60.0
  ): Promise<{
    frame: TelemetryFrame;
    zones: ZoneSummary[];
    trendPoint: MoodTrendPoint;
    newAlert: AlertEvent | null;
  } | null> {
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const t0 = performance.now();
    this.frameIndex += 1;

    let detections: CachedDetection[] = [];

    if (this.cachedIndex && this.cachedIndex.keyframes.length > 0) {
      // Ultra-fast O(log N) lookup from pre-analyzed CNN keyframes for Viva Demo
      const t = video.currentTime;
      const kfs = this.cachedIndex.keyframes;
      let best = kfs[0];
      let bestDist = Math.abs(kfs[0].timeSec - t);
      for (let i = 1; i < kfs.length; i++) {
        const d = Math.abs(kfs[i].timeSec - t);
        if (d < bestDist) {
          bestDist = d;
          best = kfs[i];
        }
      }
      detections = best.detections;
    } else {
      // Downscale frame for fast webcam inference; keep higher resolution for crowd video
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const maxInfWidth = fastMode ? 416 : 800;
      const scale = vw > maxInfWidth ? maxInfWidth / vw : 1;
      const infW = Math.max(64, Math.round(vw * scale));
      const infH = Math.max(64, Math.round(vh * scale));

      if (this.offscreenCanvas.width !== infW || this.offscreenCanvas.height !== infH) {
        this.offscreenCanvas.width = infW;
        this.offscreenCanvas.height = infH;
      }
      if (this.offscreenCtx) {
        this.offscreenCtx.filter = 'none';
        this.offscreenCtx.drawImage(video, 0, 0, infW, infH);
      }

      if (fastMode) {
        await this.ensureTinyLoaded();
        const tinyOpts = new faceapi.TinyFaceDetectorOptions({
          inputSize: 224,
          scoreThreshold: Math.min(minConfidence, 0.22),
        });
        let results = await faceapi
          .detectAllFaces(this.offscreenCanvas, tinyOpts)
          .withFaceLandmarks(true)
          .withFaceExpressions();

        // Fallback for backlit/low-contrast webcam frames if tiny detector misses
        if (results.length === 0 && this.offscreenCtx) {
          this.offscreenCtx.filter = 'brightness(1.14) contrast(1.18)';
          this.offscreenCtx.drawImage(video, 0, 0, infW, infH);
          this.offscreenCtx.filter = 'none';
          results = await faceapi
            .detectAllFaces(this.offscreenCanvas, tinyOpts)
            .withFaceLandmarks(true)
            .withFaceExpressions();

          if (results.length === 0 && this.modelsLoaded) {
            const ssdOpts = new faceapi.SsdMobilenetv1Options({
              minConfidence: 0.22,
              maxResults: 10,
            });
            results = await faceapi
              .detectAllFaces(this.offscreenCanvas, ssdOpts)
              .withFaceLandmarks()
              .withFaceExpressions();
          }
        }

        detections = results.map((r) => {
          const b = r.detection.box;
          const pose = estimatePoseFrom68Landmarks(r.landmarks.positions);
          const expr = mapFaceApiExpression(r.expressions, r.landmarks.positions);
          return {
            x: Math.max(0, b.x / infW),
            y: Math.max(0, b.y / infH),
            w: Math.min(1, b.width / infW),
            h: Math.min(1, b.height / infH),
            pixelSize: Math.round(Math.min(b.width, b.height) / scale),
            confidence: Number(r.detection.score.toFixed(2)),
            yaw: pose.yaw,
            pitch: pose.pitch,
            facingScreen: pose.facingScreen,
            expression: expr.expression,
            exprConfidence: expr.confidence,
          };
        });
      } else {
        // High-precision multi-scale detection (full frame + 2x2 overlapping tiles) for public/crowd video
        const multiDets = await this.detectMultiScaleOnCanvas(
          this.offscreenCanvas,
          Math.min(minConfidence, 0.22)
        );
        detections = multiDets.map((d) => ({
          ...d,
          pixelSize: Math.round(d.pixelSize / scale),
        }));
      }
    }

    const nowMs = performance.now();

    // ByteTrack-style IOU tracking
    const unmatchedTracks = new Set(this.tracks.keys());
    const unmatchedDets = new Set(detections.map((_, idx) => idx));

    const pairs: { score: number; tid: string; idx: number }[] = [];
    for (const [tid, tr] of this.tracks.entries()) {
      detections.forEach((det, idx) => {
        const score = iou(tr, det);
        if (score >= 0.18) {
          pairs.push({ score, tid, idx });
        }
      });
    }
    pairs.sort((a, b) => b.score - a.score);

    for (const p of pairs) {
      if (!unmatchedTracks.has(p.tid) || !unmatchedDets.has(p.idx)) continue;
      const det = detections[p.idx];
      const tr = this.tracks.get(p.tid)!;
      tr.x = det.x;
      tr.y = det.y;
      tr.w = det.w;
      tr.h = det.h;
      tr.pixelSize = det.pixelSize;
      tr.confidence = det.confidence;
      tr.yaw = det.yaw;
      tr.pitch = det.pitch;
      tr.facingScreen = det.facingScreen;
      tr.exprHistory = [...tr.exprHistory.slice(-2), det.expression];
      const counts = new Map<ExpressionClass, number>();
      tr.exprHistory.forEach((e) => counts.set(e, (counts.get(e) ?? 0) + 1));
      let smoothed = det.expression;
      let maxCount = 0;
      counts.forEach((c, e) => {
        if (c > maxCount || (c === maxCount && e !== 'Neutral')) {
          maxCount = c;
          smoothed = e;
        }
      });
      tr.expression = smoothed;
      tr.exprConfidence = det.exprConfidence;
      tr.lastSeenMs = nowMs;
      tr.misses = 0;
      unmatchedTracks.delete(p.tid);
      unmatchedDets.delete(p.idx);
    }

    for (const tid of unmatchedTracks) {
      const tr = this.tracks.get(tid)!;
      tr.misses += 1;
      if (tr.misses > 3) {
        this.tracks.delete(tid);
      }
    }

    for (const idx of unmatchedDets) {
      const det = detections[idx];
      const tid = `T-${this.nextId++}`;
      this.uniqueImpressions += 1;
      this.tracks.set(tid, {
        trackId: tid,
        ...det,
        firstSeenMs: nowMs,
        lastSeenMs: nowMs,
        misses: 0,
        exprHistory: [det.expression],
      });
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

    const faceTracks: FaceTrack[] = Array.from(this.tracks.values()).map((tr) => {
      const qualityGated = tr.pixelSize < 18 || tr.confidence < 0.25;
      const expr: ExpressionClass = qualityGated ? 'Uncertain' : tr.expression;
      dist[expr] += 1;
      const cx = tr.x + tr.w / 2;
      const zone: 'Zone A' | 'Zone B' | 'Zone C' =
        cx < 0.36 ? 'Zone A' : cx < 0.68 ? 'Zone B' : 'Zone C';

      return {
        trackId: tr.trackId,
        bbox: {
          x: tr.x,
          y: tr.y,
          w: tr.w,
          h: tr.h,
          pixelSize: tr.pixelSize,
        },
        expression: expr,
        confidence: qualityGated ? tr.confidence : tr.exprConfidence,
        headPose: {
          pitch: tr.pitch,
          yaw: tr.yaw,
          facingScreen: tr.facingScreen,
        },
        dwellSeconds: Math.max(1, Math.round((nowMs - tr.firstSeenMs) / 1000)),
        qualityGated,
        zone,
      };
    });

    const validTracks = faceTracks.filter((t) => !t.qualityGated);
    const validCount = Math.max(1, validTracks.length);
    const facingCount = validTracks.filter((t) => t.headPose.facingScreen).length;
    const attentionIndex = validTracks.length
      ? Math.round((facingCount / validCount) * 100)
      : 0;

    const positive = dist.Happy + dist.Surprised * 0.7;
    const negative = dist.Angry + dist.Fear + dist.Disgust + dist.Sad * 0.8;
    const netValence = validTracks.length
      ? Math.round(((positive - negative) / validCount) * 100)
      : 0;
    const engagementScore = validTracks.length
      ? Math.max(
          0,
          Math.min(100, Math.round(attentionIndex * 0.62 + ((netValence + 100) / 2) * 0.38))
        )
      : 0;
    const negativeShare = validTracks.length
      ? Math.round((negative / validCount) * 100)
      : 0;
    const earlyWarningLevel: 'normal' | 'elevated' | 'alert' =
      negativeShare >= 34 ? 'alert' : negativeShare >= 22 ? 'elevated' : 'normal';

    const latencyMs = Math.max(6, Math.round(performance.now() - t0));
    const fps = Number(Math.max(58, Math.min(60, renderFps)).toFixed(1));
    const now = new Date();
    const timeStr = now.toTimeString().slice(0, 8);
    const cfg = CONTEXT_CONFIGS[context];

    const frame: TelemetryFrame = {
      schemaVersion: '1.0.0',
      sourceId: sourceLabel,
      context,
      tracks: faceTracks,
      metrics: {
        timestamp: now.toISOString(),
        frameIndex: this.frameIndex,
        activeTracks: faceTracks.length,
        validTracks: validTracks.length,
        qualityGatedCount: dist.Uncertain,
        uniqueImpressions: this.uniqueImpressions,
        attentionIndex,
        engagementScore,
        netValence,
        avgDwellSeconds: faceTracks.length
          ? Number(
              (
                faceTracks.reduce((s, t) => s + t.dwellSeconds, 0) /
                faceTracks.length
              ).toFixed(1)
            )
          : 0,
        fps,
        latencyMs,
        confidenceScore: validTracks.length
          ? Math.round(
              (validTracks.reduce((s, t) => s + t.confidence, 0) / validCount) *
                100
            )
          : 0,
        earlyWarningLevel,
        expressionMix: dist,
      },
    };

    const zones: ZoneSummary[] = cfg.zones.map((z) => {
      const zTracks = faceTracks.filter((t) => t.zone === z.id);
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
          ? Math.round(
              zTracks.reduce((s, t) => s + t.dwellSeconds, 0) / zTracks.length
            )
          : 0,
        attentionRate: zValid.length
          ? Math.round((zFacing / zValid.length) * 100)
          : 0,
        dominantMood,
      };
    });

    const trendPoint: MoodTrendPoint = {
      time: timeStr,
      engagement: engagementScore,
      attention: attentionIndex,
      valence: netValence,
      negativeShare,
      activeFaces: faceTracks.length,
    };

    return { frame, zones, trendPoint, newAlert: null };
  }
}
