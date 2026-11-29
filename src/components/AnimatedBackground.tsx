import { useEffect, useRef } from 'react';
import { useTheme } from '../contexts/ThemeContext';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  twinkleSpeed: number;
}

const TARGET_FRAME_MS = 1000 / 30; // Silky 30fps cap for smooth low-CPU ambient motion

export function AnimatedBackground() {
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReduced = reducedMotionQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.25);

    const pointer = {
      x: width * 0.5,
      y: height * 0.45,
      targetX: width * 0.5,
      targetY: height * 0.45,
      active: false,
    };

    const createParticles = (w: number, h: number): Particle[] => {
      const count = w < 640 ? 14 : w < 1024 ? 20 : 26;
      return Array.from({ length: count }, (_, i) => {
        const angle = ((i * 137.508) % 360) * (Math.PI / 180);
        const speed = 0.24 + ((i * 19) % 8) * 0.04;
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.08,
          radius: 1.1 + ((i * 7) % 4) * 0.4,
          baseAlpha: 0.16 + ((i * 11) % 6) * 0.035,
          phase: i * 0.85,
          twinkleSpeed: 0.015 + ((i * 13) % 5) * 0.005,
        };
      });
    };

    let particles = createParticles(width, height);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = width < 640 ? 14 : width < 1024 ? 20 : 26;
      if (Math.abs(particles.length - targetCount) > 4) {
        particles = createParticles(width, height);
      }
    };

    resize();

    const onPointerMove = (e: PointerEvent) => {
      pointer.targetX = e.clientX;
      pointer.targetY = e.clientY;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onReducedMotionChange = (e: MediaQueryListEvent) => {
      prefersReduced = e.matches;
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    reducedMotionQuery.addEventListener('change', onReducedMotionChange);

    let rafId = 0;
    let time = 0;
    let lastDrawTime = 0;

    const drawFrame = (advance: boolean) => {
      const isDark = themeRef.current === 'dark';
      const ink = isDark ? '255, 255, 255' : '0, 0, 0';

      ctx.clearRect(0, 0, width, height);

      if (advance) {
        time += 0.015;
        pointer.x += (pointer.targetX - pointer.x) * 0.08;
        pointer.y += (pointer.targetY - pointer.y) * 0.08;
      }

      // 1. Flowing silk monochrome light waves (2 clean sweeps)
      const waveConfigs = [
        { yRatio: 0.26, amp: 32, freq: 0.0021, speed: 0.85, alpha: isDark ? 0.09 : 0.08 },
        { yRatio: 0.68, amp: 38, freq: 0.0017, speed: -0.65, alpha: isDark ? 0.07 : 0.06 },
      ];

      ctx.lineWidth = 1;
      const step = width < 640 ? 48 : 38;
      for (let wIdx = 0; wIdx < waveConfigs.length; wIdx++) {
        const wave = waveConfigs[wIdx];
        const baseY = height * wave.yRatio;
        ctx.beginPath();
        for (let x = 0; x <= width + step; x += step) {
          const y =
            baseY +
            Math.sin(x * wave.freq + time * wave.speed + wIdx * 1.4) * wave.amp +
            Math.cos(x * wave.freq * 0.55 - time * wave.speed * 0.65) * (wave.amp * 0.42);
          if (x === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.strokeStyle = `rgba(${ink}, ${wave.alpha})`;
        ctx.stroke();
      }

      // 2. Glacial rotating camera-aperture arc
      const cx = width * 0.5 + (pointer.x - width * 0.5) * 0.02;
      const cy = height * 0.44 + (pointer.y - height * 0.44) * 0.02;
      const ringRadius = Math.min(width, height) * 0.38;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 0.11);
      ctx.setLineDash([150, 230]);
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${ink}, ${isDark ? 0.07 : 0.06})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // 3. Floating monochrome particles & subtle constellation links
      const linkDist = width < 640 ? 110 : 140;
      const linkDistSq = linkDist * linkDist;
      const pointerDistSq = 165 * 165;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (advance) {
          p.x += p.vx;
          p.y += p.vy;
          p.phase += p.twinkleSpeed;

          if (p.x < -16) p.x = width + 16;
          if (p.x > width + 16) p.x = -16;
          if (p.y < -16) p.y = height + 16;
          if (p.y > height + 16) p.y = -16;
        }

        const pulse = 0.65 + 0.35 * Math.sin(p.phase);
        const dotAlpha = p.baseAlpha * pulse * (isDark ? 1.2 : 1.0);

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${ink}, ${dotAlpha})`;
        ctx.fill();

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < linkDistSq) {
            const strength = 1 - Math.sqrt(distSq) / linkDist;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = `rgba(${ink}, ${strength * (isDark ? 0.095 : 0.08)})`;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }

        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < pointerDistSq) {
            const strength = 1 - Math.sqrt(distSq) / 165;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.strokeStyle = `rgba(${ink}, ${strength * (isDark ? 0.13 : 0.1)})`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }
    };

    const tick = (now: number) => {
      if (!document.hidden && now - lastDrawTime >= TARGET_FRAME_MS) {
        lastDrawTime = now;
        drawFrame(!prefersReduced);
      }
      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    if (prefersReduced) {
      drawFrame(false);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    const onVisibilityChange = () => {
      if (!document.hidden && !prefersReduced) {
        window.cancelAnimationFrame(rafId);
        lastDrawTime = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [theme]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
    >
      <div className="bg-dot-matrix absolute inset-0" />
      <div className="bg-orb bg-orb-1" />
      <div className="bg-orb bg-orb-2" />
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
