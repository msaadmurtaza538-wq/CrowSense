import React from 'react';
import { AlertTriangle, Bell, Info, ShieldCheck } from 'lucide-react';
import { AlertEvent, FaceTrack } from '../types/crowdsense';
import { EXPRESSION_COLORS } from '../utils/simulator';

interface LiveEventFeedProps {
  alerts: AlertEvent[];
  tracks: FaceTrack[];
}

export const LiveEventFeed: React.FC<LiveEventFeedProps> = ({ alerts, tracks }) => {
  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Event Alerts & Signals */}
      <div className="rounded-xl bg-[#0D131F] border border-slate-800/90 p-4 flex-1 flex flex-col min-h-[260px]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              Live Pipeline Signals
            </h3>
          </div>
          <span className="text-[10px] font-mono text-slate-400">
            AGGREGATE EVENTS
          </span>
        </div>

        <div className="space-y-2 overflow-y-auto pr-1 max-h-[250px]">
          {alerts.length === 0 ? (
            <div className="text-xs text-slate-500 py-8 text-center">
              Monitoring crowd baseline… No anomalies detected.
            </div>
          ) : (
            alerts.map((evt) => {
              const style =
                evt.severity === 'critical'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                  : evt.severity === 'warning'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  : 'bg-cyan-500/10 border-cyan-500/25 text-cyan-100';
              return (
                <div
                  key={evt.id}
                  className={`rounded-lg border p-2.5 text-xs ${style}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-semibold flex items-center gap-1.5">
                      {evt.severity === 'critical' || evt.severity === 'warning' ? (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Info className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {evt.category}
                    </span>
                    <span className="font-mono text-[10px] opacity-80">
                      {evt.timestamp}
                    </span>
                  </div>
                  <p className="text-[11px] opacity-90 leading-relaxed">
                    {evt.message}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Ephemeral Track Table */}
      <div className="rounded-xl bg-[#0D131F] border border-slate-800/90 p-4 flex flex-col">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-sm font-semibold text-slate-100">
            Ephemeral Face Tracks
          </h3>
          <span className="text-[10px] font-mono text-slate-400">
            {tracks.length} ACTIVE
          </span>
        </div>

        <div className="overflow-x-auto max-h-[230px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono">
                <th className="py-1.5 pr-2">ID</th>
                <th className="py-1.5 px-2">Expression</th>
                <th className="py-1.5 px-2">Pose</th>
                <th className="py-1.5 pl-2 text-right">Dwell</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {tracks.slice(0, 10).map((t) => (
                <tr key={t.trackId} className="hover:bg-slate-800/30">
                  <td className="py-1.5 pr-2 font-mono text-slate-300">
                    {t.trackId}
                  </td>
                  <td className="py-1.5 px-2">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: EXPRESSION_COLORS[t.expression] }}
                      />
                      <span
                        className={
                          t.qualityGated ? 'text-slate-500 italic' : 'text-slate-200'
                        }
                      >
                        {t.expression}
                      </span>
                    </span>
                  </td>
                  <td className="py-1.5 px-2 font-mono text-slate-400">
                    {t.qualityGated
                      ? '<20px'
                      : t.headPose.facingScreen
                      ? 'Facing'
                      : `${t.headPose.yaw}°`}
                  </td>
                  <td className="py-1.5 pl-2 text-right font-mono text-slate-300 tabular-nums">
                    {t.dwellSeconds}s
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Responsible Use Footer Note */}
        <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-start gap-2 text-[10px] text-slate-400 leading-relaxed">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            <strong>Responsible use:</strong> Facial expression is a noisy proxy.
            CrowdSense reports aggregate trends with confidence indicators—never
            identity verdicts.
          </span>
        </div>
      </div>
    </div>
  );
};
