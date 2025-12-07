import { useEffect, useRef } from "react";

type DotGridProps = {
  dotSize?: number;
  gap?: number;
  baseColor?: string;
  activeColor?: string;
  darkBaseColor?: string;
  darkActiveColor?: string;
  proximity?: number;
  shockRadius?: number;
  shockStrength?: number;
  resistance?: number;
  returnDuration?: number;
};

type Dot = {
  ox: number;
  oy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
};

const DotGrid = ({
  dotSize = 4,
  gap = 15,
  baseColor = "#f5f1e6",
  activeColor = "#e8e0cf",
  darkBaseColor = "#1f2933",
  darkActiveColor = "#3a4450",
  proximity = 120,
  shockRadius = 150,
  shockStrength = 1.5,
  resistance = 1100,
  returnDuration = 2,
}: DotGridProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dotsRef = useRef<Dot[]>([]);
  const mouseRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number>();
  const baseRef = useRef(baseColor);
  const activeRef = useRef(activeColor);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const choosePalette = () => {
      const isDark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
      baseRef.current = isDark ? darkBaseColor : baseColor;
      activeRef.current = isDark ? darkActiveColor : activeColor;
    };

    const resize = () => {
      const { width, height } = canvas.parentElement?.getBoundingClientRect() || { width: window.innerWidth, height: window.innerHeight };
      canvas.width = width;
      canvas.height = height;
      buildDots(width, height);
    };

    const buildDots = (width: number, height: number) => {
      const dots: Dot[] = [];
      for (let y = gap / 2; y < height; y += gap) {
        for (let x = gap / 2; x < width; x += gap) {
          dots.push({ ox: x, oy: y, x, y, vx: 0, vy: 0 });
        }
      }
      dotsRef.current = dots;
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onMouseLeave = (e: MouseEvent) => {
      if (e.relatedTarget === null) {
        mouseRef.current = null;
      }
    };

    const render = () => {
      const dots = dotsRef.current;
      const mouse = mouseRef.current;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const d of dots) {
        // spring back toward origin
        const dxO = d.ox - d.x;
        const dyO = d.oy - d.y;
        d.vx += dxO / (resistance / returnDuration);
        d.vy += dyO / (resistance / returnDuration);

        // repel from mouse
        if (mouse) {
          const dx = d.x - mouse.x;
          const dy = d.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist < proximity) {
            const force = ((proximity - dist) / proximity) * shockStrength * 0.3;
            d.vx += (dx / (dist || 1)) * force;
            d.vy += (dy / (dist || 1)) * force;
          } else if (dist < shockRadius) {
            const falloff = ((shockRadius - dist) / shockRadius) * (shockStrength * 0.05);
            d.vx += (dx / (dist || 1)) * falloff;
            d.vy += (dy / (dist || 1)) * falloff;
          }
        }

        // dampen velocity
        d.vx *= 0.88;
        d.vy *= 0.88;
        d.x += d.vx;
        d.y += d.vy;

        const speed = Math.min(1, Math.hypot(d.vx, d.vy) / 4);
        const color = lerpColor(baseRef.current, activeRef.current, speed);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(d.x, d.y, dotSize / 2, 0, Math.PI * 2);
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(render);
    };

    choosePalette();
    resize();
    const paletteObserver = new MutationObserver(() => choosePalette());
    paletteObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    render();
    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseout", onMouseLeave);

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseout", onMouseLeave);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      paletteObserver.disconnect();
    };
  }, [
    dotSize,
    gap,
    baseColor,
    activeColor,
    darkBaseColor,
    darkActiveColor,
    proximity,
    shockRadius,
    shockStrength,
    resistance,
    returnDuration,
  ]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />;
};

function lerpColor(a: string, b: string, t: number) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  if (!ca || !cb) return a;
  const r = Math.round(ca.r + (cb.r - ca.r) * t);
  const g = Math.round(ca.g + (cb.g - ca.g) * t);
  const bl = Math.round(ca.b + (cb.b - ca.b) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

function hexToRgb(hex: string) {
  const stripped = hex.replace("#", "");
  if (![3, 6].includes(stripped.length)) return null;
  const full = stripped.length === 3 ? stripped.split("").map((c) => c + c).join("") : stripped;
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export default DotGrid;

