import type { Layer, Mark, Workbench } from '../editor/workbench';
import { isRound } from '../editor/sketch';
import type { LeapPad, Track, TrackZone } from '../track/track';
import { createFrame } from '../track/track';
import { UNITS_PER_KM, fitCanvas } from './courseArt';

/** Herramienta del editor: una clase de cosas que se cogen, o los datos de la pista entera, y entonces lo que se mueve es la salida. */
export type Tool = Layer | 'course';

/** Colores de lo que se pone en la pista, en la planta y en el perfil. */
export const INKS = {
  boost: '#ffd640', leap: '#4dff8e', energy: '#ff7abe', ice: '#96e2ff', mud: '#b8713c', jump: '#ffffff', loop: '#ffffff', tube: '#b79bff', cylinder: '#b79bff', 'half pipe': '#b79bff', tunnel: '#8fa3c8', open: '#ff8a5c',
} as const;
export const HELD = '#ffc61a', WRONG = '#ff4b3a';
const FONT = 'system-ui, sans-serif';

/** Alcance del ratón alrededor de un punto que se puede coger, en píxeles de la página. */
const REACH = 16;
/** Lo mismo con el dedo, que apunta peor. */
export const FINGER_REACH = 28;
const MARGIN = 56;
/** Metros por píxel, del revés: lo que se puede acercar y alejar. */
const NEAREST = 0.6, FARTHEST = 0.006;
/** Cuánto de la pista se tiñe alrededor de un fallo. */
const HALO = 450;
/** Letreros de fallos que se ponen a la vez. */
const MOST_LABELS = 5;

type Pixel = readonly [x: number, y: number];

const metres = (units: number): string => `${Math.round(units / 10)} m`;
/** Lo que se dice al lado de cada punto. */
function captionOf({ sketch }: Workbench, layer: Layer, index: number): string {
  switch (layer) {
    case 'corners': return '';
    case 'heights': return metres(sketch.heights[index].y);
    case 'widths': return metres(sketch.widths[index].half * 2);
    case 'pieces': return NAMES[sketch.pieces[index].kind];
    default: return '';
  }
}
export const NAMES = {
  jump: 'Jump', loop: 'Loop', tube: 'Tube', cylinder: 'Cylinder', 'half pipe': 'Half pipe', tunnel: 'Tunnel', open: 'Open edges', boost: 'Boost pad', leap: 'Leap band', energy: 'Recharge strip', ice: 'Ice', mud: 'Mud',
} as const;

/** La pista vista desde arriba, a escala, con todo lo que se puede coger. */
export class PlanView {
  readonly canvas = document.createElement('canvas');
  /** Punto del plano que queda en el centro, y píxeles de la página por unidad. */
  private readonly centre = { x: 0, z: 0 };
  scale = 0.05;

  constructor() { this.canvas.className = 'plan'; }

  private get size(): Pixel { return [this.canvas.clientWidth, this.canvas.clientHeight]; }
  toPage(x: number, z: number): Pixel { const [w, h] = this.size; return [w / 2 + (x - this.centre.x) * this.scale, h / 2 + (z - this.centre.z) * this.scale]; }
  toPlan([px, py]: Pixel): { x: number; z: number } { const [w, h] = this.size; return { x: this.centre.x + (px - w / 2) / this.scale, z: this.centre.z + (py - h / 2) / this.scale }; }

  /** Encuadra la pista entera. */
  fit({ marks, sketch }: Workbench): void {
    const xs = [...marks.map(({ pos }) => pos.x), ...sketch.corners.map(({ x }) => x)], zs = [...marks.map(({ pos }) => pos.z), ...sketch.corners.map(({ z }) => z)], [w, h] = this.size;
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    this.centre.x = (left + right) / 2;
    this.centre.z = (top + bottom) / 2;
    this.scale = Math.min(NEAREST, Math.max(FARTHEST, Math.min((w - MARGIN * 2) / (right - left + 1), (h - MARGIN * 2) / (bottom - top + 1))));
  }
  pan(dx: number, dy: number): void {
    this.centre.x -= dx / this.scale;
    this.centre.z -= dy / this.scale;
  }
  /** Acerca o aleja sin mover lo que hay debajo de un punto; sin decirlo, el centro. */
  zoom(factor: number, at: Pixel = [this.size[0] / 2, this.size[1] / 2]): void {
    const before = this.toPlan(at);
    this.scale = Math.min(NEAREST, Math.max(FARTHEST, this.scale * factor));
    const after = this.toPlan(at);
    this.centre.x += before.x - after.x;
    this.centre.z += before.z - after.z;
  }
  /** Corre la vista lo justo para que se vea un punto. */
  reveal({ x, z }: { readonly x: number; readonly z: number }): void {
    const [px, py] = this.toPage(x, z), [w, h] = this.size, over = (at: number, most: number): number => (at < MARGIN ? at - MARGIN : at > most - MARGIN ? at - most + MARGIN : 0);
    this.pan(-over(px, w), -over(py, h));
  }

