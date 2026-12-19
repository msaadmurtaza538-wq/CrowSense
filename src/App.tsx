import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { KpiStrip } from './components/KpiStrip';
import { VideoCanvasOverlay } from './components/VideoCanvasOverlay';
import { AnalyticsPanel } from './components/AnalyticsPanel';
import { LiveEventFeed } from './components/LiveEventFeed';
import { SessionReportsView } from './components/SessionReportsView';
import { UpscalerView } from './components/UpscalerView';
import {
  AlertEvent,
  CameraSourceMode,
  ExpressionClass,
  MoodTrendPoint,
  NavTab,
  ProductContext,
  SessionRecord,
  TelemetryFrame,
  ZoneSummary,
} from './types/crowdsense';
import {
  CONTEXT_CONFIGS,
  CrowdSimulator,
} from './utils/simulator';

const API_BASE = 'http://localhost:8000';
const WS_BASE = 'ws://localhost:8000';

interface SessionBuffer {
  startedAt: string;
  samples: MoodTrendPoint[];
  expressionTotals: Record<ExpressionClass, number>;
  maxImpressions: number;
  dwellSum: number;
  fpsSum: number;
  latencySum: number;
}

function emptyExpressionTotals(): Record<ExpressionClass, number> {
  return {
    Happy: 0,
    Neutral: 0,
    Surprised: 0,
    Sad: 0,
    Angry: 0,
    Fear: 0,
    Disgust: 0,
    Uncertain: 0,
  };
}

