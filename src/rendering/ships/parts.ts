import { Vec3, clamp } from '../../math/vec3';
import { PALETTE } from '../palette';
import type { Section, ShipBuilder } from './shipBuilder';
import { v } from './shipBuilder';

/** Piezas que comparten varias naves: alas, cuernos, cabinas y rejillas. */

/** Ala o aleta: borde de ataque y de salida en la raíz y en la punta, grosor en cada extremo y franjas de color a lo largo. */
export interface Blade {
  readonly root: readonly [front: Vec3, back: Vec3];
  readonly tip: readonly [front: Vec3, back: Vec3];
  readonly thick: readonly [root: number, tip: number];
  /** Hasta qué fracción de la envergadura llega cada color. La última, 1. */
  readonly bands: ReadonlyArray<readonly [upTo: number, color: number]>;
  readonly under: number;
  readonly edge?: number;
  /** Una sola, en el centro de la nave. */
  readonly single?: boolean;
}

/** Punto de un ala: `span` de la raíz a la punta, `chord` del ataque a la salida y `lift` sobre su plano. */
export function onBlade({ root, tip }: Blade, span: number, chord: number, lift = 0): Vec3 {
  const front = new Vec3().lerpVectors(root[0], tip[0], span), back = new Vec3().lerpVectors(root[1], tip[1], span);
  const normal = new Vec3().crossVectors(new Vec3().subVectors(root[1], root[0]), new Vec3().subVectors(tip[0], root[0])).normalize();
  return front.lerpVectors(front, back, chord).addScaled(normal, lift);
}

export function blade(b: ShipBuilder, spec: Blade): void {
  const { thick, bands, under, edge = PALETTE.metal, single = false } = spec;
  const face = (p: readonly [Vec3, Vec3, Vec3, Vec3], color: number): void => (single ? b.quad(...p, color) : b.both(...p, color));
  const at = (k: number, chord: number, side: number): Vec3 => onBlade(spec, k, chord, (side * (thick[0] + (thick[1] - thick[0]) * k)) / 2);
  let from = 0;
  for (const [to, color] of bands) {
    for (const [side, paint] of [[1, color], [-1, under]] as const) {
      face([at(from, 0, 0), at(from, 0.16, side), at(to, 0.16, side), at(to, 0, 0)], edge);
      face([at(from, 0.16, side), at(from, 1, side * 0.4), at(to, 1, side * 0.4), at(to, 0.16, side)], paint);
    }
    face([at(from, 1, 0.4), at(from, 1, -0.4), at(to, 1, -0.4), at(to, 1, 0.4)], PALETTE.dark);
    from = to;
  }
  // Punta cerrada.
  face([at(1, 0, 0), at(1, 0.16, 1), at(1, 1, 0.4), at(1, 1, -0.4)], under);
  face([at(1, 0, 0), at(1, 1, -0.4), at(1, 0.16, -1), at(1, 0, 0)], under);
}

/** Punto de un cuerno: sitio, semiancho y semialto. */
export type HornPoint = readonly [x: number, y: number, z: number, w: number, h: number];

/** Pieza curva que sigue varios puntos, con sección de `sides` caras, y su simétrica. */
export function horn(b: ShipBuilder, path: readonly HornPoint[], sides: number, color: (segment: number, face: number) => number, target = b.mesh): void {
  const points = path.map(([x, y, z]) => v(x, y, z));
  const rings = path.map(([, , , w, h], i) => {
    const along = new Vec3().subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
    const across = new Vec3().crossVectors(v(0, 1, 0), along).normalize(), up = new Vec3().crossVectors(along, across);
    return Array.from({ length: sides }, (_, k) => {
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      return new Vec3().copy(points[i]).addScaled(across, Math.sin(a) * w).addScaled(up, Math.cos(a) * h);
    });
  });
  const mirror = (p: Vec3): Vec3 => v(-p.x, p.y, p.z);
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
    const n = (k + 1) % sides, [p, q, r, s] = [rings[i][k], rings[i + 1][k], rings[i + 1][n], rings[i][n]];
    target.quad(p, q, r, s, color(i, k));
    target.quad(mirror(p), mirror(s), mirror(r), mirror(q), color(i, k));
  }
}

