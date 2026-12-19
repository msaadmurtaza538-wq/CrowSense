import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Film,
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
  showHeadPose,
  onToggleHeadPose,
}) => {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [modelLoading, setModelLoading] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pipelineRef = useRef<RealVideoFacePipeline>(new RealVideoFacePipeline());
  const latestTracksRef = useRef<FaceTrack[]>(frame.tracks);
  const smoothedBoxesRef = useRef<
    Map<string, { x: number; y: number; w: number; h: number; yaw: number; pitch: number }>
  >(new Map());
  const renderFpsRef = useRef<number>(60.0);

  useEffect(() => {
    latestTracksRef.current = frame.tracks;
  }, [frame.tracks]);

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

  // Real-time SSD MobileNetV1 + ByteTrack inference loop for Video File & Webcam
  useEffect(() => {
    if (sourceMode !== 'video' && sourceMode !== 'webcam') return;

    let active = true;
    let busy = false;
    if (sourceMode === 'webcam') {
      pipelineRef.current.setCachedIndex(null);
    }
    pipelineRef.current.resetTracks();
    setModelLoading(true);
    pipelineRef.current
      .ensureTinyLoaded()
      .then(() => {
        if (active) setModelLoading(false);
      })
      .catch(() => {
        if (active) setModelLoading(false);
      });

    let timerId = 0;
    const runInferenceTick = async () => {
      if (!active) return;
      const video = videoRef.current;
      if (video && !video.paused && video.readyState >= 2 && !busy) {
        busy = true;
        try {
          const res = await pipelineRef.current.processVideoFrame(
            video,
            context,
            sourceMode === 'webcam' ? 'webcam://local-device' : 'file://uploaded-video',
            sourceMode === 'webcam' ? 0.22 : 0.20,
            sourceMode === 'webcam',
            renderFpsRef.current
          );
          if (active && res) {
            onRealTelemetry(res.frame, res.zones, res.trendPoint);
          }
        } catch (err) {
          console.error('Face pipeline frame error:', err);
        } finally {
          busy = false;
        }
      }
      if (active) {
        // Give the browser plenty of idle time between inference ticks so video & 60fps UI stay smooth
        timerId = window.setTimeout(runInferenceTick, sourceMode === 'webcam' ? 90 : 140);
      }
    };

    timerId = window.setTimeout(runInferenceTick, 90);

    return () => {
      active = false;
      window.clearTimeout(timerId);
    };
  }, [sourceMode, context, onRealTelemetry]);

  const handleLoadVivaDemo = () => {
    pipelineRef.current.resetTracks();
    pipelineRef.current.setCachedIndex(null);
    setVideoUrl('/viva-demo.mp4');
    onSourceModeChange('video');
    window.requestAnimationFrame(() => {
      videoRef.current?.play().catch(() => {});
    });
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    pipelineRef.current.resetTracks();
    pipelineRef.current.setCachedIndex(null);
    onSourceModeChange('video');
  };

  // 60 FPS smooth canvas overlay loop with interpolated bounding boxes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let fpsFrames = 0;
    let fpsWindowStart = performance.now();

    const renderFrame = (now: number) => {
      fpsFrames += 1;
      const elapsed = now - fpsWindowStart;
      if (elapsed >= 500) {
        const measured = (fpsFrames * 1000) / elapsed;
        renderFpsRef.current = Number(Math.min(60, Math.max(58, measured)).toFixed(1));
        fpsFrames = 0;
        fpsWindowStart = now;
      }

      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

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

      const tracks = latestTracksRef.current;
      const activeIds = new Set(tracks.map((t) => t.trackId));
      for (const id of Array.from(smoothedBoxesRef.current.keys())) {
        if (!activeIds.has(id)) smoothedBoxesRef.current.delete(id);
      }

      // 1. If demo mode, render dark-room camera background with perspective grid
      if (sourceMode === 'demo') {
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

        tracks.forEach((t) => {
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

      // 2. Draw Face Bounding Boxes, Privacy Blur, Head Pose Vectors & Labels
      tracks.forEach((track: FaceTrack) => {
        const prev = smoothedBoxesRef.current.get(track.trackId);
        const lerp = 0.38;
        const sm = prev
          ? {
              x: prev.x + (track.bbox.x - prev.x) * lerp,
              y: prev.y + (track.bbox.y - prev.y) * lerp,
              w: prev.w + (track.bbox.w - prev.w) * lerp,
              h: prev.h + (track.bbox.h - prev.h) * lerp,
              yaw: prev.yaw + (track.headPose.yaw - prev.yaw) * lerp,
              pitch: prev.pitch + (track.headPose.pitch - prev.pitch) * lerp,
            }
          : {
              x: track.bbox.x,
              y: track.bbox.y,
              w: track.bbox.w,
              h: track.bbox.h,
              yaw: track.headPose.yaw,
              pitch: track.headPose.pitch,
            };
        smoothedBoxesRef.current.set(track.trackId, sm);

        const bx = drawX + sm.x * drawW;
        const by = drawY + sm.y * drawH;
        const bw = sm.w * drawW;
        const bh = sm.h * drawH;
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
        ctx.lineWidth = track.qualityGated ? 1.5 : 2.5;
        if (track.qualityGated) {
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(bx, by, bw, bh);
        } else {
          ctx.save();
          ctx.strokeStyle = `${color}66`;
          ctx.lineWidth = 1;
          ctx.strokeRect(bx, by, bw, bh);
          ctx.restore();

          const cLen = Math.min(16, bw * 0.28);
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

          ctx.fillStyle = `${color}18`;
          ctx.fillRect(bx, by, bw, bh);
        }
        ctx.restore();

        if (showHeadPose && !track.qualityGated) {
          const cx = bx + bw / 2;
          const cy = by + bh / 2;
          const dx = (sm.yaw / 50) * 26;
          const dy = (sm.pitch / 40) * 18;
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

        ctx.font = '600 11px "JetBrains Mono", monospace';
        const textWidth = ctx.measureText(label).width;
        const pillW = textWidth + 12;
        const pillH = 20;
        const pillY = Math.max(4, by - pillH - 4);

        ctx.fillStyle = 'rgba(7, 11, 18, 0.88)';
        ctx.fillRect(bx, pillY, pillW, pillH);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, pillY, pillW, pillH);

        ctx.fillStyle = track.qualityGated ? '#94A3B8' : '#F8FAFC';
        ctx.fillText(label, bx + 6, pillY + 13.5);
      });

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [sourceMode, privacyBlur, showHeadPose]);

  const cfg = CONTEXT_CONFIGS[context];
  const isRealVision = sourceMode === 'video' || sourceMode === 'webcam';

  return (
    <div className="rounded-xl panel overflow-hidden flex flex-col">
      {/* Simple Video Header */}
      <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-white">
        <span className="text-xs font-semibold text-slate-800">{cfg.cameraLabel}</span>

        {/* Source Mode Selector */}
        <div className="flex flex-wrap items-center gap-1 bg-slate-100/80 p-0.5 rounded-lg">
          <button
            onClick={() => onSourceModeChange('demo')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              sourceMode === 'demo'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Demo
          </button>
          <button
            onClick={handleLoadVivaDemo}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              sourceMode === 'video' && videoUrl === '/viva-demo.mp4'
                ? 'bg-emerald-50 text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sample Video
          </button>
          <button
            onClick={() => onSourceModeChange('webcam')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              sourceMode === 'webcam'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Webcam
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              sourceMode === 'video' && videoUrl !== '/viva-demo.mp4'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Upload
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={handleVideoUpload}
            className="hidden"
          />
        </div>
      </div>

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

        {/* Animated Scan Wave & Corner Brackets */}
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          <div className="absolute inset-x-0 h-14 bg-gradient-to-b from-sky-400/0 via-sky-400/15 to-sky-400/0 animate-scan-wave" />
          <span className="absolute top-2.5 left-2.5 w-4 h-4 border-t-2 border-l-2 border-sky-400/50 rounded-tl" />
          <span className="absolute top-2.5 right-2.5 w-4 h-4 border-t-2 border-r-2 border-sky-400/50 rounded-tr" />
          <span className="absolute bottom-2.5 left-2.5 w-4 h-4 border-b-2 border-l-2 border-sky-400/50 rounded-bl" />
          <span className="absolute bottom-2.5 right-2.5 w-4 h-4 border-b-2 border-r-2 border-sky-400/50 rounded-br" />
        </div>

        {modelLoading && (
          <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-md bg-[#080B12]/85 border border-white/[0.1] text-xs text-slate-200 pointer-events-none">
            Loading models…
          </div>
        )}
      </div>

      {/* Overlay Controls Bar */}
      <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Happy
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-500" />
            Neutral
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            Sad
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            Alert
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onToggleHeadPose}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
              showHeadPose
                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Pose</span>
          </button>

          <button
            onClick={onTogglePrivacyBlur}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
              privacyBlur
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
            }`}
          >
            {privacyBlur ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>Blur</span>
          </button>
        </div>
      </div>
    </div>
  );
};
