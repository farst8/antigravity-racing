const PIECES = 240;
const COLORS = ['#ffc61a', '#5df2ff', '#ff7ad9', '#7dffb2', '#ff5a3c', '#ffffff'] as const;
/** En unidades del alto de la pantalla por segundo. */
const GRAVITY = 0.5;
const DRAG = 1.5;
const FALL = 0.22;

interface Piece { x: number; y: number; vx: number; vy: number; readonly color: string; readonly size: number; readonly spin: number; readonly phase: number }

const between = (a: number, b: number): number => a + Math.random() * (b - a);

/** Papelillos: dos cañones desde las esquinas de abajo y una lluvia que se va posando. Las medidas van en altos de pantalla. */
export class Confetti {
  readonly canvas = document.createElement('canvas');
  private readonly paint = this.canvas.getContext('2d');
  private readonly pieces: Piece[] = [];
  private last = 0;

  constructor() { this.canvas.className = 'confetti'; }

  burst(): void {
    const wide = window.innerWidth / window.innerHeight;
    for (let i = 0; i < PIECES; i++) {
      const left = i % 2 === 0, power = between(0.9, 2.1), angle = between(0.9, 1.35);
      this.pieces.push({
        x: left ? -0.02 : wide + 0.02, y: 0.86, vx: Math.cos(angle) * power * (left ? 1 : -1) * 1.5, vy: -Math.sin(angle) * power,
        color: COLORS[i % COLORS.length], size: between(0.008, 0.016), spin: between(3, 9), phase: between(0, 6.3),
      });
    }
  }

  clear(): void {
    this.pieces.length = 0;
    this.paint?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Una llamada por fotograma. */
  draw(seconds: number): void {
    const { canvas, paint: c, pieces } = this, dt = Math.min(0.05, Math.max(0, seconds - this.last));
    this.last = seconds;
    if (!c || pieces.length === 0) return;
    if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) Object.assign(canvas, { width: window.innerWidth, height: window.innerHeight });
    const { width, height } = canvas;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, width, height);
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i], turn = seconds * p.spin + p.phase;
      p.vx -= p.vx * DRAG * dt;
      p.vy += (GRAVITY - p.vy * (p.vy > 0 ? GRAVITY / FALL : DRAG * 0.6)) * dt;
      p.x += (p.vx + Math.sin(turn * 0.6) * 0.05) * dt;
      p.y += p.vy * dt;
      if (p.y > 1.05) {
        pieces.splice(i, 1);
        continue;
      }
      // Cada papelillo gira sobre sí mismo: se ve más o menos ancho, y más oscuro por el envés.
      const flip = Math.cos(turn), size = p.size * height;
      c.setTransform(Math.cos(p.phase + seconds) * flip, Math.sin(p.phase + seconds) * flip, -Math.sin(p.phase + seconds), Math.cos(p.phase + seconds), p.x * height, p.y * height);
      c.globalAlpha = flip < 0 ? 0.62 : 1;
      c.fillStyle = p.color;
      c.fillRect(-size / 2, -size * 0.3, size, size * 0.6);
    }
    c.globalAlpha = 1;
  }
}
