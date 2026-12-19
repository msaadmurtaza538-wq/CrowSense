import React from 'react';
import { CircleDot, Pause, Play, ScanFace, Square } from 'lucide-react';
import { NavTab, ProductContext } from '../types/crowdsense';
import { CONTEXT_CONFIGS } from '../utils/simulator';

interface TopBarProps {
  context: ProductContext;
  onContextChange: (ctx: ProductContext) => void;
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  isStreaming: boolean;
  onToggleStream: () => void;
  sessionActive: boolean;
  sessionSeconds: number;
  onStartSession: () => void;
  onEndSession: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: 'reports', label: 'Reports' },
  { id: 'upscaler', label: 'Upscaler' },
];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const TopBar: React.FC<TopBarProps> = ({
  context,
  onContextChange,
  activeTab,
  onTabChange,
  isStreaming,
  onToggleStream,
  sessionActive,
  sessionSeconds,
  onStartSession,
  onEndSession,
}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        {/* Brand + Tabs */}
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-2.5 group">
            <div className="relative w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 via-sky-500 to-violet-500 bg-[length:200%_200%] animate-gradient-x flex items-center justify-center text-white shadow-sm group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300">
              <ScanFace className="w-4 h-4" />
            </div>
            <span className="font-semibold text-slate-900 text-sm tracking-tight">
              CrowdSense
            </span>
          </div>

          <nav className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 active:scale-95 ${
                    active
                      ? 'bg-indigo-50 text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right: Preset + Session Control + Stream Pause */}
        <div className="flex items-center gap-2.5">
          <select
            value={context}
            onChange={(e) => onContextChange(e.target.value as ProductContext)}
            className="hidden sm:block bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:border-indigo-400"
          >
            {(['s4', 'marketing', 'edusphere'] as ProductContext[]).map((ctx) => (
              <option key={ctx} value={ctx}>
                {CONTEXT_CONFIGS[ctx].shortName}
              </option>
            ))}
          </select>

          {sessionActive ? (
            <button
              onClick={onEndSession}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 active:scale-95 transition-all"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-radar-ping absolute inline-flex h-full w-full rounded-full bg-rose-500" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600" />
              </span>
              <span>End Session</span>
              <span className="font-mono text-[11px] opacity-85">
                {formatDuration(sessionSeconds)}
              </span>
            </button>
          ) : (
            <button
              onClick={onStartSession}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-gradient-to-r from-indigo-600 via-sky-500 to-indigo-600 bg-[length:200%_200%] animate-gradient-x hover:shadow-md hover:-translate-y-0.5 active:scale-95 text-white shadow-sm transition-all"
            >
              <CircleDot className="w-3.5 h-3.5" />
              <span>Start Session</span>
            </button>
          )}

          <button
            onClick={onToggleStream}
            title={isStreaming ? 'Pause feed' : 'Resume feed'}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {isStreaming ? (
              <>
                <Pause className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden md:inline">Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-amber-600" />
                <span className="hidden md:inline">Resume</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