export default function App() {
  const [context, setContext] = useState<ProductContext>('s4');
  const [activeTab, setActiveTab] = useState<NavTab>('live');
  const [sourceMode, setSourceMode] = useState<CameraSourceMode>('demo');
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [backendConnected, setBackendConnected] = useState<boolean>(false);

  const [privacyBlur, setPrivacyBlur] = useState<boolean>(false);
  const [showHeadPose, setShowHeadPose] = useState<boolean>(true);

  const [sessionActive, setSessionActive] = useState<boolean>(false);
  const [sessionSeconds, setSessionSeconds] = useState<number>(0);
  const sessionBufferRef = useRef<SessionBuffer | null>(null);

  const simulatorRef = useRef<CrowdSimulator>(new CrowdSimulator('s4'));
  const wsRef = useRef<WebSocket | null>(null);

  const initialTick = useMemo(() => {
    const sim = new CrowdSimulator('s4');
    const history: MoodTrendPoint[] = [];
    let latest = sim.step(0.5);
    for (let i = 0; i < 16; i++) {
      latest = sim.step(0.5);
      history.push(latest.trendPoint);
    }
    simulatorRef.current = sim;
    return { latest, history };
  }, []);

  const [frame, setFrame] = useState<TelemetryFrame>(initialTick.latest.frame);
  const [zones, setZones] = useState<ZoneSummary[]>(initialTick.latest.zones);
  const [trend, setTrend] = useState<MoodTrendPoint[]>(initialTick.history);
  const [alerts, setAlerts] = useState<AlertEvent[]>([
    {
      id: 'init-1',
      timestamp: new Date().toTimeString().slice(0, 8),
      severity: 'info',
      category: 'System',
      message: 'CrowdSense ready. Click "Start Session" to record a session report.',
    },
  ]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);

  const recordSessionTick = React.useCallback(
    (nextFrame: TelemetryFrame, point: MoodTrendPoint) => {
      const buf = sessionBufferRef.current;
      if (!buf) return;
      buf.samples.push(point);
      buf.maxImpressions = Math.max(
        buf.maxImpressions,
        nextFrame.metrics.uniqueImpressions
      );
      buf.dwellSum += nextFrame.metrics.avgDwellSeconds;
      buf.fpsSum += nextFrame.metrics.fps;
      buf.latencySum += nextFrame.metrics.latencyMs;
      (Object.keys(nextFrame.metrics.expressionMix) as ExpressionClass[]).forEach(
        (k) => {
          buf.expressionTotals[k] += nextFrame.metrics.expressionMix[k];
        }
      );
    },
    []
  );

  // Elapsed timer while a session is recording
  useEffect(() => {
    if (!sessionActive) return;
    const t = window.setInterval(() => {
      setSessionSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [sessionActive]);

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/sessions`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SessionRecord[] | null) => {
        if (Array.isArray(data) && data.length > 0) {
          setSessions((prev) => {
            const ids = new Set(data.map((d) => d.id));
            return [...data, ...prev.filter((p) => !ids.has(p.id))];
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isStreaming || sourceMode === 'video' || sourceMode === 'webcam') {
      wsRef.current?.close();
      wsRef.current = null;
      setBackendConnected(false);
      if (sourceMode === 'video' || sourceMode === 'webcam') {
        setFrame((prev) => ({ ...prev, tracks: [] }));
      }
      return;
    }

    let cancelled = false;
    const ws = new WebSocket(`${WS_BASE}/ws/stream?context=${context}`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (cancelled) return;
      setBackendConnected(true);
    };

    ws.onmessage = (event) => {
      if (cancelled) return;
      try {
        const msg = JSON.parse(event.data);
        if (msg?.type === 'telemetry' && msg.frame) {
          const nextFrame: TelemetryFrame = msg.frame;
          setFrame(nextFrame);
          if (Array.isArray(msg.zones)) {
            setZones(msg.zones);
          }
          const m = nextFrame.metrics;
          const negCount =
            m.expressionMix.Angry +
            m.expressionMix.Fear +
            m.expressionMix.Disgust +
            m.expressionMix.Sad * 0.8;
          const negShare = Math.round((negCount / Math.max(1, m.validTracks)) * 100);
          const point: MoodTrendPoint = {
            time: msg.serverTime || new Date().toTimeString().slice(0, 8),
            engagement: m.engagementScore,
            attention: m.attentionIndex,
            valence: m.netValence,
            negativeShare: negShare,
            activeFaces: m.activeTracks,
          };
          setTrend((prev) => [...prev.slice(-29), point]);
          recordSessionTick(nextFrame, point);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onerror = () => {
      if (!cancelled) setBackendConnected(false);
    };

    ws.onclose = () => {
      if (!cancelled) setBackendConnected(false);
    };

    return () => {
      cancelled = true;
      ws.close();
      wsRef.current = null;
    };
  }, [isStreaming, context, sourceMode, recordSessionTick]);

  useEffect(() => {
    if (
      !isStreaming ||
      backendConnected ||
      sourceMode === 'video' ||
      sourceMode === 'webcam'
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      const { frame: nextFrame, trendPoint, zones: nextZones, newAlert } =
        simulatorRef.current.step(0.5);
      setFrame(nextFrame);
      setZones(nextZones);
      setTrend((prev) => [...prev.slice(-29), trendPoint]);
      recordSessionTick(nextFrame, trendPoint);
      if (newAlert) {
        setAlerts((prev) => [newAlert, ...prev.slice(0, 14)]);
      }
    }, 650);

    return () => window.clearInterval(timer);
  }, [isStreaming, backendConnected, sourceMode, recordSessionTick]);

  const handleRealTelemetry = React.useCallback(
    (
      nextFrame: TelemetryFrame,
      nextZones: ZoneSummary[],
      trendPoint: MoodTrendPoint
    ) => {
      setFrame(nextFrame);
      setZones(nextZones);
      setTrend((prev) => [...prev.slice(-29), trendPoint]);
      recordSessionTick(nextFrame, trendPoint);
    },
    [recordSessionTick]
  );

  const handleContextChange = (nextCtx: ProductContext) => {
    setContext(nextCtx);
    simulatorRef.current.setContext(nextCtx);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ context: nextCtx }));
    }
    const step = simulatorRef.current.step(0.5);
    setFrame(step.frame);
    setZones(step.zones);
  };

  const handleStartSession = () => {
    sessionBufferRef.current = {
      startedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      samples: [],
      expressionTotals: emptyExpressionTotals(),
      maxImpressions: frame.metrics.uniqueImpressions,
      dwellSum: 0,
      fpsSum: 0,
      latencySum: 0,
    };
    setSessionSeconds(0);
    setSessionActive(true);
    setIsStreaming(true);
    setActiveTab('live');
    setAlerts((prev) => [
      {
        id: `ses-start-${Date.now()}`,
        timestamp: new Date().toTimeString().slice(0, 8),
        severity: 'info',
        category: 'System',
        message: 'Session recording started. Click "End Session" to generate a report.',
      },
      ...prev.slice(0, 14),
    ]);
  };

  const buildSessionReport = (
    samples: MoodTrendPoint[],
    startedAt: string,
    durationSec: number,
    expressionTotals: Record<ExpressionClass, number>,
    impressions: number,
    avgDwell: number,
    avgFps: number,
    avgLatency: number
  ): SessionRecord => {
    const cfg = CONTEXT_CONFIGS[context];
    const count = Math.max(1, samples.length);
    const avgEng = Math.round(
      samples.reduce((s, p) => s + p.engagement, 0) / count
    );
    const avgAttn = Math.round(
      samples.reduce((s, p) => s + p.attention, 0) / count
    );
    const avgValence = Math.round(
      samples.reduce((s, p) => s + p.valence, 0) / count
    );

    const moodClasses: ExpressionClass[] = [
      'Happy',
      'Neutral',
      'Sad',
      'Surprised',
      'Angry',
      'Fear',
      'Disgust',
    ];
    const totalMoods = Math.max(
      1,
      moodClasses.reduce((s, k) => s + expressionTotals[k], 0)
    );
    const expressionShare: Partial<Record<ExpressionClass, number>> = {};
    let dominant: ExpressionClass = 'Neutral';
    let bestCount = -1;

    moodClasses.forEach((k) => {
      const pct = Math.round((expressionTotals[k] / totalMoods) * 100);
      if (pct > 0) expressionShare[k] = pct;
      if (expressionTotals[k] > bestCount) {
        bestCount = expressionTotals[k];
        dominant = k;
      }
    });

    const attnLabel =
      avgAttn >= 70 ? 'high' : avgAttn >= 45 ? 'moderate' : 'low';

    return {
      id: `SES-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${
        sessions.length + 1
      }`,
      title: `${cfg.shortName} Session (${Math.max(1, Math.round(durationSec))}s)`,
      context,
      cameraLabel: cfg.cameraLabel,
      startedAt,
      durationMinutes: Math.max(1, Math.round(durationSec / 60)),
      uniqueImpressions: impressions,
      avgEngagement: avgEng,
      avgAttention: avgAttn,
      netValence: avgValence,
      avgDwellSec: Number(avgDwell.toFixed(1)),
      avgFps: Math.round(avgFps),
      avgLatencyMs: Math.round(avgLatency),
      idSwitches: 0,
      qualityGatedPct: Math.round(
        (frame.metrics.qualityGatedCount / Math.max(1, frame.metrics.activeTracks)) *
          100
      ),
      dominantExpression: dominant,
      expressionShare,
      notes: `Audience showed ${attnLabel} attention (${avgAttn}%) and ${avgEng}% engagement. Most common mood was ${dominant}.`,
      trend: samples.slice(-15),
    };
  };

  const handleEndSession = () => {
    const buf = sessionBufferRef.current;
    const samples =
      buf && buf.samples.length > 0 ? buf.samples : trend.slice(-10);
    const count = Math.max(1, buf?.samples.length ?? 0);
    const totals = buf?.expressionTotals ?? frame.metrics.expressionMix;

    const newSession = buildSessionReport(
      samples,
      buf?.startedAt ?? new Date().toISOString().replace('T', ' ').slice(0, 19),
      Math.max(1, sessionSeconds),
      totals,
      buf?.maxImpressions ?? frame.metrics.uniqueImpressions,
      buf && buf.samples.length > 0
        ? buf.dwellSum / count
        : frame.metrics.avgDwellSeconds,
      buf && buf.samples.length > 0 ? buf.fpsSum / count : frame.metrics.fps,
      buf && buf.samples.length > 0
        ? buf.latencySum / count
        : frame.metrics.latencyMs
    );

    sessionBufferRef.current = null;
    setSessionActive(false);
    setSessionSeconds(0);
    setSessions((prev) => [newSession, ...prev]);
    setActiveTab('reports');

    fetch(`${API_BASE}/api/v1/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSession),
    }).catch(() => {});
  };

  const handleSaveLiveSnapshot = () => {
    const newSession = buildSessionReport(
      trend.slice(-12),
      new Date().toISOString().replace('T', ' ').slice(0, 19),
      Math.round(trend.length * 0.65),
      frame.metrics.expressionMix,
      frame.metrics.uniqueImpressions,
      frame.metrics.avgDwellSeconds,
      frame.metrics.fps,
      frame.metrics.latencyMs
    );
    setSessions((prev) => [newSession, ...prev]);
    fetch(`${API_BASE}/api/v1/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSession),
    }).catch(() => {});
  };

  return (
    <div className="relative min-h-screen bg-[#F6F8FC] text-slate-900 flex flex-col overflow-x-hidden">
      {/* Vibrant Floating Pastel Orbs */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -top-32 -left-24 w-[480px] h-[480px] rounded-full bg-gradient-to-br from-indigo-300/35 via-sky-200/30 to-transparent blur-[90px] animate-orb-float" />
        <div className="absolute top-1/3 -right-32 w-[440px] h-[440px] rounded-full bg-gradient-to-tl from-violet-300/30 via-fuchsia-200/25 to-transparent blur-[100px] animate-orb-float-reverse" />
        <div className="absolute -bottom-32 left-1/3 w-[420px] h-[420px] rounded-full bg-gradient-to-tr from-emerald-200/30 via-cyan-200/25 to-transparent blur-[95px] animate-orb-float" />
      </div>

      <TopBar
        context={context}
        onContextChange={handleContextChange}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        isStreaming={isStreaming}
        onToggleStream={() => setIsStreaming((s) => !s)}
        sessionActive={sessionActive}
        sessionSeconds={sessionSeconds}
        onStartSession={handleStartSession}
        onEndSession={handleEndSession}
      />

      <main className="relative z-10 flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div key={activeTab} className="animate-pop-in space-y-6">
        {activeTab === 'live' && (
          <>
            <KpiStrip metrics={frame.metrics} context={context} />
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
              <div className="xl:col-span-8">
                <VideoCanvasOverlay
                  frame={frame}
                  zones={zones}
                  context={context}
                  sourceMode={sourceMode}
                  onSourceModeChange={setSourceMode}
                  onRealTelemetry={handleRealTelemetry}
                  privacyBlur={privacyBlur}
                  onTogglePrivacyBlur={() => setPrivacyBlur((v) => !v)}
                  showHeadPose={showHeadPose}
                  onToggleHeadPose={() => setShowHeadPose((v) => !v)}
                />
              </div>
              <div className="xl:col-span-4">
                <LiveEventFeed alerts={alerts} tracks={frame.tracks} />
              </div>
            </div>
            <AnalyticsPanel
              trend={trend}
              metrics={frame.metrics}
              zones={zones}
              context={context}
            />
          </>
        )}

        {activeTab === 'reports' && (
          <SessionReportsView
            sessions={sessions}
            onSaveLiveSnapshot={handleSaveLiveSnapshot}
            onDeleteSession={(id) =>
              setSessions((prev) => prev.filter((s) => s.id !== id))
            }
          />
        )}

        {activeTab === 'upscaler' && <UpscalerView />}
        </div>
      </main>
    </div>
  );
}