/** Cabina facetada: del parabrisas a la cola, con montantes. */
export interface Canopy {
  readonly z: readonly [front: number, back: number];
  /** Altura de la base delante y detrás. */
  readonly base: readonly [front: number, back: number];
  readonly width: number;
  readonly height: number;
  readonly frame: number;
  /** Carenado posterior: lomo y costados. */
  readonly cowl: readonly [top: number, side: number];
  /** Fracción del largo en que acaba el cristal. */
  readonly glazed?: number;
  /** Con valor, una cabina a cada lado, a esa distancia del centro. */
  readonly x?: number;
}

export function canopy(b: ShipBuilder, { z: [front, back], base: [low, rear], width: w, height: h, frame, cowl, glazed = 0.62, x = 0 }: Canopy): void {
  const at = (t: number, grow: number, wide: number, lift = 0): Section => {
    const y = low + (rear - low) * t;
    return { z: front + (back - front) * t, outline: [[0, y + h * grow + lift], [w * 0.52 * wide, y + h * grow * 0.93 + lift], [w * wide + lift, y - 0.4]] };
  };
  const mid = glazed * 0.52;
  const parts = [at(0, 0.04, 0.42), at(mid - 0.02, 0.8, 0.86), at(mid, 0.84, 0.88, 0.3), at(mid + 0.05, 0.92, 0.92, 0.3), at(mid + 0.07, 0.9, 0.92), at(glazed, 1, 1), at(glazed + 0.01, 1, 1, 0.35), at(glazed + 0.07, 0.98, 1, 0.35), at(1, 0.45, 0.5)];
  const paint = (seg: number, strip: number): number => {
    if (seg === 1 || seg === 2 || seg === 3 || seg === 5 || seg === 6) return frame;
    if (seg === 7) return cowl[strip];
    return seg === 0 ? (strip ? PALETTE.cockpit : PALETTE.cockpitLight) : strip ? PALETTE.cockpitDeep : PALETTE.cockpit;
  };
  if (x) b.pods(parts, x, paint);
  else b.loft(parts, paint);
}

/** Rejilla: `n` láminas seguidas hacia la popa, sobre un fondo oscuro. Con `x` en 0, una sola en el centro. */
export function louvres(b: ShipBuilder, x: number, y: number, z: number, n: number, step: number, w: number, color: number, slope = 0): void {
  for (let i = 0; i < n; i++) {
    b.boxes(x, y - i * slope, z + i * step, w, 0.8, step * 0.42, color);
    b.boxes(x, y - 0.35 - i * slope, z + (i + 0.5) * step, w * 0.94, 0.5, step * 0.5, PALETTE.dark);
  }
}

/** Boca de aire rectangular que mira al frente: marco, hueco y álabes. */
export function intake(b: ShipBuilder, x: number, y: number, z: number, w: number, h: number, frame: number, vanes = 3): void {
  b.boxes(x, y + h / 2 + 0.4, z, w + 1.6, 0.8, 2.4, frame);
  b.boxes(x, y - h / 2 - 0.4, z, w + 1.6, 0.8, 2.4, frame);
  for (const side of [-1, 1]) b.boxes(x + side * (w / 2 + 0.4), y, z, 0.8, h, 2.4, frame);
  b.boxes(x, y, z + 0.9, w, h, 0.4, PALETTE.dark);
  for (let i = 1; i <= vanes; i++) b.boxes(x, y - h / 2 + (h * i) / (vanes + 1), z + 0.2, w, 0.35, 1.2, PALETTE.metalDark);
}

/** Tobera en ranura con su carcasa y álabes verticales. La luz la ponen los efectos. */
export function slot(b: ShipBuilder, x: number, y: number, z: number, half: number, radius: number, frame: number): void {
  b.boxes(x, y + radius + 0.6, z - 2.6, half * 2 + 2.4, 1.2, 6, frame);
  b.boxes(x, y - radius - 0.6, z - 2.6, half * 2 + 2.4, 1.2, 6, PALETTE.metalDark);
  for (const side of [-1, 1]) b.boxes(x + side * (half + 0.6), y, z - 2.6, 1.2, radius * 2, 6, PALETTE.metal);
  b.boxes(x, y, z - 4, half * 2, radius * 2, 0.6, PALETTE.dark);
  const fins = clamp(Math.round(half), 1, 5);
  for (let i = 1; i <= fins; i++) b.boxes(x - half + (2 * half * i) / (fins + 1), y, z - 1.8, 0.35, radius * 2, 3.4, PALETTE.metalDark);
}

