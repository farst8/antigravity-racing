import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import type { Rib } from './forms';
import { body, cell, glazing, patchThrough, slab } from './forms';
import type { Panel } from './parts';
import { blade, faced, horn, mark, onPanel, patch, rivets, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

/** Ejes de las dos mitades: el motor a estribor y el caza a babor. */
const ENGINE = 15.6, FIGHTER = -12.8;

const NOZZLES: readonly Nozzle[] = [
  { x: ENGINE, y: 6, z: 33.4, radius: 4.1 },
  { x: FIGHTER - 2.5, y: 5.2, z: 15.4, radius: 1.6 },
  { x: FIGHTER + 2.5, y: 5.2, z: 15.4, radius: 1.6 },
];

/** Blanco y rojo de carreras, con el metal a la vista. */
const PAINT: Paint = { hull: 0xdcdee4, hullDeep: 0x9b9faa, hullLight: 0xf3f4f7, accent: 0xd8352b };

/** Costilla de cuadrado con las esquinas redondeadas, centrada a la altura 6. */
const drum = (z: number, w: number, h: number): Rib =>
  [z, [0, 6 + h], [w * 0.6, 6 + h], [w * 0.9, 6 + h * 0.86], [w, 6 + h * 0.52], [w, 6 - h * 0.52], [w * 0.9, 6 - h * 0.86], [w * 0.6, 6 - h], [0, 6 - h]];

/** Tubo grueso con codo por delante y punta pintada por detrás. */
function stack(b: ShipBuilder, x: number, y: number, up: readonly [number, number], accent: number): void {
  const { metal, metalDark } = PALETTE, [dx, dy] = up;
  const along = (z: number, out: number, r: number): [number, number, number, number, number] => [x + dx * out, y + dy * out, z, r, r];
  horn(b, [along(5.4, -2, 1.3), along(5.6, -0.6, 1.35), along(6.8, 0, 1.4), along(8.6, 0, 1.45)], 6, (i, k) => ((i + k) % 2 ? 0x9a7a64 : 0x84664f));
  horn(b, [along(8.4, 0, 1.5), along(8.5, 0, 1.85), along(17.6, 0, 1.85), along(17.7, 0, 1.6)], 6, (i, k) => (i === 1 ? (k % 2 ? metal : shade(metal, 0.86)) : metalDark));
  horn(b, [along(17.5, 0, 1.75), along(20, 0.1, 1.7), along(27.4, 0.5, 0.35)], 6, (_, k) => (k % 2 ? accent : shade(accent, 0.86)));
}

/** El motor, montado sobre su propio eje. */
function engine({ hullLight, accent }: Paint): ShipBuilder {
  const b = new ShipBuilder(), { metal, metalDark, dark, white } = PALETTE;
  const wine = shade(accent, 0.72), steel = 0xb4b9c4, iron = 0x5b5f69, bronze = 0x94703f, amber = 0xe0a62c;
  // Toma cuadrada con álabes, labio plateado y capó.
  const cowl = body(b, [
    drum(-16.6, 4.3, 3.7), drum(-19.4, 4.7, 4.1), drum(-19.8, 5.4, 4.8), drum(-13.4, 6.8, 6), drum(-13, 6.95, 6.15), drum(-3.6, 7.3, 6.4), drum(3, 7, 6.2),
  ], (i, k) => (i === 0 ? 0x1a1c22 : i < 3 ? (k === 0 ? hullLight : k < 3 ? steel : k === 3 ? shade(steel, 0.92) : iron) : i === 3 ? metalDark : k === 0 ? accent : k < 3 ? shade(accent, 0.92) : k === 3 ? shade(accent, 0.86) : wine), undefined, iron);
  b.quad(v(-4.4, 9.6, -16.8), v(4.4, 9.6, -16.8), v(4.4, 2.4, -16.8), v(-4.4, 2.4, -16.8), dark);
  for (let i = 0; i < 3; i++) b.boxes(0.7 + i * 1.4, 6, -17.6, 0.6, 7.2, 1.8, i % 2 ? 0x6f7480 : 0x888d99);
  patch(b, cell(cowl, 2, 0), [0.3, 0, 0.42, 0.42], iron);
  // Capó: trampillas, rejillas, dorsal en placa blanca y marcas ámbar.
  for (const [i, box] of [[4, [0.24, 0, 0.62, 0.7]], [5, [0.1, 0.1, 0.9, 0.96]]] as const) seam(b, cell(cowl, i, 0), box, 0.2, wine);
  for (let i = 0; i < 5; i++) patch(b, cell(cowl, 5, 0), [0.26 + i * 0.1, 0, 0.31 + i * 0.1, 0.62], 0x3a1512);
  const cheek = cell(cowl, 4, 3), [p, q, r, s] = cheek;
  const plate: Panel = [onPanel([p, q, r, s], 0.26, -0.24), onPanel(cheek, 0.86, -0.24), onPanel(cheek, 0.86, 1.1), onPanel(cheek, 0.26, 1.1)];
  patch(b, plate, [0, 0.06, 1, 0.94], white, 0.24);
  patch(b, plate, [0.08, 0, 0.92, 1], white, 0.24);
  mark(b, '53', plate, [0.5, 0.5], v(0, 0, -1), 1.24, 0x14161c, [1, -1], 0.36);
  for (let i = 0; i < 3; i++) patch(b, cell(cowl, 2, 3), [0.66 + i * 0.1, 0.24, 0.72 + i * 0.1, 0.76], amber);
  rivets(b, cell(cowl, 5, 3), 3, 0, 0.1, wine, 0.4);
  seam(b, cell(cowl, 5, 3), [0.3, 0.06, 0.94, 0.94], 0.2, wine);

  // Mecánica a la vista, tambor, zuncho de bronce y campana.
  b.turned(0, 6, [[3, 5], [5, 5.4], [5.4, 4.8], [9, 4.8], [9.4, 5.5], [12, 5.5], [12.4, 4.7], [16.4, 4.7]], 12, (i, k) => (i % 2 ? 0x3d4049 : (k + i) % 3 ? iron : 0x767b87));
  b.greebles([0.4, 3.4], [3.6, 9], 10.6, 5, 53, [metalDark, 0x767b87, 0x8a6b3c]);
  b.greebles([0.4, 3], [12.4, 16], 10.4, 2, 91, [iron, metal, 0x8a6b3c]);
  for (const side of [1]) for (const [y, z] of [[8.6, 4.6], [5.4, 5], [3, 11], [8, 14]] as const) b.boxes(side * 5, y, z, 1.6, 1.8, 2.6, z > 10 ? bronze : iron);
  b.turned(0, 6, [[16.2, 5.2], [17, 6], [20.4, 6.1], [20.8, 5.7], [21.4, 6.1], [24, 5.6]], 12, (i, k) => (i === 2 || i === 3 ? metalDark : k % 4 === 0 ? 0x868c9a : metal));
  b.turned(0, 6, [[24, 5.3], [26, 5]], 12, (_, k) => (k % 2 ? bronze : 0x7c5c33));
  b.turned(0, 6, [[26, 4.1], [26.8, 4.4], [29, 4.9], [33.4, 4.9], [30, 3.9], [30, 0.05]], 12, (i, k) => (i > 3 ? dark : i === 3 ? 0x2a2c33 : i ? (k % 2 ? 0x565a65 : 0x6e7380) : iron));
  b.lamp(0, 6, 30.2, 5, 5, 0.3, 0xff7a24);

  // Tubos: uno grueso arriba, otro en el costado de fuera y dos finos que salen del capó.
  stack(b, 0, 12.9, [0, 1], accent);
  stack(b, 7, 5.6, [1, 0], accent);
  b.turned(0, 11.4, [[5, 2.6], [5.6, 2.6]], 10, () => metalDark);
  b.pipe([v(2.9, 11, 2.6), v(2.9, 11.6, 5.4), v(2.4, 11.4, 8.4), v(3.1, 10.8, 10.4), v(3.1, 10.6, 13)], 0.9, 0x7d828e);
  // Patín.
  b.boxes(0, -1, -5, 4.4, 1.6, 6, iron);
  slab(b, [v(0, -1.6, -9.6), v(3.2, -1.6, -9.6), v(4.6, -1.6, -8), v(4.6, -1.6, -1.8), v(3.2, -1.6, -0.2), v(0, -1.6, -0.2)], v(0, -1.6, 0), [0x6a707d, iron, 0x4a4f5b]);
  return b;
}

/** El caza del piloto, montado sobre su propio eje. */
function fighter({ hull, hullDeep, hullLight, accent }: Paint): ShipBuilder {
  const b = new ShipBuilder(), { metalDark, dark, white } = PALETTE;
  const wine = shade(accent, 0.74), iron = 0x5b5f69, amber = 0xe08a24;
  const rows = body(b, [
    [-33.5, [0, 4.2], [1.4, 4], [1.9, 3], [1.4, 1.5], [0, 1.4]],
    [-28.4, [0, 5.9], [2, 5.6], [3.3, 3.7], [2.6, 0.8], [0, 0.6]],
    [-25, [0, 6.8], [2.4, 6.4], [4, 4.1], [3.2, 0.4], [0, 0.2]],
    [-15, [0, 7.8], [3.2, 7.2], [5.1, 4.6], [4.2, 0.1], [0, 0]],
    [-8, [0, 8.6], [3.4, 7.9], [5.6, 5], [4.9, 0.2], [0, 0]],
    [2, [0, 8.6], [3.2, 8], [6, 5.2], [5.2, 0.6], [0, 0.2]],
    [9, [0, 7.8], [2.8, 7.4], [5.2, 5.2], [4.6, 1.6], [0, 1]],
    [11, [0, 7.4], [2.6, 7], [4.8, 5.2], [4.3, 2.2], [0, 1.8]],
  ], (i, k) => (k === 3 ? iron : i < 2 ? (k === 2 ? wine : k ? shade(accent, 0.9) : accent) : i === 6 ? metalDark : k === 0 ? (i === 3 ? hull : hullLight) : k === 1 ? (i === 5 ? accent : hull) : i > 3 ? shade(accent, 0.84) : shade(hull, 0.84)), accent, 0x24262d);
  // Pintura: el morro muerde el blanco en diagonal, y el dorsal va delante de la cabina.
  const at = (i: number, k: number, u: number, w: number): ReturnType<typeof v> => onPanel(cell(rows, i, k), u, w, 0.14);
  b.both(at(2, 1, 0, 0), at(2, 1, 0.1, 0), at(2, 1, 0.42, 1), at(2, 1, 0, 1), accent);
  b.both(at(2, 2, 0, 0), at(2, 2, 0.42, 0), at(2, 2, 0.2, 1), at(2, 2, 0, 1), wine);
  b.both(at(4, 1, 0.3, 0), at(4, 1, 0.62, 0), at(4, 1, 0.94, 1), at(4, 1, 0.62, 1), accent);
  mark(b, '53', cell(rows, 0, 0), [0.64, 0], v(-1, 0, 0), 0.74, white, [1], 0.2);
  seam(b, cell(rows, 3, 1), [0.1, 0.1, 0.6, 0.9], 0.16, hullDeep);
  patch(b, cell(rows, 3, 1), [0.66, 0.2, 0.86, 0.5], metalDark);
  patch(b, cell(rows, 2, 2), [0.5, 0.3, 0.66, 0.44], 0xe0a62c);

  // Cabina ámbar y el carenado blanco que la sigue hasta los motores.
  glazing(b, [
    [-26.6, [0, 6.8], [1.2, 6.7], [1.8, 6.2]],
    [-24.4, [0, 7.9], [1.7, 7.5], [2.6, 6.4]],
    [-18.6, [0, 10.6], [2.2, 9.9], [3.4, 7]],
    [-17.6, [0, 10.9], [2.3, 10.2], [3.5, 7.1]],
    [-10.4, [0, 12], [2.5, 11.3], [3.7, 7.8]],
  ], { tint: amber, frame: 0x51555f, size: 0.7, posts: [4], opaque: (i) => (i === 0 ? 0x51555f : i === 2 ? 0x51555f : undefined) });
  const hump = body(b, [
    [-10.4, [0, 12.1], [2.6, 11.4], [3.8, 7.9]],
    [-5.4, [0, 12], [2.7, 11.3], [4, 7.8]],
    [2, [0, 10.8], [2.4, 10.2], [3.7, 7.6]],
    [10, [0, 8.4], [1.9, 8], [3, 7]],
  ], (i, k) => (i === 2 ? (k ? wine : accent) : k ? hull : hullLight), undefined, iron);
  mark(b, '53', cell(hump, 1, 1), [0.24, 0.5], v(0, 0, -1), 0.62, 0x14161c, [1, -1], 0.2);
  seam(b, cell(hump, 0, 0), [0.2, 0.1, 0.9, 0.8], 0.16, hullDeep);
  // Tomas de los costados: caja roja con la boca negra.
  const ear = body(b, [
    [-8.4, [4.4, 5.6], [6.2, 5], [6.6, 2.4], [5.6, 1.1], [4.4, 1.2], [4.4, 5.6]],
    [-6.6, [4.4, 6.4], [6.8, 5.6], [7.4, 2.2], [6, 0.7], [4.4, 0.7], [4.4, 6.4]],
    [0, [4.4, 6.3], [6.9, 5.5], [7.4, 2.3], [6, 0.8], [4.4, 0.8], [4.4, 6.3]],
    [7, [4.4, 5.8], [5.6, 5.2], [5.8, 2.6], [5, 1.4], [4.4, 1.4], [4.4, 5.8]],
  ], (i, k) => (i === 1 ? (k === 0 ? hull : k === 1 ? accent : wine) : k === 0 ? accent : k === 1 ? shade(accent, 0.92) : wine), 0x14161c);
  patch(b, cell(ear, 1, 1), [0.44, 0, 0.8, 1], hull);
  mark(b, 'OFFSET', cell(ear, 2, 1), [0.46, 0.46], v(0, 0, -1), 0.34, white, [1, -1], 0.18);
  for (let i = 0; i < 4; i++) b.boxes(5.6, 1.9 + i * 0.86, -8.4, 1.9, 0.26, 0.7, 0x767b87);

  // Canards en los dos lados; el ala de atrás, solo por fuera, que por dentro va el puente.
  blade(b, { root: [v(3.6, 2.9, -26), v(4.6, 2.9, -19.4)], tip: [v(9.8, 2.2, -21), v(9.8, 2.2, -18.2)], thick: [0.9, 0.4], bands: [[0.82, hullLight], [1, accent]], under: hullDeep, edge: hull });
  const wing: Panel = [v(-6, 3.2, 0.4), v(-5, 3.2, 10.6), v(-11.6, 2, 12.4), v(-11.6, 2, 8)];
  slab(b, wing, v(0, -0.6, 0), [hullLight, hullDeep, hull], true);
  const out = (u: number, w: number, lift: number): ReturnType<typeof v> => onPanel(faced(wing), u, w, lift);
  for (const lift of [0.12, -0.12]) b.quad(out(0, 0.8, lift), out(1, 0.8, lift), out(1, 1, lift), out(0, 1, lift), accent);
  // Derivas en V.
  const fin: Panel = [v(3.2, 7.6, 0.6), v(3.2, 7.6, 9), v(6, 13.4, 13), v(6, 13.4, 9.6)];
  slab(b, fin, v(-0.5, 0.2, 0), [hull, hull, accent]);
  for (const area of [[0, 0, 0.22, 1], [0.22, 0.84, 1, 1]] as const) patchThrough(b, fin, area, accent, 0.54);

  // Motores menudos, patín y bisagras del puente.
  b.turned(2.5, 5.2, [[9, 1.9], [11.2, 2.15], [12.2, 2.2], [15.4, 1.75], [13.6, 1.4], [13.6, 0.05]], 12, (i, k) => (i > 2 ? dark : i === 2 ? (k % 2 ? 0x565a65 : 0x6e7380) : i ? 0x94703f : iron));
  b.boxes(0, -0.8, -16, 4, 1.8, 6, iron);
  slab(b, [v(0, -1.6, -20.4), v(3, -1.6, -20.4), v(4.3, -1.6, -18.8), v(4.3, -1.6, -13), v(3, -1.6, -11.4), v(0, -1.6, -11.4)], v(0, -1.6, 0), [0x6a707d, iron, 0x4a4f5b]);
  slats(b, cell(rows, 3, 3), [0.2, 0.2, 0.8, 0.7], 4);
  return b;
}

/**
 * Offset Drift, n.º 53, según la lámina del usuario (en ella manda la vista 3D: las otras no coinciden): un caza rojo y blanco a
 * babor, un motor descomunal a estribor y, entre los dos, un puente de celosía con las mangueras al aire.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), steel = 0x7f848f, iron = 0x5b5f69;
  b.graft(engine(livery), ENGINE);
  b.graft(fighter(livery), FIGHTER);
  const [near, far] = [ENGINE - 5.2, FIGHTER + 5.6], bar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, size: number, color = steel): void => b.beam(v(x0, y0, z0), v(x1, y1, z1), size, size, color, color, false);
  /** Altura de los dos largueros en un punto del puente: por el motor abre más. */
  const top = (t: number): number => 10 - 2.6 * t, low = (t: number): number => 2.4 + 0.6 * t, x = (t: number): number => near + (far - near) * t;
  for (const z of [4.6, 12.2]) {
    bar(near, top(0), z, far, top(1), z, 1.1, 0x9298a4);
    bar(near, low(0), z, far, low(1), z, 1.1, steel);
    for (let i = 0; i < 4; i++) {
      const t = 0.08 + i * 0.22, next = t + 0.22;
      bar(x(t), i % 2 ? top(t) : low(t), z, x(next), i % 2 ? low(next) : top(next), z, 0.6);
      if (z < 10) bar(x(t), i % 2 ? low(t) : top(t), z, x(next), i % 2 ? top(next) : low(next), z, 0.6, iron);
      bar(x(next), top(next), z, x(next), low(next), z, 0.6);
    }
    for (const [t, y] of [[0, top(0)], [0, low(0)], [1, top(1)], [1, low(1)]] as const) {
      b.box(x(t), y, z, 2.6, 2.4, 2.4, iron, steel);
      b.box(x(t) + (t ? 0.4 : -0.4), y, z, 1, 1.1, 3, 0x3d4049);
    }
  }
  for (let i = 0; i < 4; i++) {
    const t = 0.08 + i * 0.22, next = t + 0.22;
    for (const at of [top, low]) {
      bar(x(t), at(t), 4.6, x(next), at(next), 12.2, 0.6);
      if (at === top) bar(x(t), at(t), 12.2, x(next), at(next), 4.6, 0.6, iron);
      bar(x(t), at(t), 4.6, x(t), at(t), 12.2, 0.6);
    }
  }
  // Mangueras: una roja por delante, colgando, y otra negra por detrás.
  const hose = (z: number, sag: number, color: number): void => {
    const points = Array.from({ length: 6 }, (_, i) => v(x(i / 5), low(i / 5) - 0.4 - Math.sin((i / 5) * Math.PI) * sag, z + Math.sin((i / 5) * Math.PI * 2) * 0.8));
    b.pipe(points, 0.7, color, false);
  };
  hose(3.2, 2.2, shade(livery.accent, 0.8));
  hose(14, 2.8, 0x2c2e36);
  return b.finish();
}

export const DESFASE: ShipDesign = { nozzles: NOZZLES, flame: 0xffa050, paint: PAINT, build };