  /** Dónde se coge cada cosa: las esquinas, en su vértice; lo demás, en medio de la calzada. */
  gripOf(bench: Workbench, tool: Tool, index: number): { readonly x: number; readonly z: number } {
    if (tool === 'corners') return bench.sketch.corners[index];
    const mark = bench.nearest(tool === 'course' ? 0 : bench.placeOf(tool, index)), aside = tool === 'items' ? bench.sketch.items[index].lateral : 0, room = Math.max(0, mark.halfWidth - 60), lateral = Math.max(-room, Math.min(room, aside));
    return { x: mark.pos.x + mark.left.x * lateral, z: mark.pos.z + mark.left.z * lateral };
  }

  /** Lo que se puede coger en un punto de la página, o -1. */
  gripAt(bench: Workbench, tool: Tool, [px, py]: Pixel, finger = false): number {
    let best = -1, least = finger ? FINGER_REACH : REACH;
    const count = tool === 'course' ? 1 : bench.list(tool).length;
    for (let i = 0; i < count; i++) {
      const { x, z } = this.gripOf(bench, tool, i), [gx, gy] = this.toPage(x, z), away = Math.hypot(gx - px, gy - py);
      if (away < least) { best = i; least = away; }
    }
    return best;
  }

  draw(bench: Workbench, tool: Tool, neon: string, seconds: number): void {
    fitCanvas(this.canvas);
    const c = this.canvas.getContext('2d'), [w, h] = this.size;
    if (!c || w === 0) return;
    const ratio = this.canvas.width / w;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    c.lineJoin = 'round';
    this.drawGrid(c, w, h);
    if (tool === 'corners') this.drawPolygon(c, bench);
    this.drawRoad(c, bench, neon);
    this.drawThings(c, bench.track);
    this.drawStart(c, bench);
    if (tool !== 'course') this.drawSpan(c, bench);
    this.drawWarnings(c, bench, seconds);
    this.drawGrips(c, bench, tool, seconds);
    this.drawScale(c, w, h);
  }

  private drawGrid(c: CanvasRenderingContext2D, w: number, h: number): void {
    const { x: left, z: top } = this.toPlan([0, 0]), { x: right, z: bottom } = this.toPlan([w, h]);
    for (const [every, alpha] of [[1000, 0.05], [10000, 0.13]] as const) {
      if (every * this.scale < 14) continue;
      c.beginPath();
      for (let x = Math.ceil(left / every) * every; x < right; x += every) { const [px] = this.toPage(x, 0); c.moveTo(px, 0); c.lineTo(px, h); }
      for (let z = Math.ceil(top / every) * every; z < bottom; z += every) { const [, py] = this.toPage(0, z); c.moveTo(0, py); c.lineTo(w, py); }
      c.lineWidth = 1;
      c.strokeStyle = `rgba(160, 190, 255, ${alpha})`;
      c.stroke();
    }
  }

  private drawPolygon(c: CanvasRenderingContext2D, { sketch: { corners } }: Workbench): void {
    c.beginPath();
    corners.forEach(({ x, z }, i) => c[i === 0 ? 'moveTo' : 'lineTo'](...this.toPage(x, z)));
    c.closePath();
    c.setLineDash([5, 6]);
    c.lineWidth = 1.2;
    c.strokeStyle = 'rgba(255, 198, 26, 0.38)';
    c.stroke();
    c.setLineDash([]);
  }

  /** Los dos bordes de la calzada, en la página. Un tubo es redondo: de ancho se ve su diámetro, no lo que mide el arco. */
  private edgesOf({ pos, left, halfWidth, bend }: Mark): readonly [Pixel, Pixel] {
    const half = halfWidth / (1 + (Math.abs(bend) / 2) * 0.9);
    return [this.toPage(pos.x + left.x * half, pos.z + left.z * half), this.toPage(pos.x - left.x * half, pos.z - left.z * half)];
  }