/** Media luna plana: arco de elipse que se afila en las dos puntas, inclinado hacia arriba por fuera. */
export interface Crescent {
  /** Centro del arco, en la nave derecha. */
  readonly center: Vec3;
  readonly radius: number;
  /** Cuánto se alarga a lo largo de la nave. */
  readonly stretch: number;
  readonly width: number;
  readonly thick: number;
  /** Medio ángulo que abarca e inclinación, en radianes. */
  readonly sweep: number;
  readonly tilt: number;
}

/** Punto de la media luna: `t` de -1 (punta delantera) a 1, `inward` del filo exterior al interior y `lift` sobre su plano. */
export function onCrescent({ center, radius, stretch, width, sweep, tilt }: Crescent, t: number, inward: number, lift = 0): Vec3 {
  const a = t * sweep, out = Math.cos(a) * radius - width * inward * (1 - t * t) ** 0.8;
  return v(center.x + out * Math.cos(tilt) - lift * Math.sin(tilt), center.y + out * Math.sin(tilt) + lift * Math.cos(tilt), center.z + Math.sin(a) * radius * stretch);
}

export function crescent(b: ShipBuilder, spec: Crescent, segments: number, edge: number, top: (segment: number) => number, under: number): void {
  for (let i = 0; i < segments; i++) {
    const t0 = (i / segments) * 2 - 1, t1 = ((i + 1) / segments) * 2 - 1, h = spec.thick / 2;
    const at = (t: number, inward: number, side: number): Vec3 => onCrescent(spec, t, inward, side * h * (1 - t * t) ** 0.5);
    for (const side of [1, -1]) {
      b.both(at(t0, 0, 0), at(t0, 0.3, side), at(t1, 0.3, side), at(t1, 0, 0), edge);
      b.both(at(t0, 0.3, side), at(t0, 1, side * 0.6), at(t1, 1, side * 0.6), at(t1, 0.3, side), side > 0 ? top(i) : under);
    }
    b.both(at(t0, 1, 0.6), at(t0, 1, -0.6), at(t1, 1, -0.6), at(t1, 1, 0.6), PALETTE.dark);
  }
}

/** Media esfera facetada, de `rows` filas y `n` caras, y su simétrica si no está en el centro. */
export function bubble(b: ShipBuilder, [x, y, z]: readonly [number, number, number], [rx, ry, rz]: readonly [number, number, number], n: number, rows: number, color: (row: number, face: number) => number): void {
  const at = (row: number, i: number): Vec3 => {
    const up = (row / rows) * Math.PI * 0.5, a = ((i + 0.5) / n) * Math.PI * 2;
    return v(x + Math.sin(a) * Math.cos(up) * rx, y + Math.sin(up) * ry, z - Math.cos(a) * Math.cos(up) * rz);
  };
  for (let row = 0; row < rows; row++) for (let i = 0; i < n; i++) {
    const face = [at(row, i), at(row, i + 1), at(row + 1, i + 1), at(row + 1, i)] as const;
    if (x) b.both(...face, color(row, i));
    else b.quad(...face, color(row, i));
  }
}

/** Cristal de una burbuja: claro arriba y delante, hondo en la base. */
export const bubbleGlass = (row: number, face: number): number => (row === 0 ? PALETTE.cockpitDeep : (row + face) % 3 === 0 ? PALETTE.cockpitLight : PALETTE.cockpit);

/** Medio contorno de un lomo redondo sobre panza plana. */
export const dome = (w: number, h: number, bottom = -2.4): Section['outline'] => [
  [0, h], [w * 0.38, h * 0.94], [w * 0.7, h * 0.74], [w * 0.92, h * 0.42], [w, 0.8], [w * 0.8, bottom], [0, bottom - 0.4],
];

const span = (p: Vec3, q: Vec3): number => new Vec3().subVectors(q, p).length();
/** Punto entre otros dos. */
export const between = (p: Vec3, q: Vec3, t: number): Vec3 => new Vec3().lerpVectors(p, q, t);
/** Aclara u oscurece un color. */
export function shade(color: number, k: number): number {
  const part = (shift: number): number => Math.min(255, Math.round(((color >> shift) & 255) * k)) << shift;
  return part(16) | part(8) | part(0);
}

/** Mezcla de dos colores: `t` en 0 da el primero y en 1, el segundo. */
export const blend = (from: number, to: number, t: number): number =>
  [16, 8, 0].reduce((sum, bit) => sum | (Math.round(((from >> bit) & 255) * (1 - t) + ((to >> bit) & 255) * t) << bit), 0);

