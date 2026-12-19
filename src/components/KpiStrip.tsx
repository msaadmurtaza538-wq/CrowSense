import React from 'react';
import { Eye, Gauge, Smile, Users, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { AggregateMetrics, ProductContext } from '../types/crowdsense';

interface KpiStripProps {
  metrics: AggregateMetrics;
  context: ProductContext;
}

export const KpiStrip: React.FC<KpiStripProps> = ({ metrics, context }) => {
  const valencePositive = metrics.netValence >= 0;

  const warningBadge =
    context === 's4'
      ? metrics.earlyWarningLevel === 'alert'
        ? {
            label: 'AGITATION ELEVATED',
            cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
            icon: <AlertTriangle className="w-3 h-3" />,
          }
        : metrics.earlyWarningLevel === 'elevated'
        ? {
            label: 'WATCH',
            cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
            icon: <AlertTriangle className="w-3 h-3" />,
          }
        : {
            label: 'NOMINAL',
            cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
            icon: <CheckCircle2 className="w-3 h-3" />,
          }
      : null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* KPI 1: Tracked Faces & Quality Gate */}
      <div className="rounded-xl bg-[#0D131F] border border-slate-800/90 p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">
            Active Crowd Tracks (ByteTrack)
          </span>
          <div className="w-7 h-7 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
            <Users className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline justify-between">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-white">
              {metrics.activeTracks}
            </span>
            <span className="text-xs text-slate-400 tabular-nums">
              ({metrics.validTracks} valid)
            </span>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800/90 text-slate-300 border border-slate-700/70">
            {metrics.uniqueImpressions} unique
          </span>
        </div>
        <div className="mt-2.5 pt-2.5 border-t border-slate-800/70 flex items-center justify-between text-[11px] text-slate-400">
          <span>Quality-gated (&lt;20px):</span>
          <span className="font-mono text-slate-300 tabular-nums">
            {metrics.qualityGatedCount} Uncertain
          </span>
        </div>
      </div>

      {/* KPI 2: Attention Index (Head Pose) */}
      <div className="rounded-xl bg-[#0D131F] border border-slate-800/90 p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">
            Attention Index (Head Pose)
          </span>
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
            <Eye className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline justify-between">
          <span className="text-2xl font-bold tracking-tight tabular-nums text-white">
            {metrics.attentionIndex}%
          </span>
          <span className="text-[11px] text-indigo-300 font-medium">
            Facing Screen / ROI
          </span>
        </div>
        <div className="mt-2.5 pt-2.5 border-t border-slate-800/70">
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-300"
              style={{ width: `${metrics.attentionIndex}%` }}
            />
          </div>
        </div>
      </div>

      {/* KPI 3: Engagement Score / Early Warning */}
      <div className="rounded-xl bg-[#0D131F] border border-slate-800/90 p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">
            {context === 's4' ? 'S4 Engagement & Status' : 'Composite Engagement'}
          </span>
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Gauge className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-2">
          <span className="text-2xl font-bold tracking-tight tabular-nums text-white">
            {metrics.engagementScore}%
          </span>
          {warningBadge ? (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${warningBadge.cls}`}
            >
              {warningBadge.icon}
              {warningBadge.label}
            </span>
          ) : (
            <span className="text-[11px] font-mono text-emerald-300">
              Avg Dwell: {metrics.avgDwellSeconds}s
            </span>
          )}
        </div>
        <div className="mt-2.5 pt-2.5 border-t border-slate-800/70 flex items-center justify-between text-[11px] text-slate-400">
          <span>Model Confidence:</span>
          <span className="font-mono text-slate-200 tabular-nums">
            {metrics.confidenceScore}%
          </span>
        </div>
      </div>

      {/* KPI 4: Net Expression Valence */}
      <div className="rounded-xl bg-[#0D131F] border border-slate-800/90 p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">
            Net Expression Valence
          </span>
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
              valencePositive
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                : 'bg-rose-500/10 border-rose-500/20 text-rose-400'
            }`}
          >
            <Smile className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline justify-between">
          <span
            className={`text-2xl font-bold tracking-tight tabular-nums ${
              valencePositive ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {valencePositive ? `+${metrics.netValence}` : metrics.netValence}
          </span>
          <span className="text-[11px] text-slate-400">
            Positive vs Negative
          </span>
        </div>
        <div className="mt-2.5 pt-2.5 border-t border-slate-800/70 flex items-center justify-between text-[11px] text-slate-400">
          <span>Pipeline Latency:</span>
          <span
            className={`font-mono tabular-nums ${
              metrics.latencyMs < 500 ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {metrics.fps} FPS • {metrics.latencyMs}ms
          </span>
        </div>
      </div>
    </div>
  );
};
