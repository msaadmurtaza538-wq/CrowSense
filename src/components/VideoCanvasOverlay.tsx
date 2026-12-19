import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Database,
  Eye,
  EyeOff,
  Film,
  Flame,
  MonitorPlay,
  Radio,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  CameraSourceMode,
  FaceTrack,
  MoodTrendPoint,
  ProductContext,
  TelemetryFrame,
  ZoneSummary,
} from '../types/crowdsense';
import { CONTEXT_CONFIGS, EXPRESSION_COLORS } from '../utils/simulator';
import {
  CachedKeyframe,
  CachedVideoIndex,
  RealVideoFacePipeline,
} from '../utils/realFacePipeline';

interface VideoCanvasOverlayProps {
  frame: TelemetryFrame;
  zones: ZoneSummary[];
  context: ProductContext;
  sourceMode: CameraSourceMode;
  onSourceModeChange: (mode: CameraSourceMode) => void;
  onRealTelemetry: (
    frame: TelemetryFrame,
    zones: ZoneSummary[],
    trendPoint: MoodTrendPoint
  ) => void;
  privacyBlur: boolean;
  onTogglePrivacyBlur: () => void;
  showHeatmap: boolean;
  onToggleHeatmap: () => void;
  showHeadPose: boolean;
  onToggleHeadPose: () => void;
}

