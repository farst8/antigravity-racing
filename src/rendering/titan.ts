import * as THREE from 'three';
import { valueNoise } from '../math/noise';
import { seededRandom } from '../math/random';
import { Vec3, clamp, lerp } from '../math/vec3';
import type { Finger } from '../track/handCircuit';
import { HAND_FINGERS, HAND_THUMB } from '../track/handCircuit';
import { draw } from './canvas';
import type { Living } from './cityLife';
import { standBox, strut } from './islands';
import type { UV } from './meshBuilder';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import { LIGHT_BLENDING } from './wetRoad';

const ARMOR = 0x8f99a6;
const ARMOR_DARK = 0x5a626e;
const RUST = 0x9c3a2a;
const JOINT = 0x2c313b;
const COPPER = 0x8a5a3c;
const CORE = 0x7ff5ec;
const SEAM = 0x2fa9b4;
const EMBER = 0xff7a2a;
/** Unidades que cubre una repetición de la chapa. */
const PLATE_TILE = 1500;
/** Se sigue viendo entre la bruma desde la otra punta de la pista. */
const HAZE = '0.5';

/** Centro del emisor de la palma, en planta, y su radio. */
export const HEART: readonly [number, number] = [150, 5700];
const HEART_RADIUS = 1250;
const BEAM_HEIGHT = 11000;

/** Contorno de la palma, en planta: por dentro de la pista con sitio para sus muros y sus contrafuertes. */
const PALM: ReadonlyArray<readonly [number, number]> = [
  [-6000, 1900], [-5000, 1950], [-3900, 1400], [-1950, 1000], [0, 880], [1830, 800], [3700, 1000], [5000, 1200], [5850, 1650], [5880, 3300], [6250, 4150], [6950, 4080],
  [7480, 4800], [6700, 6200], [5550, 8200], [4300, 10000], [3300, 10450], [0, 10500], [-3500, 10450], [-4950, 9300], [-5850, 7600], [-6100, 5900], [-6080, 3500],
];
/** Bultos de la palma: base del pulgar, canto y raíz de cada dedo. Sitio, altura y radio. */
const MOUNDS: ReadonlyArray<readonly [number, number, number, number]> = [
  [4900, 6100, 430, 1900], [-4100, 7300, 330, 2100], ...HAND_FINGERS.map(({ x, z }) => [x, z + 1500, 250, 850] as const),
];

/** Antebrazo: distancia en z, semiancho y altura. Pasa por debajo de la carretera y al otro lado se hunde en el hielo. */
const FOREARM: ReadonlyArray<readonly [number, number, number]> = [
  [10250, 2300, 520], [10650, 1500, 420], [12000, 1500, 420], [12350, 1950, 640], [12800, 2100, 1000], [14300, 2250, 1080], [14650, 2200, 980],
];
const STUMP: ReadonlyArray<readonly [number, number, number]> = [[15500, 2250, 900], [15800, 2320, 940], [17600, 2350, 560], [19600, 2250, -60]];

/** Foco que baña el coloso: sitio, color y alcance. */
interface Flood { readonly at: Vec3; readonly color: number; readonly reach: number }

export interface Titan extends Living {
  /** Lo más alto de cada dedo, para sus balizas. */
  readonly tips: readonly Vec3[];
  /** Altura de su chapa en un punto de la planta, o null si ahí no hay coloso. Los dedos no cuentan: van entre muros. */
  heightAt(x: number, z: number): number | null;
}

const grain = valueNoise(71);

/** Cuánto se puede avanzar desde el emisor en una dirección antes de salirse de la palma. */
function reach(angle: number): number {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  let best = Infinity;
  PALM.forEach(([x0, z0], i) => {
    const [x1, z1] = PALM[(i + 1) % PALM.length], ax = x0 - HEART[0], az = z0 - HEART[1], ex = x1 - x0, ez = z1 - z0, det = ex * dz - ez * dx;
    if (Math.abs(det) < 1e-6) return;
    const t = (ex * az - ez * ax) / det, u = (dx * az - dz * ax) / det;
    if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t);
  });
  return best;
}

/** Altura de la palma sobre el hielo, sin contar el borde. */
const swell = (x: number, z: number): number =>
  MOUNDS.reduce((h, [mx, mz, tall, r]) => h + tall * Math.exp(-(((x - mx) ** 2 + (z - mz) ** 2) / (r * r))), 540);

