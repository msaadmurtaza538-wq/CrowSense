import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Clock, MapPin, ShieldAlert } from 'lucide-react';
import {
  AggregateMetrics,
  ExpressionClass,
  MoodTrendPoint,
  ProductContext,
  ZoneSummary,
} from '../types/crowdsense';
import { EXPRESSION_COLORS } from '../utils/simulator';

interface AnalyticsPanelProps {
  trend: MoodTrendPoint[];
  metrics: AggregateMetrics;
  zones: ZoneSummary[];
  context: ProductContext;
}

const ORDERED_CLASSES: ExpressionClass[] = [
  'Happy',
  'Neutral',
  'Surprised',
  'Sad',
  'Angry',
  'Fear',
  'Disgust',
];

export const AnalyticsPanel: React.FC<AnalyticsPanelProps> = ({
  trend,
  metrics,
  zones,
  context,
}) => {
  const totalValid = Math.max(1, metrics.validTracks);
  const expressionData = ORDERED_CLASSES.map((cls) => ({
    name: cls,
    count: metrics.expressionMix[cls],
    pct: Math.round((metrics.expressionMix[cls] / totalValid) * 100),
    color: EXPRESSION_COLORS[cls],
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Mood & Attention Trend Line (7 cols) */}
      <div className="lg:col-span-7 rounded-xl bg-[#0D131F] border border-slate-800/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Live Mood &amp; Attention Trend
            </h3>
            <p className="text-[11px] text-slate-400">
              Rolling aggregate window • Engagement %, Attention Index &amp; Negative Share
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1.5 text-cyan-300">
              <span className="w-2 h-2 rounded-full bg-cyan-400" />
              Engagement
            </span>
            <span className="flex items-center gap-1.5 text-indigo-300">
              <span className="w-2 h-2 rounded-full bg-indigo-400" />
              Attention
            </span>
            {context === 's4' && (
              <span className="flex items-center gap-1.5 text-rose-300">
                <span className="w-2 h-2 rounded-full bg-rose-400" />
                Negative %
              </span>
            )}
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
              <defs>
                <linearGradient id="engGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="attnGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
              <XAxis
                dataKey="time"
                stroke="#64748B"
                tick={{ fontSize: 10, fill: '#94A3B8' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                stroke="#64748B"
                tick={{ fontSize: 10, fill: '#94A3B8' }}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0A0F1A',
                  borderColor: '#1E293B',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#F8FAFC',
                }}
              />
              <Area
                type="monotone"
                dataKey="engagement"
                name="Engagement %"
                stroke="#06B6D4"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#engGrad)"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="attention"
                name="Attention %"
                stroke="#818CF8"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#attnGrad)"
                isAnimationActive={false}
              />
              {context === 's4' && (
                <Area
                  type="monotone"
                  dataKey="negativeShare"
                  name="Negative %"
                  stroke="#F43F5E"
                  strokeWidth={1.75}
                  fillOpacity={0}
                  isAnimationActive={false}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Expression Mix (7 classes) (5 cols) */}
      <div className="lg:col-span-5 rounded-xl bg-[#0D131F] border border-slate-800/90 p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Expression Mix (7-Class FER)
            </h3>
            <p className="text-[11px] text-slate-400">
              MobileNetV3 ONNX • Quality-gated faces excluded
            </p>
          </div>
          <span className="px-2 py-0.5 rounded bg-slate-800/90 border border-slate-700 text-[10px] font-mono text-slate-300">
            Uncertain: {metrics.expressionMix.Uncertain}
          </span>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={expressionData}
              layout="vertical"
              margin={{ top: 2, right: 16, left: 6, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
              <XAxis
                type="number"
                domain={[0, 100]}
                stroke="#64748B"
                tick={{ fontSize: 10, fill: '#94A3B8' }}
                unit="%"
              />
              <YAxis
                type="category"
                dataKey="name"
                width={66}
                stroke="#64748B"
                tick={{ fontSize: 11, fill: '#CBD5E1' }}
                tickLine={false}
              />
              <Tooltip
                formatter={(value: number) => [`${value}%`, 'Share']}
                contentStyle={{
                  backgroundColor: '#0A0F1A',
                  borderColor: '#1E293B',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#F8FAFC',
                }}
              />
              <Bar dataKey="pct" radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}>
                {expressionData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Zone Dwell Time & Spatial Attention Strip (12 cols) */}
      <div className="lg:col-span-12 rounded-xl bg-[#0D131F] border border-slate-800/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              Region of Interest (ROI) &amp; Dwell Time Breakdown
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-slate-500" />
            Aggregate spatial telemetry only — no individual tracking across cameras
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {zones.map((z) => (
            <div
              key={z.id}
              className="rounded-lg bg-[#090E17] border border-slate-800/90 p-3.5 flex items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-semibold text-cyan-300">
                    {z.id}
                  </span>
                  <span className="text-xs font-medium text-slate-200">{z.label}</span>
                </div>
                <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-400">
                  <span className="tabular-nums">
                    <strong className="text-slate-200">{z.occupancy}</strong> active
                  </span>
                  <span className="flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3 text-slate-500" />
                    <strong className="text-slate-200">{z.avgDwellSec}s</strong> avg dwell
                  </span>
                </div>
              </div>

              <div className="text-right">
                <div className="text-lg font-bold tabular-nums text-slate-100">
                  {z.attentionRate}%
                </div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Attn • {z.dominantMood}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
