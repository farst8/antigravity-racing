import { Vec3 } from '../../math/vec3';
import type { Panel } from '../ships/parts';
import { onPanel } from '../ships/parts';
import type { ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';

/** Emblemas pintados: cada uno, su chapa redonda y unas cuantas figuras convexas encima, en una rejilla de -1 a 1 con la `y` hacia arriba. */

type Dot = readonly [x: number, y: number];
interface Figure { readonly color: number; readonly points: readonly Dot[]; /** Capa en la que se pinta: las de encima tapan. */ readonly over: number }
interface Emblem { readonly plate: number; readonly rim: number; readonly figures: readonly Figure[] }

const [INK, PAPER, SUN, BLOOD, NAVY, SEA] = [0x12141c, 0xf6f2e6, 0xf2b62a, 0xd21f2b, 0x16254f, 0x4fd8f0];
const poly = (color: number, points: readonly Dot[], over = 1): Figure => ({ color, points, over });
const ring = (x: number, y: number, r: number, n = 12, tall = r): Dot[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [x + Math.sin(a) * r, y + Math.cos(a) * tall] as const; });
const round = (color: number, x: number, y: number, r: number, over = 1, n = 12, tall = r): Figure => poly(color, ring(x, y, r, n, tall), over);
const box = (color: number, x0: number, y0: number, x1: number, y1: number, over = 1): Figure => poly(color, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], over);
/** Arco de grosor constante, de un ángulo a otro en grados desde arriba. */
const arc = (color: number, [x, y]: Dot, r: number, thick: number, from: number, to: number, n: number, over = 1, tall = 1, turn = 0): Figure[] => {
  const at = (i: number, radius: number): Dot => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180, [px, py] = [Math.sin(a) * radius, Math.cos(a) * radius * tall], [s, c] = [Math.sin(turn), Math.cos(turn)];
    return [x + px * c - py * s, y + px * s + py * c];
  };
  return Array.from({ length: n }, (_, i) => poly(color, [at(i, r - thick / 2), at(i, r + thick / 2), at(i + 1, r + thick / 2), at(i + 1, r - thick / 2)], over));
};
const mirrored = (figures: readonly Figure[]): Figure[] => figures.flatMap((f) => [f, { ...f, points: f.points.map(([x, y]) => [-x, y] as const) }]);

/** Estrella de cinco puntas: cinco cometas que salen del centro. */
export const star = (color: number, x: number, y: number, r: number, over = 1): Figure[] => Array.from({ length: 5 }, (_, i) => {
  const at = (step: number, radius: number): Dot => { const a = (step / 10) * Math.PI * 2; return [x + Math.sin(a) * radius, y + Math.cos(a) * radius]; };
  return poly(color, [[x, y], at(i * 2 - 1, r * 0.42), at(i * 2, r), at(i * 2 + 1, r * 0.42)], over);
});