/** Chapa gastada: planchas con juntas, remaches, arañazos y chorretones de óxido y de deshielo. */
function plateTexture(): THREE.CanvasTexture {
  const S = 1024, texture = draw(S, S, (g) => {
    const random = seededRandom(404);
    g.fillStyle = '#c4c4c4';
    g.fillRect(0, 0, S, S);
    for (let y = 0; y < S;) {
      const h = Math.min(S - y, 96 + 32 * Math.floor(random() * 4));
      for (let x = 0; x < S;) {
        const w = Math.min(S - x, 128 + 64 * Math.floor(random() * 4)), v = 176 + Math.floor(random() * 52);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(255,255,255,0.4)';
        g.fillRect(x, y, w, 3); g.fillRect(x, y, 3, h);
        g.fillStyle = 'rgba(0,0,0,0.6)';
        g.fillRect(x, y + h - 4, w, 4); g.fillRect(x + w - 4, y, 4, h);
        for (let k = 16; k < w - 10; k += 32) for (const by of [12, h - 20]) {
          g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x + k, y + by, 6, 6);
          g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(x + k, y + by, 4, 2);
        }
        if (random() < 0.22) for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x + w * 0.2, y + h * 0.3 + k * 11, w * 0.6, 5); }
        x += w;
      }
      y += h;
    }
    for (let i = 0; i < 60; i++) {
      const x = random() * S, y = random() * S, long = 40 + random() * 150, wide = 8 + random() * 26;
      const run = g.createLinearGradient(0, y, 0, y + long);
      const ink = random() < 0.4 ? '40,24,14' : '14,18,22';
      run.addColorStop(0, `rgba(${ink},${0.12 + random() * 0.2})`); run.addColorStop(1, `rgba(${ink},0)`);
      g.fillStyle = run;
      g.fillRect(x, y, wide, long);
    }
    for (let i = 0; i < 240; i++) {
      g.strokeStyle = `rgba(255,255,255,${0.1 + random() * 0.3})`;
      g.lineWidth = 1 + random() * 1.6;
      const x = random() * S, y = random() * S, a = random() * 6.3, l = 8 + random() * 60;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Construye el casco: caras orientadas solas hacia fuera y con la chapa a escala constante. */
class Hull {
  readonly solid = new MeshBuilder();
  readonly glow = new MeshBuilder();
  readonly icicles = new MeshBuilder();
  private readonly a = new Vec3();
  private readonly b = new Vec3();
  private readonly n = new Vec3();

  /** @param core punto del interior: la cara mira al lado contrario */
  face(p: readonly [Vec3, Vec3, Vec3, Vec3], core: Vec3, color: number, m = this.solid): void {
    this.n.crossVectors(this.a.subVectors(p[2], p[0]), this.b.subVectors(p[3], p[1])).normalize();
    const { n } = this, outward = n.dot(this.a.subVectors(p[0], core)) + n.dot(this.b.subVectors(p[2], core)) > 0;
    const flat = Math.abs(n.y) > 0.65, size = Math.hypot(n.x, n.z) || 1;
    const uv = (v: Vec3): UV => (flat ? [v.x / PLATE_TILE, v.z / PLATE_TILE] : [(v.x * n.z - v.z * n.x) / size / PLATE_TILE, v.y / PLATE_TILE]);
    const [q0, q1, q2, q3] = outward ? p : [p[3], p[2], p[1], p[0]] as const;
    m.quad(q0, q1, q2, q3, color, [uv(q0), uv(q1), uv(q2), uv(q3)]);
  }

  /** Une dos anillos con el mismo número de puntos. */
  belt(from: readonly Vec3[], to: readonly Vec3[], color: (k: number) => number, m = this.solid): void {
    const core = new Vec3(), n = from.length;
    for (const p of from) core.addScaled(p, 0.5 / n);
    for (const p of to) core.addScaled(p, 0.5 / n);
    for (let k = 0; k < n; k++) this.face([from[k], from[(k + 1) % n], to[(k + 1) % n], to[k]], core, color(k), m);
  }

  /** Tapa un anillo. @param core punto del interior */
  lid(ring: readonly Vec3[], core: Vec3, color: number): void {
    const mid = new Vec3();
    for (const p of ring) mid.addScaled(p, 1 / ring.length);
    for (let k = 0; k < ring.length; k += 2) this.face([mid, ring[k], ring[(k + 1) % ring.length], ring[(k + 2) % ring.length]], core, color);
  }
}

const tone = new THREE.Color();
/** Cada plancha sale algo más clara u oscura que su vecina. */
const worn = (color: number, k: number): number => tone.set(color).multiplyScalar(k).getHex();

const SIDES = 14;
/** Sección de un dedo: un rectángulo muy redondeado. `turn` da la vuelta entera. */
const section = (turn: number): readonly [number, number] => {
  const a = turn * Math.PI * 2, soft = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.55;
  return [soft(Math.cos(a)), soft(Math.sin(a))];
};

/** Dónde se articula cada dedo, en fracción de su largo útil. */
const KNUCKLES = [-0.17, 0.3, 0.64, 1] as const;

/** Dedo de tres falanges, boca arriba y algo encogido: la yema se levanta por encima de la horquilla que la rodea. */
function raiseFinger(hull: Hull, { x, z, lean, length, half }: Finger, ice: number, crest: number, girth: number, seed: number): Vec3 {
  const random = seededRandom(seed), a = (lean * Math.PI) / 180, up = [Math.sin(a), -Math.cos(a)], across = [Math.cos(a), Math.sin(a)];
  const end = length - half + 190;
  /** Altura del eje: sube poco al principio y mucho en la última falange. */
  const spine = (t: number): number => 330 + (crest * 0.62 - 230) * clamp(t / 0.66, 0, 1) ** 1.15 + (crest * 0.38 + 330) * clamp((t - 0.62) / 0.38, 0, 1) ** 1.5;
  const place = (t: number, side: number, lift: number): Vec3 => {
    // La sección se inclina con el dedo: `lift` va perpendicular a él.
    const d = 0.02, slope = ((spine(t + d) - spine(t - d)) / (2 * d * end)), k = 1 / Math.hypot(1, slope), along = t * end - lift * slope * k;
    return new Vec3(x + across[0] * side + up[0] * along, ice + spine(t) + lift * k, z + across[1] * side + up[1] * along);
  };
  const ring = (t: number, w: number, h: number): Vec3[] => Array.from({ length: SIDES }, (_, k) => { const [c, s] = section((k + 0.5) / SIDES); return place(t, c * w, s * h); });
  const width = (t: number): number => girth * lerp(1.04, 0.84, clamp(t, 0, 1));

  for (let bone = 0; bone < 3; bone++) {
    const from = KNUCKLES[bone] + (bone ? 0.024 : 0), to = KNUCKLES[bone + 1] - (bone < 2 ? 0.024 : 0), last = bone === 2, span = to - from;
    const stations = last ? [[0, 0.8], [0.05, 1], [0.5, 1.02], [0.78, 0.94], [0.93, 0.72], [1, 0.4]] : [[0, 0.8], [0.06, 1], [0.35, 1.04], [0.65, 1.02], [0.94, 0.98], [1, 0.78]];
    const shell = stations.map(([u, k]) => ring(from + u * span, width(from) * k, width(from) * 0.84 * k));
    for (let i = 0; i + 1 < shell.length; i++) {
      const shade = 0.82 + random() * 0.3;
      hull.belt(shell[i], shell[i + 1], (k) => worn(k % 7 === 0 ? ARMOR_DARK : ARMOR, shade * (0.9 + 0.2 * grain(k * 3.1 + seed, i * 2.7 + bone * 9))));
    }
    for (const [i, u] of [[0, 0.5], [shell.length - 1, 0.5]] as const) hull.lid(shell[i], place(from + u * span, 0, 0), JOINT);
    // Almohadilla: plancha de color levantada sobre la chapa, partida en tres, con una rendija de luz entre trozo y trozo.
    for (let part = 0; part < 3; part++) {
      const p0 = from + span * (0.1 + part * 0.27), p1 = p0 + span * 0.235, w = width(from) * (last ? 0.52 : 0.6), base = width(from) * 0.8, top = base + 78;
      const low = [place(p0, -w, base), place(p0, w, base), place(p1, w, base), place(p1, -w, base)];
      const high = [place(p0 + 0.006, -w * 0.86, top), place(p0 + 0.006, w * 0.86, top), place(p1 - 0.006, w * 0.86, top), place(p1 - 0.006, -w * 0.86, top)];
      const core = place((p0 + p1) / 2, 0, base - 60), shade = 0.85 + random() * 0.3;
      hull.belt(low, high, () => worn(ARMOR_DARK, shade));
      hull.face([high[0], high[1], high[2], high[3]], core, worn(RUST, shade));
      if (part < 2) hull.face([place(p1 + span * 0.008, -w * 0.8, base + 34), place(p1 + span * 0.008, w * 0.8, base + 34), place(p1 + span * 0.027, w * 0.8, base + 34), place(p1 + span * 0.027, -w * 0.8, base + 34)], core, SEAM, hull.glow);
    }
    // Costados: rendija de luz y vástago hidráulico de articulación a articulación.
    for (const side of [1, -1]) {
      const w = width(from) * 1.045, core = place(from + span / 2, 0, 0);
      for (let k = 0; k < 4; k++) {
        const g0 = from + span * (0.16 + k * 0.18), g1 = g0 + span * 0.12;
        hull.face([place(g0, side * w, -8), place(g1, side * w, -8), place(g1, side * w, 14), place(g0, side * w, 14)], core, k % 2 ? CORE : SEAM, hull.glow);
      }
      if (last) continue;
      const rod = side * width(from) * 1.13, a0 = place(from + span * 0.55, rod, -90), a1 = place(to + 0.05, rod, -70), a2 = place(from + span * 0.1, rod, -110);
      strut(hull.solid, a2, a0, 74, COPPER);
      strut(hull.solid, a0, a1, 40, 0xb8c2cc);
    }
    // Carámbanos por debajo.
    for (let k = 0; k < 9; k++) {
      const t = from + span * (0.06 + random() * 0.86), side = (random() - 0.5) * 1.5 * width(from), long = 70 + random() ** 2 * 300, w = 12 + long * 0.07, root = place(t, side, -width(from) * 0.76);
      if (root.y - long < ice + 30) continue;
      const tip = new Vec3(root.x, root.y - long, root.z), corner = (i: number): Vec3 => new Vec3(root.x + Math.cos(i * 2.094) * w, root.y + 14, root.z + Math.sin(i * 2.094) * w);
      for (let i = 0; i < 3; i++) hull.face([corner(i), corner(i + 1), tip, tip], new Vec3(root.x, root.y - long * 0.3, root.z), 0x9fd2e4, hull.icicles);
    }
  }
  // Articulaciones: tambor atravesado, con su aro de luz.
  for (const t of [KNUCKLES[1], KNUCKLES[2]]) {
    const w = width(t), r = w * 0.74, disc = (side: number, radius: number): Vec3[] => Array.from({ length: SIDES }, (_, k) => {
      const b = (k / SIDES) * Math.PI * 2;
      return place(t + (Math.cos(b) * radius) / end, side, Math.sin(b) * radius);
    });
    const core = place(t, 0, 0), profile = [[-1.12, 0.5], [-1.06, 0.92], [-0.8, 1], [0.8, 1], [1.06, 0.92], [1.12, 0.5]] as const, rings = profile.map(([s, k]) => disc(s * w, r * k));
    for (let i = 0; i + 1 < rings.length; i++) hull.belt(rings[i], rings[i + 1], (k) => (i === 2 ? (k % 2 ? JOINT : 0x3a404c) : COPPER), hull.solid);
    for (const i of [0, rings.length - 1]) hull.lid(rings[i], core, JOINT);
    for (const side of [1, -1]) hull.belt(disc(side * w * 1.125, r * 0.36), disc(side * w * 1.125, r * 0.46), () => CORE, hull.glow);
  }
  return place(1, 0, width(1) * 0.5);
}

/** Palma: coronas de planchas alrededor del emisor, cada una a su altura, con luz en las juntas. */
function raisePalm(hull: Hull, ice: number): void {
  const at = (angle: number, k: number, lift: number): Vec3 => {
    const r = lerp(HEART_RADIUS + 60, reach(angle), k), x = HEART[0] + Math.cos(angle) * r, z = HEART[1] + Math.sin(angle) * r;
    return new Vec3(x, ice + swell(x, z) + lift, z);
  };
  const random = seededRandom(31), rows = [[0, 0.24, 14], [0.25, 0.49, 18], [0.5, 0.74, 22], [0.75, 0.975, 26]] as const;
  for (const [k0, k1, count] of rows) for (let i = 0; i < count; i++) {
    const wide = (Math.PI * 2) / count, a0 = (i + (count % 4 ? 0.5 : 0)) * wide + 0.012, a1 = a0 + wide - 0.024, lift = (random() - 0.5) * 70, shade = 0.8 + random() * 0.36, painted = random() < 0.17;
    const color = worn(painted ? RUST : random() < 0.2 ? ARMOR_DARK : ARMOR, shade), pieces = 2;
    for (let j = 0; j < pieces; j++) {
      const b0 = lerp(a0, a1, j / pieces), b1 = lerp(a0, a1, (j + 1) / pieces), middle = lerp(k0, k1, 0.5), core = at((b0 + b1) / 2, middle, lift - 400), inset = 0.016;
      const s0 = j === 0 ? 0.014 : 0, s1 = j === pieces - 1 ? 0.014 : 0;
      const top = [at(b0 + s0, k0 + inset, lift), at(b1 - s1, k0 + inset, lift), at(b1 - s1, k1 - inset, lift), at(b0 + s0, k1 - inset, lift)] as const, crest = [at(b0 + s0, middle, lift + 18), at(b1 - s1, middle, lift + 18)] as const;
      hull.face([top[0], top[1], crest[1], crest[0]], core, color);
      hull.face([crest[0], crest[1], top[2], top[3]], core, worn(color, 0.94));
      // Bisel y canto, que baja hasta la junta.
      hull.face([at(b0, k0, lift - 60), at(b1, k0, lift - 60), top[1], top[0]], core, worn(color, 0.72));
      hull.face([at(b0, k1, lift - 60), at(b1, k1, lift - 60), top[2], top[3]], core, worn(color, 0.72));
      if (j === 0) hull.face([at(b0, k0, lift - 60), at(b0, k1, lift - 60), top[3], top[0]], core, worn(color, 0.72));
      if (j === pieces - 1) hull.face([at(b1, k0, lift - 60), at(b1, k1, lift - 60), top[2], top[1]], core, worn(color, 0.72));
    }
  }
  // Fondo de las juntas: oscuro, con hilos de luz siguiendo las coronas; por fuera, la falda se clava en el hielo.
  const steps = 72;
  for (let i = 0; i < steps; i++) {
    const b0 = (i / steps) * Math.PI * 2, b1 = ((i + 1) / steps) * Math.PI * 2, mid = (b0 + b1) / 2, core = at(mid, 0.5, -900);
    for (let r = 0; r < 4; r++) hull.face([at(b0, r / 4, -95), at(b1, r / 4, -95), at(b1, (r + 1) / 4, -95), at(b0, (r + 1) / 4, -95)], core, 0x181b22);
    for (const k of [0.245, 0.495, 0.745]) if (i % 6 < 5) hull.face([at(b0, k - 0.004, -48), at(b1, k - 0.004, -48), at(b1, k + 0.004, -48), at(b0, k + 0.004, -48)], core, SEAM, hull.glow);
    const e0 = at(b0, 0.975, -60), e1 = at(b1, 0.975, -60), f0 = at(b0, 0.998, 0), f1 = at(b1, 0.998, 0), inner = at(mid, 0.8, -300);
    const down = (p: Vec3, y: number): Vec3 => new Vec3(p.x, ice + y, p.z);
    hull.face([e0, e1, down(f1, 250), down(f0, 250)], inner, worn(ARMOR_DARK, 0.7 + 0.4 * grain(i * 0.9, 3)));
    hull.face([down(f0, 250), down(f1, 250), down(f1, -60), down(f0, -60)], inner, JOINT);
    if (i % 3 !== 2) hull.face([down(f0, 262), down(f1, 262), down(f1, 246), down(f0, 246)].map((p) => p.addScaled(new Vec3(Math.cos(mid), 0, Math.sin(mid)), 4)) as [Vec3, Vec3, Vec3, Vec3], inner, i % 9 === 0 ? CORE : SEAM, hull.glow);
  }
}

/** Emisor de la palma: aros que bajan hacia un núcleo encendido, con álabes. */
function raiseHeart(hull: Hull, ice: number): void {
  const n = 48, at = (i: number, r: number, h: number): Vec3 => new Vec3(HEART[0] + Math.cos((i / n) * Math.PI * 2) * r, ice + h, HEART[1] + Math.sin((i / n) * Math.PI * 2) * r);
  const profile: ReadonlyArray<readonly [number, number, number, boolean]> = [
    [1330, 430, 0, false], [1300, 700, COPPER, false], [1190, 740, ARMOR, false], [1110, 700, ARMOR_DARK, false], [1080, 560, JOINT, false], [1010, 545, CORE, true], [960, 540, JOINT, false],
    [900, 640, COPPER, false], [840, 640, ARMOR_DARK, false], [800, 420, JOINT, false], [470, 330, 0x1b2029, false], [440, 400, COPPER, false], [400, 400, ARMOR_DARK, false], [380, 330, JOINT, false], [0, 330, 0xd8fffb, true],
  ];
  for (let r = 1; r < profile.length; r++) {
    const [r0, h0] = profile[r - 1], [r1, h1, color, shining] = profile[r];
    for (let i = 0; i < n; i++) {
      const shade = shining ? 1 : 0.86 + 0.28 * grain(Math.floor(i / 3) * 1.7, r * 2.1);
      // Mira siempre hacia arriba: el interior queda debajo.
      hull.face([at(i, r0, h0), at(i + 1, r0, h0), at(i + 1, r1, h1), at(i, r1, h1)], new Vec3(HEART[0], ice + (r1 < r0 && h1 < h0 ? -4000 : -900), HEART[1]), worn(color, shade), shining ? hull.glow : hull.solid);
    }
  }
  for (let i = 0; i < n; i += 2) {
    strut(hull.solid, at(i, 790, 470), at(i + 1.6, 470, 380), 34, 0x4a5260);
    if (i % 4 === 0) strut(hull.glow, at(i + 0.8, 780, 440), at(i + 2.2, 490, 356), 12, CORE);
    if (i % 6 === 0) standBox(hull.solid, at(i, 1245, 0).x, ice + 690, at(i, 1245, 0).z, 120, 110, 120, RUST, ARMOR);
  }
}

/** Antebrazo: tubo de costillas que cruza por debajo de la carretera, se parte y acaba hundido en el hielo. */
function raiseForearm(hull: Hull, ice: number): void {
  const random = seededRandom(57), arc = 16;
  const rib = ([z, half, tall]: readonly [number, number, number]): Vec3[] => Array.from({ length: arc + 1 }, (_, k) => {
    const [c, s] = section((k / arc) * 0.5);
    return new Vec3(HEART[0] + c * half, ice + (s <= 0 ? -120 : lerp(-120, tall, s)), z);
  });
  for (const [part, stations] of [FOREARM, STUMP].entries()) {
    for (let i = 0; i + 1 < stations.length; i++) {
      const a = rib(stations[i]), b = rib(stations[i + 1]), z = (stations[i][0] + stations[i + 1][0]) / 2, core = new Vec3(HEART[0], ice - 400, z), low = stations[i][2] === stations[i + 1][2];
      const cuts = stations[i + 1][0] - stations[i][0] > 1000 ? 3 : 1;
      for (let c = 0; c < cuts; c++) for (let k = 0; k < arc; k++) {
        const mix = (u: Vec3, v: Vec3, t: number): Vec3 => new Vec3().lerpVectors(u, v, t), q0 = c / cuts, q1 = (c + 1) / cuts, shade = 0.76 + 0.4 * grain(k * 1.4 + part * 20, z * 0.004 + c * 2.3);
        hull.face([mix(a[k], b[k], q0), mix(a[k + 1], b[k + 1], q0), mix(a[k + 1], b[k + 1], q1), mix(a[k], b[k], q1)], core, worn(low ? JOINT : (k + c) % 5 === 0 ? RUST : ARMOR, shade));
      }
      if (low) continue;
      for (let k = 0; k < arc; k++) {
        const lifted = (p: Vec3): Vec3 => new Vec3().copy(p).addScaled(new Vec3(0, 1, 0), 10), next = (p: Vec3): Vec3 => new Vec3(p.x, p.y, p.z + 16);
        if (k > 1 && k < arc - 2 && k % 4 !== 1) hull.face([lifted(b[k]), lifted(b[k + 1]), lifted(next(b[k + 1])), lifted(next(b[k]))], core, SEAM, hull.glow);
      }
    }
  }
  // La fractura: costillas dobladas, cables colgando y brasas que aún no se han apagado.
  const [z0, w0, h0] = FOREARM[FOREARM.length - 1], [z1, w1, h1] = STUMP[0];
  for (let i = 0; i < 26; i++) {
    const [c, s] = section(0.03 + (i / 25) * 0.44), root = new Vec3(HEART[0] + c * w0 * 0.93, ice + lerp(-100, h0 * 0.93, Math.max(0, s)), z0 - 20);
    const bent = new Vec3(root.x + (random() - 0.5) * 240, root.y - 60 - random() * 200, root.z + 180 + random() * 330);
    strut(hull.solid, root, bent, 30 + random() * 40, i % 3 ? JOINT : COPPER);
    if (i % 2) continue;
    const far = new Vec3(HEART[0] + c * w1 * 0.9, ice + lerp(-80, h1 * 0.9, Math.max(0, s)), z1 + 20), sag = new Vec3().lerpVectors(bent, far, 0.55);
    sag.y = Math.max(ice + 10, sag.y - 260 - random() * 200);
    strut(hull.solid, bent, sag, 22, 0x1c2028);
    strut(hull.solid, sag, far, 22, 0x1c2028);
    if (i % 4 === 0) strut(hull.glow, new Vec3().lerpVectors(root, bent, 0.8), bent, 34, EMBER);
  }
  for (const [z, w, h, toward] of [[z0, w0, h0, -1], [z1, w1, h1, 1]] as const) {
    const mouth = Array.from({ length: arc + 1 }, (_, k) => { const [c, s] = section((k / arc) * 0.5); return new Vec3(HEART[0] + c * w * 0.97, ice + (s <= 0 ? -120 : lerp(-120, h * 0.97, s)), z); });
    const base = new Vec3(HEART[0], ice - 120, z), core = new Vec3(HEART[0], ice, z + toward * 400);
    for (let k = 0; k < arc; k += 1) hull.face([base, mouth[k], mouth[k + 1], base], core, 0x14161c);
    for (let k = 0; k < 9; k++) {
      const u = (random() - 0.5) * 1.5, y = ice + random() * h * 0.6 * (1 - u * u * 0.6);
      hull.face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => new Vec3(HEART[0] + u * w * 0.8 + i * (30 + 60 * grain(k, z)), y + j * 26, z - toward * 6)) as [Vec3, Vec3, Vec3, Vec3], core, k % 3 ? EMBER : 0xffc27a, hull.glow);
    }
  }
}

