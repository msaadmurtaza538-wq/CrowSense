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
import {
  AggregateMetrics,
  ExpressionClass,
  MoodTrendPoint,
  ProductContext,
  ZoneSummary,
} from '../types/crowdsense';
import { EXPRESSION_COLORS } from '../utils/simulator';
import { LivePulseDot, SurfaceCard } from './MotionPrimitives';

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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Mood & Attention Trend */}
      <SurfaceCard className="lg:col-span-7 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
            <LivePulseDot color="sky" />
            <span>Mood &amp; Attention Trend</span>
          </h3>
          <div className="flex items-center gap-3.5 text-[11px] font-medium">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              Engagement
            </span>
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />
              Attention
            </span>
            {context === 's4' && (
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Negative
              </span>
            )}
          </div>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
              <defs>
                <linearGradient id="engGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="attnGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="time"
                stroke="#CBD5E1"
                tick={{ fontSize: 10, fill: '#64748B' }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                domain={[0, 100]}
                stroke="#CBD5E1"
                tick={{ fontSize: 10, fill: '#64748B' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#0F172A',
                  boxShadow: '0 8px 20px -6px rgba(15, 23, 42, 0.12)',
                }}
              />
              <Area
                type="monotone"
                dataKey="engagement"
                name="Engagement %"
                stroke="#0284C7"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#engGrad)"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="attention"
                name="Attention %"
                stroke="#4F46E5"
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
                  stroke="#E11D48"
                  strokeWidth={1.75}
                  fillOpacity={0}
                  isAnimationActive={false}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </SurfaceCard>

      {/* Right: Expressions Breakdown */}
      <SurfaceCard className="lg:col-span-5 p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-semibold text-slate-900">Expressions</h3>
          <span className="text-[11px] font-mono text-slate-500">
            {metrics.expressionMix.Uncertain} gated
          </span>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={expressionData}
              layout="vertical"
              margin={{ top: 2, right: 16, left: 6, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
              <XAxis
                type="number"
                domain={[0, 100]}
                stroke="#CBD5E1"
                tick={{ fontSize: 10, fill: '#64748B' }}
                unit="%"
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={66}
                stroke="#CBD5E1"
                tick={{ fontSize: 11, fill: '#334155' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                formatter={(value: number) => [`${value}%`, 'Share']}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#0F172A',
                  boxShadow: '0 8px 20px -6px rgba(15, 23, 42, 0.12)',
                }}
              />
              <Bar dataKey="pct" radius={[0, 5, 5, 0]} barSize={13} isAnimationActive={false}>
                {expressionData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </SurfaceCard>
    </div>
  );
};