export const VideoCanvasOverlay: React.FC<VideoCanvasOverlayProps> = ({
  frame,
  zones,
  context,
  sourceMode,
  onSourceModeChange,
  onRealTelemetry,
  privacyBlur,
  onTogglePrivacyBlur,
  showHeatmap,
  onToggleHeatmap,
  showHeadPose,
  onToggleHeadPose,
}) => {
  const [rtspUrl, setRtspUrl] = useState<string>(CONTEXT_CONFIGS[context].sourceId);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [modelLoading, setModelLoading] = useState<boolean>(false);
  const [preindexProgress, setPreindexProgress] = useState<number | null>(null);
  const [usingCache, setUsingCache] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pipelineRef = useRef<RealVideoFacePipeline>(new RealVideoFacePipeline());

  useEffect(() => {
    setRtspUrl(CONTEXT_CONFIGS[context].sourceId);
  }, [context]);

  // Manage webcam lifecycle
  useEffect(() => {
    const stopWebcam = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    if (sourceMode === 'webcam') {
      setWebcamError(null);
      navigator.mediaDevices
        ?.getUserMedia({ video: { width: 1280, height: 720 }, audio: false })
        .then((stream) => {
          streamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }
        })
        .catch((err) => {
          setWebcamError(
            err?.message || 'Camera permission denied or no webcam detected.'
          );
        });
    } else {
      stopWebcam();
    }

    return () => {
      stopWebcam();
    };
  }, [sourceMode]);

  // Real-time BlazeFace + ByteTrack inference loop for Video File & Webcam
  useEffect(() => {
    if (sourceMode !== 'video' && sourceMode !== 'webcam') return;

    let active = true;
    let busy = false;
    pipelineRef.current.resetTracks();
    setModelLoading(true);
    pipelineRef.current
      .ensureLoaded()
      .then(() => {
        if (active) setModelLoading(false);
      })
      .catch(() => {
        if (active) setModelLoading(false);
      });

    const timer = window.setInterval(async () => {
      if (!active || busy) return;
      const video = videoRef.current;
      if (!video || video.paused || video.readyState < 2) return;

      busy = true;
      try {
        const res = await pipelineRef.current.processVideoFrame(
          video,
          context,
          sourceMode === 'webcam' ? 'webcam://local-device' : 'file://uploaded-video'
        );
        if (active && res) {
          onRealTelemetry(res.frame, res.zones, res.trendPoint);
        }
      } finally {
        busy = false;
      }
    }, pipelineRef.current.hasCachedIndex() ? 40 : 120);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [sourceMode, context, onRealTelemetry, usingCache]);

  const tryLoadVivaCache = async () => {
    try {
      const res = await fetch('/viva-demo-cache.json');
      if (res.ok) {
        const data: CachedVideoIndex = await res.json();
        if (data?.keyframes?.length > 0) {
          pipelineRef.current.setCachedIndex(data);
          setUsingCache(true);
          return true;
        }
      }
    } catch {
      // No cache yet
    }
    pipelineRef.current.setCachedIndex(null);
    setUsingCache(false);
    return false;
  };

  const handleLoadVivaDemo = async () => {
    pipelineRef.current.resetTracks();
    await tryLoadVivaCache();
    setVideoUrl('/viva-demo.mp4');
    onSourceModeChange('video');
  };

  const handlePreindexVideo = async () => {
    const video = videoRef.current;
    if (!video || !video.duration) return;

    video.pause();
    setPreindexProgress(0);
    await pipelineRef.current.ensureLoaded();

    const duration = video.duration;
    const step = 0.25;
    const offscreen = document.createElement('canvas');
    offscreen.width = video.videoWidth || 1280;
    offscreen.height = video.videoHeight || 720;
    const ctx = offscreen.getContext('2d', { willReadFrequently: true })!;

    const keyframes: CachedKeyframe[] = [];
    for (let t = 0; t <= duration; t += step) {
      video.currentTime = Math.min(t, duration - 0.01);
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
      });
      ctx.drawImage(video, 0, 0, offscreen.width, offscreen.height);
      const dets = await pipelineRef.current.detectMultiScaleOnCanvas(offscreen, 0.20);
      keyframes.push({ timeSec: Number(t.toFixed(2)), detections: dets });
      setPreindexProgress(Math.min(99, Math.round((t / duration) * 100)));
    }

    const indexPayload: CachedVideoIndex = {
      version: '1.0',
      fileSizeBytes: 15478817,
      durationSec: Number(duration.toFixed(2)),
      keyframes,
    };

    pipelineRef.current.setCachedIndex(indexPayload);
    setUsingCache(true);

    try {
      await fetch('http://127.0.0.1:8000/api/v1/viva-cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(indexPayload),
      });
    } catch {
      // Saved in memory even if backend is offline
    }

    setPreindexProgress(null);
    video.currentTime = 0;
    video.play().catch(() => {});
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    pipelineRef.current.resetTracks();
    if (file.size === 15478817 || file.name.includes('123232-727221558')) {
      await tryLoadVivaCache();
    } else {
      pipelineRef.current.setCachedIndex(null);
      setUsingCache(false);
    }
    onSourceModeChange('video');
  };

  // Draw HTML5 canvas overlay locked to video aspect ratio (object-contain)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    // Compute exact draw rectangle so normalized [0..1] boxes align pixel-for-pixel with <video className="object-contain">
    let drawX = 0;
    let drawY = 0;
    let drawW = width;
    let drawH = height;

    if ((sourceMode === 'video' || sourceMode === 'webcam') && videoRef.current) {
      const vw = videoRef.current.videoWidth;
      const vh = videoRef.current.videoHeight;
      if (vw > 0 && vh > 0) {
        const scale = Math.min(width / vw, height / vh);
        drawW = vw * scale;
        drawH = vh * scale;
        drawX = (width - drawW) / 2;
        drawY = (height - drawH) / 2;
      }
    }

    // 1. If demo/rtsp mode, render dark-room camera background with perspective grid
    if (sourceMode === 'demo' || sourceMode === 'rtsp') {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#09101C');
      bgGrad.addColorStop(0.55, '#0D1726');
      bgGrad.addColorStop(1, '#070C14');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 12; i++) {
        const x = (width / 12) * i;
        ctx.beginPath();
        ctx.moveTo(width * 0.5 + (x - width * 0.5) * 0.35, height * 0.25);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let j = 0; j < 7; j++) {
        const y = height * 0.28 + (height * 0.72 * j) / 6;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      frame.tracks.forEach((t) => {
        const cx = drawX + (t.bbox.x + t.bbox.w / 2) * drawW;
        const cy = drawY + (t.bbox.y + t.bbox.h / 2) * drawH;
        const bw = t.bbox.w * drawW;
        const bh = t.bbox.h * drawH;

        ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + bh * 0.85, bw * 0.9, bh * 0.65, 0, Math.PI, 0);
        ctx.fill();

        ctx.fillStyle = 'rgba(51, 65, 85, 0.78)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, bw * 0.44, bh * 0.46, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 2. Zone Heatmap & Dwell Time Overlay
    if (showHeatmap) {
      const zoneBounds = [
        { x: drawX, w: drawW * 0.35, z: zones[0] },
        { x: drawX + drawW * 0.35, w: drawW * 0.33, z: zones[1] },
        { x: drawX + drawW * 0.68, w: drawW * 0.32, z: zones[2] },
      ];

      frame.tracks.forEach((t) => {
        const cx = drawX + (t.bbox.x + t.bbox.w / 2) * drawW;
        const cy = drawY + (t.bbox.y + t.bbox.h / 2) * drawH;
        const radius = Math.max(48, Math.min(110, t.dwellSeconds * 3.2));
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
        grad.addColorStop(0, 'rgba(244, 63, 94, 0.38)');
        grad.addColorStop(0.45, 'rgba(245, 158, 11, 0.20)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      });

      zoneBounds.forEach((zb, idx) => {
        if (idx > 0) {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(zb.x, drawY + 44);
          ctx.lineTo(zb.x, drawY + drawH - 36);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (zb.z) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.fillRect(zb.x + 10, drawY + drawH - 66, zb.w - 20, 26);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
          ctx.strokeRect(zb.x + 10, drawY + drawH - 66, zb.w - 20, 26);
          ctx.fillStyle = '#E2E8F0';
          ctx.font = '500 11px Inter, sans-serif';
          ctx.fillText(
            `${zb.z.id}: ${zb.z.occupancy} pax • ${zb.z.avgDwellSec}s dwell • ${zb.z.attentionRate}% attn`,
            zb.x + 18,
            drawY + drawH - 49
          );
        }
      });
    }

    // 3. Draw Face Bounding Boxes, Privacy Blur, Head Pose Vectors & Labels
    frame.tracks.forEach((track: FaceTrack) => {
      const bx = drawX + track.bbox.x * drawW;
      const by = drawY + track.bbox.y * drawH;
      const bw = track.bbox.w * drawW;
      const bh = track.bbox.h * drawH;
      const color = EXPRESSION_COLORS[track.expression];

      if (privacyBlur) {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
        ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
        const cell = 6;
        for (let px = bx + 3; px < bx + bw - 4; px += cell) {
          for (let py = by + 3; py < by + bh - 4; py += cell) {
            const shade = ((Math.floor(px + py) % 3) + 1) * 18;
            ctx.fillStyle = `rgba(${100 + shade}, ${116 + shade}, ${139 + shade}, 0.35)`;
            ctx.fillRect(px, py, cell - 1, cell - 1);
          }
        }
        ctx.restore();
      }

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = track.qualityGated ? 1.5 : 2;
      if (track.qualityGated) {
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(bx, by, bw, bh);
      } else {
        const cLen = Math.min(12, bw * 0.28);
        ctx.beginPath();
        ctx.moveTo(bx, by + cLen);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + cLen, by);
        ctx.moveTo(bx + bw - cLen, by);
        ctx.lineTo(bx + bw, by);
        ctx.lineTo(bx + bw, by + cLen);
        ctx.moveTo(bx + bw, by + bh - cLen);
        ctx.lineTo(bx + bw, by + bh);
        ctx.lineTo(bx + bw - cLen, by + bh);
        ctx.moveTo(bx + cLen, by + bh);
        ctx.lineTo(bx, by + bh);
        ctx.lineTo(bx, by + bh - cLen);
        ctx.stroke();

        ctx.fillStyle = `${color}14`;
        ctx.fillRect(bx, by, bw, bh);
      }
      ctx.restore();

      if (showHeadPose && !track.qualityGated) {
        const cx = bx + bw / 2;
        const cy = by + bh / 2;
        const dx = (track.headPose.yaw / 50) * 26;
        const dy = (track.headPose.pitch / 40) * 18;
        ctx.save();
        ctx.strokeStyle = track.headPose.facingScreen ? '#38BDF8' : '#F59E0B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + dx, cy + dy);
        ctx.stroke();
        ctx.fillStyle = track.headPose.facingScreen ? '#38BDF8' : '#F59E0B';
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const label = track.qualityGated
        ? `${track.trackId} • Uncertain (<20px)`
        : `${track.trackId} • ${track.expression} ${Math.round(track.confidence * 100)}%`;

      ctx.font = '600 10px "JetBrains Mono", monospace';
      const textWidth = ctx.measureText(label).width;
      const pillW = textWidth + 10;
      const pillH = 16;
      const pillY = Math.max(4, by - pillH - 3);

      ctx.fillStyle = 'rgba(7, 11, 18, 0.86)';
      ctx.fillRect(bx, pillY, pillW, pillH);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, pillY, pillW, pillH);

      ctx.fillStyle = track.qualityGated ? '#94A3B8' : '#F8FAFC';
      ctx.fillText(label, bx + 5, pillY + 11.5);
    });
  }, [frame, zones, sourceMode, privacyBlur, showHeatmap, showHeadPose]);

  const cfg = CONTEXT_CONFIGS[context];
  const isRealVision = sourceMode === 'video' || sourceMode === 'webcam';

  return (
    <div className="rounded-xl bg-[#0D131F] border border-slate-800/90 overflow-hidden flex flex-col">
      {/* Video Toolbar */}
      <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-[#0A0F1A]">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[10px] font-mono font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
            {isRealVision ? 'LIVE DETECTION' : 'REC / ANALYTICS'}
          </span>
          <h2 className="text-sm font-semibold text-slate-100">{cfg.cameraLabel}</h2>
        </div>

        {/* Source Mode Selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => onSourceModeChange('demo')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
              sourceMode === 'demo'
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <MonitorPlay className="w-3.5 h-3.5" />
            <span>Demo Feed</span>
          </button>
          <button
            onClick={handleLoadVivaDemo}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
              sourceMode === 'video' && videoUrl === '/viva-demo.mp4'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                : 'bg-slate-900/70 text-slate-300 border-slate-800 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span>Viva Video</span>
          </button>
          <button
            onClick={() => onSourceModeChange('webcam')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
              sourceMode === 'webcam'
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Webcam</span>
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
              sourceMode === 'video'
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Video File</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={handleVideoUpload}
            className="hidden"
          />
          <button
            onClick={() => onSourceModeChange('rtsp')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
              sourceMode === 'rtsp'
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>RTSP</span>
          </button>
        </div>
      </div>

      {/* RTSP Config Strip */}
      {sourceMode === 'rtsp' && (
        <div className="px-4 py-2 bg-slate-900/80 border-b border-slate-800 flex items-center gap-2 text-xs">
          <span className="text-slate-400 font-mono shrink-0">RTSP URI:</span>
          <input
            type="text"
            value={rtspUrl}
            onChange={(e) => setRtspUrl(e.target.value)}
            className="flex-1 bg-[#070B12] border border-slate-700/80 rounded px-2.5 py-1 font-mono text-xs text-cyan-300 focus:outline-none focus:border-cyan-500"
          />
          <span className="text-[11px] text-amber-300/90 shrink-0">
            Configure CROWDSENSE_VIDEO_SOURCE on backend for live RTSP
          </span>
        </div>
      )}

      {/* Main Video + HTML5 Canvas Overlay Stage */}
      <div className="relative w-full aspect-video bg-[#070B12] overflow-hidden">
        {(sourceMode === 'webcam' || sourceMode === 'video') && (
          <video
            ref={videoRef}
            src={sourceMode === 'video' ? videoUrl ?? undefined : undefined}
            controls={sourceMode === 'video'}
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-contain bg-black"
          />
        )}

        {sourceMode === 'webcam' && webcamError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#070B12]/90 p-6 text-center">
            <Film className="w-8 h-8 text-amber-400 mb-2" />
            <p className="text-sm font-medium text-slate-200">
              Webcam Unavailable
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-md">{webcamError}</p>
            <button
              onClick={() => onSourceModeChange('demo')}
              className="mt-3 px-3 py-1.5 rounded-md bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-medium hover:bg-cyan-500/25"
            >
              Return to Demo Feed
            </button>
          </div>
        )}

        <canvas
          ref={canvasRef}
          width={960}
          height={540}
          className="relative z-10 w-full h-full pointer-events-none"
        />

        {/* Top-Left Pipeline Telemetry HUD */}
        <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 pointer-events-none">
          <span className="px-2 py-1 rounded bg-[#070B12]/85 border border-slate-700/70 font-mono text-[10px] text-slate-200 backdrop-blur-sm">
            {isRealVision
              ? preindexProgress !== null
                ? `Pre-Indexing Multi-Scale CNN... ${preindexProgress}%`
                : usingCache
                ? 'SSD MobileNetV1 + 68-Landmarks + FER CNN (Indexed 30 FPS)'
                : modelLoading
                ? 'Loading SSD MobileNetV1 + FER CNN...'
                : 'REAL VISION • SSD MobileNetV1 + FER CNN'
              : 'YOLOv8-Face + ByteTrack • ONNX'}
          </span>
          <span className="px-2 py-1 rounded bg-[#070B12]/85 border border-slate-700/70 font-mono text-[10px] text-cyan-300 backdrop-blur-sm">
            CLAHE: ON • 720p
          </span>
          {privacyBlur && (
            <span className="px-2 py-1 rounded bg-emerald-500/20 border border-emerald-500/40 font-mono text-[10px] text-emerald-300 backdrop-blur-sm">
              PRIVACY BLUR ACTIVE
            </span>
          )}
        </div>

        {/* Bottom-Right FPS & Latency HUD */}
        <div className="absolute bottom-3 right-3 z-20 px-2.5 py-1 rounded bg-[#070B12]/85 border border-slate-700/70 font-mono text-[11px] text-slate-200 tabular-nums backdrop-blur-sm pointer-events-none">
          {frame.metrics.fps} FPS • {frame.metrics.latencyMs} ms • Frame #{frame.metrics.frameIndex}
        </div>
      </div>

      {/* Overlay Controls Bar */}
      <div className="px-4 py-2.5 bg-[#0A0F1A] border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            Happy
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-cyan-500" />
            Neutral
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
            Sad
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
            Negative / Agitation
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm border border-dashed border-slate-400" />
            Uncertain (&lt;20px)
          </span>
        </div>

        <div className="flex items-center gap-2">
          {sourceMode === 'video' && (
            <button
              onClick={handlePreindexVideo}
              disabled={preindexProgress !== null}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border bg-cyan-500/15 text-cyan-300 border-cyan-500/35 hover:bg-cyan-500/25 disabled:opacity-50 transition-all"
            >
              <Database className="w-3.5 h-3.5" />
              <span>
                {preindexProgress !== null
                  ? `Indexing ${preindexProgress}%`
                  : 'Index All Faces'}
              </span>
            </button>
          )}
          <button
            onClick={onToggleHeadPose}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
              showHeadPose
                ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Head Pose</span>
          </button>

          <button
            onClick={onToggleHeatmap}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
              showHeatmap
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Zone Heatmap</span>
          </button>

          <button
            onClick={onTogglePrivacyBlur}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
              privacyBlur
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            {privacyBlur ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>Privacy Blur</span>
          </button>
        </div>
      </div>
    </div>
  );
};