/** Plancha: a (0,0), b (1,0), c (1,1) y d (0,1). */
export type Panel = readonly [Vec3, Vec3, Vec3, Vec3];

/** Planchas que ya vienen con la cara de fuera a la vista, y no hay que adivinar cuál es. */
const facing = new WeakSet<Panel>();
export const faced = (panel: Panel): Panel => { facing.add(panel); return panel; };

/** Punto de una plancha, levantado `lift` hacia fuera de la nave. */
export function onPanel(panel: Panel, u: number, w: number, lift = 0): Vec3 {
  const [a, p, c, d] = panel;
  const near = new Vec3().lerpVectors(a, p, u), far = new Vec3().lerpVectors(d, c, u), at = near.lerpVectors(near, far, w);
  const normal = new Vec3().crossVectors(new Vec3().subVectors(c, a), new Vec3().subVectors(d, p)).normalize();
  const outward = facing.has(panel) || normal.x * at.x + normal.y * (at.y - 3) + normal.z * at.z * 0.12 >= 0 ? 1 : -1;
  return at.addScaled(normal, lift * outward);
}

/** Zona de una plancha, de 0 a 1 en cada sentido. */
export type Area = readonly [u0: number, w0: number, u1: number, w1: number];

/** Planchas cuya piel se hizo a trozos (`bent`): lo que se pinta en ellas también va a trozos, para que siga la curva. */
const bending = new WeakSet<Panel>();
export const bent = (panel: Panel): Panel => { bending.add(panel); return panel; };
/** Lo que se tuerce una plancha: lo que se separan sus dos diagonales. */
const twist = ([a, p, c, d]: Panel): number => Math.hypot(a.x + c.x - p.x - d.x, a.y + c.y - p.y - d.y, a.z + c.z - p.z - d.z) / 4;
/** En cuántos trozos de lado hay que partir esa parte de una plancha torcida para que cada uno quede casi plano. */
const pieces = (panel: Panel, share: number): number => Math.min(6, Math.max(1, Math.ceil(Math.sqrt((twist(panel) * share) / 0.05))));

/** Recuadro pintado sobre una plancha. */
export function patch(b: ShipBuilder, panel: Panel, [u0, w0, u1, w1]: Area, color: number, lift = 0.14, single = false): void {
  const n = bending.has(panel) ? pieces(panel, Math.abs((u1 - u0) * (w1 - w0))) : 1, at = (i: number, k: number): Vec3 => onPanel(panel, u0 + ((u1 - u0) * i) / n, w0 + ((w1 - w0) * k) / n, lift);
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const face = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)] as const;
    if (single) b.quad(...face, color);
    else b.both(...face, color);
  }
}

/** Junta: el contorno de un recuadro, con líneas de `width` unidades. */
export function seam(b: ShipBuilder, panel: Panel, [u0, w0, u1, w1]: Area, width: number, color: number, lift = 0.14): void {
  const du = width / span(panel[0], panel[1]), dw = width / span(panel[0], panel[3]);
  patch(b, panel, [u0, w0, u1, w0 + dw], color, lift);
  patch(b, panel, [u0, w1 - dw, u1, w1], color, lift);
  patch(b, panel, [u0, w0 + dw, u0 + du, w1 - dw], color, lift);
  patch(b, panel, [u1 - du, w0 + dw, u1, w1 - dw], color, lift);
}

/** Remaches planos por el borde de una plancha: `n` por cada lado largo y `m` por cada corto, a `margin` del canto. */
export function rivets(b: ShipBuilder, panel: Panel, n: number, m: number, margin: number, color: number, size = 0.7): void {
  const du = size / span(panel[0], panel[1]), dw = size / span(panel[0], panel[3]);
  const dot = (u: number, w: number): void => patch(b, panel, [u - du / 2, w - dw / 2, u + du / 2, w + dw / 2], color, 0.2);
  for (let i = 0; i < n; i++) for (const w of [margin, 1 - margin]) dot(margin + ((1 - 2 * margin) * i) / (n - 1), w);
  for (let i = 1; i <= m; i++) for (const u of [margin, 1 - margin]) dot(u, margin + ((1 - 2 * margin) * i) / (m + 1));
}

/** Viga chata que perfila el canto entre dos planchas, como el marco de una cabina. */
export const frame = (b: ShipBuilder, points: readonly Vec3[], size: number, color: number): void => {
  for (let i = 0; i < points.length - 1; i++) b.beam(points[i], points[i + 1], size, size * 0.8, color);
};

