import * as THREE from 'three';
import { valueNoise } from '../math/noise';
import { seededRandom } from '../math/random';
import { Vec3, clamp } from '../math/vec3';
import { MeshBuilder } from './meshBuilder';
import type { Pool } from './monuments/monument';
import type { Flood, RockLight } from './rock';
import { RockBuilder } from './rock';

/** Punto del trazado en planta, con su altura, lo que la calzada pasa de la anchura corriente y lo que cuelga su borde de abajo si va inclinada. */
export type PathPoint = readonly [x: number, z: number, y: number, extra: number, dip: number];

/** Sitio donde las paredes se cierran sobre la pista. */
export interface Narrows { readonly x: number; readonly z: number; readonly reach: number; readonly squeeze: number }

/** Escalón del cañón: a qué distancia de la pista empieza, cuánto se recorta su borde y altura de su cima sobre el río. */
interface Terrace { readonly from: number; readonly ragged: number; readonly top: number }

/**
 * Cada escalón solo deja sitio a los tramos que pasan por debajo de su cima. Donde la pista va más alta, la roca sigue
 * por debajo: por eso las rectas de arriba corren sobre la meseta y cada caída se asoma a un borde.
 */
const TERRACES: readonly Terrace[] = [
  { from: 860, ragged: 620, top: 240 },
  { from: 1080, ragged: 760, top: 760 },
  { from: 1380, ragged: 900, top: 1420 },
  { from: 1800, ragged: 1100, top: 2080 },
  { from: 2300, ragged: 1300, top: 2820 },
  { from: 2900, ragged: 1600, top: 3560 },
];
/** Cima de la meseta, sobre el río. */
export const RIM = TERRACES[TERRACES.length - 1].top;
/** Mesetas sueltas que se levantan por encima de todo, lejos de la pista. */
const MONUMENT = { top: 4900, from: 2700, above: 0.63 } as const;
/** Playa: lo que queda por encima del agua. */
const BANK = 46;
/** La roca nunca se acerca más que esto al eje de la pista, y queda al menos esto por debajo si la pista le pasa por encima. */
const KEEP_CLEAR = 560;
const HEADROOM = 240;
/** Donde la calzada se ensancha, las paredes se apartan lo mismo y un poco más, para que el derrubio de su pie tampoco la pise. */
const STAND_BACK = 1.3;
const CELL = 185;
const MARGIN = 6300;
/** La llanura que sigue más allá del relieve, hasta perderse en la bruma. */
const PLAIN = 30000;
/** Lejos de la pista las cimas llanas se juntan en losas de este número de celdas. */
const COARSE = 4;
const COARSE_FROM = 2600;
/** Perfil de cada escarpe, de abajo arriba: fracción de altura y cuánto sobresale. Un derrubio, dos cortados y sus repisas. */
const PROFILE = [[0, 210], [0.2, 90], [0.24, 58], [0.58, 34], [0.62, 6], [0.97, 0], [1, -14]] as const;
const CHUNKS = 14;

const RIVER = { half: 330, sway: 620, bends: 9 } as const;
/** Rayo hacia el sol: pasos, cada vez más largos, y cuánto se difumina el borde de la sombra. */
const SHADE = { first: 170, growth: 1.28, steps: 15, soft: 70, spread: 0.045 } as const;

const broad = valueNoise(11), medium = valueNoise(12), fine = valueNoise(13), roughness = valueNoise(14), homes = valueNoise(15), lonely = valueNoise(16);

/** Meandros: el río sigue la pista pasando de un lado a otro por debajo. */
function riverPath(path: readonly PathPoint[]): Array<readonly [number, number]> {
  const n = path.length;
  return path.map(([x, z], i) => {
    const [ax, az] = path[(i + n - 1) % n], [bx, bz] = path[(i + 1) % n], d = Math.hypot(bx - ax, bz - az) || 1;
    const off = RIVER.sway * Math.sin((i / n) * Math.PI * 2 * RIVER.bends);
    return [x + ((bz - az) / d) * off, z - ((bx - ax) / d) * off] as const;
  });
}

export interface CanyonGround {
  readonly rock: readonly RockBuilder[];
  /** Ventanas de las casas excavadas en los cortados. */
  readonly windows: MeshBuilder;
  /** Bordes altos con buena vista: sitio para torres y balizas. */
  readonly perches: readonly THREE.Vector3[];
  /** La luz del sol, con las sombras de este relieve. */
  readonly light: RockLight;
  /** Altura del terreno en un punto. */
  heightAt(x: number, z: number): number;
}

/** Lo que cada tema decide de la luz del sol. */
export type Sunlight = Omit<RockLight, 'reaches'>;

