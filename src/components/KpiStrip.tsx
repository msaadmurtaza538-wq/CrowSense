import React from 'react';
import { Eye, Gauge, Smile, Users } from 'lucide-react';
import { AggregateMetrics, ProductContext } from '../types/crowdsense';
import { AnimatedNumber, AnimatedProgressBar, SurfaceCard } from './MotionPrimitives';

interface KpiStripProps {
  metrics: AggregateMetrics;
  context: ProductContext;
}

export const KpiStrip: React.FC<KpiStripProps> = ({ metrics, context }) => {
  const valencePositive = metrics.netValence >= 0;

  const statusBadge =
    context === 's4'
      ? metrics.earlyWarningLevel === 'alert'
        ? { label: 'Alert', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
        : metrics.earlyWarningLevel === 'elevated'
        ? { label: 'Watch', cls: 'bg-amber-50 text-amber-700 border-amber-200' }
        : { label: 'Normal', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
      : {
          label: `${metrics.avgDwellSeconds}s dwell`,
          cls: 'bg-slate-100 text-slate-600 border-slate-200',
        };

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <SurfaceCard tilt className="p-4 animate-pop-in stagger-1 group">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Active Faces</span>
          <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300">
            <Users className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <AnimatedNumber
            value={metrics.activeTracks}
            className="text-2xl font-semibold text-slate-900"
          />
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {metrics.uniqueImpressions} total
          </span>
        </div>
        <AnimatedProgressBar
          percent={Math.min(100, (metrics.activeTracks / Math.max(1, metrics.uniqueImpressions, 12)) * 100)}
          gradientClass="from-sky-500 to-cyan-400"
          className="mt-3"
        />
      </SurfaceCard>

      <SurfaceCard tilt className="p-4 animate-pop-in stagger-2 group">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Attention</span>
          <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-110 group-hover:-rotate-6 transition-transform duration-300">
            <Eye className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <AnimatedNumber
            value={metrics.attentionIndex}
            suffix="%"
            className="text-2xl font-semibold text-slate-900"
          />
          <span className="text-xs text-slate-500">Facing screen</span>
        </div>
        <AnimatedProgressBar
          percent={metrics.attentionIndex}
          gradientClass="from-indigo-600 to-sky-500"
          className="mt-3"
        />
      </SurfaceCard>

      <SurfaceCard tilt className="p-4 animate-pop-in stagger-3 group">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Engagement</span>
          <div className="w-7 h-7 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300">
            <Gauge className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <AnimatedNumber
            value={metrics.engagementScore}
            suffix="%"
            className="text-2xl font-semibold text-slate-900"
          />
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${statusBadge.cls}`}
          >
            {statusBadge.label}
          </span>
        </div>
        <AnimatedProgressBar
          percent={metrics.engagementScore}
          gradientClass="from-violet-600 via-indigo-500 to-sky-400"
          className="mt-3"
        />
      </SurfaceCard>

      <SurfaceCard tilt className="p-4 animate-pop-in stagger-4 group">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Mood Valence</span>
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center group-hover:scale-110 group-hover:-rotate-6 transition-transform duration-300 ${
              valencePositive
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-rose-50 text-rose-600'
            }`}
          >
            <Smile className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <AnimatedNumber
            value={metrics.netValence}
            showSign
            className={`text-2xl font-semibold ${
              valencePositive ? 'text-emerald-600' : 'text-rose-600'
            }`}
          />
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {metrics.fps} FPS
          </span>
        </div>
        <AnimatedProgressBar
          percent={Math.max(5, Math.min(100, (metrics.netValence + 100) / 2))}
          gradientClass={valencePositive ? 'from-emerald-500 to-teal-400' : 'from-rose-500 to-amber-400'}
          className="mt-3"
        />
      </SurfaceCard>
    </div>
  );
};
