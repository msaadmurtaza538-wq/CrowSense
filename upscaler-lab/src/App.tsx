import React, { useEffect, useRef, useState } from 'react';
import {
  Cpu,
  Download,
  ImagePlus,
  Layers,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  generateLowResSampleDataUrl,
  runUpscale,
  ScaleFactor,
  UpscaleMethod,
  UpscaleResult,
} from './utils/upscaleEngine';

export default function App() {
  const [sourceUrl, setSourceUrl] = useState<string>(() =>
    generateLowResSampleDataUrl()
  );
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number }>({
    w: 64,
    h: 64,
  });
  const [method, setMethod] = useState<UpscaleMethod>('esrgan');
  const [scale, setScale] = useState<ScaleFactor>(4);
  const [enableClahe, setEnableClahe] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [result, setResult] = useState<UpscaleResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [splitPct, setSplitPct] = useState<number>(50);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Measure uploaded image dimensions
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      setSourceDims({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.src = sourceUrl;
  }, [sourceUrl]);

  // Run initial upscale on sample image
  useEffect(() => {
    handleUpscale();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceUrl(reader.result);
        setResult(null);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUpscale = async () => {
    setIsProcessing(true);
    setProgress(0);
    setError(null);
    try {
      const res = await runUpscale({
        imageSrc: sourceUrl,
        method,
        scale,
        enableClahe,
        onProgress: setProgress,
      });
      setResult(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to upscale image.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!result) return;
    const a = document.createElement('a');
    a.href = result.dataUrl;
    a.download = `crowdsense-upscaled-${scale}x.png`;
    a.click();
  };

  const sharpnessGain =
    result && result.sharpnessBefore > 0
      ? Math.round(
          ((result.sharpnessAfter - result.sharpnessBefore) /
            result.sharpnessBefore) *
            100
        )
      : 0;

  return (
    <div className="min-h-screen bg-[#070B12] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800/80 bg-[#0A0F1A]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 border border-cyan-500/40 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-base text-white">
                  CrowdSense Upscaler Lab
                </h1>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Standalone Test Build
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Real Neural ESRGAN-Slim &amp; Lanczos-3 + CLAHE Super-Resolution
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSourceUrl(generateLowResSampleDataUrl());
                setResult(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition-all"
            >
              Load 64×64 Surveillance Sample
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-xs font-medium text-cyan-300 transition-all"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Upload Image</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Controls (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl bg-[#0D131F] border border-slate-800/90 p-5 space-y-5">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-white">
                Super-Resolution Pipeline
              </h2>
            </div>

            {/* Method Selection */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                Upscaling Engine
              </label>
              <div className="grid grid-cols-1 gap-2">
                <button
                  onClick={() => setMethod('esrgan')}
                  className={`text-left p-3 rounded-lg border transition-all ${
                    method === 'esrgan'
                      ? 'bg-cyan-500/10 border-cyan-500/45 text-white'
                      : 'bg-[#090E17] border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                      Neural ESRGAN-Slim (TensorFlow.js)
                    </span>
                    <span className="text-[10px] font-mono text-cyan-300">
                      AI SR
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Deep CNN super-resolution that reconstructs lost facial edges
                    and textures.
                  </p>
                </button>

                <button
                  onClick={() => setMethod('lanczos-clahe')}
                  className={`text-left p-3 rounded-lg border transition-all ${
                    method === 'lanczos-clahe'
                      ? 'bg-indigo-500/10 border-indigo-500/45 text-white'
                      : 'bg-[#090E17] border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-indigo-400" />
                      Lanczos-3 + Unsharp Mask
                    </span>
                    <span className="text-[10px] font-mono text-indigo-300">
                      FAST DSP
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Ultra-fast mathematical resampling for real-time edge frames.
                  </p>
                </button>
              </div>
            </div>

            {/* Scale Factor */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                Upscale Factor
              </label>
              <div className="grid grid-cols-2 gap-2">
                {([2, 4] as ScaleFactor[]).map((s) => (
                  <button
                    key={s}
                    onClick={() => setScale(s)}
                    className={`py-2 rounded-lg text-xs font-mono font-semibold border transition-all ${
                      scale === s
                        ? 'bg-cyan-500/15 border-cyan-500/45 text-cyan-300'
                        : 'bg-[#090E17] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {s}× ({sourceDims.w * s}×{sourceDims.h * s})
                  </button>
                ))}
              </div>
            </div>

            {/* CLAHE Toggle */}
            <div className="flex items-center justify-between p-3 rounded-lg bg-[#090E17] border border-slate-800/90">
              <div>
                <div className="text-xs font-medium text-slate-200">
                  CLAHE Lighting Normalization
                </div>
                <div className="text-[11px] text-slate-400">
                  CrowdSense low-light contrast enhancement
                </div>
              </div>
              <button
                onClick={() => setEnableClahe((v) => !v)}
                className={`w-10 h-5 rounded-full transition-colors p-0.5 ${
                  enableClahe ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white transition-transform ${
                    enableClahe ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Run Upscale Button */}
            <button
              onClick={handleUpscale}
              disabled={isProcessing}
              className="w-full py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 disabled:opacity-50 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-cyan-500/15"
            >
              <Wand2 className="w-4 h-4" />
              <span>
                {isProcessing
                  ? `Upscaling... ${progress}%`
                  : `Run ${scale}× Real Upscale`}
              </span>
            </button>

            {error && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {error}
              </div>
            )}
          </div>

          {/* Telemetry & Quality Gate Card */}
          <div className="rounded-xl bg-[#0D131F] border border-slate-800/90 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Resolution &amp; Sharpness Metrics</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-[#090E17] border border-slate-800">
                <div className="text-[10px] text-slate-400">Input Size</div>
                <div className="font-mono font-semibold text-slate-200 mt-0.5 tabular-nums">
                  {sourceDims.w} × {sourceDims.h} px
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#090E17] border border-slate-800">
                <div className="text-[10px] text-slate-400">Output Size</div>
                <div className="font-mono font-semibold text-cyan-300 mt-0.5 tabular-nums">
                  {result
                    ? `${result.width} × ${result.height} px`
                    : `${sourceDims.w * scale} × ${sourceDims.h * scale} px`}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#090E17] border border-slate-800">
                <div className="text-[10px] text-slate-400">
                  Laplacian Sharpness
                </div>
                <div className="font-mono font-semibold text-emerald-300 mt-0.5 tabular-nums">
                  {result
                    ? `${result.sharpnessBefore} → ${result.sharpnessAfter} (${
                        sharpnessGain >= 0 ? `+${sharpnessGain}%` : `${sharpnessGain}%`
                      })`
                    : '—'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#090E17] border border-slate-800">
                <div className="text-[10px] text-slate-400">Inference Time</div>
                <div className="font-mono font-semibold text-slate-200 mt-0.5 tabular-nums">
                  {result ? `${result.durationMs} ms` : '—'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Before / After Split Comparison Stage (8 cols) */}
        <div className="lg:col-span-8 rounded-xl bg-[#0D131F] border border-slate-800/90 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 bg-[#0A0F1A]">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-100">
                Before / After Comparison
              </span>
              {result && (
                <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-cyan-300 border border-slate-700">
                  {result.methodUsed}
                </span>
              )}
            </div>

            {result && (
              <button
                onClick={handleDownload}
                className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-medium transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Upscaled PNG</span>
              </button>
            )}
          </div>

          {/* Interactive Split Comparison */}
          <div className="relative flex-1 min-h-[420px] bg-[#070B12] flex items-center justify-center p-6 overflow-hidden select-none">
            <div className="relative w-full max-w-[540px] aspect-square rounded-lg overflow-hidden border border-slate-800 bg-[#090E17] shadow-2xl">
              {/* After Image (Full background) */}
              {result ? (
                <img
                  src={result.dataUrl}
                  alt="Upscaled output"
                  className="absolute inset-0 w-full h-full object-contain"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-500">
                  {isProcessing ? 'Running neural super-resolution…' : 'Click Run Upscale'}
                </div>
              )}

              {/* Before Image (Clipped to splitPct) */}
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
              >
                <img
                  src={sourceUrl}
                  alt="Original low-res input"
                  className="w-full h-full object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>

              {/* Split Line */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-cyan-400 shadow-[0_0_10px_rgba(6,182,212,0.8)] pointer-events-none"
                style={{ left: `${splitPct}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-[#070B12] border-2 border-cyan-400 flex items-center justify-center text-[10px] font-mono text-cyan-300">
                  ⇄
                </div>
              </div>

              {/* Corner Labels */}
              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#070B12]/85 border border-slate-700 text-[10px] font-mono text-slate-300">
                BEFORE ({sourceDims.w}×{sourceDims.h})
              </span>
              {result && (
                <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-[#070B12]/85 border border-cyan-500/40 text-[10px] font-mono text-cyan-300">
                  AFTER ({result.width}×{result.height})
                </span>
              )}
            </div>
          </div>

          {/* Slider Control Bar */}
          <div className="px-5 py-3 border-t border-slate-800/80 bg-[#0A0F1A] flex items-center gap-4">
            <span className="text-[11px] font-mono text-slate-400 shrink-0">
              Split Compare
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={splitPct}
              onChange={(e) => setSplitPct(Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer"
            />
            <span className="text-[11px] font-mono text-cyan-300 w-10 text-right tabular-nums">
              {splitPct}%
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
