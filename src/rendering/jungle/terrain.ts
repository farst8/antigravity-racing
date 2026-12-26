import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { clamp, lerp } from '../../math/vec3';
import type { Track } from '../../track/track';
import { createFrame } from '../../track/track';
import { PALETTE } from '../palette';
import { point } from '../roadShape';
import { brushMaterial } from './brush';
import type { JungleLand, Roof } from './land';

/** Un punto del hueco por el que pasa la pista: en planta, con su altura, lo que ocupa a cada lado y hasta dónde baja. */
export interface Passage {
  readonly s: number;
  readonly x: number;
  readonly z: number;
  readonly y: number;
  /** Lo más bajo y lo más alto de la sección. */
  readonly low: number;
  readonly high: number;
  readonly reach: number;
  /** Hacia la izquierda, en planta. */
  readonly leftX: number;
  readonly leftZ: number;
  readonly bend: number;
  /** Dentro de una cueva: el terreno pasa por encima. */
  readonly buried: boolean;
  /** Bajo una bóveda de selva: no se ve nada de lo que hay fuera. */
  readonly roofed: boolean;
}

const PASSAGE_STEP = 170;

export function passagesOf(track: Track, roofs: readonly Roof[] = []): Passage[] {
  const f = createFrame(), out: Passage[] = [], roofed = roofs.map(({ from, to }) => [track.fromPlan(from), track.fromPlan(to)] as const);
  for (let s = 0; s < track.length; s += PASSAGE_STEP) {
    const { pos: { x, y, z }, halfWidth, bend, basis: { left } } = track.sample(s, f), flat = Math.hypot(left.x, left.z) || 1;
    let low = Infinity, high = -Infinity, reach = 0;
    for (let k = -4; k <= 4; k++) {
      const p = point(f, (k / 4) * halfWidth, 0);
      low = Math.min(low, p.y);
      high = Math.max(high, p.y);
      reach = Math.max(reach, Math.hypot(p.x - x, p.z - z));
    }
    out.push({ s, x, z, y, low, high, reach, leftX: left.x / flat, leftZ: left.z / flat, bend, buried: track.isCovered(s), roofed: roofed.some(([from, to]) => s > from && s < to) });
  }
  return out;
}

const CELL = 270;
/** Hasta dónde llega el relieve fino, y cuánto crecen después las celdas hasta perderse en la bruma. */
const MARGIN = 5200;
const STRETCH = 1.55;
const BEYOND = 8;
const CHUNK = 14;
/** Peso de la pista en la altura del suelo: cuanto mayor, más suave. */
const SPREAD = 1100;
/** El suelo nunca se acerca más que esto a la parte de abajo de la calzada. */
const HEADROOM = 130;
/** Si también se corre por debajo, cabe además la cámara. */
const HEADROOM_UNDER = 330;
/** Montañas del fondo. */
const HILLS = { from: 4200, over: 9000, top: 2300 } as const;
/** Desnivel entre una copa y la de al lado en la selva lejana. */
const CROWNS = 230;
/** Lo que se aparta el terreno del eje de una cueva, y lo que la cueva sigue hacia arriba. */
const CAVE = { aside: 330, below: 220, above: 900 } as const;

/** Bocas de cueva: hasta dónde, detrás de ellas y a los lados, manda la montaña, y qué tramo de pista de delante se olvida. */
const MOUTH = { deep: 3200, aside: 2100, before: 3200 } as const;

interface Mouth { readonly x: number; readonly z: number; /** Hacia dentro. */ readonly inX: number; readonly inZ: number }
function mouthsOf(track: Track): Mouth[] {
  const f = createFrame();
  return track.zones.tunnels.flatMap(({ start, length }) => [[start, 1], [start + length, -1]].map(([s, way]) => {
    const { pos, basis: { forward } } = track.sample(track.wrap(s), f), flat = Math.hypot(forward.x, forward.z) || 1;
    return { x: pos.x, z: pos.z, inX: (forward.x / flat) * way, inZ: (forward.z / flat) * way };
  }));
}

const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Lo que mide sobre el terreno el dibujo de la maleza. */
const BRUSH_TILE = 760;

/** Suelo de la selva: un relieve de caras planas que sigue a la pista por debajo y se levanta en laderas a los lados. */
export class Terrain {
  readonly group = new THREE.Group();
  readonly passages: readonly Passage[];
  private readonly xs: number[];
  private readonly zs: number[];
  private readonly heights: Float32Array;
  /** Distancia de cada nodo al borde de la pista. */
  private readonly rooms: Float32Array;