  private drawRoad(c: CanvasRenderingContext2D, { marks, track }: Workbench, neon: string): void {
    const heights = marks.map(({ pos }) => pos.y), low = Math.min(...heights), tall = Math.max(1500, Math.max(...heights) - low), edges = marks.map((mark) => this.edgesOf(mark));
    // De abajo arriba: en un cruce, el que pasa por encima tapa al otro.
    const order = marks.map((_, i) => i).sort((a, b) => heights[a] - heights[b]);
    for (const i of order) {
      const next = (i + 1) % marks.length, [la, ra] = edges[i], [lb, rb] = edges[next], { s, bend, pos } = marks[i], open = track.isOpen(s), up = (pos.y - low) / tall, round = Math.min(1, Math.abs(bend) / 3), covered = track.isCovered(s);
      const sides = (): void => {
        c.beginPath();
        c.moveTo(...la); c.lineTo(...lb);
        c.moveTo(...ra); c.lineTo(...rb);
      };
      // Un filo oscuro a cada lado separa del que pasa por debajo.
      sides();
      c.lineWidth = 9;
      c.strokeStyle = 'rgba(4, 5, 15, 0.8)';
      c.stroke();
      c.beginPath();
      c.moveTo(...la); c.lineTo(...lb); c.lineTo(...rb); c.lineTo(...ra); c.closePath();
      c.fillStyle = `rgb(${Math.round(38 + 34 * up + 40 * round)}, ${Math.round(47 + 40 * up + 14 * round)}, ${Math.round(84 + 52 * up + 60 * round)})`;
      c.strokeStyle = c.fillStyle;
      c.lineWidth = 1;
      c.fill();
      c.stroke();
      if (covered) {
        c.fillStyle = 'rgba(4, 5, 15, 0.5)';
        c.fill();
      }
      sides();
      c.lineWidth = open ? 1.4 : 2.4;
      c.strokeStyle = open ? 'rgba(255, 138, 92, 0.75)' : neon;
      c.lineCap = open ? 'butt' : 'round';
      if (!open || i % 3 !== 0) c.stroke();
      c.lineCap = 'butt';
    }
  }

  /** Una franja de la calzada, entre dos distancias. */
  private strip(c: CanvasRenderingContext2D, track: Track, from: number, length: number, lateral: (half: number) => readonly [number, number]): void {
    const steps = Math.max(1, Math.ceil(length / 400)), frame = createFrame(), sides: [Pixel[], Pixel[]] = [[], []];
    for (let i = 0; i <= steps; i++) {
      const { pos, basis: { left }, halfWidth, bend } = track.sample(from + (length * i) / steps, frame), flat = 1 / (1 + (Math.abs(bend) / 2) * 0.9);
      lateral(halfWidth).forEach((at, k) => sides[k].push(this.toPage(pos.x + left.x * at * flat, pos.z + left.z * at * flat)));
    }
    c.beginPath();
    [...sides[0], ...sides[1].reverse()].forEach((p, i) => c[i === 0 ? 'moveTo' : 'lineTo'](...p));
    c.closePath();
  }

  private drawThings(c: CanvasRenderingContext2D, track: Track): void {
    const { zones: { boostPads, pits, grounds, jumps, leaps } } = track;
    const paint = (list: readonly TrackZone[], ink: string, alpha: number): void => {
      for (const { start, length, lateral, halfWidth } of list) {
        this.strip(c, track, start, length, () => [lateral + halfWidth, lateral - halfWidth]);
        c.globalAlpha = alpha;
        c.fillStyle = ink;
        c.fill();
        // De lejos, un turbo mide menos de un píxel.
        c.lineWidth = 1.5;
        c.strokeStyle = ink;
        c.stroke();
        c.globalAlpha = 1;
      }
    };
    paint(grounds.filter(({ kind }) => kind === 'ice'), INKS.ice, 0.75);
    paint(grounds.filter(({ kind }) => kind === 'mud'), INKS.mud, 0.85);
    paint(pits, INKS.energy, 0.8);
    paint(boostPads, INKS.boost, 1);
    paint(leaps, INKS.leap, 1);
    for (const leap of leaps) this.drawFlight(c, track, leap);
    for (const { start, end } of jumps) {
      this.strip(c, track, start, end - start, (half) => [half, -half]);
      c.fillStyle = 'rgba(255, 255, 255, 0.16)';
      c.fill();
    }
  }

