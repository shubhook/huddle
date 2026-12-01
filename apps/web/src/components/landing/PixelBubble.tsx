import { useEffect, useRef } from "react";

// A speech bubble drawn in white squares. It is solid on the left and falls
// apart toward the right, the way a room's messages go when it ends. The
// squares shimmer slowly and brighten near the cursor. Shape and density
// adapted from the Astra design draft.

const COLS = 56;
const ROWS = 41;

/** Stable 0..1 value per grid cell, so the pattern doesn't jump each frame. */
function hash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function inBubble(i: number, j: number): boolean {
  // Rounded body: rows near the top and bottom are inset more.
  const inset = j < 2 ? 8 : j < 5 ? 4 : j < 8 ? 2 : j < 25 ? 0 : j < 28 ? 2 : j < 31 ? 5 : 9;
  const body = j >= 0 && j < 33 && i >= inset && i < COLS - inset;
  // The tail points down and to the left.
  const tail = j >= 33 && j < ROWS && i >= 10 && i < 51 - j;
  // Three "typing" dots are left empty.
  const dot = j >= 14 && j < 18 && ((i >= 14 && i < 18) || (i >= 26 && i < 30) || (i >= 38 && i < 42));
  return (body || tail) && !dot;
}

export function PixelBubble() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let visible = true;
    let frame = 0;
    let last = 0;
    const pointer = { x: -999, y: -999 };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#fff";
      // Leave a margin of loose squares around the bubble on every side.
      const unit = Math.min(width / (COLS + 14), height / (ROWS + 8));
      const left = (width - unit * COLS) / 2;
      const top = (height - unit * ROWS) / 2;

      for (let j = -4; j < ROWS + 4; j++) {
        for (let i = -7; i < COLS + 7; i++) {
          const x = left + i * unit;
          const y = top + j * unit;
          const k = hash(i, j);
          const inside = inBubble(i, j);
          const wave = Math.sin(i * 0.12 + j * 0.1 + t * 0.00045);
          const density = inside
            ? 0.99 - 0.78 * Math.pow(Math.max(0, i / COLS), 1.8) + wave * 0.055
            : 0.022;
          if (k > density) continue;
          const shine = Math.max(0, 1 - Math.hypot(pointer.x - x, pointer.y - y) / 90);
          ctx.globalAlpha = Math.min(0.94, (inside ? 0.39 + 0.46 * k + 0.1 * wave : 0.15) + shine * 0.45);
          ctx.fillRect(x, y, unit * 0.75, unit * 0.75);
        }
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(last);
    };

    const loop = (t: number) => {
      frame = requestAnimationFrame(loop);
      // About 15 frames a second is enough for a slow shimmer.
      if (!visible || document.hidden || t - last < 65) return;
      last = t;
      draw(t);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
    };

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(canvas);
    resize();
    if (reduceMotion) return () => sizeObserver.disconnect();

    const viewObserver = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
    });
    viewObserver.observe(canvas);
    window.addEventListener("pointermove", onMove, { passive: true });
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      sizeObserver.disconnect();
      viewObserver.disconnect();
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return <canvas ref={canvasRef} className="pbubble" aria-hidden />;
}