  /** @param level altura del agua */
  constructor(track: Track, private readonly level: number, land: JungleLand) {
    const passages = this.passages = passagesOf(track, land.roofs);
    const lines = (at: (p: Passage) => number): number[] => {
      const from = Math.min(...passages.map(at)) - MARGIN, to = Math.max(...passages.map(at)) + MARGIN, n = Math.ceil((to - from) / CELL);
      const out = Array.from({ length: n + 1 }, (_, i) => from + i * CELL);
      for (let i = 0, step = CELL * STRETCH; i < BEYOND; i++, step *= STRETCH) { out.unshift(out[0] - step); out.push(out[out.length - 1] + step); }
      return out;
    };
    this.xs = lines((p) => p.x);
    this.zs = lines((p) => p.z);
    const { xs, zs } = this, nx = xs.length, nz = zs.length, { seed, drop, relief, slopes } = land;
    const broad = valueNoise(seed), medium = valueNoise(seed + 1), fine = valueNoise(seed + 2), ridge = valueNoise(seed + 3), far = valueNoise(seed + 4), grains = valueNoise(seed + 6);
    const mouths = mouthsOf(track);
    this.heights = new Float32Array(nx * nz);
    this.rooms = new Float32Array(nx * nz);
    for (let j = 0, i = 0; j < nz; j++) for (let k = 0; k < nx; k++, i++) {
      const x = xs[k], z = zs[j];
      // Detrás de la boca de una cueva, el terreno no tiene que dejar sitio a la pista que hay delante de ella.
      const behind = mouths.filter((m) => { const dx = x - m.x, dz = z - m.z, deep = dx * m.inX + dz * m.inZ; return deep > 0 && deep < MOUTH.deep && Math.abs(dx * m.inZ - dz * m.inX) < MOUTH.aside; });
      let sum = 0, weight = 0, cap = Infinity, room = Infinity;
      for (const p of passages) {
        const square = (p.x - x) ** 2 + (p.z - z) ** 2, w = 1 / (square + SPREAD * SPREAD) ** 2, edge = Math.max(0, Math.sqrt(square) - p.reach);
        sum += p.low * w;
        weight += w;
        if (p.buried) continue;
        room = Math.min(room, edge);
        if (behind.some((m) => Math.hypot(p.x - m.x, p.z - m.z) < MOUTH.before)) continue;
        cap = Math.min(cap, p.low - (p.bend < -1 ? HEADROOM_UNDER : HEADROOM) + slopes.steep * Math.max(0, edge - 60));
      }
      const bumps = (broad(x / 2300, z / 2300) - 0.5) * 1.1 + (medium(x / 900, z / 900) - 0.5) * 0.65 + (fine(x / 380, z / 380) - 0.5) * 0.25;
      const wall = slopes.top * smooth(slopes.from, slopes.from + 2300, room) * smooth(0.34, 0.68, ridge(x / 3600, z / 3600));
      const hills = HILLS.top * smooth(HILLS.from, HILLS.over, room) * (0.25 + far(x / 6100, z / 6100));
      // Lejos ya no se plantan árboles: el propio suelo hace el bulto de las copas.
      const crowns = CROWNS * (grains(i * 0.61, i * 0.23) - 0.5) * smooth(2600, 4800, room);
      let h = sum / weight - drop + bumps * relief * 2 + wall + hills + crowns;
      if (land.shape) h = land.shape(x, z, h, room);
      this.heights[i] = Math.min(h, cap);
      this.rooms[i] = room;
    }
    this.mesh(land);
  }

  private at(field: Float32Array, x: number, z: number): number {
    const { xs, zs } = this, nx = xs.length;
    const cell = (line: number[], v: number): number => clamp(Math.floor((v - line[BEYOND]) / CELL) + BEYOND, 0, line.length - 2);
    const k = cell(xs, x), j = cell(zs, z), u = clamp((x - xs[k]) / (xs[k + 1] - xs[k]), 0, 1), v = clamp((z - zs[j]) / (zs[j + 1] - zs[j]), 0, 1), a = j * nx + k;
    return lerp(lerp(field[a], field[a + 1], u), lerp(field[a + nx], field[a + nx + 1], u), v);
  }

  /** Altura del suelo. */
  heightAt(x: number, z: number): number { return this.at(this.heights, x, z); }
  /** A cuánto queda el borde de la pista, en planta. */
  roomAt(x: number, z: number): number { return this.at(this.rooms, x, z); }
  /** Cuánto cae el suelo por cada unidad en planta. */
  slopeAt(x: number, z: number): number {
    const d = CELL * 0.5, h = this.heightAt(x, z);
    return Math.max(Math.abs(this.heightAt(x + d, z) - h), Math.abs(this.heightAt(x - d, z) - h), Math.abs(this.heightAt(x, z + d) - h), Math.abs(this.heightAt(x, z - d) - h)) / d;
  }