/** Tobera negra de ocho caras, con fondo. Una sola: la simétrica se pide aparte. */
export function darkNozzle(b: ShipBuilder, x: number, y: number, z: number, radius: number): void {
  const { dark, metalDark, hullDark } = PALETTE;
  b.turned(x, y, [[z - 6, radius], [z - 5, radius * 1.24], [z - 1.4, radius * 1.34], [z, radius * 1.08], [z - 2.4, radius * 0.84], [z - 2.4, 0.05]], 8,
    (seg, face) => (seg < 2 ? (face % 2 ? hullDark : 0x20242f) : seg === 2 ? metalDark : dark), false);
}

/** Piel tendida entre filas de puntos, de proa a popa, y su simétrica. Cada fila lleva los mismos puntos, del lomo a la panza. */
export function skin(b: ShipBuilder, rows: ReadonlyArray<readonly Vec3[]>, color: (row: number, strip: number) => number): void {
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < rows[i].length - 1; k++) {
    b.both(rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1], color(i, k));
  }
}

/** Como `skin`, pero las planchas torcidas van a trozos: si no, se doblan por una diagonal y se comen lo que lleven pintado. */
export function bentSkin(b: ShipBuilder, rows: ReadonlyArray<readonly Vec3[]>, color: (row: number, strip: number) => number): void {
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < rows[i].length - 1; k++) patch(b, bent([rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]]), [0, 0, 1, 1], color(i, k), 0);
}

/** Aleta de plancha: cuatro esquinas de su cara de fuera y grosor hacia dentro. */
export function slabFin(b: ShipBuilder, corners: Panel, thick: number, outer: number, inner: number, rim: number): void {
  const back = corners.map((p) => v(p.x - thick, p.y, p.z)) as unknown as Panel;
  b.both(...corners, outer);
  b.both(back[3], back[2], back[1], back[0], inner);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    b.both(corners[i], back[i], back[j], corners[j], rim);
  }
}

/** Trazos de cada letra en una rejilla de 2 de ancho por 4 de alto; los puntos seguidos se unen y la barra levanta el pincel. */
const LETTERS: Readonly<Record<string, string>> = {
  A: '04 01 10 21 24|02 22', B: '00 04 24 22 02|12 10 00', C: '20 00 04 24', D: '00 04 14 23 21 10 00', E: '20 00 04 24|02 12', F: '20 00 04|02 12',
  G: '20 00 04 24 22 12', H: '00 04|20 24|02 22', I: '10 14', J: '20 24 04 03', K: '00 04|20 02 24', L: '00 04 24', M: '04 00 12 20 24', N: '04 00 24 20',
  O: '00 04 24 20 00', P: '04 00 20 22 02', R: '04 00 20 22 02 24', S: '20 00 02 22 24 04', T: '00 20|10 14', U: '00 04 24 20',
  Q: '00 04 24 20 00|13 24', V: '00 14 20', W: '00 04 12 24 20', X: '00 24|20 04', Y: '00 12 20|12 14', Z: '00 20 04 24',
};

/** Rótulo de casco en letra de trazo. `right` y `down` miden una cuarta parte del alto de la letra. */
export function lettering(b: ShipBuilder, text: string, origin: Vec3, right: Vec3, down: Vec3, color: number): void {
  const at = (x: number, y: number): Vec3 => new Vec3().copy(origin).addScaled(right, x).addScaled(down, y);
  const stroke = (x0: number, y0: number, x1: number, y1: number): void => {
    const length = Math.hypot(x1 - x0, y1 - y0), dx = ((x1 - x0) / length) * 0.27, dy = ((y1 - y0) / length) * 0.27;
    b.quad(at(x0 - dx - dy, y0 - dy + dx), at(x1 + dx - dy, y1 + dy + dx), at(x1 + dx + dy, y1 + dy - dx), at(x0 - dx + dy, y0 - dy - dx), color);
  };
  [...text].forEach((sign, i) => {
    // Tildes: la letra y su marca llegan por separado.
    const [letter, tilde] = sign.normalize('NFD');
    for (const line of LETTERS[letter].split('|')) {
      const points = line.split(' ').map((p) => [Number(p[0]) + i * 2.9, Number(p[1])] as const);
      for (let k = 0; k < points.length - 1; k++) stroke(...points[k], ...points[k + 1]);
    }
    if (tilde === '\u0303') stroke(i * 2.9 + 0.3, -0.9, i * 2.9 + 1.7, -0.9);
    else if (tilde) stroke(i * 2.9 + 0.8, -0.7, i * 2.9 + 1.5, -1.4);
  });
}