/** Chapa con la nieve que se ha ido posando en lo que mira arriba: a manchas, según el sitio. */
function snowyMaterial(map: THREE.Texture): THREE.MeshLambertMaterial {
  const material = mixedMaterial({ map }), paint = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    paint(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
float flake( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float drift( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( flake( i ), flake( i + vec2( 1.0, 0.0 ) ), f.x ), mix( flake( i + vec2( 0.0, 1.0 ) ), flake( i + 1.0 ), f.x ), f.y );
}`)
      .replace('totalEmissiveRadiance +=', `float settled = drift( vFogPos.xz / 620.0 ) * 0.5 + drift( vFogPos.xz / 190.0 ) * 0.3 + drift( vFogPos.xz / 47.0 ) * 0.2;
  float snow = smoothstep( 0.5, 0.86, dot( normal, viewMatrix[ 1 ].xyz ) ) * smoothstep( 0.5, 0.6, settled ) * vColor.a;
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.25, 0.39, 0.47 ), snow * 0.92 );
  totalEmissiveRadiance +=`);
  };
  material.customProgramCacheKey = () => 'titan';
  return material;
}

/** Focos sobre el coloso, ya calculados en el color de sus vértices: no cuestan nada al dibujar. */
function bathe(geometry: THREE.BufferGeometry, floods: readonly Flood[]): THREE.BufferGeometry {
  const lit = geometry.clone();
  lit.computeVertexNormals();
  const pos = geometry.getAttribute('position'), normal = lit.getAttribute('normal'), color = geometry.getAttribute('color'), hue = new THREE.Color(), p = new Vec3(), n = new Vec3(), to = new Vec3();
  for (let i = 0; i < pos.count; i++) {
    if (color.getW(i) < 0.5) continue;
    p.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    n.set(normal.getX(i), normal.getY(i), normal.getZ(i));
    let [r, g, b] = [color.getX(i), color.getY(i), color.getZ(i)];
    const base = [r, g, b];
    for (const { at, color: lamp, reach: far } of floods) {
      const d = to.subVectors(at, p).length(), e = Math.exp(-((d / far) ** 2)) * (0.2 + 0.8 * Math.max(0, to.dot(n) / d)) * 3.4;
      if (e < 0.01) continue;
      hue.set(lamp);
      r += base[0] * hue.r * e; g += base[1] * hue.g * e; b += base[2] * hue.b * e;
    }
    color.setXYZ(i, Math.min(1, r), Math.min(1, g), Math.min(1, b));
  }
  return geometry;
}

/** Columna de luz que sale del emisor y se pierde en la aurora. */
function createBeam(ice: number): { readonly mesh: THREE.Group; readonly time: { value: number } } {
  const time = { value: 0 }, mesh = new THREE.Group();
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, ...LIGHT_BLENDING, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { time },
    vertexShader: `
