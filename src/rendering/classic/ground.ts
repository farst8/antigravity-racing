import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { seededRandom } from '../../math/random';
import { Vec3, clamp } from '../../math/vec3';
import type { Venue } from '../../original/courseData';
import type { Track } from '../../track/track';
import { createFrame } from '../../track/track';
import { draw } from '../canvas';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import type { ClassicLook } from './look';
import { CLASSIC_SKIES } from './look';
import type { Lamplit } from './painter';
import { paintTwice } from './painter';
import { createBrightSea } from './brightSea';

/** Manzanas de los suelos construidos: lo que mide cada una con sus calles, y las que caben en una repetición del dibujo. */
const PLOT = 700, PLOTS = 8, STREET = 0.17;
/** Rejilla del relieve: celdas en la zona de la pista, y anillos que la alargan hasta donde la bruma lo tapa todo. */
const CELLS = 150, RINGS = 9, REACH = 42000, MARGIN = 6500;
/** Aire que se deja entre lo más alto del suelo y la panza de la pista. */
const HEADROOM = 330;
const IMAGE = 2048;

export interface ClassicGround {
  readonly group: THREE.Group;
  readonly mesh: THREE.Mesh;
  /** Altura del suelo, con lo que haya encima. */
  height(x: number, z: number): number;
  animate(seconds: number): void;
}

type Tint = readonly [number, number, number];
const rgb = (hex: number): Tint => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

/** Ruido que casa por los cuatro lados de la loseta. @param cells divisor de 64 */
function tiling(seed: number): (u: number, v: number, cells: number) => number {
  const noise = valueNoise(seed);
  return (u, v, cells) => {
    const x = u * cells, y = v * cells, bx = Math.max(0, (u - 0.8) * 5), by = Math.max(0, (v - 0.8) * 5);
    const at = (dx: number, dy: number): number => noise(x - dx * cells + 64, y - dy * cells + 64);
    if (bx === 0 && by === 0) return at(0, 0);
    return (at(0, 0) * (1 - bx) + at(1, 0) * bx) * (1 - by) + (at(0, 1) * (1 - bx) + at(1, 1) * bx) * by;
  };
}

/** Grietas de un suelo partido: lo cerca que queda la junta entre dos trozos, y un tono para cada trozo. Casa por los cuatro lados. */
function cracks(seed: number, count: number): (u: number, v: number) => readonly [edge: number, piece: number] {
  const random = seededRandom(seed), spots = Array.from({ length: count * count }, () => [random(), random(), random()] as const);
  return (u, v) => {
    const x = u * count, y = v * count, i = Math.floor(x), j = Math.floor(y);
    let near = 9, second = 9, piece = 0;
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      const [dx, dy, tone] = spots[((b + count) % count) * count + ((a + count) % count)], d = Math.hypot(a + dx - x, b + dy - y);
      if (d < near) { second = near; near = d; piece = tone; } else if (d < second) second = d;
    }
    return [second - near, piece];
  };
}

/** Terreno pintado punto por punto: `at` da el color, de 0 a 255 por canal, y lo que brilla. */
function terrain(size: number, at: (u: number, v: number, chance: () => number, out: Float32Array) => void, glows = false): Lamplit | { map: THREE.CanvasTexture; lights: null } {
  const random = seededRandom(77), out = new Float32Array(6), light = glows ? new Uint8ClampedArray(size * size * 4) : null;
  const map = draw(size, size, (g) => {
    const image = g.createImageData(size, size), { data } = image;
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
      out.fill(0);
      at(x / size, y / size, random, out);
      data[i] = out[0]; data[i + 1] = out[1]; data[i + 2] = out[2]; data[i + 3] = 255;
      if (light) { light[i] = out[3]; light[i + 1] = out[4]; light[i + 2] = out[5]; light[i + 3] = 255; }
    }
    g.putImageData(image, 0, 0);
  });
  const lights = light ? draw(size, size, (g) => g.putImageData(new ImageData(light, size, size), 0, 0)) : null;
  for (const one of [map, lights]) if (one) { one.wrapS = one.wrapT = THREE.RepeatWrapping; one.anisotropy = 8; }
  return lights ? { map, lights } : { map, lights: null };
}
const blendTo = (out: Float32Array, a: Tint, b: Tint, t: number, k = 1): void => { for (let c = 0; c < 3; c++) out[c] = (a[c] + (b[c] - a[c]) * t) * k; };