/** En el orden de EMBLEMS (shipyard/catalogue.ts), sin contar el de no llevar ninguno. */
const LIST: readonly Emblem[] = [
  { plate: NAVY, rim: PAPER, figures: star(PAPER, 0, -0.04, 0.92) },
  { plate: NAVY, rim: PAPER, figures: [round(PAPER, 0, 0, 0.68), round(BLOOD, 0, 0, 0.36, 2)] },
  {
    plate: INK, rim: PAPER, figures: [
      round(PAPER, 0, 0.2, 0.62), box(PAPER, -0.36, -0.68, 0.36, -0.2), ...mirrored([round(INK, 0.26, 0.12, 0.19, 2, 8), box(INK, 0.1, -0.7, 0.15, -0.42, 2)]), poly(INK, [[0, -0.02], [0.1, -0.24], [-0.1, -0.24]], 2),
      ...mirrored([poly(PAPER, [[0.44, -0.5], [0.86, -0.78], [0.78, -0.92], [0.36, -0.66]])]),
    ],
  },
  { plate: PAPER, rim: INK, figures: [...mirrored([round(INK, 0.32, -0.12, 0.35), poly(INK, [[0, 0.82], [0.62, 0.06], [0, -0.2]])]), poly(INK, [[-0.06, -0.1], [0.06, -0.1], [0.24, -0.78], [-0.24, -0.78]])] },
  { plate: PAPER, rim: BLOOD, figures: mirrored([round(BLOOD, 0.32, 0.26, 0.37), poly(BLOOD, [[0, 0.3], [0.66, 0.12], [0, -0.76]])]) },
  { plate: 0x5e1226, rim: SUN, figures: [box(SUN, -0.66, -0.56, 0.66, -0.3), poly(SUN, [[-0.26, -0.3], [0.26, -0.3], [0, 0.66]]), ...mirrored([poly(SUN, [[0.08, -0.3], [0.62, -0.3], [0.76, 0.42]]), round(BLOOD, 0.4, -0.43, 0.08, 2, 6), round(PAPER, 0.76, 0.48, 0.1, 2, 7)]), round(PAPER, 0, 0.72, 0.12, 2, 7), round(SEA, 0, -0.43, 0.09, 2, 6)] },
  { plate: NAVY, rim: PAPER, figures: [box(PAPER, -0.09, -0.7, 0.09, 0.5), box(PAPER, -0.4, 0.22, 0.4, 0.37), ...arc(PAPER, [0, 0.62], 0.17, 0.12, 0, 360, 8), ...arc(PAPER, [0, -0.06], 0.62, 0.17, 110, 250, 8), ...mirrored([poly(PAPER, [[0.44, -0.3], [0.84, -0.36], [0.68, 0.02]])])] },
  { plate: INK, rim: SUN, figures: [...mirrored([[0.32, 0.92], [0.06, 0.78], [-0.2, 0.6]].map(([y, reach]) => poly(SUN, [[0.16, y], [reach, y + 0.16], [reach - 0.14, y - 0.12], [0.16, y - 0.2]]))), round(BLOOD, 0, 0.02, 0.28, 2), round(PAPER, 0, 0.02, 0.12, 3, 8)] },
  { plate: NAVY, rim: 0xf6e7a8, figures: [round(0xf6e7a8, -0.06, 0, 0.74, 1, 16), round(NAVY, 0.24, 0.12, 0.62, 2, 16), ...star(PAPER, 0.36, 0.3, 0.24, 3)] },
  { plate: BLOOD, rim: SUN, figures: [poly(PAPER, [[-0.86, 0], [-0.4, 0.36], [0, 0.46], [0.4, 0.36], [0.86, 0], [0.4, -0.36], [0, -0.46], [-0.4, -0.36]]), round(SUN, 0, 0, 0.4, 2), box(INK, -0.09, -0.36, 0.09, 0.36, 3)] },
  { plate: PAPER, rim: 0x7a5232, figures: [round(0x7a5232, 0, -0.3, 0.42, 1, 10, 0.34), ...mirrored([round(0x7a5232, 0.2, 0.42, 0.17, 1, 8, 0.24), round(0x7a5232, 0.56, 0.12, 0.16, 1, 8, 0.22)])] },
  { plate: 0x14533a, rim: 0xdfe5f0, figures: [...arc(0xdfe5f0, [0, 0.12], 0.54, 0.26, -140, 140, 12), ...mirrored([box(0xdfe5f0, 0.24, -0.5, 0.52, -0.26), ...[20, 60, 100].map((d) => round(INK, Math.sin((d * Math.PI) / 180) * 0.54, 0.12 + Math.cos((d * Math.PI) / 180) * 0.54, 0.06, 2, 6))])] },
  { plate: INK, rim: SEA, figures: [...[0, 1, 2].flatMap((i) => arc(SEA, [0, 0], 0.84, 0.09, 0, 360, 16, 1 + i * 0.3, 0.36, (i * Math.PI) / 3)), round(SUN, 0, 0, 0.17, 2, 8)] },
  { plate: PAPER, rim: 0x1f7a3c, figures: [...[0, 1, 2, 3].flatMap((i) => { const a = (i * Math.PI) / 2, [s, c] = [Math.sin(a), Math.cos(a)], at = (x: number, y: number): Dot => [x * c + y * s, -x * s + y * c]; return [...[-0.2, 0.2].map((x) => { const [px, py] = at(x, 0.5); return round(0x1f7a3c, px, py, 0.24, 1, 9); }), poly(0x1f7a3c, [at(0, 0), at(0.42, 0.42), at(0, 0.62), at(-0.42, 0.42)])]; }), poly(0x14532a, [[0.05, 0], [0.5, -0.8], [0.36, -0.86], [-0.05, 0]], 0.9)] },
];

