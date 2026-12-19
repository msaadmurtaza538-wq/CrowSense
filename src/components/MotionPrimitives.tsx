import React, { useEffect, useRef, useState } from 'react';

interface SurfaceCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  tilt?: boolean;
}

/**
 * Interactive light surface card with optional 3D cursor tilt,
 * vibrant spotlight glow, and iridescent shimmer border.
 */
export const SurfaceCard: React.FC<SurfaceCardProps> = ({
  children,
  className = '',
  tilt = false,
  ...rest
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [spot, setSpot] = useState<{
    x: number;
    y: number;
    rx: number;
    ry: number;
    active: boolean;
  }>({ x: 0, y: 0, rx: 0, ry: 0, active: false });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rx = tilt ? ((y / rect.height) - 0.5) * -5 : 0;
    const ry = tilt ? ((x / rect.width) - 0.5) * 5 : 0;
    setSpot({ x, y, rx, ry, active: true });
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setSpot((s) => ({ ...s, rx: 0, ry: 0, active: false }))}
      style={{
        transform: spot.active
          ? `perspective(900px) rotateX(${spot.rx}deg) rotateY(${spot.ry}deg) translateY(-2px)`
          : 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px)',
      }}
      className={`relative overflow-hidden rounded-xl panel shimmer-border transition-all duration-300 ease-out ${className}`}
      {...rest}
    >
      <div
        className="pointer-events-none absolute -inset-px rounded-xl transition-opacity duration-300"
        style={{
          opacity: spot.active ? 1 : 0,
          background: `radial-gradient(280px circle at ${spot.x}px ${spot.y}px, rgba(99, 102, 241, 0.11), rgba(14, 165, 233, 0.06) 45%, transparent 75%)`,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};

interface AnimatedNumberProps {
  value: number;
  suffix?: string;
  prefix?: string;
  showSign?: boolean;
  decimals?: number;
  className?: string;
}

/**
 * Smoothly interpolates numeric KPI values using requestAnimationFrame.
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  suffix = '',
  prefix = '',
  showSign = false,
  decimals = 0,
  className = '',
}) => {
  const [display, setDisplay] = useState<number>(value);
  const currentRef = useRef<number>(value);

  useEffect(() => {
    const start = currentRef.current;
    const end = value;
    if (start === end) return;

    const duration = 360;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = start + (end - start) * eased;
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = end;
        setDisplay(end);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  const rounded =
    decimals > 0 ? display.toFixed(decimals) : Math.round(display).toString();
  const sign = showSign && Number(rounded) > 0 ? '+' : '';

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {sign}
      {rounded}
      {suffix}
    </span>
  );
};

interface LivePulseDotProps {
  color?: 'indigo' | 'emerald' | 'rose' | 'sky';
  active?: boolean;
  className?: string;
}

const DOT_COLOR_MAP: Record<NonNullable<LivePulseDotProps['color']>, { ring: string; core: string }> = {
  indigo: { ring: 'bg-indigo-400', core: 'bg-indigo-600' },
  emerald: { ring: 'bg-emerald-400', core: 'bg-emerald-500' },
  rose: { ring: 'bg-rose-500', core: 'bg-rose-600' },
  sky: { ring: 'bg-sky-400', core: 'bg-sky-500' },
};

/**
 * Live radar-ping indicator dot for streaming & telemetry status.
 */
export const LivePulseDot: React.FC<LivePulseDotProps> = ({
  color = 'emerald',
  active = true,
  className = '',
}) => {
  const palette = DOT_COLOR_MAP[color];
  return (
    <span className={`relative inline-flex h-2 w-2 ${className}`}>
      {active && (
        <span
          className={`animate-radar-ping absolute inline-flex h-full w-full rounded-full ${palette.ring}`}
        />
      )}
      <span className={`relative inline-flex rounded-full h-2 w-2 ${palette.core}`} />
    </span>
  );
};

interface LiveTelemetryWaveProps {
  active?: boolean;
  className?: string;
}

/**
 * Compact 4-bar equalizer wave that pulses while live telemetry is streaming.
 */
export const LiveTelemetryWave: React.FC<LiveTelemetryWaveProps> = ({
  active = true,
  className = '',
}) => {
  const barAnims = ['animate-eq-1', 'animate-eq-2', 'animate-eq-3', 'animate-eq-4'];
  return (
    <span className={`inline-flex items-end gap-[2px] h-3 ${className}`} aria-hidden="true">
      {barAnims.map((anim, idx) => (
        <span
          key={idx}
          className={`w-[2px] h-full rounded-full bg-gradient-to-t from-indigo-600 to-sky-400 origin-bottom transition-transform duration-300 ${
            active ? anim : 'scale-y-[0.3] opacity-50'
          }`}
        />
      ))}
    </span>
  );
};

interface AnimatedProgressBarProps {
  percent: number;
  gradientClass?: string;
  className?: string;
}

/**
 * Smoothly animated metric bar with a subtle moving light sheen.
 */
export const AnimatedProgressBar: React.FC<AnimatedProgressBarProps> = ({
  percent,
  gradientClass = 'from-indigo-500 via-sky-500 to-violet-500',
  className = '',
}) => {
  const clamped = Math.max(4, Math.min(100, Math.round(percent)));
  return (
    <div className={`relative h-1.5 w-full rounded-full bg-slate-100 overflow-hidden ${className}`}>
      <div
        style={{ width: `${clamped}%` }}
        className={`relative h-full rounded-full bg-gradient-to-r ${gradientClass} transition-all duration-500 ease-out overflow-hidden`}
      >
        <span className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent animate-sheen" />
      </div>
    </div>
  );
};
