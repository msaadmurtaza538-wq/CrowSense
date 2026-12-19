import React from 'react';
import {
  Activity,
  BarChart3,
  Braces,
  Pause,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  GraduationCap,
  TrendingUp,
  Wand2,
} from 'lucide-react';
import { NavTab, ProductContext } from '../types/crowdsense';
import { CONTEXT_CONFIGS } from '../utils/simulator';

interface TopBarProps {
  context: ProductContext;
  onContextChange: (ctx: ProductContext) => void;
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  isStreaming: boolean;
  onToggleStream: () => void;
  earlyWarningLevel: 'normal' | 'elevated' | 'alert';
  backendConnected: boolean;
}

const CONTEXT_ICONS: Record<ProductContext, React.ReactNode> = {
  s4: <ShieldAlert className="w-3.5 h-3.5" />,
  marketing: <TrendingUp className="w-3.5 h-3.5" />,
  edusphere: <GraduationCap className="w-3.5 h-3.5" />,
};

export const TopBar: React.FC<TopBarProps> = ({
  context,
  onContextChange,
  activeTab,
  onTabChange,
  isStreaming,
  onToggleStream,
  earlyWarningLevel,
  backendConnected,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070B12]/90 backdrop-blur-md">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand + CyMax Badge */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500/20 to-emerald-500/20 border border-cyan-500/40 flex items-center justify-center shadow-[0_0_20px_rgba(6,182,212,0.18)]">
            <Sparkles className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold tracking-tight text-slate-100 text-base">
                CrowdSense
              </span>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider bg-slate-800/90 text-cyan-300 border border-slate-700/80">
                CyMax Technologies
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden md:block">
              Real-Time Crowd Engagement &amp; Expression Analytics
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1 bg-[#0D131F] p-1 rounded-lg border border-slate-800/90">
          <button
            onClick={() => onTabChange('live')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'live'
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Live Monitor</span>
          </button>
          <button
            onClick={() => onTabChange('reports')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'reports'
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Session Reports</span>
          </button>
          <button
            onClick={() => onTabChange('api')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'api'
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Braces className="w-3.5 h-3.5" />
            <span>JSON Event API</span>
          </button>
          <button
            onClick={() => onTabChange('upscaler')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'upscaler'
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Upscaler Lab</span>
          </button>
        </nav>

        {/* Right Controls: Product Context + Privacy + Stream */}
        <div className="flex items-center gap-2.5">
          {/* Product Context Preset Switcher */}
          <div className="hidden xl:flex items-center gap-1 bg-[#0D131F] p-1 rounded-lg border border-slate-800/90">
            {(['s4', 'marketing', 'edusphere'] as ProductContext[]).map((ctx) => {
              const cfg = CONTEXT_CONFIGS[ctx];
              const active = context === ctx;
              return (
                <button
                  key={ctx}
                  onClick={() => onContextChange(ctx)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                    active
                      ? 'bg-slate-800 text-white border border-slate-700'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                  title={cfg.subtitle}
                >
                  {CONTEXT_ICONS[ctx]}
                  <span>{cfg.shortName}</span>
                </button>
              );
            })}
          </div>

          {/* Privacy-by-Design Pill */}
          <div
            className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[11px] font-medium"
            title="Privacy by design: No face images stored, no identity recognition, aggregate metrics only."
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Zero Face Storage</span>
          </div>

          {/* Stream Status / Toggle */}
          <button
            onClick={onToggleStream}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
              isStreaming
                ? earlyWarningLevel === 'alert' && context === 's4'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25'
                  : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/20'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isStreaming ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span className="font-mono text-[11px]">
              {!isStreaming
                ? 'PAUSED'
                : backendConnected
                ? 'BACKEND WS'
                : 'SIM WS'}
            </span>
            {isStreaming ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Mobile/Tablet Context Switcher Strip */}
      <div className="xl:hidden border-t border-slate-800/60 px-4 py-2 flex items-center justify-between gap-2 bg-[#090E17]">
        <span className="text-[11px] text-slate-400 font-medium">Deployment Mode:</span>
        <div className="flex items-center gap-1">
          {(['s4', 'marketing', 'edusphere'] as ProductContext[]).map((ctx) => {
            const cfg = CONTEXT_CONFIGS[ctx];
            const active = context === ctx;
            return (
              <button
                key={ctx}
                onClick={() => onContextChange(ctx)}
                className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium ${
                  active
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {CONTEXT_ICONS[ctx]}
                <span>{cfg.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