varying float vHeight;
varying vec3 vNormalView;
varying vec3 vToEye;
varying float vTurn;
void main() {
  vec4 p = modelViewMatrix * vec4( position, 1.0 );
  vHeight = uv.y;
  vTurn = uv.x;
  vNormalView = normalMatrix * normal;
  vToEye = - p.xyz;
  gl_Position = projectionMatrix * p;
}`,
    fragmentShader: `
uniform float time;
varying float vHeight;
varying vec3 vNormalView;
varying vec3 vToEye;
varying float vTurn;
void main() {
  float facing = abs( dot( normalize( vNormalView ), normalize( vToEye ) ) );
  float pulse = 0.82 + 0.18 * sin( time * 0.9 - vHeight * 9.0 ), veil = 0.8 + 0.2 * sin( vTurn * 50.26 + time * 0.35 );
  vec3 color = mix( vec3( 0.42, 1.0, 0.92 ), vec3( 0.3, 0.72, 1.0 ), vHeight );
  gl_FragColor = vec4( color * pow( facing, 2.0 ) * pow( max( 0.0, 1.0 - vHeight ), 1.8 ) * pulse * veil * 0.3, 1.0 );
  #include <colorspace_fragment>
}`,
  });
  for (const [low, high] of [[390, 760], [130, 230]] as const) {
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(high, low, BEAM_HEIGHT, 28, 1, true), material);
    cone.position.set(HEART[0], ice + 340 + BEAM_HEIGHT / 2, HEART[1]);
    cone.renderOrder = 3;
    mesh.add(cone);
  }
  return { mesh, time };
}

/** Cuánto se encoge cada dedo. La mano está casi abierta: la pista, llana, pasa a media altura y solo asoman las yemas. */
const CRESTS = [420, 540, 760, 620] as const;
const THUMB_CREST = 480;

/**
 * El Titán: la mano abierta de un coloso mecánico caído sobre el lago, boca arriba y medio hundida. La pista le sigue el
 * contorno, así que cada recta corre junto a un dedo y cada horquilla rodea una yema.
 */
export function createTitan(ice: number, lamps: readonly Flood[]): Titan {
  const hull = new Hull(), group = new THREE.Group();
  const tips = HAND_FINGERS.map((finger, i) => raiseFinger(hull, finger, ice, CRESTS[i], 305, 100 + i));
  tips.push(raiseFinger(hull, HAND_THUMB, ice, THUMB_CREST, 345, 110));
  raisePalm(hull, ice);
  raiseHeart(hull, ice);
  raiseForearm(hull, ice);
  const metal = snowyMaterial(plateTexture()), frost = mixedMaterial();
  for (const material of [metal, frost]) material.defines = { ...material.defines, HAZE };
  const heart: Flood = { at: new Vec3(HEART[0], ice + 1500, HEART[1]), color: CORE, reach: 2500 }, floods = [heart, ...lamps];
  group.add(new THREE.Mesh(bathe(hull.solid.build({ glow: hull.glow }), floods), metal), new THREE.Mesh(hull.icicles.build(), frost));
  const beam = createBeam(ice);
  group.add(beam.mesh);
  return {
    group, tips,
    heightAt(x, z) {
      const dx = x - HEART[0], dz = z - HEART[1], r = Math.hypot(dx, dz);
      if (r < reach(Math.atan2(dz, dx))) return ice + swell(x, z);
      const arm = [...FOREARM, ...STUMP], i = arm.findIndex(([at], k) => k > 0 && z < at && z >= arm[k - 1][0]);
      if (i < 1) return null;
      const t = (z - arm[i - 1][0]) / (arm[i][0] - arm[i - 1][0]), half = lerp(arm[i - 1][1], arm[i][1], t), tall = lerp(arm[i - 1][2], arm[i][2], t), side = Math.abs(dx) / half;
      return side < 1 ? ice + tall * (1 - side ** 3.6) ** 0.275 : null;
    },
    animate: (seconds) => { beam.time.value = seconds; },
  };
}
