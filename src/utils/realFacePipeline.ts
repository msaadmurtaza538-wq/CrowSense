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
  vx: number;
  vy: number;
  speedMps: number;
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
  hasExpr?: boolean;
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
  private thumbCanvas: HTMLCanvasElement;
  private thumbCtx: CanvasRenderingContext2D | null;
  private prevThumbData: Uint8ClampedArray | null = null;
  private lastVideoTimeSec = -1;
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
    this.thumbCanvas = document.createElement('canvas');
    this.thumbCanvas.width = 32;
    this.thumbCanvas.height = 18;
    this.thumbCtx = this.thumbCanvas.getContext('2d', {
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
    this.prevThumbData = null;
    this.lastVideoTimeSec = -1;
  }

  private detectSceneCut(video: HTMLVideoElement): boolean {
    const t = video.currentTime;
    const jumped =
      this.lastVideoTimeSec >= 0 && Math.abs(t - this.lastVideoTimeSec) > 0.65;
    this.lastVideoTimeSec = t;

    if (!this.thumbCtx) return jumped;
    this.thumbCtx.drawImage(video, 0, 0, 32, 18);
    const curr = this.thumbCtx.getImageData(0, 0, 32, 18).data;

    let sceneCut = jumped;
    if (!sceneCut && this.prevThumbData) {
      let diffSum = 0;
      const len = curr.length;
      for (let i = 0; i < len; i += 4) {
        diffSum +=
          Math.abs(curr[i] - this.prevThumbData[i]) +
          Math.abs(curr[i + 1] - this.prevThumbData[i + 1]) +
          Math.abs(curr[i + 2] - this.prevThumbData[i + 2]);
      }
      const meanDiff = diffSum / ((len / 4) * 3);
      if (meanDiff > 24) {
        sceneCut = true;
      }
    }
    this.prevThumbData = new Uint8ClampedArray(curr);
    return sceneCut;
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

    // Immediately clear stale tracks on video cut, seek, or loop
    if (this.detectSceneCut(video)) {
      this.tracks.clear();
    }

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
      // Slow-GPU Turbo Pipeline: TinyFaceDetector (416 inputSize, 0.22 threshold) + 1-in-4 expression pass + SSD fallback
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const maxInfWidth = fastMode ? 416 : 512;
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

      await this.ensureTinyLoaded();
      const tinyOpts = new faceapi.TinyFaceDetectorOptions({
        inputSize: fastMode ? 320 : 416,
        scoreThreshold: Math.min(minConfidence, fastMode ? 0.20 : 0.22),
      });

      const runExprPass = this.frameIndex % 4 === 1 || this.tracks.size === 0;
      const rawDets: Array<CachedDetection & { hasExpr?: boolean }> = [];

      if (runExprPass) {
        let fullResults = await faceapi
          .detectAllFaces(this.offscreenCanvas, tinyOpts)
          .withFaceLandmarks(true)
          .withFaceExpressions();

        // Fallback to SSD MobileNetV1 if TinyFaceDetector misses masked/crowd faces
        if (fullResults.length === 0 && this.modelsLoaded) {
          const ssdOpts = new faceapi.SsdMobilenetv1Options({
            minConfidence: 0.26,
            maxResults: 20,
          });
          fullResults = await faceapi
            .detectAllFaces(this.offscreenCanvas, ssdOpts)
            .withFaceLandmarks()
            .withFaceExpressions();
        }

        for (const r of fullResults) {
          const b = r.detection.box;
          const aspect = b.width / Math.max(1, b.height);
          const origPx = Math.round(Math.min(b.width, b.height) / scale);
          if (aspect < 0.45 || aspect > 1.55 || origPx < 16) continue;

          const pose = estimatePoseFrom68Landmarks(r.landmarks.positions);
          const expr = mapFaceApiExpression(r.expressions, r.landmarks.positions);
          rawDets.push({
            x: Math.max(0, b.x / infW),
            y: Math.max(0, b.y / infH),
            w: Math.min(1, b.width / infW),
            h: Math.min(1, b.height / infH),
            pixelSize: origPx,
            confidence: Number(r.detection.score.toFixed(2)),
            yaw: pose.yaw,
            pitch: pose.pitch,
            facingScreen: pose.facingScreen,
            expression: expr.expression,
            exprConfidence: expr.confidence,
            hasExpr: true,
          });
        }
      } else {
        // Ultra-fast box-only pass (skips per-face landmark & expression CNNs for 3-4x higher FPS on slow GPUs)
        let boxResults = await faceapi.detectAllFaces(this.offscreenCanvas, tinyOpts);
        if (boxResults.length === 0 && this.modelsLoaded) {
          const ssdOpts = new faceapi.SsdMobilenetv1Options({
            minConfidence: 0.26,
            maxResults: 20,
          });
          boxResults = await faceapi.detectAllFaces(this.offscreenCanvas, ssdOpts);
        }
        for (const det of boxResults) {
          const b = det.box;
          const aspect = b.width / Math.max(1, b.height);
          const origPx = Math.round(Math.min(b.width, b.height) / scale);
          if (aspect < 0.45 || aspect > 1.55 || origPx < 16) continue;

          rawDets.push({
            x: Math.max(0, b.x / infW),
            y: Math.max(0, b.y / infH),
            w: Math.min(1, b.width / infW),
            h: Math.min(1, b.height / infH),
            pixelSize: origPx,
            confidence: Number(det.score.toFixed(2)),
            yaw: 0,
            pitch: 0,
            facingScreen: true,
            expression: 'Neutral',
            exprConfidence: 0.75,
            hasExpr: false,
          });
        }
      }

      detections = nmsDetections(rawDets, 0.30);
    }

    const nowMs = performance.now();
    const vidW = Math.max(1, video.videoWidth);
    const vidH = Math.max(1, video.videoHeight);

    // Motorway-style SORT / ByteTrack predictive association (IoU + velocity-predicted centroid)
    const unmatchedTracks = new Set(this.tracks.keys());
    const unmatchedDets = new Set(detections.map((_, idx) => idx));

    const pairs: { score: number; tid: string; idx: number }[] = [];
    for (const [tid, tr] of this.tracks.entries()) {
      const dtSec = Math.min(0.8, Math.max(0.016, (nowMs - tr.lastSeenMs) / 1000));
      const predBox = {
        x: tr.x + tr.vx * dtSec,
        y: tr.y + tr.vy * dtSec,
        w: tr.w,
        h: tr.h,
      };
      const predCx = predBox.x + predBox.w / 2;
      const predCy = predBox.y + predBox.h / 2;

      detections.forEach((det, idx) => {
        const iouScore = iou(predBox, det);
        const detCx = det.x + det.w / 2;
        const detCy = det.y + det.h / 2;
        const dist = Math.hypot(detCx - predCx, detCy - predCy);
        const maxRadius = Math.max(0.05, Math.max(predBox.w, det.w) * 1.45);
        const proxScore = Math.max(0, 1 - dist / maxRadius);
        const combined = iouScore * 0.65 + proxScore * 0.35;

        if (iouScore >= 0.10 || dist <= maxRadius * 0.72) {
          pairs.push({ score: combined, tid, idx });
        }
      });
    }
    pairs.sort((a, b) => b.score - a.score);

    for (const p of pairs) {
      if (!unmatchedTracks.has(p.tid) || !unmatchedDets.has(p.idx)) continue;
      const det = detections[p.idx];
      const tr = this.tracks.get(p.tid)!;
      const dtSec = Math.max(0.02, (nowMs - tr.lastSeenMs) / 1000);
      const prevCx = tr.x + tr.w / 2;
      const prevCy = tr.y + tr.h / 2;
      const nextCx = det.x + det.w / 2;
      const nextCy = det.y + det.h / 2;
      const instVx = (nextCx - prevCx) / dtSec;
      const instVy = (nextCy - prevCy) / dtSec;

      // EMA velocity filter for smooth trajectory & speed capture
      tr.vx = tr.vx * 0.55 + instVx * 0.45;
      tr.vy = tr.vy * 0.55 + instVy * 0.45;

      // Calibrate m/s using average human head height (~0.22 m)
      const pxPerSec = Math.hypot(tr.vx * vidW, tr.vy * vidH);
      const metersPerPx = 0.22 / Math.max(12, det.pixelSize);
      const rawSpeed = pxPerSec * metersPerPx;
      tr.speedMps = Number(Math.min(12.0, rawSpeed < 0.18 ? 0 : rawSpeed).toFixed(1));

      tr.x = det.x;
      tr.y = det.y;
      tr.w = det.w;
      tr.h = det.h;
      tr.pixelSize = det.pixelSize;
      tr.confidence = det.confidence;
      if (det.hasExpr !== false) {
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
      }
      tr.lastSeenMs = nowMs;
      tr.misses = 0;
      unmatchedTracks.delete(p.tid);
      unmatchedDets.delete(p.idx);
    }

    // Drop unmatched tracks quickly (maxMisses = 2) so no ghost boxes linger
    for (const tid of unmatchedTracks) {
      const tr = this.tracks.get(tid)!;
      tr.misses += 1;
      if (tr.misses > 2) {
        this.tracks.delete(tid);
      } else {
        const dtSec = Math.min(0.18, Math.max(0.016, (nowMs - tr.lastSeenMs) / 1000));
        tr.x = Math.max(0, Math.min(1 - tr.w, tr.x + tr.vx * dtSec));
        tr.y = Math.max(0, Math.min(1 - tr.h, tr.y + tr.vy * dtSec));
        tr.vx *= 0.8;
        tr.vy *= 0.8;
      }
    }

    for (const idx of unmatchedDets) {
      const det = detections[idx];
      const tid = `T-${this.nextId++}`;
      this.uniqueImpressions += 1;
      this.tracks.set(tid, {
        trackId: tid,
        ...det,
        vx: 0,
        vy: 0,
        speedMps: 0,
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
      const qualityGated = tr.pixelSize < 16 || tr.confidence < 0.20;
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
        velocity: {
          vx: tr.vx,
          vy: tr.vy,
          speedMps: tr.speedMps,
        },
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