/** Sitio de un dibujo sobre una plancha: hacia dónde caen su derecha y su arriba, para los dos costados. */
function places(panel: Panel, [u, w]: readonly [number, number], reading: Vec3, size: number, sides: readonly number[]): Array<(x: number, y: number, lift: number) => Vec3> {
  return sides.map((side) => {
    const own = panel.map((p) => v(p.x * side, p.y, p.z)) as unknown as Panel, base = onPanel(panel, u, w), center = v(base.x * side, base.y, base.z), out = onPanel(panel, u, w, 1), normal = new Vec3().subVectors(v(out.x * side, out.y, out.z), center).normalize();
    const right = side > 0 ? new Vec3().copy(reading) : v(reading.x, -reading.y, -reading.z);
    right.addScaled(normal, -right.dot(normal)).normalize();
    const up = new Vec3().crossVectors(normal, right).normalize();
    // Arriba es hacia el lomo, que en las planchas es el lado de `w` cero.
    if (up.dot(new Vec3().subVectors(own[0], own[3])) < 0) up.scale(-1);
    return (x, y, lift) => new Vec3().copy(center).addScaled(right, x * size).addScaled(up, y * size).addScaled(normal, lift);
  });
}

function paint(b: ShipBuilder, at: (x: number, y: number, lift: number) => Vec3, { color, points }: Figure, lift: number): void {
  for (let k = 1; k < points.length - 1; k += 2) {
    const [p, q, r, s] = [points[0], points[k], points[k + 1], points[Math.min(k + 2, points.length - 1)]].map(([x, y]) => at(x, y, lift));
    b.quad(p, q, r, s, color);
  }
}

/** Lo que sube cada capa sobre la de abajo. Menos, y a cien metros se mezclan. */
const STEP = 0.16;

/** Pinta un emblema con su chapa sobre una plancha. `reading` es hacia dónde se lee en el costado derecho; el otro lleva el suyo. */
export function stamp(b: ShipBuilder, emblem: number, panel: Panel, spot: readonly [number, number], reading: Vec3, size: number, lift: number, sides: readonly number[] = [1, -1]): void {
  const found = LIST[emblem - 1];
  if (!found) return;
  for (const at of places(panel, spot, reading, size, sides)) {
    // El canto rodea la chapa sin pasar por debajo: dos discos casi a la misma altura se pelearían de lejos.
    for (const figure of [...arc(found.rim, [0, 0], 1.13, 0.16, 0, 360, 16), round(found.plate, 0, 0, 1.05, 0, 16)]) paint(b, at, figure, lift);
    for (const figure of found.figures) paint(b, at, figure, lift + figure.over * STEP);
  }
}

/** Estrella suelta, sin chapa, del color que se quiera. */
export function starOn(b: ShipBuilder, panel: Panel, spot: readonly [number, number], size: number, color: number, lift: number): void {
  for (const at of places(panel, spot, v(0, 0, -1), size, [1, -1])) for (const figure of star(color, 0, 0, 1)) paint(b, at, figure, lift);
}
/** El emblema solo, de frente y sobre fondo transparente, para elegirlo. */
export function emblemPicture(emblem: number, width = 240, height = 150): HTMLCanvasElement {
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), found = LIST[emblem - 1], size = height * 0.33;
  canvas.width = width;
  canvas.height = height;
  if (!pen) return canvas;
  // Algo más arriba del centro, que debajo va el nombre.
  pen.translate(width / 2, height * 0.45);
  const fill = ({ color, points }: Figure): void => {
    pen.fillStyle = pen.strokeStyle = `#${color.toString(16).padStart(6, '0')}`;
    pen.beginPath();
    points.forEach(([x, y]) => pen.lineTo(x * size, -y * size));
    pen.closePath();
    pen.fill();
    pen.stroke();
  };
  if (!found) {
    pen.strokeStyle = 'rgba(200, 212, 240, 0.4)';
    pen.lineWidth = 3;
    pen.setLineDash([9, 8]);
    pen.beginPath();
    pen.arc(0, 0, size * 1.1, 0, Math.PI * 2);
    pen.stroke();
    return canvas;
  }
  for (const figure of [round(found.rim, 0, 0, 1.2, 0, 32), round(found.plate, 0, 0, 1.05, 0, 32), ...[...found.figures].sort((a, b) => a.over - b.over)]) fill(figure);
  return canvas;
}
export const EMBLEM_COUNT = LIST.length + 1;