interface Streets { readonly plot: readonly number[]; readonly street: number; readonly line: number; readonly lamp: number; readonly night: boolean; readonly circuit?: boolean }
/** Ciudad vista desde arriba: manzanas, calles con su raya de luz y azoteas. */
const streets = ({ plot, street, line, lamp, night, circuit }: Streets): Lamplit => {
  const image = paintTwice(IMAGE, IMAGE, (p) => {
    const random = seededRandom(51), size = IMAGE / PLOTS, road = size * STREET;
    p.box(0, 0, IMAGE, IMAGE, street);
    for (let row = 0; row < PLOTS; row++) for (let col = 0; col < PLOTS; col++) {
      const x = col * size + road / 2, y = row * size + road / 2, w = size - road, base = plot[Math.floor(random() * plot.length)];
      p.block(x, y, w, w, base, 5);
      if (circuit) {
        // Pistas de circuito: tramos que doblan en ángulo recto y acaban en un contacto.
        for (let i = 0; i < 6; i++) {
          let cx = x + 18 + random() * (w - 36), cy = y + 18 + random() * (w - 36);
          for (let n = 0; n < 4; n++) {
            const long = (random() - 0.5) * w * 0.8, across = n % 2 === 0, nx = across ? clamp(cx + long, x + 10, x + w - 10) : cx, ny = across ? cy : clamp(cy + long, y + 10, y + w - 10);
            p.box(Math.min(cx, nx) - 3, Math.min(cy, ny) - 3, Math.abs(nx - cx) + 6, Math.abs(ny - cy) + 6, line, 0.25);
            cx = nx; cy = ny;
          }
          p.oval(cx, cy, 8, 8, lamp, 0.8);
        }
      } else for (let i = 0; i < 9; i++) {
        const bw = 24 + random() * 70, bh = 24 + random() * 70, bx = x + 8 + random() * (w - bw - 16), by = y + 8 + random() * (w - bh - 16);
        p.block(bx, by, bw, bh, plot[Math.floor(random() * plot.length)], 4);
        if (random() < 0.4) p.box(bx + bw * 0.3, by + bh * 0.3, bw * 0.3, bh * 0.3, lamp, random() < 0.5 ? 0.8 : 0.2);
      }
    }
    for (let k = 0; k < PLOTS; k++) {
      const c = k * size, wide = k % 4 === 0;
      for (const [x, y, w, h] of [[0, c - 3, IMAGE, 6], [c - 3, 0, 6, IMAGE]] as const) p.box(x, y, w, h, line, wide ? 0.9 : 0.5);
      if (k === 0) for (const [x, y, w, h] of [[0, IMAGE - 3, IMAGE, 3], [IMAGE - 3, 0, 3, IMAGE]] as const) p.box(x, y, w, h, line, 0.9);
      for (let i = 0; i < PLOTS * 6; i++) {
        const t = (i + 0.5) * (size / 6);
        p.oval(t, c + road * 0.3, 4, 4, lamp, night ? 1 : 0.6);
        p.oval(c + road * 0.3, t, 4, 4, lamp, night ? 1 : 0.6);
      }
    }
  });
  for (const one of [image.map, image.lights]) { one.wrapT = THREE.RepeatWrapping; one.anisotropy = 8; }
  return image;
};

