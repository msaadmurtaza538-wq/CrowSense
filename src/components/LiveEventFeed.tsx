import React, { useState } from 'react';
import { AlertEvent, FaceTrack } from '../types/crowdsense';
import { EXPRESSION_COLORS } from '../utils/simulator';
import { LivePulseDot, SurfaceCard } from './MotionPrimitives';

interface LiveEventFeedProps {
  alerts: AlertEvent[];
  tracks: FaceTrack[];
}

export const LiveEventFeed: React.FC<LiveEventFeedProps> = ({ alerts, tracks }) => {
  const [tab, setTab] = useState<'signals' | 'tracks'>('signals');

  return (
    <SurfaceCard className="p-4 flex flex-col h-full min-h-[400px]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <div className="flex items-center gap-1 bg-slate-100/80 p-0.5 rounded-lg">
          <button
            onClick={() => setTab('signals')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === 'signals'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Events ({alerts.length})
          </button>
          <button
            onClick={() => setTab('tracks')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === 'tracks'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tracks ({tracks.length})
          </button>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
          <LivePulseDot color="indigo" />
          <span>Stream</span>
        </span>
      </div>

      {/* Tab Content */}
      {tab === 'signals' ? (
        <div className="flex-1 space-y-2.5 overflow-y-auto pr-1 max-h-[430px]">
          {alerts.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400 py-14">
              No events yet.
            </div>
          ) : (
            alerts.map((evt, idx) => {
              const cardStyle =
                evt.severity === 'critical'
                  ? 'border-l-rose-500 bg-rose-50/60 border-rose-100'
                  : evt.severity === 'warning'
                  ? 'border-l-amber-500 bg-amber-50/60 border-amber-100'
                  : 'border-l-indigo-500 bg-slate-50 border-slate-200/70';
              return (
                <div
                  key={evt.id}
                  className={`rounded-lg border border-l-[3px] p-3 text-xs transition-all duration-200 hover:translate-x-0.5 ${cardStyle} ${
                    idx === 0 ? 'animate-slide-pop' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-semibold text-slate-800">{evt.category}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {evt.timestamp}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {evt.message}
                  </p>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-x-auto overflow-y-auto max-h-[430px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2 pr-2">ID</th>
                <th className="py-2 px-2">Mood</th>
                <th className="py-2 px-2">Gaze</th>
                <th className="py-2 pl-2 text-right">Dwell</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tracks.slice(0, 12).map((t) => (
                <tr key={t.trackId} className="hover:bg-slate-50">
                  <td className="py-2 pr-2 font-mono text-slate-700">{t.trackId}</td>
                  <td className="py-2 px-2">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: EXPRESSION_COLORS[t.expression] }}
                      />
                      {t.expression}
                    </span>
                  </td>
                  <td className="py-2 px-2 text-slate-600">
                    {t.headPose.facingScreen ? 'Facing' : 'Away'}
                  </td>
                  <td className="py-2 pl-2 text-right font-mono text-slate-500 tabular-nums">
                    {t.dwellSeconds.toFixed(1)}s
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SurfaceCard>
  );
};