const WINDOW_LIGHTS = [0xffc070, 0xffa850, 0xffd9a0, 0xff8a4a, 0x8fe8f0] as const;

/**
 * Cañón escalonado alrededor de la pista: cada escalón es una meseta recortada por ruido, con paredes verticales de
 * verdad en vez de un relieve estirado. El contorno sale de recorrer una rejilla y cortar cada celda por donde la pasa.
 * @param level altura del río; @param pools claros redondos, llenos hasta la misma altura
 */
export function raiseCanyon(path: readonly PathPoint[], level: number, narrows: readonly Narrows[], floods: readonly Flood[], sunlight: Sunlight, pools: readonly Pool[] = []): CanyonGround {
  const xs = path.map((p) => p[0]), zs = path.map((p) => p[1]);
  const x0 = Math.min(...xs) - MARGIN, z0 = Math.min(...zs) - MARGIN;
  const nx = Math.ceil((Math.max(...xs) + MARGIN - x0) / CELL) + 1, nz = Math.ceil((Math.max(...zs) + MARGIN - z0) / CELL) + 1;
  const count = nx * nz, layers = TERRACES.length;
  const river = riverPath(path.filter(([, , y]) => y - level < TERRACES[3].top));
  /** Distancia en planta a la pista, y a los tramos que no caben por encima de cada escalón. */
  const away = new Float32Array(count), water = new Float32Array(count), shape = new Float32Array(count), open = TERRACES.map(() => new Float32Array(count));
  const lowest = path.map(([, , y, , dip]) => { const t = TERRACES.findIndex(({ top }) => y - dip - level < top + HEADROOM); return t < 0 ? layers : t; });
  const nearest = new Float64Array(layers + 1);
  for (let j = 0, i = 0; j < nz; j++) for (let k = 0; k < nx; k++, i++) {
    const x = x0 + k * CELL, z = z0 + j * CELL;
    nearest.fill(Infinity);
    for (let p = 0; p < path.length; p++) {
      const extra = path[p][3] * STAND_BACK, square = (path[p][0] - x) ** 2 + (path[p][1] - z) ** 2, t = lowest[p];
      const d = extra ? Math.max(0, Math.sqrt(square) - extra) ** 2 : square;
      if (d < nearest[t]) nearest[t] = d;
    }
    for (const pool of pools) nearest[0] = Math.min(nearest[0], Math.max(0, Math.hypot(pool.x - x, pool.z - z) - pool.radius) ** 2);
    // Lo que estorba a un escalón estorba también a los de encima.
    for (let t = 0, best = Infinity; t <= layers; t++) {
      best = Math.min(best, nearest[t]);
      if (t < layers) open[t][i] = Math.sqrt(best); else away[i] = Math.sqrt(best);
    }
    let wet = Infinity;
    for (const [px, pz] of river) wet = Math.min(wet, (px - x) ** 2 + (pz - z) ** 2);
    for (const pool of pools) wet = Math.min(wet, Math.max(0, Math.hypot(pool.x - x, pool.z - z) - pool.radius) ** 2);
    water[i] = Math.sqrt(wet);
    shape[i] = broad(x / 3100, z / 3100) * 0.52 + medium(x / 1250, z / 1250) * 0.32 + fine(x / 520, z / 520) * 0.16 - 0.5;
  }
  /** Lo dentro (positivo) o fuera que está cada nodo de un escalón. */
  const fieldOf = (t: number): Float32Array => Float32Array.from({ length: count }, (_, i) => {
    if (t < 0) return Math.min(water[i] - RIVER.half - shape[i] * 420, 900);
    const x = x0 + (i % nx) * CELL, z = z0 + Math.floor(i / nx) * CELL;
    if (t === layers) return Math.min(away[i] - MONUMENT.from + shape[i] * 900, (lonely(x / 2300, z / 2300) - MONUMENT.above + shape[i] * 0.16) * 4200);
    const { from, ragged } = TERRACES[t], d = Math.min(open[t][i], 9000);
    const near = narrows.reduce((k, n) => k + n.squeeze * Math.exp(-(((x - n.x) ** 2 + (z - n.z) ** 2) / n.reach ** 2)), 1);
    return Math.min(d * near + shape[i] * 2 * ragged - from, (d - KEEP_CLEAR - t * 45) * 1.5);
  });
  const fields = [fieldOf(-1), ...TERRACES.map((_, t) => fieldOf(t)), fieldOf(layers)], tops = [BANK, ...TERRACES.map((t) => t.top), MONUMENT.top];
  // Un escalón nunca asoma por fuera del que tiene debajo, ni con el derrubio de su pie.
  for (let f = 2; f < fields.length; f++) for (let i = 0; i < count; i++) fields[f][i] = Math.min(fields[f][i], fields[f - 1][i] - 290);

  const heights = new Float32Array(count).fill(level);
  fields.forEach((field, f) => { for (let i = 0; i < count; i++) if (field[i] > 0) heights[i] = level + tops[f]; });
  const heightAt = (x: number, z: number): number => {
    const k = Math.round((x - x0) / CELL), j = Math.round((z - z0) / CELL);
    return k < 0 || j < 0 || k >= nx || j >= nz ? level + RIM : heights[j * nx + k];
  };
  const { toSun } = sunlight, ahead = Math.hypot(toSun.x, toSun.z), climb = toSun.y / ahead;
  const light: RockLight = {
    ...sunlight,
    reaches(x, y, z) {
      let free = 1;
      for (let i = 0, d = SHADE.first as number; i < SHADE.steps && free > 0; i++, d *= SHADE.growth) {
        const over = y + d * climb - heightAt(x + (toSun.x / ahead) * d, z + (toSun.z / ahead) * d);
        free = Math.min(free, 0.5 + over / (SHADE.soft + d * SHADE.spread));
      }
      return Math.max(0, free);
    },
  };

  const chunks = Array.from({ length: CHUNKS }, () => new RockBuilder(floods, light)), windows = new MeshBuilder(), perches: THREE.Vector3[] = [], random = seededRandom(404);
  const sand = new THREE.Color(0x9a6440), clay = new THREE.Color(0x6a3220), tone = new THREE.Color();
  const paint = (x: number, z: number): THREE.Color => tone.copy(sand).multiplyScalar(0.62 + 0.62 * medium(x / 700, z / 700)).lerp(clay, fine(x / 900, z / 900) * 0.6);
  const node = (i: number, top: number, f: number): Vec3 =>
    // Lejos, llano del todo: así las losas grandes casan con las celdas de al lado.
    new Vec3(x0 + (i % nx) * CELL, top + (away[i] > COARSE_FROM - 400 ? 0 : (roughness(i * 0.37, f * 5.1) - 0.5) * (f === 0 ? 34 : 46)), z0 + Math.floor(i / nx) * CELL);

  fields.forEach((field, f) => {
    const top = level + tops[f], low = level + (f === 0 ? -60 : tops[f - 1] - 24), above = fields[f + 1] as Float32Array | undefined;
    const slope = (i: number, step: number): number => (field[Math.min(count - 1, i + step)] - field[Math.max(0, i - step)]);
    interface Cut { readonly x: number; readonly z: number; readonly ox: number; readonly oz: number }
    /** Punto del borde entre dos nodos, con la dirección hacia fuera. */
    const cutAt = (i: number, j: number): Cut => {
      const t = field[i] / (field[i] - field[j]), gx = slope(i, 1) * (1 - t) + slope(j, 1) * t, gz = slope(i, nx) * (1 - t) + slope(j, nx) * t, g = Math.hypot(gx, gz) || 1;
      const ax = x0 + (i % nx) * CELL, az = z0 + Math.floor(i / nx) * CELL, bx = x0 + (j % nx) * CELL, bz = z0 + Math.floor(j / nx) * CELL;
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, ox: -gx / g, oz: -gz / g };
    };
    const row = ({ x, z, ox, oz }: Cut, r: number): Vec3 => {
      const [h, out] = PROFILE[r], bump = f === 0 ? 0 : (roughness(x / 170 + r * 7.3, z / 170 + r * 3.1) - 0.5) * 84 * (r === 0 ? 1.6 : 1), o = (f === 0 ? out * 0.4 : out) + bump;
      return new Vec3(x + ox * o, low + (top - low) * h, z + oz * o);
    };
    /** ¿Tapa el escalón siguiente esta cima? */
    const buried = (i: number): boolean => above !== undefined && above[i] >= 260;
    const merged = new Uint8Array(count);
    for (let j = 0; j + COARSE < nz; j += COARSE) for (let k = 0; k + COARSE < nx; k += COARSE) {
      let plain = true, seen = false;
      for (let b = 0; b <= COARSE && plain; b++) for (let c = 0; c <= COARSE; c++) {
        const i = (j + b) * nx + k + c;
        if (field[i] <= 0 || away[i] < COARSE_FROM) { plain = false; break; }
        seen ||= !buried(i);
      }
      if (!plain) continue;
      for (let b = 0; b < COARSE; b++) for (let c = 0; c < COARSE; c++) merged[(j + b) * nx + k + c] = 1;
      if (!seen) continue;
      const a = j * nx + k, ring = [a, a + COARSE * nx, a + COARSE * nx + COARSE, a + COARSE];
      chunks[clamp(Math.floor((k / nx) * CHUNKS), 0, CHUNKS - 1)].face(ring.map((i) => node(i, top, f)), paint(x0 + (k + 2) * CELL, z0 + (j + 2) * CELL));
    }
    for (let j = 0; j < nz - 1; j++) for (let k = 0; k < nx - 1; k++) {
      const a = j * nx + k;
      if (merged[a]) continue;
      const ring = [a, a + nx, a + nx + 1, a + 1], inside = ring.map((i) => field[i] > 0);
      if (!inside.some(Boolean)) continue;
      const far = Math.min(...ring.map((i) => away[i]));
      const builder = chunks[clamp(Math.floor((k / nx) * CHUNKS), 0, CHUNKS - 1)];
      const outline: Array<{ readonly cut: Cut | null; readonly at: Vec3 }> = [];
      ring.forEach((i, c) => {
        const n = ring[(c + 1) % 4];
        if (inside[c]) outline.push({ cut: null, at: node(i, top, f) });
        if (inside[c] !== inside[(c + 1) % 4]) { const cut = inside[c] ? cutAt(i, n) : cutAt(n, i); outline.push({ cut, at: row(cut, PROFILE.length - 1) }); }
      });
      if (ring.some((i) => !buried(i))) {
        paint(x0 + (k + 0.5) * CELL, z0 + (j + 0.5) * CELL);
        for (let p = 1; p < outline.length - 1; p++) builder.face([outline[0].at, outline[p].at, outline[p + 1].at], tone);
      }
      // Paredes entre dos cortes seguidos.
      outline.forEach(({ cut: from }, p) => {
        const { cut: to } = outline[(p + 1) % outline.length];
        if (!from || !to) return;
        const rows = PROFILE.map((_, r) => [row(from, r), row(to, r)] as const);
        for (let r = 0; r < rows.length - 1; r++) builder.face([rows[r][0], rows[r][1], rows[r + 1][1], rows[r + 1][0]]);
        if (f >= 2 && f <= 4 && homes(from.x / 1500, from.z / 1500) > 0.62) carveHomes(windows, rows[2], rows[3], random);
        if (f >= 4 && f <= layers && far < 3600 && random() < 0.035) perches.push(new THREE.Vector3(from.x - from.ox * 90, top, from.z - from.oz * 90));
      });
    }
  });
  // La llanura: cuatro faldones alrededor del relieve, a la altura de la meseta.
  const x1 = x0 + (nx - 1) * CELL, z1 = z0 + (nz - 1) * CELL, y = level + RIM, plain = chunks[0];
  for (const [ax, az, bx, bz] of [[x0 - PLAIN, z0 - PLAIN, x1 + PLAIN, z0], [x0 - PLAIN, z1, x1 + PLAIN, z1 + PLAIN], [x0 - PLAIN, z0, x0, z1], [x1, z0, x1 + PLAIN, z1]] as const) {
    plain.face([new Vec3(ax, y, az), new Vec3(ax, y, bz), new Vec3(bx, y, bz), new Vec3(bx, y, az)], tone.copy(sand).multiplyScalar(0.9));
  }
  return { rock: chunks, windows, perches, light, heightAt };
}