/** Relieve de cada sitio, en unidades sobre el fondo. */
type Relief = (x: number, z: number) => number;
const DUNES: Relief = (() => {
  const broad = valueNoise(301), sweep = valueNoise(302);
  return (x, z) => {
    // Crestas largas que serpentean: la cara de sotavento cae más deprisa.
    const bend = (sweep(x / 5200 + 40, z / 5200 + 40) - 0.5) * 3.4, t = z / 1900 + x / 5200 + bend, saw = t - Math.floor(t), crest = saw < 0.72 ? saw / 0.72 : (1 - saw) / 0.28;
    return 30 + 420 * crest ** 1.5 * (0.35 + 0.9 * broad(x / 3100 + 9, z / 3100 + 9));
  };
})();
const rolling = (seed: number, high: number, wide: number, sharp = 1): Relief => {
  const a = valueNoise(seed), b = valueNoise(seed + 1), c = valueNoise(seed + 2);
  return (x, z) => high * (0.62 * a(x / wide + 90, z / wide + 90) + 0.28 * b((x / wide) * 2.7 + 50, (z / wide) * 2.7 + 50) + 0.1 * c((x / wide) * 7.1 + 50, (z / wide) * 7.1 + 50)) ** sharp;
};
/** Mesetas: el ruido se corta en escalones. */
const terraces = (seed: number, high: number, wide: number): Relief => {
  const base = rolling(seed, 1, wide);
  return (x, z) => { const h = clamp((base(x, z) - 0.36) * 2.6, 0, 1) * 4, step = Math.floor(h), t = h - step; return (high / 4) * (step + clamp((t - 0.6) / 0.4, 0, 1)); };
};

interface Floor {
  readonly tile: number;
  readonly paint: (night: boolean) => { readonly map: THREE.Texture; readonly lights: THREE.Texture | null };
  readonly relief: Relief | null;
  /** Lo que hay encima, de una en una manzana. @returns lo que sube */
  readonly props?: (m: MeshBuilder, glow: MeshBuilder, at: (x: number, y: number, z: number) => Vec3, random: () => number, room: number, night: boolean) => number;
}

const boxed = (m: MeshBuilder, at: (x: number, y: number, z: number) => Vec3, x: number, z: number, w: number, d: number, y0: number, y1: number, color: number, top = color): void =>
  m.box((i, j, k) => at(x + (i ? w / 2 : -w / 2), j ? y1 : y0, z + (k ? d / 2 : -d / 2)), color, top, false);
/** Cilindro o cono en pie. */
function drum(m: MeshBuilder, at: (x: number, y: number, z: number) => Vec3, x: number, z: number, r0: number, r1: number, y0: number, y1: number, sides: number, color: number, top = color): void {
  for (let n = 0; n < sides; n++) {
    const a = (n / sides) * Math.PI * 2, b = ((n + 1) / sides) * Math.PI * 2, p = (r: number, k: number, y: number): Vec3 => at(x + Math.cos(k) * r, y, z - Math.sin(k) * r);
    if (r1 > 0) { m.quad(p(r0, a, y0), p(r0, b, y0), p(r1, b, y1), p(r1, a, y1), color); m.tri(at(x, y1, z), p(r1, a, y1), p(r1, b, y1), top); }
    else m.tri(p(r0, a, y0), p(r0, b, y0), at(x, y1, z), color);
  }
}
/** Peñasco o copa: un huevo a facetas, cada una algo desviada. */
function lump(m: MeshBuilder, at: (x: number, y: number, z: number) => Vec3, x: number, z: number, r: number, y: number, high: number, tones: readonly number[], random: () => number, sides = 7): void {
  const rows = 3, ring = Array.from({ length: rows }, (_, i) => Array.from({ length: sides }, (_, n) => {
    const t = i / rows, a = ((n + (i % 2) * 0.5) / sides) * Math.PI * 2, k = r * Math.cos(t * 1.35) * (0.82 + random() * 0.34);
    return at(x + Math.cos(a) * k, y + high * Math.sin(t * 1.5) * (0.92 + random() * 0.16), z - Math.sin(a) * k);
  })), tip = at(x + (random() - 0.5) * r * 0.3, y + high, z + (random() - 0.5) * r * 0.3), tone = (i: number, n: number): number => tones[(i * 5 + n * 3) % tones.length];
  for (let i = 0; i < rows; i++) for (let n = 0; n < sides; n++) {
    const q = (n + 1) % sides;
    if (i === rows - 1) { m.tri(ring[i][n], ring[i][q], tip, tone(i, n)); continue; }
    m.quad(ring[i][n], ring[i][q], ring[i + 1][q], ring[i + 1][n], tone(i, n));
  }
}
const pick = <T>(random: () => number, list: readonly T[]): T => list[Math.floor(random() * list.length)];