/**
 * Marca pintada sobre una plancha, centrada en (u, w): dorsal si son cifras, rótulo si son letras. `reading` es el sentido de
 * lectura en el costado derecho y `size`, un cuarto del alto. El otro costado lleva la suya, legible también desde fuera.
 */
export function mark(b: ShipBuilder, text: string, panel: Panel, [u, w]: readonly [number, number], reading: Vec3, size: number, color: number, sides: readonly number[] = [1, -1], lift = 0.26): void {
  for (const side of sides) {
    const own = panel.map((p) => v(p.x * side, p.y, p.z)) as unknown as Panel, at = onPanel(own, u, w, lift);
    const normal = new Vec3().subVectors(onPanel(own, u, w, 1), onPanel(own, u, w)).normalize();
    const right = side > 0 ? new Vec3().copy(reading) : v(reading.x, -reading.y, -reading.z);
    right.addScaled(normal, -right.dot(normal)).normalize();
    const down = new Vec3().crossVectors(right, normal).scale(size), digits = Number(text) >= 0;
    right.scale(size);
    at.addScaled(right, -(text.length * (digits ? 2.7 : 2.9) - 0.8) / 2).addScaled(down, -2);
    if (digits) b.number(text, at, right, down, color);
    else lettering(b, text, at, right, down, color);
  }
}

/** Damero: pinta las casillas alternas de una zona, `n` a lo largo de `u` y `m` a lo largo de `w`. */
export function checks(b: ShipBuilder, panel: Panel, [u0, w0, u1, w1]: Area, n: number, m: number, color: number, lift = 0.16): void {
  const du = (u1 - u0) / n, dw = (w1 - w0) / m;
  for (let i = 0; i < n; i++) for (let k = i % 2; k < m; k += 2) patch(b, panel, [u0 + i * du, w0 + k * dw, u0 + (i + 1) * du, w0 + (k + 1) * dw], color, lift);
}

/** Cadena de goma que tapa una arista: cinta negra con eslabones más claros. */
export function tread(b: ShipBuilder, from: Vec3, to: Vec3, links: number, width: number, color: number): void {
  b.beam(from, to, width, width * 0.6, PALETTE.dark);
  for (let i = 0; i < links; i++) b.beam(between(from, to, (i + 0.25) / links), between(from, to, (i + 0.65) / links), width * 0.8, width * 0.86, color);
}

/** Reactor negro moleteado: tambor de caras alternas y campana estriada. Uno solo: el simétrico se pide aparte. */
export function drumNozzle(b: ShipBuilder, x: number, y: number, z: number, radius: number): void {
  const [coal, soot] = [0x3d3f47, 0x23252c];
  b.turned(x, y, [[z - 11, radius * 0.92], [z - 10.4, radius * 1.16], [z - 7.6, radius * 1.16], [z - 4.8, radius * 1.16], [z - 4.4, radius * 0.9], [z - 3.6, radius * 0.94], [z, radius * 1.24], [z - 2.2, radius * 0.9], [z - 2.4, 0.05]], 10,
    (seg, face) => (seg > 5 ? PALETTE.dark : seg === 5 ? (face % 2 ? 0x4a4c55 : 0x2c2e36) : seg === 3 || seg === 4 ? soot : (face + seg) % 2 ? coal : soot), false);
}

/** Cuña de pintura que apunta a proa: llamas, rayas de tigre. `u` va de la base a la punta y puede curvarse `bend` en `w`. */
export function tongue(b: ShipBuilder, panel: Panel, [u0, w0]: readonly [number, number], [u1, w1]: readonly [number, number], width: number, color: number, lift = 0.18): void {
  const m = (t: number, side: number): Vec3 => {
    const swell = width * (t < 0.5 ? 1 : (1 - t) * 2) * 0.5, bend = Math.sin(t * Math.PI) * width * 0.35;
    return onPanel(panel, u0 + (u1 - u0) * t, w0 + (w1 - w0) * t + bend + side * swell, lift);
  };
  b.both(m(0, -1), m(0.5, -1), m(0.5, 1), m(0, 1), color);
  b.both(m(0.5, -1), m(1, 0), m(1, 0), m(0.5, 1), color);
}
