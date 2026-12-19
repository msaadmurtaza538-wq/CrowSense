import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Calendar,
  Clock,
  Cpu,
  Download,
  FileText,
  PlusCircle,
  Users,
} from 'lucide-react';
import { SessionRecord } from '../types/crowdsense';
import { CONTEXT_CONFIGS } from '../utils/simulator';

interface SessionReportsViewProps {
  sessions: SessionRecord[];
  onSaveLiveSnapshot: () => void;
}

export const SessionReportsView: React.FC<SessionReportsViewProps> = ({
  sessions,
  onSaveLiveSnapshot,
}) => {
  const [selectedId, setSelectedId] = useState<string>(sessions[0]?.id ?? '');
  const selected =
    sessions.find((s) => s.id === selectedId) ?? sessions[0] ?? null;

  const handleExportJson = (session: SessionRecord) => {
    const blob = new Blob([JSON.stringify(session, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${session.id.toLowerCase()}-summary.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="rounded-xl bg-[#0D131F] border border-slate-800/90 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Session Storage &amp; Summary Reports
          </h2>
          <p className="text-xs text-slate-400">
            Aggregate session history (SQLite schema) with FPS, latency, and ID-switch benchmarks
          </p>
        </div>
        <button
          onClick={onSaveLiveSnapshot}
          className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-medium hover:bg-cyan-500/25 transition-all"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Save Current Live Session</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Session List (4 cols) */}
        <div className="lg:col-span-4 space-y-2.5">
          {sessions.map((s) => {
            const active = s.id === selected?.id;
            const cfg = CONTEXT_CONFIGS[s.context];
            return (
              <button
                key={s.id}
                onClick={() => setSelectedId(s.id)}
                className={`w-full text-left rounded-xl p-3.5 border transition-all ${
                  active
                    ? 'bg-[#121B2D] border-cyan-500/45 shadow-[0_0_20px_rgba(6,182,212,0.08)]'
                    : 'bg-[#0D131F] border-slate-800/90 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                    {cfg.shortName}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {s.id}
                  </span>
                </div>
                <h4 className="mt-2 text-sm font-semibold text-slate-100">
                  {s.title}
                </h4>
                <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {s.startedAt.slice(0, 16)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {s.durationMinutes}m
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Session Detail (8 cols) */}
        {selected && (
          <div className="lg:col-span-8 rounded-xl bg-[#0D131F] border border-slate-800/90 p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-base font-semibold text-slate-100">
                    {selected.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {selected.cameraLabel} • Started {selected.startedAt} •{' '}
                  {selected.durationMinutes} min
                </p>
              </div>
              <button
                onClick={() => handleExportJson(selected)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON Report</span>
              </button>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg bg-[#090E17] border border-slate-800/80 p-3">
                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Users className="w-3 h-3 text-cyan-400" /> Impressions
                </div>
                <div className="mt-1 text-xl font-bold tabular-nums text-white">
                  {selected.uniqueImpressions}
                </div>
              </div>
              <div className="rounded-lg bg-[#090E17] border border-slate-800/80 p-3">
                <div className="text-[11px] text-slate-400">Avg Engagement</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-cyan-300">
                  {selected.avgEngagement}%
                </div>
              </div>
              <div className="rounded-lg bg-[#090E17] border border-slate-800/80 p-3">
                <div className="text-[11px] text-slate-400">Avg Attention</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-indigo-300">
                  {selected.avgAttention}%
                </div>
              </div>
              <div className="rounded-lg bg-[#090E17] border border-slate-800/80 p-3">
                <div className="text-[11px] text-slate-400">Net Valence</div>
                <div
                  className={`mt-1 text-xl font-bold tabular-nums ${
                    selected.netValence >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {selected.netValence >= 0
                    ? `+${selected.netValence}`
                    : selected.netValence}
                </div>
              </div>
            </div>

            {/* Session Trend Chart */}
            <div>
              <h4 className="text-xs font-semibold text-slate-300 mb-2">
                Session Engagement &amp; Attention Timeline
              </h4>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={selected.trend}
                    margin={{ top: 6, right: 8, left: -22, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="time"
                      stroke="#64748B"
                      tick={{ fontSize: 10, fill: '#94A3B8' }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      stroke="#64748B"
                      tick={{ fontSize: 10, fill: '#94A3B8' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0A0F1A',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="engagement"
                      name="Engagement %"
                      stroke="#06B6D4"
                      fill="#06B6D422"
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="attention"
                      name="Attention %"
                      stroke="#818CF8"
                      fill="#818CF818"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Technical Benchmark & Limitations Note */}
            <div className="rounded-lg bg-[#090E17] border border-slate-800/80 p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                <span>Pipeline Benchmark &amp; Integrity Metrics</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono text-slate-300">
                <div>Avg FPS: {selected.avgFps}</div>
                <div>Latency: {selected.avgLatencyMs} ms</div>
                <div>ID Switches: {selected.idSwitches}</div>
                <div>Quality-Gated: {selected.qualityGatedPct}%</div>
              </div>
              <p className="text-xs text-slate-400 pt-1 leading-relaxed">
                {selected.notes}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
