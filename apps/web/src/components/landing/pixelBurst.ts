// Breaks a rectangle into small white squares that drift up and fade out,
// the same 6px grid as the hero background. Used when a message or a room
// "disappears". The canvas only animates while particles are alive.

const CELL = 6;
const SQUARE = 4;
const LIFE = 900;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  start: number;
}

export interface BurstRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class PixelBurst {
  private particles: Particle[] = [];
  private frame = 0;
  private readonly ctx: CanvasRenderingContext2D | null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly color = "#ffffff",
  ) {
    this.ctx = canvas.getContext("2d");
  }

  /** Burst a rectangle given in the canvas's own CSS pixel coordinates. */
  burst(rect: BurstRect): void {
    if (!this.ctx) return;
    this.fit();
    const now = performance.now();
    for (let gy = 0; gy < rect.height; gy += CELL) {
      for (let gx = 0; gx < rect.width; gx += CELL) {
        this.particles.push({
          x: rect.x + gx,
          y: rect.y + gy,
          vx: (Math.random() - 0.35) * 0.05,
          vy: -(0.02 + Math.random() * 0.07),
          // Left edge goes first, so the shape wipes away instead of popping.
          start: now + (gx / Math.max(rect.width, 1)) * 260 + Math.random() * 160,
        });
      }
    }
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.particles = [];
  }

  private fit(): void {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(width * ratio)) {
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
      this.ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
  }

  private tick = (now: number): void => {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = this.color;
    this.particles = this.particles.filter((p) => now - p.start < LIFE);
    for (const p of this.particles) {
      const age = now - p.start;
      if (age < 0) {
        ctx.globalAlpha = 0.9;
        ctx.fillRect(p.x, p.y, SQUARE, SQUARE);
        continue;
      }
      const t = age / LIFE;
      ctx.globalAlpha = 0.9 * (1 - t) * (1 - t);
      // Snap to the grid so the squares stay crisp while they move.
      const x = Math.round((p.x + p.vx * age) / 2) * 2;
      const y = Math.round((p.y + p.vy * age) / 2) * 2;
      ctx.fillRect(x, y, SQUARE, SQUARE);
    }
    ctx.globalAlpha = 1;
    this.frame = this.particles.length ? requestAnimationFrame(this.tick) : 0;
  };
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