/** Filas de ventanas encendidas en un cortado, entre su borde de abajo y el de arriba. */
function carveHomes(out: MeshBuilder, [a0, b0]: readonly [Vec3, Vec3], [a1, b1]: readonly [Vec3, Vec3], random: () => number): void {
  const wide = Math.hypot(b0.x - a0.x, b0.z - a0.z), tall = a1.y - a0.y, nx = -(b0.z - a0.z) / (wide || 1), nz = (b0.x - a0.x) / (wide || 1);
  const at = (u: number, v: number): Vec3 => new Vec3(
    (a0.x + (b0.x - a0.x) * u) * (1 - v) + (a1.x + (b1.x - a1.x) * u) * v + nx * 5, a0.y + tall * v,
    (a0.z + (b0.z - a0.z) * u) * (1 - v) + (a1.z + (b1.z - a1.z) * u) * v + nz * 5);
  for (let y = 26; y < tall - 40; y += 62) for (let x = 14; x < wide - 24; x += 44) {
    if (random() < 0.5) continue;
    const u0 = x / wide, u1 = (x + 17) / wide, v0 = y / tall, v1 = (y + 26) / tall;
    out.quad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), WINDOW_LIGHTS[Math.floor(random() ** 1.6 * WINDOW_LIGHTS.length)]);
  }
}
