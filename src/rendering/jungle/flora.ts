import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { Vec3, lerp } from '../../math/vec3';
import type { Soup } from '../packGeometry';
import { packGeometry } from '../packGeometry';
import type { Foliage, Species } from './land';

/** Una planta: su malla con detalle, otra de pocas caras para lejos, y lo que ocupa. */
export interface Plant {
  readonly near: THREE.BufferGeometry;
  readonly far: Soup;
  /** Alto, y radio de lo más ancho. */
  readonly tall: number;
  readonly crown: number;
}

const UP = new Vec3(0, 1, 0);
const WHITE = new THREE.Color(1, 1, 1);

export const icosahedron = (detail: number): { readonly points: readonly Vec3[]; readonly faces: ReadonlyArray<readonly [number, number, number]> } => {
  const at = new THREE.IcosahedronGeometry(1, detail).getAttribute('position'), points: Vec3[] = [], faces: Array<[number, number, number]> = [], known = new Map<string, number>();
  for (let i = 0; i < at.count; i += 3) {
    faces.push([0, 1, 2].map((k) => {
      const p = new Vec3(at.getX(i + k), at.getY(i + k), at.getZ(i + k)), key = [p.x, p.y, p.z].map((v) => Math.round(v * 1000)).join();
      let n = known.get(key);
      if (n === undefined) { known.set(key, n = points.length); points.push(p); }
      return n;
    }) as [number, number, number]);
  }
  return { points, faces };
};
const BALLS = [icosahedron(0), icosahedron(1)] as const;

/** Acumula ramas, hojas y copas. Cada vértice lleva cuánto lo mueve el viento. */
class Grower {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly uvs: number[] = [];
  private readonly tone = new THREE.Color();

  /** @param fine con todo el detalle o solo el bulto; @param random para el detalle: la forma se sortea aparte */
  constructor(readonly fine: boolean, readonly random: () => number) {}

  /** @param leafy la cara es una masa de hojas y lleva su dibujo */
  tri(a: Vec3, b: Vec3, c: Vec3, color: THREE.Color, sway: readonly [number, number, number], glow = false, leafy = false): void {
    [a, b, c].forEach((p, i) => {
      this.positions.push(p.x, p.y, p.z);
      this.colors.push(color.r, color.g, color.b, glow ? 0 : 1);
      this.uvs.push(sway[i], leafy ? 1 : 0);
    });
  }

  /** Rama o tronco: un tubo que sigue una línea. `radii` y `sway` van por puntos. */
  limb(path: readonly Vec3[], radii: readonly number[], sides: number, low: THREE.Color, high: THREE.Color, sway: readonly number[] = path.map(() => 0), turn = 0): void {
    const rings = path.map((p, i) => {
      const along = new Vec3().subVectors(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
      const side = new Vec3().crossVectors(along, Math.abs(along.y) > 0.9 ? new Vec3(1, 0, 0) : UP).normalize(), other = new Vec3().crossVectors(side, along);
      return Array.from({ length: sides }, (_, k) => { const a = (k / sides) * Math.PI * 2 + turn; return new Vec3().copy(p).addScaled(side, Math.cos(a) * radii[i]).addScaled(other, Math.sin(a) * radii[i]); });
    });
    for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < sides; k++) {
      const n = (k + 1) % sides, color = this.tone.copy(low).lerp(high, (i + 0.5) / (path.length - 1)).multiplyScalar(0.74 + 0.5 * this.random());
      const s = [sway[i], sway[i + 1]] as const;
      this.tri(rings[i][k], rings[i + 1][n], rings[i][n], color, [s[0], s[1], s[0]]);
      this.tri(rings[i][k], rings[i + 1][k], rings[i + 1][n], color, [s[0], s[1], s[1]]);
    }
  }