  /** Por dónde se ataja con una banda de salto: de ella al tramo en el que se cae. */
  private drawFlight(c: CanvasRenderingContext2D, track: Track, { start, lateral, landing }: LeapPad): void {
    if (!landing) return;
    const frame = createFrame(), at = (s: number, aside: number): Pixel => { const { pos, basis: { left } } = track.sample(s, frame); return this.toPage(pos.x + left.x * aside, pos.z + left.z * aside); };
    const [ax, ay] = at(start, lateral), [bx, by] = at(landing.s, landing.lateral), long = Math.max(1, Math.hypot(bx - ax, by - ay)), ux = (bx - ax) / long, uy = (by - ay) / long, tip = Math.min(11, long * 0.3);
    c.strokeStyle = c.fillStyle = INKS.leap;
    c.lineWidth = 2;
    c.setLineDash([7, 5]);
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(bx - ux * tip, by - uy * tip);
    c.stroke();
    c.setLineDash([]);
    c.beginPath();
    c.moveTo(bx, by);
    c.lineTo(bx - ux * tip - uy * tip * 0.55, by - uy * tip + ux * tip * 0.55);
    c.lineTo(bx - ux * tip + uy * tip * 0.55, by - uy * tip - ux * tip * 0.55);
    c.closePath();
    c.fill();
  }

  /** Línea de salida, con una flecha hacia donde se corre. */
  private drawStart(c: CanvasRenderingContext2D, bench: Workbench): void {
    const [mark] = bench.marks, [a, b] = this.edgesOf(mark), { x: hx, z: hz } = { x: -mark.left.z, z: mark.left.x }, long = Math.max(16, mark.halfWidth * this.scale * 1.3), [px, py] = this.toPage(mark.pos.x, mark.pos.z);
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(...b);
    c.lineWidth = Math.max(3, 60 * this.scale);
    c.strokeStyle = '#fff';
    c.stroke();
    c.beginPath();
    c.moveTo(px + hx * long, py + hz * long);
    c.lineTo(px + hx * long * 0.35 - hz * long * 0.4, py + hz * long * 0.35 + hx * long * 0.4);
    c.lineTo(px + hx * long * 0.35 + hz * long * 0.4, py + hz * long * 0.35 - hx * long * 0.4);
    c.closePath();
    c.fillStyle = '#fff';
    c.fill();
  }

  /** Lo que ocupa lo que hay cogido. */
  private drawSpan(c: CanvasRenderingContext2D, bench: Workbench): void {
    const { layer, index, sketch, track } = bench;
    if (index < 0 || (layer !== 'pieces' && layer !== 'items')) return;
    const { s } = bench.nearest(bench.place), piece = layer === 'pieces' ? sketch.pieces[index] : null;
    if (piece?.kind === 'loop' || piece?.kind === 'jump') return;
    const length = piece ? piece.length : sketch.items[index].length;
    if (piece) this.strip(c, track, s, length, (half) => [half + 40, -half - 40]);
    else {
      const { lateral, half } = sketch.items[index];
      this.strip(c, track, s, length, (wide) => { const room = Math.max(0, wide - half), at = Math.max(-room, Math.min(room, lateral)); return [at + half + 20, at - half - 20]; });
    }
    c.lineWidth = 2.5;
    c.strokeStyle = HELD;
    c.stroke();
  }

  private drawWarnings(c: CanvasRenderingContext2D, { warnings, track, marks }: Workbench, seconds: number): void {
    const beat = 0.55 + 0.3 * Math.sin(seconds * 5);
    warnings.forEach(({ s }) => {
      c.beginPath();
      let first = true;
      for (const mark of marks) {
        if (track.wrap(mark.s - s + HALO) > HALO * 2) continue;
        c[first ? 'moveTo' : 'lineTo'](...this.toPage(mark.pos.x, mark.pos.z));
        first = false;
      }
      c.lineCap = 'round';
      c.lineWidth = Math.max(14, 500 * this.scale);
      c.strokeStyle = `rgba(255, 75, 58, ${beat * 0.55})`;
      c.stroke();
      c.lineCap = 'butt';
    });
    const taken: Pixel[] = [];
    for (const { s, text } of warnings) {
      const mark = marks.reduce((best, one) => (Math.abs(one.s - s) < Math.abs(best.s - s) ? one : best)), [px, py] = this.toPage(mark.pos.x, mark.pos.z);
      if (taken.length >= MOST_LABELS || taken.some(([x, y]) => Math.abs(x - px) < 230 && Math.abs(y - py) < 24)) continue;
      taken.push([px, py]);
      this.label(c, text, px, py - Math.max(20, mark.halfWidth * this.scale + 14), WRONG, '#fff');
    }
  }

