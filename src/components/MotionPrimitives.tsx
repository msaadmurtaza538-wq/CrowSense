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
