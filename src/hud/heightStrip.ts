import type { Workbench } from '../editor/workbench';
import { fitCanvas } from './courseArt';
import type { Tool } from './planView';
import { FINGER_REACH, HELD, WRONG } from './planView';

/** Lo que se ve en la tira de abajo: las alturas de la vuelta o, con esa herramienta, sus anchuras. */
export type Reading = 'heights' | 'widths';

const PAD = { left: 62, right: 18, top: 22, bottom: 20 } as const;
/** Diferencia de alturas y de anchuras que ocupa la tira entera, como poco. */
const LEAST = { heights: 1200, widths: 400 } as const;
const REACH = 16;
type Pixel = readonly [x: number, y: number];

/** Perfil de la vuelta desplegada, de la salida a la meta. Sus puntos se arrastran: a los lados, por la pista; arriba y abajo, su valor. */
export class HeightStrip {
  readonly canvas = document.createElement('canvas');
  /** Valores que quedan abajo y arriba. */
  private low = 0;
  private high = 1;

  constructor() { this.canvas.className = 'strip'; }

  readingOf(tool: Tool): Reading { return tool === 'widths' ? 'widths' : 'heights'; }

  private across(d: number, total: number): number { return PAD.left + (d / total) * (this.canvas.clientWidth - PAD.left - PAD.right); }
  private up(value: number): number { const tall = this.canvas.clientHeight - PAD.top - PAD.bottom; return PAD.top + tall * (1 - (value - this.low) / (this.high - this.low)); }

  /** A qué distancia de la salida, y a qué valor, corresponde un punto de la página. */
  read({ compiled: { route: { total } } }: Workbench, [px, py]: Pixel): { readonly d: number; readonly value: number } {
    const wide = this.canvas.clientWidth - PAD.left - PAD.right, tall = this.canvas.clientHeight - PAD.top - PAD.bottom;
    return { d: Math.max(0, Math.min(0.9999, (px - PAD.left) / wide)) * total, value: this.low + (1 - (py - PAD.top) / tall) * (this.high - this.low) };
  }
  private valueOf(bench: Workbench, reading: Reading, index: number): number { return reading === 'heights' ? bench.sketch.heights[index].y : bench.sketch.widths[index].half; }

  gripAt(bench: Workbench, tool: Tool, [px, py]: Pixel, finger = false): number {
    if (tool !== 'heights' && tool !== 'widths') return -1;
    let best = -1, least = finger ? FINGER_REACH : REACH;
    bench.list(tool).forEach((_, i) => {
      const away = Math.hypot(this.across(bench.placeOf(tool, i), bench.compiled.route.total) - px, this.up(this.valueOf(bench, tool, i)) - py);
      if (away < least) { best = i; least = away; }
    });
    return best;
  }

  /** @param steady se está arrastrando un punto: la escala no se toca, o se iría de debajo del ratón */
  draw(bench: Workbench, tool: Tool, neon: string, steady: boolean): void {
    fitCanvas(this.canvas);
    const c = this.canvas.getContext('2d'), w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!c || w === 0) return;
    const reading = this.readingOf(tool), { marks, compiled: { route: { total } } } = bench, values = marks.map(({ d, pos }) => (reading === 'widths' ? bench.compiled.halfAt(d) : pos.y));
    if (!steady) {
      const least = Math.min(...values), most = Math.max(...values), room = Math.max(0, LEAST[reading] - (most - least)) / 2 + (most - least) * 0.08;
      this.low = Math.max(0, least - room);
      this.high = Math.max(most + room, this.low + LEAST[reading]);
    }
    const ratio = this.canvas.width / w, floor = h - PAD.bottom;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    c.font = '600 12px system-ui, sans-serif';
    c.textBaseline = 'middle';
    const wide = (value: number): string => `${Math.round((value * (reading === 'widths' ? 2 : 1)) / 10)} m`;
    // Tres rayas con su valor.
    for (const t of [0, 0.5, 1]) {
      const value = this.low + (this.high - this.low) * t, y = this.up(value);
      c.beginPath();
      c.moveTo(PAD.left, y);
      c.lineTo(w - PAD.right, y);
      c.lineWidth = 1;
      c.strokeStyle = 'rgba(160, 190, 255, 0.16)';
      c.stroke();
      c.textAlign = 'right';
      c.fillStyle = '#aab3ce';
      c.fillText(wide(value), PAD.left - 8, y);
    }
    c.beginPath();
    c.moveTo(PAD.left, floor);
    values.forEach((value, i) => c.lineTo(this.across(marks[i].d, total), this.up(value)));
    c.lineTo(w - PAD.right, this.up(values[0]));
    c.lineTo(w - PAD.right, floor);
    c.closePath();
    c.globalAlpha = 0.2;
    c.fillStyle = neon;
    c.fill();
    c.globalAlpha = 1;
    c.beginPath();
    values.forEach((value, i) => c[i === 0 ? 'moveTo' : 'lineTo'](this.across(marks[i].d, total), this.up(value)));
    c.lineTo(w - PAD.right, this.up(values[0]));
    c.lineWidth = 2.2;
    c.strokeStyle = neon;
    c.stroke();
    for (const { s } of bench.warnings) {
      const x = this.across(bench.markAt(s).d, total);
      c.fillStyle = WRONG;
      c.fillRect(x - 2, PAD.top - 6, 4, floor - PAD.top + 6);
    }
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillStyle = '#dfe4f2';
    c.fillText(reading === 'widths' ? 'Width along the lap' : 'Height along the lap', PAD.left, 4);
    if (tool !== 'course' && bench.index >= 0) {
      const x = this.across(bench.place, total);
      c.beginPath();
      c.moveTo(x, PAD.top - 4);
      c.lineTo(x, floor);
      c.lineWidth = 1.5;
      c.strokeStyle = HELD;
      c.stroke();
    }
    if (tool !== 'heights' && tool !== 'widths') return;
    bench.list(tool).forEach((_, i) => {
      const lit = i === bench.index;
      c.beginPath();
      c.arc(this.across(bench.placeOf(tool, i), total), this.up(this.valueOf(bench, tool, i)), lit ? 8 : 5.5, 0, Math.PI * 2);
      c.fillStyle = lit ? HELD : '#dfe8ff';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = '#04050f';
      c.stroke();
    });
  }
}