  private mesh({ soil, seed }: JungleLand): void {
    const { xs, zs, heights, rooms, level } = this, nx = xs.length, nz = zs.length, count = nx * nz;
    const positions = new Float32Array(count * 3), colors = new Float32Array(count * 4);
    const mud = new THREE.Color(soil.mud), moss = new THREE.Color(soil.moss), grass = new THREE.Color(soil.grass), rock = new THREE.Color(soil.rock), light = new THREE.Color(soil.rockLight), tone = new THREE.Color(), stone = new THREE.Color();
    const patches = valueNoise(seed + 5), grains = valueNoise(seed + 6), spill = [new THREE.Color(PALETTE.edgeLeft), new THREE.Color(PALETTE.edgeRight)];
    for (let j = 0, i = 0; j < nz; j++) for (let k = 0; k < nx; k++, i++) {
      const h = heights[i], around = [k > 0 ? i - 1 : i, k < nx - 1 ? i + 1 : i, j > 0 ? i - nx : i, j < nz - 1 ? i + nx : i];
      const fall = Math.max(...around.map((n) => Math.abs(heights[n] - h))) / CELL, patch = patches(xs[k] / 640, zs[j] / 640), grain = grains(i * 0.37, i * 0.73);
      tone.copy(moss).lerp(grass, smooth(0.3, 0.75, patch)).lerp(mud, 1 - smooth(20, 210, h - level));
      stone.copy(rock).lerp(light, grain * grain);
      tone.lerp(stone, smooth(0.8, 1.5, fall)).multiplyScalar(0.78 + 0.44 * grain);
      if (rooms[i] < 900) {
        // Junto a la pista, el suelo coge algo de la luz de sus bordes.
        const p = this.nearest(xs[k], zs[j]), side = (xs[k] - p.x) * p.leftX + (zs[j] - p.z) * p.leftZ;
        tone.lerp(spill[side > 0 ? 0 : 1], 0.13 * (1 - rooms[i] / 900) ** 2);
      }
      positions.set([xs[k], h, zs[j]], i * 3);
      colors.set([tone.r, tone.g, tone.b, 1], i * 4);
    }
    const place = new THREE.BufferAttribute(positions, 3), paint = new THREE.BufferAttribute(colors, 4), material = brushMaterial(BRUSH_TILE);
    const caves = this.passages.filter((p) => p.buried);
    /** ¿Pasa esta cara por dentro de la cueva? */
    const hollow = (corners: readonly number[]): boolean => {
      const x = (positions[corners[0] * 3] + positions[corners[1] * 3] + positions[corners[2] * 3]) / 3, z = (positions[corners[0] * 3 + 2] + positions[corners[1] * 3 + 2] + positions[corners[2] * 3 + 2]) / 3;
      const low = Math.min(...corners.map((c) => heights[c])), high = Math.max(...corners.map((c) => heights[c]));
      return caves.some((p) => Math.hypot(p.x - x, p.z - z) < p.reach + CAVE.aside && high > p.low - CAVE.below && low < p.low + CAVE.above);
    };
    for (let cj = 0; cj < nz - 1; cj += CHUNK) for (let ck = 0; ck < nx - 1; ck += CHUNK) {
      const index: number[] = [];
      for (let j = cj; j < Math.min(cj + CHUNK, nz - 1); j++) for (let k = ck; k < Math.min(ck + CHUNK, nx - 1); k++) {
        const a = j * nx + k, b = a + nx, c = b + 1, d = a + 1;
        // Bajo el agua no se ve nada.
        if (Math.max(heights[a], heights[b], heights[c], heights[d]) < level - 40) continue;
        // Se corta por la diagonal que menos salta: las crestas y los cortados salen enteros.
        const faces = Math.abs(heights[a] - heights[c]) < Math.abs(heights[b] - heights[d]) ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
        for (const face of faces) if (caves.length === 0 || !hollow(face)) index.push(...face);
      }
      if (index.length === 0) continue;
      const geometry = new THREE.BufferGeometry();
      // Cada trozo con sus propios vértices: así la tarjeta no recorre los de todo el mapa.
      const used = new Map<number, number>(), own = index.map((i) => { let n = used.get(i); if (n === undefined) used.set(i, n = used.size); return n; });
      const p = new Float32Array(used.size * 3), c = new Float32Array(used.size * 4);
      for (const [i, n] of used) { p.set(positions.subarray(i * 3, i * 3 + 3), n * 3); c.set(colors.subarray(i * 4, i * 4 + 4), n * 4); }
      geometry.setAttribute('position', new THREE.BufferAttribute(p, place.itemSize));
      geometry.setAttribute('color', new THREE.BufferAttribute(c, paint.itemSize));
      geometry.setIndex(own);
      geometry.computeBoundingSphere();
      this.group.add(new THREE.Mesh(geometry, material));
    }
  }

  private nearest(x: number, z: number): Passage {
    let best = this.passages[0], least = Infinity;
    for (const p of this.passages) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < least) { least = d; best = p; } }
    return best;
  }
}