const FLOORS: Readonly<Record<Exclude<Venue, 'blue'>, Floor>> = {
  mute: {
    tile: PLOT * PLOTS, relief: null,
    paint: (night) => streets({ plot: [0x5a2f62, 0x6a3570, 0x4e2a5a, 0x743c74, 0x5f3368], street: 0x3a2048, line: 0xe07ae0, lamp: 0xffb0f0, night }),
    props: (m, glow, at, random, room, night) => {
      const half = PLOT * (1 - STREET) * 0.5; let top = 0;
      for (let i = 0; i < 3; i++) {
        const w = 130 + random() * 230, d = 130 + random() * 230, x = (random() - 0.5) * 2 * (half - w / 2), z = (random() - 0.5) * 2 * (half - d / 2), h = Math.min(room, 90 + random() ** 2 * 420);
        if (h < 60) continue;
        const wall = pick(random, [0x6a3a78, 0x5a3068, 0x7c4684, 0x87508c]);
        boxed(m, at, x, z, w, d, 0, h, wall, 0x8e5a94);
        boxed(m, at, x, z, w * 0.5, d * 0.5, h, h + 26, 0x9a66a0, 0xb27cb4);
        for (const [dx, dz, bw, bd] of [[0, d / 2, w, 9], [0, -d / 2, w, 9], [w / 2, 0, 9, d], [-w / 2, 0, 9, d]] as const) boxed(random() < (night ? 0.6 : 0.3) ? glow : m, at, x + dx, z + dz, bw + 9, bd, h - 5, h + 10, pick(random, [0xffa0ec, 0xe080ff, 0xffd8f4]));
        top = Math.max(top, h);
      }
      return top;
    },
  },
  port: {
    tile: PLOT * PLOTS, relief: null,
    paint: (night) => streets({ plot: [0x2e5c4c, 0x356a56, 0x28503f, 0x3c7460], street: 0x1c3a34, line: 0xc8d070, lamp: 0xf0f0a0, night, circuit: true }),
    props: (m, glow, at, random, room, night) => {
      const kind = random(), h = Math.min(room, 110 + random() * 260);
      if (h < 60) return 0;
      if (kind < 0.36) for (const [x, z] of [[-140, -140], [140, -140], [-140, 140], [140, 140]] as const) {
        const r = 84 + random() * 40, k = h * (0.55 + random() * 0.45);
        drum(m, at, x, z, r, r, 0, k, 12, pick(random, [0x7aa894, 0x5f8f7c, 0x9ab8a4]), 0xb4cbbb);
        drum(m, at, x, z, r + 6, r + 6, k * 0.7, k * 0.78, 12, 0xc8c060);
        if (night) boxed(glow, at, x, z, 16, 16, k, k + 16, 0xfff0a0);
      } else if (kind < 0.7) {
        // Naves con tuberías.
        for (const z of [-150, 150]) { boxed(m, at, 0, z, 480, 210, 0, h * 0.7, pick(random, [0x44806c, 0x386c5a, 0x54907a]), 0x6aa48e); for (const x of [-160, -50, 60, 170]) boxed(random() < 0.4 ? glow : m, at, x, z, 60, 130, h * 0.7, h * 0.7 + 14, 0xd8e08c); }
        for (const x of [-210, -90, 30, 150]) boxed(m, at, x, 0, 30, 110, h * 0.32, h * 0.32 + 30, 0xa8b070);
      } else for (let i = 0; i < 9; i++) boxed(m, at, ((i % 3) - 1) * 170, (Math.floor(i / 3) - 1) * 170, 150, 70, 0, 46 * (1 + Math.floor(random() * 4)), pick(random, [0xc8a030, 0x2f8a78, 0x8aa89a, 0xa85a30, 0x3c6e90]));
      return h;
    },
  },
  sand: {
    tile: 3600, relief: DUNES,
    paint: () => terrain(1024, (() => {
      const wide = tiling(5), fine = tiling(6);
      return (u, v, chance, out) => {
        // Rizos del viento: ondas que casan y serpentean con el ruido.
        const sway = wide(u, v, 4) * 1.6 + wide(u, v, 16) * 0.5, ripple = 0.5 + 0.5 * Math.sin((v * 46 + sway * 2.4) * Math.PI * 2);
        blendTo(out, rgb(0x957a30), rgb(0xc4a452), 0.22 + 0.4 * wide(u, v, 8) + 0.26 * ripple + (fine(u, v, 64) - 0.5) * 0.2 + (chance() - 0.5) * 0.14);
      };
    })()),
    props: (m, _, at, random, room) => {
      if (random() > 0.2) return 0;
      const h = Math.min(room, 70 + random() * 210);
      if (h < 50) return 0;
      const r = 60 + random() * 130;
      lump(m, at, (random() - 0.5) * 300, (random() - 0.5) * 300, r, -60, h + 60, [0x9a7a3e, 0x86683a, 0xb08e4a, 0x7a5e34], random);
      return h;
    },
  },
  forest: {
    tile: 3000, relief: rolling(310, 330, 2600),
    paint: () => terrain(1024, (() => {
      const wide = tiling(8), fine = tiling(9);
      return (u, v, chance, out) => blendTo(out, rgb(0x06320c), rgb(0x2c6e22), clamp(0.7 * wide(u, v, 16) + 0.5 * fine(u, v, 64) - 0.2 + (chance() - 0.5) * 0.3, 0, 1));
    })()),
    props: (m, _, at, random, room) => {
      // Copas apretadas, de tamaños y verdes distintos: desde arriba, selva.
      let top = 0;
      for (let i = 0; i < 5; i++) {
        const h = Math.min(room, 130 + random() * 230), r = 95 + random() * 95;
        if (h < 80) continue;
        const x = (random() - 0.5) * PLOT, z = (random() - 0.5) * PLOT, greens = pick(random, [[0x1f6a1c, 0x2a7c24, 0x17571a], [0x0f5218, 0x186420, 0x0c4616], [0x4a8a26, 0x3a7a22, 0x5a9a30]] as const);
        lump(m, at, x, z, r, h - r * 1.5, r * 1.5, greens, random, 6);
        top = Math.max(top, h);
      }
      return top;
    },
  },
  white: {
    tile: 4200, relief: rolling(320, 480, 3000, 1.3),
    paint: () => terrain(1024, (() => {
      const wide = tiling(11), fine = tiling(12);
      return (u, v, chance, out) => {
        const drift = wide(u, v, 4) * 0.5 + wide(u, v, 16) * 0.3 + fine(u, v, 64) * 0.2, crack = 0.16 * Math.sin((u * 3 + wide(u, v, 8) * 1.4) * Math.PI * 2) * fine(u, v, 32);
        blendTo(out, rgb(0x9fb6d4), rgb(0xf2f7ff), clamp(drift * 1.5 - 0.2 - crack + (chance() - 0.5) * 0.07, 0, 1));
      };
    })()),
    props: (m, glow, at, random, room) => {
      if (random() > 0.32) return 0;
      const h = Math.min(room, 80 + random() * 280);
      if (h < 60) return 0;
      if (random() < 0.4) {
        // Agujas de hielo.
        for (let i = 0; i < 5; i++) { const x = (random() - 0.5) * 220, z = (random() - 0.5) * 220, k = h * (0.4 + random() * 0.6), r = 24 + random() * 34; drum(i ? m : glow, at, x, z, r, 0, -30, k, 5, pick(random, i ? [0xa8d4f4, 0x86bcec, 0xd4ecff] : [0x5aa4e0])); }
      } else lump(m, at, 0, 0, 110 + random() * 120, -50, h + 50, [0xe6eefa, 0xf6faff, 0xc4d4ea, 0x8e9ab4], random);
      return h;
    },
  },
  sector: {
    tile: PLOT * PLOTS, relief: null,
    paint: (night) => streets({ plot: [0x3a5668, 0x445f70, 0x304a5c, 0x4e6c7e], street: 0x16303e, line: 0x5ce8f0, lamp: 0xa0ffff, night, circuit: true }),
    props: (m, glow, at, random, room) => {
      const h = Math.min(room, 40 + random() ** 2 * 330), w = PLOT * (1 - STREET) - 30;
      if (h < 30 || random() < 0.25) return 0;
      boxed(m, at, 0, 0, w, w, 0, h, 0x35505f, 0x56727f);
      const n = 2 + Math.floor(random() * 2), size = w / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (random() < 0.62) { const x = (i - (n - 1) / 2) * size, z = (j - (n - 1) / 2) * size, k = 14 + random() * 40; boxed(m, at, x, z, size - 34, size - 34, h, h + k, pick(random, [0x6a8896, 0x4a6674, 0x7c98a4]), 0x8aa6b2); if (random() < 0.4) boxed(glow, at, x, z, size * 0.4, 14, h + k, h + k + 5, 0x70f4ff); }
      for (const [x, z, bw, bd] of [[0, w / 2, w, 8], [0, -w / 2, w, 8], [w / 2, 0, 8, w], [-w / 2, 0, 8, w]] as const) boxed(glow, at, x, z, bw, bd, h * 0.4, h * 0.4 + 9, 0x38c8d8);
      return h + 40;
    },
  },
  canyon: {
    tile: 4400, relief: terraces(330, 560, 2700),
    paint: () => terrain(1024, (() => {
      const wide = tiling(14), fine = tiling(15), split = cracks(24, 17);
      return (u, v, chance, out) => {
        const t = wide(u, v, 8) * 0.5 + wide(u, v, 32) * 0.3 + fine(u, v, 64) * 0.2, [edge, piece] = split(u + (wide(u, v, 32) - 0.5) * 0.02, v), crack = 0.3 * clamp(1 - edge / 0.07, 0, 1) - piece * 0.12;
        blendTo(out, rgb(0x4a3a20), rgb(0x8e754a), clamp(t * 1.5 - 0.22 - crack + (chance() - 0.5) * 0.16, 0, 1));
      };
    })()),
    props: (m, _, at, random, room) => {
      if (random() > 0.45) return 0;
      const h = Math.min(room, 80 + random() * 260);
      if (h < 60) return 0;
      for (let i = 0; i < 2; i++) lump(m, at, (random() - 0.5) * 360, (random() - 0.5) * 360, 50 + random() * 120, -50, h * (0.5 + random() * 0.5) + 50, [0x7a6038, 0x6a5230, 0x92764a, 0x584426], random);
      return h;
    },
  },
  fire: {
    tile: 4600, relief: rolling(340, 300, 1900, 1.4),
    paint: () => terrain(1024, (() => {
      const wide = tiling(17), fine = tiling(18);
      return (u, v, chance, out) => {
        // Costra partida: la lava asoma por donde el ruido cruza su valor medio.
        const seam = Math.min(Math.abs(wide(u, v, 8) - 0.5), Math.abs(wide(u, v, 16) - 0.48) * 1.5, Math.abs(fine(u, v, 32) - 0.5) * 2.6), pool = clamp((wide(u, v, 4) - 0.62) * 7, 0, 1), hot = Math.max(pool, clamp(1 - seam / 0.05, 0, 1));
        blendTo(out, rgb(0x1a0c0a), rgb(0x4a2018), clamp(fine(u, v, 64) * 0.7 + wide(u, v, 32) * 0.4 - 0.2 + (chance() - 0.5) * 0.2, 0, 1));
        out[3] = 255 * Math.min(1, hot * 1.3); out[4] = 200 * hot ** 2.2; out[5] = 60 * hot ** 5;
      };
    })(), true),
    props: (m, _, at, random, room) => {
      if (random() > 0.4) return 0;
      const h = Math.min(room, 80 + random() * 250);
      if (h < 60) return 0;
      lump(m, at, (random() - 0.5) * 300, (random() - 0.5) * 300, 60 + random() * 130, -50, h + 50, [0x2c1814, 0x3a201a, 0x1e100e, 0x4c2a20], random);
      return h;
    },
  },
  silence: {
    tile: 3600, relief: terraces(350, 220, 1700),
    paint: () => terrain(1024, (() => {
      const wide = tiling(20), fine = tiling(21), crack = cracks(22, 9), small = cracks(23, 27);
      return (u, v, chance, out) => {
        // Losa partida en trozos: grietas anchas y, dentro, otras finas. Cada trozo, de su gris.
        const [edge, piece] = crack(u, v), [hair] = small(u, v), t = 0.35 * piece + wide(u, v, 32) * 0.35 + fine(u, v, 64) * 0.3;
        blendTo(out, rgb(0x9c9a98), rgb(0xeae8e4), clamp(t * 1.3 - 0.1 + (chance() - 0.5) * 0.1, 0, 1), (1 - 0.74 * clamp(1 - edge / 0.055, 0, 1)) * (1 - 0.3 * clamp(1 - hair / 0.05, 0, 1)));
      };
    })()),
    props: (m, glow, at, random, room) => {
      if (random() > 0.3) return 0;
      const h = Math.min(room, 60 + random() * 260);
      if (h < 50) return 0;
      // Monolitos y losas en pie.
      const w = 60 + random() * 110, x = (random() - 0.5) * 260, z = (random() - 0.5) * 260;
      boxed(m, at, x, z, w, w, -40, h, 0xb8b6b2, 0xe0deda);
      boxed(m, at, x, z, w + 26, w + 26, -40, h * 0.16, 0x9a9896, 0xc8c6c2);
      if (random() < 0.3) boxed(glow, at, x, z, w + 6, w + 6, h * 0.8, h * 0.8 + 9, 0x8cffd8);
      return h;
    },
  },
};

