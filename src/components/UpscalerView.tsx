import React, { useEffect, useRef, useState } from 'react';
import { Download, ImagePlus, Wand2 } from 'lucide-react';
import {
  generateLowResSampleDataUrl,
  runUpscale,
  ScaleFactor,
  UpscaleMethod,
  UpscaleResult,
} from '../utils/upscaleEngine';
import { SurfaceCard } from './MotionPrimitives';

export const UpscalerView: React.FC = () => {
  const [sourceUrl, setSourceUrl] = useState<string>(() =>
    generateLowResSampleDataUrl()
  );
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number }>({
    w: 64,
    h: 64,
  });
  const [method, setMethod] = useState<UpscaleMethod>('esrgan');
  const [scale, setScale] = useState<ScaleFactor>(4);
  const [enhanceLighting, setEnhanceLighting] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [result, setResult] = useState<UpscaleResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [splitPct, setSplitPct] = useState<number>(50);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      setSourceDims({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.src = sourceUrl;
  }, [sourceUrl]);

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
        enableClahe: enhanceLighting,
        onProgress: setProgress,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enhance image.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!result) return;
    const a = document.createElement('a');
    a.href = result.dataUrl;
    a.download = `enhanced-${scale}x.png`;
    a.click();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <SurfaceCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Image Upscaler</h2>
          <p className="text-xs text-slate-500">
            Upload a blurry or low-resolution photo to sharpen and enlarge it (2× or 4×).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setSourceUrl(generateLowResSampleDataUrl());
              setResult(null);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700 transition-colors"
          >
            Try Sample
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-500 hover:to-sky-400 text-white text-xs font-medium shadow-sm transition-all"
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
      </SurfaceCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Controls */}
        <SurfaceCard className="lg:col-span-4 p-5 space-y-5 h-fit">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setMethod('esrgan')}
                className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                  method === 'esrgan'
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                AI Enhance
              </button>
              <button
                onClick={() => setMethod('lanczos-clahe')}
                className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                  method === 'lanczos-clahe'
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                Fast Sharpen
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Size Multiplier
            </label>
            <div className="grid grid-cols-2 gap-2">
              {([2, 4] as ScaleFactor[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setScale(s)}
                  className={`py-2 rounded-lg text-xs font-mono font-medium border transition-colors ${
                    scale === s
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {s}× ({sourceDims.w * s}×{sourceDims.h * s})
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200/80 cursor-pointer">
            <span className="text-xs font-medium text-slate-700">
              Auto-enhance lighting
            </span>
            <input
              type="checkbox"
              checked={enhanceLighting}
              onChange={(e) => setEnhanceLighting(e.target.checked)}
              className="accent-indigo-600 w-4 h-4"
            />
          </label>

          <button
            onClick={handleUpscale}
            disabled={isProcessing}
            className="w-full py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-500 hover:to-sky-400 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
          >
            <Wand2 className="w-4 h-4" />
            <span>
              {isProcessing ? `Enhancing… ${progress}%` : 'Enhance Image'}
            </span>
          </button>

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
              {error}
            </p>
          )}
        </SurfaceCard>

        {/* Before / After Comparison */}
        <SurfaceCard className="lg:col-span-8 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Before / After Preview
            </span>
            {result && (
              <button
                onClick={handleDownload}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </button>
            )}
          </div>

          <div className="relative w-full aspect-video bg-slate-900 rounded-lg border border-slate-200 overflow-hidden flex items-center justify-center select-none">
            <img
              src={result ? result.dataUrl : sourceUrl}
              alt="Enhanced"
              className="w-full h-full object-contain"
            />

            {result && (
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
              >
                <img
                  src={sourceUrl}
                  alt="Original"
                  className="w-full h-full object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>
            )}

            {result && (
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow pointer-events-none"
                style={{ left: `${splitPct}%` }}
              />
            )}

            <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-slate-900/80 text-[10px] font-mono text-slate-200">
              Original ({sourceDims.w}×{sourceDims.h})
            </span>
            {result && (
              <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-indigo-600/90 text-[10px] font-mono text-white">
                Enhanced ({result.width}×{result.height})
              </span>
            )}
          </div>

          {result && (
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-medium text-slate-500">Original</span>
              <input
                type="range"
                min={0}
                max={100}
                value={splitPct}
                onChange={(e) => setSplitPct(Number(e.target.value))}
                className="flex-1 accent-indigo-600"
              />
              <span className="text-[11px] font-medium text-slate-500">Enhanced</span>
            </div>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
};
