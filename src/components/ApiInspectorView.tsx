import React, { useState } from 'react';
import { Braces, Check, Copy, Server, ShieldCheck } from 'lucide-react';
import { TelemetryFrame } from '../types/crowdsense';

interface ApiInspectorViewProps {
  latestFrame: TelemetryFrame;
}

export const ApiInspectorView: React.FC<ApiInspectorViewProps> = ({
  latestFrame,
}) => {
  const [wsEndpoint, setWsEndpoint] = useState('ws://localhost:8000/ws/stream');
  const [copied, setCopied] = useState(false);

  const previewPayload = {
    schemaVersion: latestFrame.schemaVersion,
    sourceId: latestFrame.sourceId,
    context: latestFrame.context,
    metrics: latestFrame.metrics,
    tracks: latestFrame.tracks.slice(0, 3),
    _note: `Showing 3 of ${latestFrame.tracks.length} active ephemeral tracks`,
  };

  const jsonString = JSON.stringify(previewPayload, null, 2);

  const handleCopy = () => {
    navigator.clipboard?.writeText(jsonString);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left: Contract & Endpoint Config (5 cols) */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-xl bg-[#0D131F] border border-slate-800/90 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-slate-100">
              FastAPI WebSocket &amp; JSON Event API
            </h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Fixed interface contract between Layer A (Vision), Layer B (Inference +
            FastAPI), and Layer C (Dashboard) — enabling CyMax S4 Surveillance and
            marketing systems to consume live aggregate crowd events.
          </p>

          <div>
            <label className="block text-[11px] font-medium text-slate-300 mb-1.5">
              WebSocket Stream Endpoint
            </label>
            <input
              type="text"
              value={wsEndpoint}
              onChange={(e) => setWsEndpoint(e.target.value)}
              className="w-full rounded-lg bg-[#070B12] border border-slate-700/80 px-3 py-2 font-mono text-xs text-cyan-300 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-800/80">
            <h3 className="text-xs font-semibold text-slate-200">
              REST &amp; Event Endpoints
            </h3>
            <div className="space-y-1.5 font-mono text-[11px]">
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#090E17] border border-slate-800">
                <span className="text-emerald-400">GET /api/v1/health</span>
                <span className="text-slate-400">FPS &amp; ONNX status</span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#090E17] border border-slate-800">
                <span className="text-cyan-400">WS /ws/stream</span>
                <span className="text-slate-400">Live TelemetryFrame</span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#090E17] border border-slate-800">
                <span className="text-indigo-400">GET /api/v1/sessions</span>
                <span className="text-slate-400">SQLite summaries</span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#090E17] border border-slate-800">
                <span className="text-amber-400">POST /api/v1/webhooks/s4</span>
                <span className="text-slate-400">Agitation alert hook</span>
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 p-3 flex items-start gap-2.5 text-xs text-emerald-200">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <strong>Privacy Guarantee:</strong> Payloads contain only ephemeral
              ByteTrack IDs, normalized bounding boxes, head-pose angles, and
              aggregate metrics. Zero face crops or identity embeddings are ever
              transmitted or stored.
            </div>
          </div>
        </div>
      </div>

      {/* Right: Live JSON Payload Stream (7 cols) */}
      <div className="lg:col-span-7 rounded-xl bg-[#0D131F] border border-slate-800/90 overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between bg-[#0A0F1A]">
          <div className="flex items-center gap-2">
            <Braces className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-semibold text-slate-100">
              Live TelemetryFrame Payload (Schema v1.0.0)
            </span>
          </div>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-medium text-slate-200 transition-all"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy JSON</span>
              </>
            )}
          </button>
        </div>

        <pre className="p-4 text-[11px] font-mono text-slate-300 overflow-auto max-h-[540px] leading-relaxed bg-[#070B12]">
          {jsonString}
        </pre>
      </div>
    </div>
  );
};
