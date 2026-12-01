import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import "@/components/landing/field.css";

// Decorative background behind the hero: a grid of small white squares at low
// opacity. Slow waves set how bright each square is, an ordered dither turns
// that into a pixel pattern, and squares near the cursor light up.
//
// The canvas holds one pixel per grid cell and CSS scales it up with
// image-rendering: pixelated, so a frame is a few thousand writes, not millions.
// A CSS grid of page-colored lines on top draws the gaps between squares.

const CELL = 6;
const FPS = 30;
const POINTER_RADIUS = 22; // in cells
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export function PixelField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !box || !ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cols = 0;
    let rows = 0;
    let image = ctx.createImageData(1, 1);
    let visible = true;
    let frame = 0;
    let last = 0;

    // The drawn pointer eases toward the real one so the glow trails a little.
    const pointer = { x: -1e4, y: -1e4, tx: -1e4, ty: -1e4 };

    const resize = () => {
      cols = Math.max(1, Math.ceil(box.clientWidth / CELL));
      rows = Math.max(1, Math.ceil(box.clientHeight / CELL));
      canvas.width = cols;
      canvas.height = rows;
      canvas.style.width = `${cols * CELL}px`;
      canvas.style.height = `${rows * CELL}px`;
      image = ctx.createImageData(cols, rows);
    };

    const draw = (time: number) => {
      pointer.x += (pointer.tx - pointer.x) * 0.14;
      pointer.y += (pointer.ty - pointer.y) * 0.14;

      const data = image.data;
      const t = time * 0.00005;
      for (let y = 0; y < rows; y++) {
        const ny = y / rows;
        for (let x = 0; x < cols; x++) {
          const nx = x / cols;
          let v =
            Math.sin(nx * 4.6 + t * 6) * Math.cos(ny * 3.9 - t * 4.5) +
            Math.sin((nx + ny) * 3.3 + t * 3.5) * 0.6 +
            Math.sin(nx * 8.7 - ny * 2.2 - t * 2.5) * 0.3;
          v = (v + 1.9) / 3.8;
          v = v * v * v * 1.7;

          // Keep the area behind the headline quieter than the edges.
          const cx = (nx - 0.5) * 2.2;
          const cy = (y * CELL - 320) / 420;
          v *= 0.3 + 0.7 * Math.min(1, Math.sqrt(cx * cx + cy * cy));

          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < POINTER_RADIUS) {
            const k = 1 - dist / POINTER_RADIUS;
            v += k * k * 0.9;
          }

          const threshold = BAYER[(y & 3) * 4 + (x & 3)]!;
          const alpha = v > threshold ? (v > 0.85 ? 70 : 34) : v > threshold * 0.7 ? 9 : 0;
          const i = (y * cols + x) * 4;
          data[i] = 255;
          data[i + 1] = 255;
          data[i + 2] = 255;
          data[i + 3] = alpha;
        }
      }
      ctx.putImageData(image, 0, 0);
    };

    const loop = (time: number) => {
      frame = requestAnimationFrame(loop);
      if (!visible || document.hidden || time - last < 1000 / FPS) return;
      last = time;
      draw(time);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const rect = canvas.getBoundingClientRect();
      pointer.tx = (e.clientX - rect.left) / CELL;
      pointer.ty = (e.clientY - rect.top) / CELL;
    };

    resize();
    draw(0);
    setReady(true);

    const sizeObserver = new ResizeObserver(() => {
      resize();
      draw(last);
    });
    sizeObserver.observe(box);

    if (reduceMotion) return () => sizeObserver.disconnect();

    const viewObserver = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
    });
    viewObserver.observe(box);
    window.addEventListener("pointermove", onMove, { passive: true });
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      sizeObserver.disconnect();
      viewObserver.disconnect();
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div className="field" aria-hidden>
      {/* Fades in once the first frame is drawn; kept dim behind the content. */}
      <motion.canvas
        ref={canvasRef}
        initial={{ opacity: 0 }}
        animate={{ opacity: ready ? 0.55 : 0 }}
        transition={{ duration: 0.8, ease: [0.23, 1, 0.32, 1] }}
      />
    </div>
  );
}