/** Lo más alto que puede estar el suelo en cada punto sin acercarse a la pista. */
class Ceiling {
  private readonly cells = new Map<number, Array<readonly [x: number, z: number, y: number, half: number]>>();
  constructor(track: Track, private readonly size = 1400) {
    const f = createFrame();
    for (let s = 0; s < track.length; s += 160) {
      track.sample(s, f);
      const key = this.key(Math.floor(f.pos.x / size), Math.floor(f.pos.z / size)), spot = [f.pos.x, f.pos.z, f.pos.y - Math.abs(f.basis.left.y) * f.halfWidth, f.halfWidth] as const;
      (this.cells.get(key) ?? this.cells.set(key, []).get(key))?.push(spot);
    }
  }
  private key(i: number, j: number): number { return (i + 4096) * 8192 + j + 4096; }
  at(x: number, z: number): number {
    const i = Math.floor(x / this.size), j = Math.floor(z / this.size);
    let low = Infinity;
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const [px, pz, y, half] of this.cells.get(this.key(a, b)) ?? []) {
      const away = Math.hypot(px - x, pz - z) - half;
      // Al lado de la pista sube poco a poco: no hace falta que la caída se vea cortada a pico.
      if (away < 1100) low = Math.min(low, y + Math.max(0, away - 260) * 0.7);
    }
    return low;
  }
}

