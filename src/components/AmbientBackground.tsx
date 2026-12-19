import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hue: 'indigo' | 'sky' | 'violet';
  phase: number;
}

const NODE_COLORS = {
  indigo: 'rgba(79, 70, 229, 0.52)',
  sky: 'rgba(14, 165, 233, 0.50)',
  violet: 'rgba(124, 58, 237, 0.45)',
};

const HALO_COLORS = {
  indigo: 'rgba(99, 102, 241, 0.16)',
  sky: 'rgba(56, 189, 248, 0.16)',
  violet: 'rgba(139, 92, 246, 0.14)',
};

/**
 * High-FPS live ambient background for CrowdSense:
 * - Zero-blur radial-gradient aurora orbs (GPU-composited)
 * - Drifting architectural telemetry dot-grid
 * - Smooth 60fps neural constellation mesh with pulsing nodes & traveling signals
 */
export const AmbientBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const count = Math.min(64, Math.max(32, Math.floor((width * height) / 22000)));
    const hues: Particle['hue'][] = ['indigo', 'sky', 'violet'];
    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.65,
      vy: (Math.random() - 0.5) * 0.65,
      r: 2.0 + Math.random() * 2.2,
      hue: hues[i % hues.length],
      phase: Math.random() * Math.PI * 2,
    }));

    const linkDist = 175;
    let t = 0;

    const tick = () => {
      t += 0.03;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;
        if (p.y < -12) p.y = height + 12;
        if (p.y > height + 12) p.y = -12;

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < linkDist) {
            const strength = 1 - dist / linkDist;
            const alpha = strength * 0.28;
            ctx.strokeStyle = `rgba(99, 102, 241, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }

        const pulse = 1 + 0.25 * Math.sin(t + p.phase);

        // Soft outer halo
        ctx.fillStyle = HALO_COLORS[p.hue];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 2.6 * pulse, 0, Math.PI * 2);
        ctx.fill();

        // Crisp inner node
        ctx.fillStyle = NODE_COLORS[p.hue];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* Drifting architectural telemetry dot-grid */}
      <div className="absolute -inset-12 telemetry-grid opacity-80 animate-grid-drift will-change-transform" />

      {/* Pre-softened radial-gradient aurora orbs (zero expensive CSS blur) */}
      <div
        className="absolute -top-40 -left-32 w-[680px] h-[680px] rounded-full animate-orb-float will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(99,102,241,0.22) 0%, rgba(14,165,233,0.12) 45%, transparent 72%)',
        }}
      />
      <div
        className="absolute top-1/4 -right-36 w-[640px] h-[640px] rounded-full animate-orb-float-reverse will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(139,92,246,0.20) 0%, rgba(236,72,153,0.10) 45%, transparent 72%)',
        }}
      />
      <div
        className="absolute -bottom-44 left-1/3 w-[620px] h-[620px] rounded-full animate-orb-float will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(16,185,129,0.18) 0%, rgba(6,182,212,0.12) 45%, transparent 72%)',
        }}
      />

      {/* Subtle floating telemetry rings in the white side margins */}
      <div className="hidden xl:block absolute top-44 left-8 w-28 h-28 rounded-full border border-indigo-400/20 animate-float-gentle" />
      <div className="hidden xl:block absolute bottom-28 right-10 w-36 h-36 rounded-full border border-sky-400/20 animate-orb-float-reverse" />

      {/* Sweeping diagonal light beam */}
      <div className="absolute -inset-y-1/2 -left-1/3 w-1/2 rotate-12 bg-gradient-to-r from-transparent via-indigo-200/25 to-transparent animate-beam-sweep will-change-transform" />

      {/* Live 60fps neural constellation canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
};
