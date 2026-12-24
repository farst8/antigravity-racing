import type * as THREE from 'three';
import { seededRandom } from '../math/random';
import { clamp, lerp } from '../math/vec3';
import { packGeometry } from './packGeometry';

/** Trozo de una nave destruida: su malla, centrada en el origen, y dónde estaba en la nave entera. */
export interface WreckPiece {
  readonly geometry: THREE.BufferGeometry;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Media altura: a qué distancia del suelo descansa. */
  readonly rest: number;
}

/** Fracción de la envergadura a partir de la que un costado se puede arrancar, y del largo para la popa. */
const SIDE_CUT = 0.4;
const TAIL_CUT = 0.62;
/** Distancia al desgarro en la que el metal queda al rojo. */
const EMBER_REACH = 4.5;
/** Cuánto se dobla el costado que sigue unido, en radianes. */
const BENT = 0.34;
const STRUTS = 9;
/** Un trozo con menos caras que esto no merece volar aparte. */
const MIN_TRIANGLES = 24;

const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Ruido continuo en el espacio: vértices que coinciden se mueven igual y la chapa no se descose. */
function warp(seed: number): (x: number, y: number, z: number) => number {
  const random = seededRandom(seed);
  const waves = Array.from({ length: 5 }, (_, i) => ({
    x: (random() - 0.5) * 0.34 * (1 + i * 0.5), y: (random() - 0.5) * 0.34 * (1 + i * 0.5), z: (random() - 0.5) * 0.3 * (1 + i * 0.5), phase: random() * 6.28,
  }));
  return (x, y, z) => waves.reduce((sum, w) => sum + Math.sin(x * w.x + y * w.y + z * w.z + w.phase), 0) / waves.length;
}

/** Agrupa las caras que comparten vértices: cada ala, tobera o antena sale como una pieza. */
function findParts(position: ArrayLike<number>, index: ArrayLike<number>): Int32Array {
  const corners = new Map<string, number>(), parent: number[] = [];
  const root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const node = new Int32Array(position.length / 3);
  for (let i = 0; i < node.length; i++) {
    const key = `${Math.round(position[i * 3] * 20)},${Math.round(position[i * 3 + 1] * 20)},${Math.round(position[i * 3 + 2] * 20)}`;
    let id = corners.get(key);
    if (id === undefined) { id = parent.length; parent.push(id); corners.set(key, id); }
    node[i] = id;
  }
  for (let t = 0; t < index.length; t += 3) {
    const a = root(node[index[t]]);
    parent[root(node[index[t + 1]])] = a;
    parent[root(node[index[t + 2]])] = root(a);
  }
  const part = new Int32Array(index.length / 3);
  for (let t = 0; t < part.length; t++) part[t] = root(node[index[t * 3]]);
  return part;
}

interface Soup { positions: number[]; colors: number[]; uvs: number[] }
const createSoup = (): Soup => ({ positions: [], colors: [], uvs: [] });

/**
 * Convierte la malla de una nave en sus restos: el casco abollado y quemado con un costado arrancado y el otro
 * doblado, el costado suelto y la popa. El metal desgarrado queda al rojo, y las luces, apagadas.
 */