/** Suelo de cada sitio: dibujo propio a mucha resolución, relieve y cosas encima. @param base altura del fondo */
export function createClassicGround(track: Track, { layout: { venue, sky } }: ClassicLook, bounds: THREE.Box2, base: number): ClassicGround {
  const { night } = CLASSIC_SKIES[sky], center = bounds.getCenter(new THREE.Vector2()), span = bounds.getSize(new THREE.Vector2());
  if (venue === 'blue') return createBrightSea(base, CLASSIC_SKIES[sky], center, Math.max(span.x, span.y) + REACH * 2);

  const { tile, paint, relief, props } = FLOORS[venue], ceiling = new Ceiling(track), group = new THREE.Group();
  const lay = (x: number, z: number): number => relief ? Math.max(0, Math.min(relief(x, z), ceiling.at(x, z) - base - HEADROOM)) : 0;
  const axis = (from: number, long: number): number[] => {
    const inner = Array.from({ length: CELLS + 1 }, (_, i) => from - MARGIN + (i / CELLS) * (long + MARGIN * 2));
    const ring = (i: number): number => (REACH - MARGIN) * ((i + 1) / RINGS) ** 1.6;
    return [...Array.from({ length: RINGS }, (_, i) => inner[0] - ring(RINGS - 1 - i)), ...inner, ...Array.from({ length: RINGS }, (_, i) => inner[CELLS] + ring(i))];
  };
  const xs = axis(bounds.min.x, span.x), zs = axis(bounds.min.y, span.y), n = xs.length, positions = new Float32Array(n * n * 3), uvs = new Float32Array(n * n * 2), index: number[] = [];
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) {
    positions.set([xs[k], base + lay(xs[k], zs[j]), zs[j]], i * 3);
    uvs.set([xs[k] / tile, -zs[j] / tile], i * 2);
    if (j < n - 1 && k < n - 1) index.push(i, i + n, i + 1, i + 1, i + n, i + n + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const { map, lights } = paint(night), time = { value: 0 }, lava = venue === 'fire';
  const material = new THREE.MeshLambertMaterial({ map, ...(lights ? { emissiveMap: lights, emissive: 0xffffff, emissiveIntensity: lava ? 1.15 : night ? 1 : 0.55 } : {}) });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.fragmentShader = `uniform float time;\n${shader.fragmentShader}`
      // El mismo dibujo, girado y mucho más grande, aclara y oscurece por zonas: la repetición deja de notarse.
      .replace('#include <map_fragment>', `
      vec4 near = texture2D( map, vMapUv );
      vec2 wide = mat2( 0.8, 0.6, -0.6, 0.8 ) * vMapUv * 0.137;
      float zone = dot( texture2D( map, wide, 4.0 ).rgb, vec3( 0.333 ) ) / max( 0.02, dot( texture2D( map, wide, 9.0 ).rgb, vec3( 0.333 ) ) );
      diffuseColor.rgb *= near.rgb * mix( 1.0, zone, ${relief ? '0.55' : '0.3'} );`)
      .replace('#include <emissivemap_fragment>', lava ? `
      // La lava corre despacio por debajo de la costra y respira.
      vec2 flow = vec2( sin( vMapUv.y * 9.0 + time * 0.23 ), cos( vMapUv.x * 9.0 - time * 0.19 ) ) * 0.012 + time * vec2( 0.0021, 0.0013 );
      vec3 hot = texture2D( emissiveMap, vEmissiveMapUv + flow ).rgb;
      totalEmissiveRadiance *= hot * ( 0.85 + 0.25 * sin( time * 0.9 + vMapUv.x * 7.0 + vMapUv.y * 5.0 ) );` : '#include <emissivemap_fragment>');
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.matrixAutoUpdate = false;
  group.add(mesh);

  // Lo que hay encima, por trozos para no dibujar lo que queda a la espalda.
  const tall = new Map<number, number>(), key = (i: number, j: number): number => (i + 4096) * 8192 + j + 4096;
  if (props) {
    const random = seededRandom(1207), chunks = new Map<string, { solid: MeshBuilder; glow: MeshBuilder }>(), wide = 7;
    const [i0, i1, j0, j1] = [bounds.min.x - 5200, bounds.max.x + 5200, bounds.min.y - 5200, bounds.max.y + 5200].map((v) => Math.floor(v / PLOT));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = (i + 0.5) * PLOT, z = (j + 0.5) * PLOT, ground = lay(x, z), free = Math.min(...[[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => ceiling.at(x + a * PLOT * 0.5, z + b * PLOT * 0.5)));
      const room = Math.min(620, free - base - HEADROOM + 90 - ground);
      if (room < 50) continue;
      const id = `${Math.floor(i / wide)},${Math.floor(j / wide)}`, chunk = chunks.get(id) ?? { solid: new MeshBuilder(), glow: new MeshBuilder() };
      chunks.set(id, chunk);
      const high = props(chunk.solid, chunk.glow, (dx, y, dz) => new Vec3(x + dx, base + ground + y, z + dz), random, room, night);
      if (high > 0) tall.set(key(i, j), ground + high);
    }
    const body = mixedMaterial();
    for (const { solid, glow } of chunks.values()) {
      if (solid.isEmpty && glow.isEmpty) continue;
      const piece = new THREE.Mesh(solid.build({ glow }), body);
      piece.matrixAutoUpdate = false;
      group.add(piece);
    }
  }
  return {
    group, mesh, animate: (seconds) => { time.value = seconds; },
    height: (x, z) => base + Math.max(lay(x, z), tall.get(key(Math.floor(x / PLOT), Math.floor(z / PLOT))) ?? 0),
  };
}