  /**
   * Masa de hojas: una bola abollada, más clara por arriba, con puntas que se salen del contorno.
   * @param flat cuánto se achata por debajo; @param shaggy qué parte de las caras saca una punta
   */
  clump(at: Vec3, rx: number, ry: number, rz: number, shade: THREE.Color, light: THREE.Color, sway: number, flat = 0.5, shaggy = 0.5, leafy = true): void {
    const { points, faces } = BALLS[this.fine ? 1 : 0], { random } = this;
    const placed = points.map(({ x, y, z }) => {
      // Con pocas caras el bulto se queda por dentro de la bola: se agranda para que de lejos ocupe lo mismo.
      const r = this.fine ? 0.84 + 0.32 * random() : 1.02 + 0.16 * random();
      return new Vec3(at.x + x * rx * r, at.y + (y < 0 ? y * flat : y) * ry * r, at.z + z * rz * r);
    });
    const out = new Vec3();
    for (const [a, b, c] of faces) {
      const up = (points[a].y + points[b].y + points[c].y) / 3, lit = Math.min(1, Math.max(0, 0.42 + 0.58 * up)) ** 1.3;
      this.tone.copy(shade).lerp(light, lit).multiplyScalar(0.8 + 0.4 * random());
      this.tri(placed[a], placed[b], placed[c], this.tone, [sway, sway, sway], false, leafy);
      if (!this.fine || random() > shaggy) continue;
      // La punta nace de una arista de la cara y cuelga un poco hacia fuera.
      out.set(points[a].x + points[b].x + points[c].x, 0, points[a].z + points[b].z + points[c].z).normalize();
      const tip = new Vec3().lerpVectors(placed[a], placed[b], 0.5).addScaled(out, rx * (0.2 + 0.22 * random())).addScaled(UP, ry * (0.12 - 0.42 * random()));
      this.tone.multiplyScalar(1.12);
      this.tri(placed[a], placed[b], tip, this.tone, [sway, sway, sway * 1.5], false, leafy);
    }
  }

  /**
   * Hoja larga con nervio: sube, se vence y termina en punta.
   * @param droop cuánto cae la punta; @param fold cuánto se doblan los lados
   */
  frond(root: Vec3, heading: number, length: number, width: number, rise: number, droop: number, steps: number, low: THREE.Color, high: THREE.Color, sway: number, fold = 0.35, widest = 0.4): void {
    const dir = new Vec3(Math.cos(heading), 0, Math.sin(heading)), side = new Vec3(-Math.sin(heading), 0, Math.cos(heading));
    const at = (t: number): Vec3 => new Vec3().copy(root).addScaled(dir, length * t * (1 - 0.12 * t)).addScaled(UP, rise * t - droop * t * t);
    const wide = (t: number): number => width * Math.max(0.06, Math.sin(Math.PI * Math.min(1, t ** (Math.log(0.5) / Math.log(widest)))));
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps, a = at(t0), b = at(t1), w0 = wide(t0), w1 = i === steps - 1 ? 0 : wide(t1), s0 = sway * t0 * t0, s1 = sway * t1 * t1;
      for (const k of [1, -1]) {
        const c = new Vec3().copy(a).addScaled(side, k * w0).addScaled(UP, -w0 * fold), d = new Vec3().copy(b).addScaled(side, k * w1).addScaled(UP, -w1 * fold);
        const color = this.tone.copy(low).lerp(high, t0 + 0.2 * this.random()).multiplyScalar((k > 0 ? 1.08 : 0.86) * (0.9 + 0.2 * this.random()));
        this.tri(a, c, d, color, [s0, s0, s1]);
        if (i < steps - 1) this.tri(a, d, b, color, [s0, s1, s1]);
        else this.tri(a, d, b, color, [s0, s1, s1]);
      }
    }
  }

  /** Liana: dos tiras finas cruzadas que cuelgan. */
  vine(top: Vec3, length: number, color: THREE.Color): void {
    const steps = 3, { random } = this, bend = (random() - 0.5) * length * 0.16;
    for (let i = 0; i < steps; i++) for (const [dx, dz] of [[4.5, 0], [0, 4.5]] as const) {
      const p = (t: number, k: number): Vec3 => new Vec3(top.x + bend * t * t + dx * k * (1.4 - t), top.y - length * t, top.z + dz * k * (1.4 - t)), t0 = i / steps, t1 = (i + 1) / steps;
      this.tri(p(t0, -1), p(t0, 1), p(t1, 1), color, [0.3 + t0, 0.3 + t0, 0.3 + t1]);
      this.tri(p(t0, -1), p(t1, 1), p(t1, -1), color, [0.3 + t0, 0.3 + t1, 0.3 + t1]);
    }
  }
}