  private label(c: CanvasRenderingContext2D, text: string, x: number, y: number, back: string, ink: string): void {
    if (x < 0 || x > this.size[0] || y < -20 || y > this.size[1] + 20) return;
    c.font = `700 13px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const wide = c.measureText(text).width + 14, [w] = this.size, at = Math.max(wide / 2 + 4, Math.min(w - wide / 2 - 4, x));
    c.fillStyle = back;
    c.fillRect(at - wide / 2, y - 11, wide, 22);
    c.fillStyle = ink;
    c.fillText(text, at, y + 0.5);
  }

  private drawGrips(c: CanvasRenderingContext2D, bench: Workbench, tool: Tool, seconds: number): void {
    const held = tool === 'course' ? 0 : bench.index, count = tool === 'course' ? 1 : bench.list(tool).length, taken: Pixel[] = [];
    // Lo cogido, encima de lo demás, y su letrero siempre: los otros solo si no pisan a ninguno.
    const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => Number(a === held) - Number(b === held));
    if (tool !== 'course' && held >= 0) { const { x, z } = this.gripOf(bench, tool, held); taken.push(this.toPage(x, z)); }
    for (const i of order) {
      const { x, z } = this.gripOf(bench, tool, i), [px, py] = this.toPage(x, z), lit = i === held, size = lit ? 10 : 7;
      c.beginPath();
      if (tool === 'corners') c.arc(px, py, size, 0, Math.PI * 2);
      else { c.moveTo(px, py - size - 1); c.lineTo(px + size + 1, py); c.lineTo(px, py + size + 1); c.lineTo(px - size - 1, py); c.closePath(); }
      const own = tool === 'pieces' ? INKS[bench.sketch.pieces[i].kind] : tool === 'items' ? INKS[bench.sketch.items[i].kind] : '#dfe8ff';
      c.fillStyle = lit ? HELD : own;
      c.fill();
      c.lineWidth = 2.5;
      c.strokeStyle = '#04050f';
      c.stroke();
      if (lit) {
        c.beginPath();
        c.arc(px, py, 17 + 2.5 * Math.sin(seconds * 6), 0, Math.PI * 2);
        c.lineWidth = 2;
        c.strokeStyle = HELD;
        c.stroke();
      }
      if (tool === 'course') continue;
      const text = lit && tool === 'items' ? NAMES[bench.sketch.items[i].kind] : captionOf(bench, tool, i);
      if (!lit && taken.some(([x, y]) => Math.abs(x - px) < 62 && Math.abs(y - py) < 24)) continue;
      taken.push([px, py]);
      if (text) this.label(c, text, px, py + 26, lit ? HELD : '#0b0f1ee0', lit ? '#12151f' : '#dfe4f2');
    }
    // Una pieza redonda o larga se coge por el principio: se dice hacia dónde va.
    const piece = tool === 'pieces' && held >= 0 ? bench.sketch.pieces[held] : null;
    if (piece && (isRound(piece) || piece.kind === 'open' || piece.kind === 'tunnel')) {
      const { pos } = bench.nearest(bench.place + piece.length);
      c.beginPath();
      c.arc(...this.toPage(pos.x, pos.z), 5, 0, Math.PI * 2);
      c.fillStyle = HELD;
      c.fill();
    }
  }

  /** Una regla con una medida redonda. */
  private drawScale(c: CanvasRenderingContext2D, w: number, h: number): void {
    const [units, text] = ([[500, '50 m'], [1000, '100 m'], [2500, '250 m'], [5000, '500 m'], [UNITS_PER_KM, '1 km'], [UNITS_PER_KM * 5, '5 km']] as const).find(([long]) => long * this.scale > 70) ?? [UNITS_PER_KM * 5, '5 km'], long = units * this.scale, x = w - 20 - long, y = h - 16;
    c.beginPath();
    c.moveTo(x, y - 6); c.lineTo(x, y); c.lineTo(x + long, y); c.lineTo(x + long, y - 6);
    c.lineWidth = 1.5;
    c.strokeStyle = '#aab3ce';
    c.stroke();
    c.font = `600 12px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#aab3ce';
    c.fillText(text, x + long / 2, y - 8);
  }
}