export function buildWreck(ship: THREE.BufferGeometry, seed: number): WreckPiece[] {
  const position = ship.getAttribute('position').array, color = ship.getAttribute('color').array, uv = ship.getAttribute('uv').array;
  const index = ship.getIndex()!.array, random = seededRandom(seed * 7919 + 17), torn = random() < 0.5 ? 1 : -1;
  const dent = warp(seed + 3), soot = warp(seed + 71);

  let span = 0, tail = 0;
  for (let i = 0; i < position.length; i += 3) { span = Math.max(span, Math.abs(position[i])); tail = Math.max(tail, position[i + 2]); }
  const cut = span * SIDE_CUT, stern = tail * TAIL_CUT;

  // Una pieza entera a un lado del corte va con ese lado; la que lo cruza se rasga cara a cara.
  const part = findParts(position, index), bounds = new Map<number, { min: number; max: number; back: number; count: number }>();
  for (let t = 0; t < part.length; t++) {
    let b = bounds.get(part[t]);
    if (!b) bounds.set(part[t], b = { min: Infinity, max: -Infinity, back: Infinity, count: 0 });
    b.count++;
    for (let k = 0; k < 3; k++) {
      const i = index[t * 3 + k] * 3, x = position[i] * torn;
      b.min = Math.min(b.min, x); b.max = Math.max(b.max, x); b.back = Math.min(b.back, position[i + 2]);
    }
  }
  const lost = new Set([...bounds].filter(([, b]) => b.count < 40 && random() < 0.3).map(([id]) => id));

  const soups = [createSoup(), createSoup(), createSoup()] as const;
  const add = (piece: number, x: number, y: number, z: number, r: number, g: number, b: number, a: number, u: number, w: number): void => {
    const s = soups[piece];
    s.positions.push(x, y, z); s.colors.push(r, g, b, a); s.uvs.push(u, w);
  };
  for (let t = 0; t < part.length; t++) {
    if (lost.has(part[t])) continue;
    const b = bounds.get(part[t])!;
    let cx = 0;
    for (let k = 0; k < 3; k++) cx += (position[index[t * 3 + k] * 3] * torn) / 3;
    const side = b.min > cut * 0.8 || (b.max > cut * 1.3 && cx > cut), aft = !side && b.back > stern && b.max < cut * 1.2;
    const piece = side ? 1 : aft ? 2 : 0;
    const scrape = random() < 0.13;
    for (let k = 0; k < 3; k++) {
      const i = index[t * 3 + k], c = i * 4;
      let x = position[i * 3], y = position[i * 3 + 1], z = position[i * 3 + 2];
      // Quemaduras: manchas de hollín sobre la pintura, más negras cerca del desgarro y a popa.
      const burn = smooth(-0.35, 0.4, soot(x * 1.6, y * 1.6, z * 1.6) + 0.55 * smooth(-10, tail, z) + 0.5 * smooth(cut * 0.4, cut, x * torn) - 0.1);
      const edge = Math.max(side || piece === 0 ? 1 - Math.abs(x * torn - cut) / EMBER_REACH : 0, aft ? 1 - Math.abs(z - stern) / EMBER_REACH : 0);
      const ember = b.max > cut * 1.3 || aft ? smooth(0.1, 1, edge) : 0;
      const keep = color[c + 3] === 0 ? 0.03 : lerp(0.62, 0.1, burn), bare = scrape ? 0.3 * (1 - burn * 0.6) : 0;
      const paint = (n: number, hot: number): number => lerp(color[c + n] * keep + bare * (n === 0 ? 1.15 : 1), hot, ember);
      // Abolladuras y, en el costado que sigue unido, la bisagra vencida.
      const push = 2.6 * dent(x, y, z), crush = 1 - 0.13 * smooth(-10, -tail, z);
      if (piece === 0 && -x * torn > cut) {
        const out = -x * torn - cut, sag = Math.sin(BENT) * out;
        x = -torn * (cut + out * Math.cos(BENT)); y -= sag; z += out * 0.16;
      }
      x += push * 0.7; y = y * 0.93 + push * 0.6; z = z * crush + 1.6 * dent(z, x, y);
      add(piece, x, y, z, paint(0, 1.7), paint(1, 0.36), paint(2, 0.05), 1 - ember, uv[i * 2], uv[i * 2 + 1]);
    }
  }

  // Largueros y tuberías que asoman por la herida, en el casco y en el costado arrancado.
  const strut = (piece: number, at: readonly [number, number, number], to: readonly [number, number, number], w: number): void => {
    const corner = (i: number, j: number, k: number): [number, number, number] => {
      const e = k ? to : at;
      return [e[0], e[1] + (i - 0.5) * w, e[2] + (j - 0.5) * w];
    };
    const faces = [[0, 0, 1, 0, 1, 1, 0, 1], [1, 0, 0, 0, 0, 1, 1, 1]];
    for (const [i0, j0, i1, j1] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]) {
      const q = [corner(i0, j0, 0), corner(i1, j1, 0), corner(i1, j1, 1), corner(i0, j0, 1)];
      for (const n of [0, 1, 2, 0, 2, 3]) {
        const hot = n >= 2 ? 1 : 0;
        add(piece, ...q[n], hot ? 1.5 : 0.05, hot ? 0.3 : 0.05, hot ? 0.04 : 0.055, hot ? 0 : 1, faces[0][n], faces[1][n]);
      }
    }
  };
  for (let n = 0; n < STRUTS; n++) {
    const z = lerp(-tail * 0.35, tail * 0.7, random()), y = 1.5 + random() * 4, length = 3 + random() * 7, lean = (random() - 0.5) * 4;
    strut(n % 3 === 2 ? 1 : 0, [torn * (cut + (n % 3 === 2 ? 2 : -4)), y, z], [torn * (cut + (n % 3 === 2 ? -length : length)), y + lean, z + lean], 0.5 + random() * 0.7);
  }

  return soups.filter((s, i) => i === 0 || s.positions.length / 9 >= MIN_TRIANGLES).map(({ positions, colors, uvs }) => {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    positions.forEach((p, i) => { low[i % 3] = Math.min(low[i % 3], p); high[i % 3] = Math.max(high[i % 3], p); });
    const [x, y, z] = low.map((l, i) => (l + high[i]) / 2);
    const centered = positions.map((p, i) => p - [x, y, z][i % 3]);
    return { geometry: packGeometry({ positions: centered, colors, uvs }, true), x, y, z, rest: Math.max(2, (high[1] - low[1]) * 0.38) };
  });
}