type Growth = (g: Grower, foliage: Tones, random: () => number) => void;
interface Tones { readonly shade: THREE.Color; readonly light: THREE.Color; readonly bark: THREE.Color; readonly barkLight: THREE.Color; readonly glow: THREE.Color; readonly glowOther: THREE.Color }
const v = (x: number, y: number, z: number): Vec3 => new Vec3(x, y, z);

const GROWTH: Record<Species, { readonly tall: number; readonly crown: number; readonly seed: number; readonly grow: Growth }> = {
  // Ceiba: tronco liso con contrafuertes como aletas, y la copa arriba del todo, en varios pisos de sombrilla.
  giant: {
    tall: 2050, crown: 640, seed: 11,
    grow(g, { shade, light, bark, barkLight }, random) {
      const lean = (random() - 0.5) * 120, trunk = [v(0, -160, 0), v(0, 90, 0), v(lean * 0.2, 480, 10), v(lean * 0.6, 980, -10), v(lean, 1500, 0), v(lean, 1720, 0)];
      g.limb(trunk, [150, 92, 66, 58, 62, 40], g.fine ? 8 : 5, bark, barkLight);
      for (let i = 0; i < 6; i++) {
        // Contrafuerte: una aleta triangular que se abre hacia el suelo.
        const a = (i / 6) * Math.PI * 2 + random() * 0.5, out = 210 + random() * 130, top = 330 + random() * 220, c = Math.cos(a), s = Math.sin(a);
        for (const k of [1, -1]) g.tri(v(c * 50 - s * k * 5, top, s * 50 + c * k * 5), v(c * out, -150, s * out), v(c * 40 - s * k * 34, -150, s * 40 + c * k * 34), bark, [0, 0, 0]);
        if (g.fine) g.tri(v(c * out * 0.9, -90, s * out * 0.9), v(c * out * 1.5, -150, s * out * 1.5 + 40), v(c * out * 0.8 - s * 30, -150, s * out * 0.8 + c * 30), bark, [0, 0, 0]);
      }
      const arms = 7;
      for (let i = 0; i < arms; i++) {
        const a = (i / arms) * Math.PI * 2 + random() * 0.6, from = 1260 + random() * 320, reach = 300 + random() * 170, top = from + 230 + random() * 170, end = v(lean + Math.cos(a) * reach, top, Math.sin(a) * reach);
        if (g.fine) g.limb([v(lean * 0.9, from, 0), v(lean + Math.cos(a) * reach * 0.45, from + (top - from) * 0.35, Math.sin(a) * reach * 0.45), end], [34, 22, 9], 4, bark, barkLight);
        g.clump(v(end.x, end.y + 40, end.z), 250 + random() * 90, 120 + random() * 50, 250 + random() * 90, shade, light, 0.35, 0.4);
        if (g.fine) for (let n = 0; n < 2; n++) g.vine(v(end.x + (g.random() - 0.5) * 300, end.y - 10, end.z + (g.random() - 0.5) * 300), 320 + g.random() * 640, shade);
      }
      g.clump(v(lean, 1880, 0), 360, 170, 340, shade, light, 0.4, 0.45);
    },
  },
  // Árbol de copa redonda, a varias alturas.
  broad: {
    tall: 640, crown: 250, seed: 23,
    grow(g, { shade, light, bark, barkLight }, random) {
      g.limb([v(0, -120, 0), v(6, 120, 4), v(-8, 300, -6), v(0, 450, 0)], [44, 27, 20, 12], g.fine ? 6 : 4, bark, barkLight, [0, 0, 0.05, 0.2]);
      const puffs = 5;
      for (let i = 0; i < puffs; i++) {
        const a = (i / puffs) * Math.PI * 2 + random(), r = 96 + random() * 58, y = 330 + random() * 130;
        if (g.fine) g.limb([v(-4, 250, -3), v(Math.cos(a) * r * 0.8, y - 20, Math.sin(a) * r * 0.8)], [13, 5], 3, bark, barkLight, [0.05, 0.3]);
        g.clump(v(Math.cos(a) * r, y, Math.sin(a) * r), 118 + random() * 36, 88 + random() * 26, 118 + random() * 36, shade, light, 0.5);
      }
      g.clump(v(0, 520, 0), 150, 112, 150, shade, light, 0.6);
    },
  },
  // Solo la copa, para ver la selva por arriba.
  dome: {
    tall: 330, crown: 330, seed: 37,
    grow(g, { shade, light }, random) {
      for (const [puffs, out, high, wide] of [[5, 196, 40, 128], [3, 88, 126, 130]] as const) {
        for (let i = 0; i < puffs; i++) {
          const a = (i / puffs) * Math.PI * 2 + random() * 0.8, r = out + random() * 46, w = wide * (0.85 + 0.4 * random());
          g.clump(v(Math.cos(a) * r, high + random() * 60, Math.sin(a) * r), w, w * 0.82, w, shade, light, 0.3, 0.8, 0.5);
        }
      }
    },
  },
  // Mata redonda, para rellenar.
  bush: {
    tall: 150, crown: 130, seed: 83,
    grow(g, { shade, light }, random) {
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + random(), w = 70 + random() * 26;
        g.clump(v(Math.cos(a) * 52, 26 + random() * 34, Math.sin(a) * 52), w, w * 0.85, w, shade, light, 0.3, 0.9, 0.45);
      }
    },
  },
  palm: {
    tall: 560, crown: 250, seed: 41,
    grow(g, { shade, light, bark, barkLight }, random) {
      const lean = 70, top = v(lean, 470, 0);
      g.limb([v(0, -120, 0), v(8, 90, 0), v(30, 260, 0), v(56, 390, 0), top], [26, 17, 14, 12, 15], g.fine ? 6 : 4, bark, barkLight, [0, 0, 0.12, 0.3, 0.5]);
      const leaves = g.fine ? 11 : 7;
      for (let i = 0; i < leaves; i++) {
        const a = (i / leaves) * Math.PI * 2 + random() * 0.4, up = i % 3 === 0;
        g.frond(top, a, 215 + random() * 60, 38, up ? 210 : 120, up ? 170 : 210, g.fine ? 5 : 3, shade, light, 1.1, 0.7, 0.45);
      }
    },
  },
  // Mata de hojas enormes a ras de suelo, con alguna flor encendida.
  fern: {
    tall: 190, crown: 210, seed: 53,
    grow(g, { shade, light, glow }, random) {
      const leaves = g.fine ? 11 : 6;
      for (let i = 0; i < leaves; i++) {
        const a = (i / leaves) * Math.PI * 2 + random() * 0.7, inner = i % 2 === 0;
        g.frond(v(Math.cos(a) * 14, -40, Math.sin(a) * 14), a, inner ? 130 + random() * 40 : 200 + random() * 50, inner ? 46 : 38, inner ? 330 : 250, inner ? 170 : 200, g.fine ? 4 : 2, shade, light, 0.6, 0.25, 0.5);
      }
      if (!g.fine) return;
      for (let i = 0; i < 3; i++) {
        const a = random() * 6.3, r = 30 + random() * 60, y = 120 + random() * 70, p = v(Math.cos(a) * r, y, Math.sin(a) * r);
        for (let k = 0; k < 5; k++) { const b = (k / 5) * Math.PI * 2; g.tri(p, v(p.x + Math.cos(b) * 15, y + 9, p.z + Math.sin(b) * 15), v(p.x + Math.cos(b + 0.8) * 9, y + 4, p.z + Math.sin(b + 0.8) * 9), glow, [0.8, 0.9, 0.9], true); }
      }
    },
  },
  // Corro de setas con las láminas encendidas.
  mushroom: {
    tall: 330, crown: 190, seed: 67,
    grow(g, { shade, bark, barkLight, glow, glowOther }, random) {
      const count = g.fine ? 5 : 3, pale = new THREE.Color().copy(barkLight).lerp(WHITE, 0.25), rim = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const a = i * 2.4 + random(), r = i === 0 ? 0 : 60 + random() * 80, tall = i === 0 ? 250 : 70 + random() * 120, wide = i === 0 ? 135 : 40 + random() * 46, x = Math.cos(a) * r, z = Math.sin(a) * r, lean = (random() - 0.5) * 34;
        const sides = g.fine ? 9 : 5, lit = i % 2 ? glowOther : glow;
        g.limb([v(x, -60, z), v(x + lean * 0.4, tall * 0.5, z), v(x + lean, tall, z)], [wide * 0.17, wide * 0.11, wide * 0.13], g.fine ? 5 : 3, bark, pale);
        const ring = (rr: number, y: number): Vec3[] => Array.from({ length: sides }, (_, k) => v(x + lean + Math.cos((k / sides) * Math.PI * 2) * rr, y, z + Math.sin((k / sides) * Math.PI * 2) * rr));
        const low = ring(wide, tall - wide * 0.12), mid = ring(wide * 0.72, tall + wide * 0.34), tip = v(x + lean, tall + wide * 0.5, z), under = v(x + lean, tall + wide * 0.04, z);
        for (let k = 0; k < sides; k++) {
          const n = (k + 1) % sides;
          rim.copy(shade).lerp(lit, 0.42).multiplyScalar(0.8 + 0.4 * g.random());
          g.tri(low[k], mid[n], low[n], rim, [0, 0, 0]); g.tri(low[k], mid[k], mid[n], rim, [0, 0, 0]);
          g.tri(mid[k], tip, mid[n], rim, [0, 0, 0]);
          // Por debajo, la luz.
          g.tri(under, low[k], low[n], lit, [0, 0, 0], true);
        }
      }
    },
  },
  // Peñasco con musgo por arriba.
  boulder: {
    tall: 170, crown: 170, seed: 79,
    grow(g, { shade, light, bark, barkLight }, random) {
      const grey = new THREE.Color().copy(bark).lerp(barkLight, 0.4), moss = new THREE.Color().copy(shade).lerp(light, 0.4);
      g.clump(v(0, 20, 0), 150, 135, 125, grey, moss, 0, 0.9, 0, false);
      if (g.fine) g.clump(v(120 + random() * 30, -10, 50), 74, 66, 70, grey, moss, 0, 0.9, 0, false);
    },
  },
};

export function growPlant(species: Species, foliage: Foliage): Plant {
  const { tall, crown, seed, grow } = GROWTH[species];
  const tones: Tones = {
    shade: new THREE.Color(foliage.shade), light: new THREE.Color(foliage.light), bark: new THREE.Color(foliage.bark), barkLight: new THREE.Color(foliage.barkLight),
    glow: new THREE.Color(foliage.glow), glowOther: new THREE.Color(foliage.glowOther),
  };
  const [near, far] = [true, false].map((fine) => {
    // Las dos mallas salen de los mismos sorteos de forma; los del detalle van aparte.
    const g = new Grower(fine, seededRandom(seed + 500));
    grow(g, tones, seededRandom(seed));
    return g;
  });
  return { near: packGeometry(near), far, tall, crown };
}

/** Tamaño al azar entre dos límites, con más pequeños que grandes. */
export const sizeBetween = ([least, most]: readonly [number, number], random: () => number): number => lerp(least, most, random() ** 1.4);
