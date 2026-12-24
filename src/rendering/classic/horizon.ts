import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { seededRandom } from '../../math/random';
import { clamp, lerp } from '../../math/vec3';
import { SUNWARD_POWER } from '../sunset';
import type { ClassicLook } from './look';
import { CLASSIC_SKIES } from './look';

/** Tamaño de todo respecto a sus medidas. */
const SCALE = 1.3;
/** A qué distancia está el horizonte, y hasta dónde bajan sus cimientos: el suelo los tapa. */
const RADIUS = 15000, ROOT = -2700;

type Spot = readonly [x: number, y: number, z: number];

/**
 * Siluetas del horizonte en una sola malla que acompaña a la cámara. Cada pieza se coloca en un arco: `x` corre a lo largo de él, `y` sube desde
 * la línea del horizonte y `z` viene hacia quien mira. La luz y la bruma van ya en el color.
 */
class Silhouettes {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly sun: THREE.Vector3;
  private readonly tint: THREE.Color;
  private readonly haze: THREE.Color;
  private readonly glow: THREE.Color;
  private readonly night: boolean;
  private angle = 0;
  random = seededRandom(1);
  /** De dónde arranca lo que se construye, y cuánto sube todo ello. */
  root = ROOT;
  lift = 0;

  constructor({ layout: { sky } }: ClassicLook) {
    const { ramp, far, glow, sun, night } = CLASSIC_SKIES[sky], seen = (hex: number): THREE.Color => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);
    this.sun = new THREE.Vector3(...sun).normalize();
    this.tint = seen(far);
    this.haze = seen(ramp[0]);
    this.glow = seen(glow);
    this.night = night;
  }

  /** Lo siguiente se construye mirando hacia ahí, en grados. */
  face(degrees: number, seed: number): this {
    this.angle = (degrees * Math.PI) / 180;
    this.random = seededRandom(seed);
    return this;
  }

  private place([x, y, z]: Spot): THREE.Vector3 {
    const a = this.angle + x / RADIUS;
    return new THREE.Vector3(Math.sin(a) * (RADIUS - z), y + this.lift, -Math.cos(a) * (RADIUS - z));
  }

  /** @param tone de 0 a 1, o un color propio; @param lit luz propia: ventanas y focos */
  tri(p: Spot, q: Spot, r: Spot, tone: number, lit?: number): void {
    const a = this.place(p), b = this.place(q), c = this.place(r), normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    const middle = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3);
    if (normal.dot(middle) > 0) { normal.negate(); [b.x, b.y, b.z, c.x, c.y, c.z] = [c.x, c.y, c.z, b.x, b.y, b.z]; }
    // Luz de cielo desde arriba y del sol desde su lado.
    const light = 0.5 + 0.2 * normal.y + 0.42 * Math.max(0, normal.dot(this.sun)), sunward = Math.pow(0.5 + (0.5 * (middle.x * this.sun.x + middle.z * this.sun.z)) / (Math.hypot(middle.x, middle.z) * Math.hypot(this.sun.x, this.sun.z)), SUNWARD_POWER);
    const air = new THREE.Color().copy(this.haze).lerp(this.glow, this.night ? 0 : sunward);
    for (const v of [a, b, c]) {
      const shade = new THREE.Color();
      if (lit !== undefined) shade.setHex(lit, THREE.LinearSRGBColorSpace);
      else {
        shade.copy(this.tint).multiplyScalar(clamp(tone * light * (this.night ? 0.42 : 1), 0, 1));
        // Abajo la bruma se las come; arriba se ven casi limpias.
        shade.lerp(air, this.night ? 0.25 + 0.4 * Math.exp(-Math.max(0, v.y) / 500) : 0.14 + 0.52 * Math.exp(-Math.max(0, v.y + 200) / 800));
      }
      this.positions.push(v.x, v.y, v.z);
      this.colors.push(shade.r, shade.g, shade.b);
    }
  }
  quad(a: Spot, b: Spot, c: Spot, d: Spot, tone: number, lit?: number): void { this.tri(a, b, c, tone, lit); this.tri(a, c, d, tone, lit); }

  box(x0: number, x1: number, y0: number, y1: number, tone: number, depth = 300, z = 0): void {
    const f = z + depth / 2, k = z - depth / 2;
    this.quad([x0, y0, f], [x1, y0, f], [x1, y1, f], [x0, y1, f], tone);
    this.quad([x0, y0, k], [x0, y0, f], [x0, y1, f], [x0, y1, k], tone);
    this.quad([x1, y0, k], [x1, y0, f], [x1, y1, f], [x1, y1, k], tone);
    this.quad([x0, y1, f], [x1, y1, f], [x1, y1, k], [x0, y1, k], tone);
  }
  /** Lo que sale de girar un perfil: columnas, cúpulas, esferas, discos. Solo la mitad que se ve. */
  lathe(x: number, z: number, profile: ReadonlyArray<readonly [radius: number, y: number, tone?: number]>, sides = 12, tone = 0.8, squash = 1): void {
    const half = Math.ceil(sides / 2) + 1, at = (r: number, y: number, n: number): Spot => { const a = Math.PI * (n / half); return [x - Math.cos(a) * r, y, z + Math.sin(a) * r * squash]; };
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1], [r1, y1, own = tone] = profile[i];
      for (let n = 0; n < half; n++) {
        const [a, b, c, d] = [at(r0, y0, n), at(r0, y0, n + 1), at(r1, y1, n + 1), at(r1, y1, n)];
        if (r1 > 0.5) this.quad(a, b, c, d, own);
        else this.tri(a, b, c, own);
      }
    }
  }
  sphere(x: number, y: number, z: number, r: number, tone: number, stretch = 1): void {
    this.lathe(x, z, Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * Math.PI; return [Math.max(0, Math.cos(a) * r), y + Math.sin(a) * r * stretch] as const; }), 14, tone);
  }
  /** Plancha recortada: el contorno, en el sentido que sea, y su canto. */
  slab(outline: ReadonlyArray<readonly [number, number]>, z: number, depth: number, tone: number): void {
    const n = outline.length, mx = outline.reduce((s, p) => s + p[0], 0) / n, my = outline.reduce((s, p) => s + p[1], 0) / n;
    for (let i = 0; i < n; i++) {
      const [x0, y0] = outline[i], [x1, y1] = outline[(i + 1) % n];
      this.tri([mx, my, z + depth / 2], [x0, y0, z + depth / 2], [x1, y1, z + depth / 2], tone);
      this.quad([x0, y0, z - depth / 2], [x1, y1, z - depth / 2], [x1, y1, z + depth / 2], [x0, y0, z + depth / 2], tone * 0.8);
    }
  }
  /** Tubo que pasa por unos puntos y se va afilando. */
  tube(path: readonly Spot[], from: number, to: number, tone: number): void {
    for (let i = 1; i < path.length; i++) {
      const p = path[i - 1], q = path[i], r0 = lerp(from, to, (i - 1) / (path.length - 1)), r1 = lerp(from, to, i / (path.length - 1)), long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / long, ny = (q[0] - p[0]) / long;
      const edge = (s: Spot, r: number, k: number): Spot => [s[0] + nx * r * Math.cos(k), s[1] + ny * r * Math.cos(k), s[2] + r * Math.sin(k)];
      for (let k = 0; k < 4; k++) this.quad(edge(p, r0, (k / 4) * Math.PI), edge(p, r0, ((k + 1) / 4) * Math.PI), edge(q, r1, ((k + 1) / 4) * Math.PI), edge(q, r1, (k / 4) * Math.PI), tone);
    }
  }
  /** Hileras de ventanas en una fachada: de noche encendidas, de día apenas unas rendijas oscuras. */
  windows(x0: number, x1: number, y0: number, y1: number, z: number, size = 58): void {
    const { random, night } = this, cols = Math.floor((x1 - x0) / size), rows = Math.floor((y1 - y0) / (size * 1.5));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (random() < (night ? 0.55 : 0.6)) continue;
      const x = x0 + (i + 0.5) * ((x1 - x0) / cols), y = y0 + (j + 0.5) * ((y1 - y0) / rows), w = size * 0.27, h = size * 0.42;
      this.quad([x - w, y - h, z + 45], [x + w, y - h, z + 45], [x + w, y + h, z + 45], [x - w, y + h, z + 45], 0.28, night ? [0xffa040, 0xff6aa8, 0xffe070, 0xffc860][Math.floor(random() * 4)] : undefined);
    }
  }
  beacon(x: number, y: number, z: number, r: number, color: number): void {
    this.quad([x - r, y, z + 50], [x, y - r, z + 50], [x + r, y, z + 50], [x, y + r, z + 50], 1, this.night ? color : undefined);
  }

  mesh(): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    // El material devuelve el color a como se ve: aquí se guarda ya deshecho ese paso.
    const c = new THREE.Color(), colors = new Float32Array(this.colors.length);
    for (let i = 0; i < colors.length; i += 3) c.setRGB(this.colors[i], this.colors[i + 1], this.colors[i + 2], THREE.SRGBColorSpace).toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  }
}

type Draw = (s: Silhouettes, x: number, k: number) => void;

// --- Piezas de ciudad. `x` es su centro y `k` su tamaño ---
const block = (s: Silhouettes, x: number, w: number, top: number, z: number, tone: number): void => {
  s.box(x - w / 2, x + w / 2, s.root, top, tone, w * 0.7, z);
  s.windows(x - w * 0.42, x + w * 0.42, 60, top - 60, z + w * 0.35);
  if (s.random() < 0.5) s.box(x - w * 0.22, x + w * 0.22, top, top + w * 0.3, tone * 0.94, w * 0.3, z);
  if (s.random() < 0.35) { s.box(x - 9, x + 9, top, top + 420, tone * 0.8, 18, z); s.beacon(x, top + 440, z, 26, 0xff4040); }
};
/** Dos torres que se separan al subir, unidas por pasarelas. */
const twins: Draw = (s, x, k) => {
  for (const side of [-1, 1]) {
    const at = (h: number): number => x + side * k * (170 + 0.17 * h);
    s.slab([[at(0) - 130 * k, s.root], [at(0) + 130 * k, s.root], [at(2400) + 70 * k, 2100 * k + side * 130 * k], [at(2400) - 70 * k, 2100 * k - side * 130 * k]], 500, 240, 1);
    for (let i = 0; i < 9; i++) { const y = (300 + i * 200) * k, c = at(y / k); s.windows(c - 95 * k, c + 95 * k, y, y + 110 * k, 625, 48); }
  }
  for (const h of [700, 1300]) s.box(x - 380 * k, x + 380 * k, h * k, (h + 80) * k, 0.78, 160, 480);
};
/** Torre en forma de vela. */
const sail: Draw = (s, x, k) => {
  s.slab([[x - 300 * k, s.root], [x + 330 * k, s.root], [x + 330 * k, 200 * k], [x + 250 * k, 1000 * k], [x + 90 * k, 1750 * k], [x - 200 * k, 2350 * k], [x - 270 * k, 1500 * k]], 420, 220, 0.96);
  for (let i = 0; i < 10; i++) { const y = (150 + i * 190) * k, right = lerp(300, -150, (i / 10) ** 1.7) * k; s.box(x - 262 * k, x + right, y, y + 34 * k, 0.6, 40, 545); }
  s.box(x - 214 * k, x - 190 * k, 2300 * k, 2900 * k, 0.8, 30, 420);
};
/** Cúpula sobre una base de anillos. */
const dome: Draw = (s, x, k) => {
  s.lathe(x, 300, [[900 * k, s.root], [900 * k, 260 * k], [980 * k, 280 * k, 0.6], [980 * k, 380 * k, 1], [840 * k, 400 * k, 0.7], [840 * k, 520 * k, 0.9]], 22, 0.85);
  s.lathe(x, 300, Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * (Math.PI / 2); return [Math.cos(a) * 780 * k, 520 * k + Math.sin(a) * 640 * k, i % 2 ? 1 : 0.86] as const; }), 22, 1);
  s.box(x - 14, x + 14, 1140 * k, 1700 * k, 0.8, 24, 300);
  for (let i = -5; i <= 5; i++) s.beacon(x + i * 165 * k, 330 * k, 300 + Math.sqrt(Math.max(0, 980 ** 2 - (i * 165) ** 2)) * k, 34 * k, 0xffd060);
};
const spheres: Draw = (s, x, k) => {
  s.lathe(x, 350, [[150 * k, s.root], [90 * k, 1900 * k]], 10, 0.75);
  for (const [y, r] of [[420, 330], [980, 250], [1440, 190], [1800, 140]] as const) { s.sphere(x, y * k, 350, r * k, 1); s.lathe(x, 350, [[r * k * 1.02, (y - 24) * k], [r * k * 1.22, y * k, 0.6], [r * k * 1.02, (y + 24) * k, 0.8]], 14, 0.6); }
};
const saucer: Draw = (s, x, k) => {
  s.lathe(x, 350, [[260 * k, s.root], [120 * k, 500 * k], [90 * k, 1500 * k], [520 * k, 1640 * k, 0.55], [600 * k, 1740 * k, 1], [420 * k, 1880 * k, 0.9], [150 * k, 1960 * k, 1], [30 * k, 2500 * k, 0.8]], 18, 0.9);
  for (let i = -4; i <= 4; i++) s.beacon(x + i * 120 * k, 1725 * k, 350 + Math.sqrt(Math.max(0, 595 ** 2 - (i * 120) ** 2)) * k, 30 * k, 0xffe060);
};
/** Carretes apilados. */
const spool: Draw = (s, x, k) => {
  const rings: Array<readonly [number, number, number?]> = [[300 * k, s.root]];
  for (let i = 0; i < 6; i++) { const y = i * 360, w = 1 - i * 0.1; rings.push([330 * w * k, y * k, 0.8], [330 * w * k, (y + 90) * k, 1], [120 * w * k, (y + 190) * k, 0.6], [330 * w * k, (y + 330) * k, 0.72]); }
  rings.push([30 * k, 2500 * k, 0.9]);
  s.lathe(x, 350, rings, 14, 0.9);
};
const stepped: Draw = (s, x, k) => {
  for (let i = 0; i < 6; i++) { const w = (420 - i * 62) * k; s.box(x - w, x + w, i ? (i * 330 - 60) * k : s.root, (i + 1) * 330 * k, 0.94 - (i % 2) * 0.12, w, 380); s.windows(x - w * 0.9, x + w * 0.9, (i * 330 + 40) * k, ((i + 1) * 330 - 40) * k, 380 + w / 2); }
  s.box(x - 20 * k, x + 20 * k, 1980 * k, 2600 * k, 0.8, 30, 380);
};
const chimneys: Draw = (s, x, k) => {
  for (const [dx, h, r] of [[-420, 900, 90], [-150, 1250, 110], [190, 1050, 90]] as const) s.lathe(x + dx * k, 350, [[r * 1.3 * k, s.root], [r * k, (h - 160) * k], [r * k, (h - 60) * k, 0.55], [r * k, h * k, 1]], 10, 0.88);
  // Grúa.
  s.box(x + 460 * k, x + 510 * k, s.root, 1500 * k, 0.75, 50, 300);
  s.box(x + 120 * k, x + 780 * k, 1500 * k, 1560 * k, 0.8, 50, 300);
  s.box(x + 180 * k, x + 196 * k, 980 * k, 1500 * k, 0.6, 16, 300);
};
const silos: Draw = (s, x, k) => {
  for (let i = 0; i < 5; i++) s.lathe(x + (i - 2) * 230 * k, 340, [[105 * k, s.root], [105 * k, (520 + (i % 2) * 120) * k], [70 * k, (590 + (i % 2) * 120) * k, 1], [0, (620 + (i % 2) * 120) * k, 1]], 10, 0.9);
};
const needle: Draw = (s, x, k) => { s.lathe(x, 420, [[230 * k, s.root], [130 * k, 900 * k], [170 * k, 1000 * k, 0.6], [170 * k, 1120 * k, 1], [60 * k, 1300 * k, 0.8], [18 * k, 2900 * k, 1]], 8, 0.92); s.beacon(x, 2920 * k, 420, 40, 0xff4040); };

/** Ciudad de fondo: casas bajas, bloques y, delante, las torres que la distinguen. */
const city = (marks: ReadonlyArray<readonly [Draw, number, number]>, tall = 1): Draw => (s, x, k) => {
  const { random } = s, wide = 5600 * k;
  for (let i = 0; i < 26; i++) { const at = x - wide / 2 + ((i + random()) / 26) * wide, w = 260 + random() * 300; s.box(at - w / 2, at + w / 2, s.root, (140 + random() * 330) * k, 0.62 + random() * 0.18, w, -400 - random() * 500); }
  for (let i = 0; i < 15; i++) { const at = x - wide * 0.44 + ((i + random() * 0.8) / 15) * wide * 0.88, near = 1 - Math.abs(at - x) / (wide * 0.6); block(s, at, 200 + random() * 240, (380 + random() * 900 * near) * tall * k, -(i % 3) * 180, 0.7 + random() * 0.24); }
  for (const [draw, dx, size] of marks) draw(s, x + dx * k, size * tall * k);
};

/** Ciudad en alto, sobre una plataforma con patas: las de Big Blue. */
const raised = (inner: Draw): Draw => (s, x, k) => {
  for (let i = -3; i <= 3; i++) s.lathe(x + i * 900 * k, -100, [[210 * k, s.root], [130 * k, 200 * k], [330 * k, 420 * k, 0.6]], 10, 0.7);
  s.lathe(x, 0, [[3100 * k, 400 * k], [3500 * k, 480 * k, 0.55], [3500 * k, 560 * k, 1], [3200 * k, 600 * k, 0.9]], 30, 0.8, 0.3);
  // Lo de encima arranca de la plataforma, no del agua.
  s.root = 560 * k;
  s.lift = 480 * k;
  inner(s, x, k);
  s.root = ROOT;
  s.lift = 0;
};

/** Macizo de picos a facetas. */
const range = (wide: number, tall: number, peaks: number, flat = 0): Draw => (s, x, k) => {
  const { random } = s, columns = 34, rows = 4, seed = Math.floor(random() * 900), noise = valueNoise(seed), tops = Array.from({ length: peaks }, (_, i) => ({ at: (i + 0.2 + random() * 0.6) / peaks, high: 0.55 + random() * 0.45, sharp: 2.2 + random() * 2.2 }));
  const height = (u: number, row: number): number => {
    const ridge = Math.max(...tops.map(({ at, high, sharp }) => high * Math.max(0, 1 - Math.abs(u - at) * peaks * 0.5 * sharp ** 0.5)));
    const cut = flat > 0 ? Math.min(ridge, flat + noise(u * 30, 3) * 0.04) : ridge;
    return (cut * Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.4 * (1 - (row / rows) * 0.86) + (noise(u * 24, row * 2 + 5) - 0.5) * 0.17 * (row ? 1 : 0.6)) * tall * k;
  };
  const at = (c: number, row: number): Spot => { const u = c / columns; return [x + (u - 0.5) * wide * k + (noise(c * 1.7, row * 3 + 40) - 0.5) * 120 * k, row === rows ? s.root : Math.max(-400, height(u, row)), row * 420 * k - 300]; };
  for (let c = 0; c < columns; c++) for (let r = 0; r < rows; r++) {
    const p = at(c, r), q = at(c + 1, r), m = at(c + 1, r + 1), n = at(c, r + 1), tone = 0.74 + 0.24 * noise(c * 1.3, r * 2.1 + 20);
    s.tri(p, q, m, tone);
    s.tri(p, m, n, tone * 0.93);
  }
};
/** Dos cumbres unidas por un cable. */
const joined: Draw = (s, x, k) => {
  range(3000, 1900, 2)(s, x - 1900 * k, k);
  range(3000, 1700, 2)(s, x + 1900 * k, k);
  const from: Spot = [x - 1600 * k, 1300 * k, 500], to: Spot = [x + 1600 * k, 1200 * k, 500];
  for (const [px, py] of [from, to]) s.box(px - 40, px + 40, 300 * k, py + 160, 0.6, 60, 500);
  s.tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [lerp(from[0], to[0], t), lerp(from[1], to[1], t) + 150 - Math.sin(Math.PI * t) * 260 * k, 500] as Spot; }), 16, 16, 0.4);
  for (const t of [0.3, 0.62]) { const cx = lerp(from[0], to[0], t), cy = lerp(from[1], to[1], t) + 150 - Math.sin(Math.PI * t) * 260 * k; s.box(cx - 80, cx + 80, cy - 150, cy - 20, 0.95, 90, 500); }
};
/** Calavera con cuernos, tallada en un monte. */
const skull: Draw = (s, x, k) => {
  range(5200, 1100, 5)(s, x, k);
  s.lathe(x, 700, [[520 * k, -300], [430 * k, 360 * k], [560 * k, 700 * k, 0.95], [600 * k, 1080 * k, 1], [470 * k, 1420 * k, 1], [210 * k, 1590 * k, 1], [0, 1630 * k, 1]], 14, 0.9);
  // Pico, cuencas y cuernos.
  s.slab([[x - 170 * k, 760 * k], [x + 170 * k, 760 * k], [x + 60 * k, 250 * k], [x, 40 * k], [x - 60 * k, 250 * k]], 1330, 160, 0.98);
  for (const side of [-1, 1]) {
    s.slab([[x + side * 90 * k, 900 * k], [x + side * 330 * k, 830 * k], [x + side * 400 * k, 1050 * k], [x + side * 150 * k, 1090 * k]], 1300, 30, 0.14);
    s.tube([[x + side * 430 * k, 1300 * k, 760], [x + side * 760 * k, 1420 * k, 760], [x + side * 1010 * k, 1660 * k, 760], [x + side * 1080 * k, 2020 * k, 760], [x + side * 960 * k, 2360 * k, 760]], 170 * k, 14 * k, 0.86);
  }
  for (let i = -2; i <= 2; i++) s.box(x + i * 75 * k - 22 * k, x + i * 75 * k + 22 * k, 300 * k, 420 * k, 1, 40, 1290);
};
/** Árbol gigante. */
const tree: Draw = (s, x, k) => {
  const { random } = s;
  s.lathe(x, 300, [[620 * k, s.root], [330 * k, 100 * k], [210 * k, 700 * k], [260 * k, 1100 * k]], 10, 0.55);
  for (const side of [-1, 1]) s.tube([[x, 700 * k, 360], [x + side * 500 * k, 1200 * k, 360], [x + side * 900 * k, 1500 * k, 360]], 130 * k, 60 * k, 0.5);
  for (let i = 0; i < 60; i++) { const a = random() * Math.PI * 2, r = Math.sqrt(random()) * 1250 * k, up = Math.sin(a) * r * 0.55; s.sphere(x + Math.cos(a) * r * 1.3, 1780 * k + up, 200 + random() * 600, (150 + random() * 190) * k, 0.5 + 0.3 * (up / (690 * k)) + random() * 0.22, 0.74); }
};
/** Ciudad colgada de un monte. */
const hillTown: Draw = (s, x, k) => {
  range(5600, 1700, 4)(s, x, k);
  for (let i = 0; i < 26; i++) { const dx = (s.random() - 0.5) * 3600 * k, top = (260 + s.random() * 700 + 500 * (1 - Math.abs(dx) / (1800 * k))) * k, w = 130 + s.random() * 160; s.box(x + dx - w / 2, x + dx + w / 2, -300, top, 0.8 + s.random() * 0.2, w, 1300 + s.random() * 300); s.windows(x + dx - w * 0.42, x + dx + w * 0.42, 100, top - 40, 1450 + w / 2, 50); }
};
/** Pirámide a franjas con antenas. */
const pyramid: Draw = (s, x, k) => {
  const steps = 9;
  for (let i = 0; i < steps; i++) { const w = (1 - i / steps) * 1900 * k, w1 = (1 - (i + 0.82) / steps) * 1900 * k, y0 = i ? (i * 250 - 60) * k : s.root, y1 = (i + 0.82) * 250 * k; s.slab([[x - w, y0], [x + w, y0], [x + w1, y1], [x - w1, y1]], 700 - i * 60, 400, i % 2 ? 0.62 : 1); for (let n = -3; n <= 3; n++) s.beacon(x + (n / 3.4) * w1, y0 + 130 * k, 905 - i * 60, 26 * k, 0x60ffd0); }
  for (const [dx, h] of [[0, 3100], [-300, 2300], [300, 2300]] as const) { s.box(x + dx * k - 16, x + dx * k + 16, 1500 * k, h * k, 0.85, 26, 400); s.beacon(x + dx * k, h * k + 30, 400, 36, 0xff4040); }
};
/** Peñas con plataformas redondas. */
const discRocks = (count: number, tall: number): Draw => (s, x, k) => {
  const { random } = s;
  for (let i = 0; i < count; i++) {
    const at = x + ((i + 0.5) / count - 0.5) * 5200 * k, h = tall * (0.62 + random() * 0.5) * k, r = (230 + random() * 150) * k;
    s.lathe(at, 200 + random() * 400, [[r * 1.9, s.root], [r * 1.2, 0], [r * 0.8, h * 0.4], [r * 1.05, h * 0.62], [r * 0.7, h * 0.7, 0.7], [r * 2.1, h * 0.76, 0.5], [r * 2.2, h * 0.82, 1], [r * 0.8, h * 0.86, 0.9], [r * 0.6, h, 0.86], [r * 1.3, h * 1.04, 0.5], [r * 1.3, h * 1.09, 1], [r * 0.2, h * 1.16, 0.9]], 9, 0.78);
  }
};
const rocket = (dx: number, tall: number): Draw => (s, x, k) => {
  const cx = x + dx * k, r = 150 * tall * k, h = 2100 * tall * k;
  s.box(cx - r * 5, cx + r * 5, s.root, 160 * k, 0.6, 700, 300);
  s.lathe(cx, 400, [[r * 0.8, 160 * k], [r, 320 * k], [r, h * 0.68], [r * 1.02, h * 0.69, 0.5], [r * 0.98, h * 0.73, 0.5], [r * 0.9, h * 0.8, 1], [r * 0.55, h * 0.92, 1], [0, h, 1]], 14, 1);
  for (const side of [-1, 1]) {
    s.lathe(cx + side * r * 1.5, 400, [[r * 0.55, 160 * k], [r * 0.55, h * 0.44], [r * 0.3, h * 0.52, 0.6], [0, h * 0.56, 0.6]], 10, 0.84);
    s.slab([[cx + side * r * 1.9, 160 * k], [cx + side * r * 3.2, 160 * k], [cx + side * r * 2, h * 0.2]], 400, 40, 0.7);
  }
  // La torre de lanzamiento: montantes, pisos y pasarelas.
  const gx = cx + r * 5;
  for (const side of [-1, 1]) s.box(gx + side * r * 0.8 - 18, gx + side * r * 0.8 + 18, 0, h * 0.95, 0.62, 40, 300);
  for (let i = 0; i < 11; i++) { const y = 200 * k + (i * h * 0.75) / 10; s.box(gx - r * 0.9, gx + r * 0.9, y, y + 26, 0.7, 60, 300); if (i % 3 === 2) s.box(cx + r, gx - r * 0.7, y + 50, y + 100, 0.66, 40, 330); }
  s.beacon(gx, h * 0.98, 300, 46, 0xff4040);
};
/** Figura en pie con un brazo en alto. */
const statue: Draw = (s, x, k) => {
  s.box(x - 700 * k, x + 700 * k, s.root, 260 * k, 0.7, 900, 300);
  s.box(x - 520 * k, x + 520 * k, 260 * k, 460 * k, 0.86, 700, 300);
  s.lathe(x, 350, [[400 * k, 460 * k], [330 * k, 900 * k], [250 * k, 1400 * k], [330 * k, 1760 * k], [340 * k, 1980 * k, 1], [130 * k, 2130 * k, 1], [110 * k, 2210 * k, 0.8]], 14, 0.95);
  s.sphere(x, 2370 * k, 350, 180 * k, 1, 1.15);
  s.tube([[x + 280 * k, 1950 * k, 360], [x + 520 * k, 2200 * k, 380], [x + 600 * k, 2700 * k, 380]], 100 * k, 60 * k, 0.95);
  s.lathe(x + 605 * k, 380, [[70 * k, 2680 * k], [150 * k, 2800 * k, 0.8], [90 * k, 3000 * k, 1], [0, 3160 * k, 1]], 10, 1);
  s.tube([[x - 290 * k, 1950 * k, 360], [x - 450 * k, 1600 * k, 420], [x - 330 * k, 1280 * k, 520]], 100 * k, 70 * k, 0.9);
  for (let i = -3; i <= 3; i++) s.slab([[x + i * 52 * k - 14 * k, 2500 * k], [x + i * 52 * k + 14 * k, 2500 * k], [x + i * 74 * k, 2700 * k]], 350, 30, 1);
  s.beacon(x + 605 * k, 2960 * k, 380, 90 * k, 0xffd060);
};
const castle: Draw = (s, x, k) => {
  range(4600, 700, 4)(s, x, k);
  const tower = (dx: number, w: number, h: number, z: number): void => {
    s.lathe(x + dx * k, z, [[w * k, -200], [w * k, h * k], [w * 1.25 * k, (h + 40) * k, 0.6], [w * 1.25 * k, (h + 130) * k, 1], [w * 1.2 * k, (h + 140) * k, 0.7], [0, (h + 140 + w * 3) * k, 0.6]], 10, 0.92);
    for (let y = 300; y < h - 100; y += 240) s.beacon(x + dx * k, y * k, z + w * k, 34 * k, 0xffc860);
  };
  for (const [dx, w, h, z] of [[-1100, 170, 900, 900], [1100, 170, 900, 900], [-520, 150, 1300, 700], [520, 150, 1300, 700], [0, 230, 1800, 600]] as const) tower(dx, w, h, z);
  s.box(x - 1100 * k, x + 1100 * k, -200, 640 * k, 0.84, 200, 880);
  for (let i = -9; i <= 9; i++) s.box(x + i * 115 * k - 32 * k, x + i * 115 * k + 32 * k, 640 * k, 720 * k, 0.9, 200, 880);
};
const rig: Draw = (s, x, k) => {
  for (const dx of [-900, -300, 300, 900]) { s.box(x + dx * k - 50, x + dx * k + 50, s.root, 500 * k, 0.7, 100, 200); }
  s.box(x - 1200 * k, x + 1200 * k, 480 * k, 620 * k, 0.9, 900, 200);
  chimneys(s, x, k * 1.1);
  for (let i = 0; i < 7; i++) block(s, x + (i - 3) * 300 * k, 240 * k, (760 + s.random() * 460) * k, 300, 0.85);
};
const spheroid: Draw = (s, x, k) => {
  city([[needle, -1700, 0.7], [needle, 1700, 0.7]], 0.5)(s, x, k);
  s.lathe(x, 500, [[700 * k, s.root], [560 * k, 300 * k], [420 * k, 420 * k]], 18, 0.7);
  s.sphere(x, 1250 * k, 500, 1000 * k, 0.95);
  for (const y of [760, 1010, 1260, 1510, 1760]) { const r = Math.sqrt(1000 ** 2 - (y - 1250) ** 2); for (let i = -9; i <= 9; i++) { const a = (i / 9) * 1.35; s.beacon(x + Math.sin(a) * r * k, y * k, 500 + Math.cos(a) * r * k, 34 * k, i % 3 ? 0xffd070 : 0xff70a8); } }
};

// --- Qué hay en cada horizonte, según el número de la pista: el sitio y el orden son los del original (background.c), los dibujos no ---
const MUTE = [city([[twins, 0, 1.05], [dome, -1900, 0.7]]), city([[sail, 300, 1.1], [needle, -1500, 0.9]]), city([[saucer, -400, 1], [stepped, 1500, 0.8]]), city([[needle, 0, 1], [spheres, 1500, 0.8]])] as const;
const PORT = [city([[chimneys, -1200, 1], [silos, 1300, 1.3], [stepped, 100, 1]]), city([[chimneys, 1300, 1.1], [saucer, -900, 0.9]]), city([[silos, -1500, 1.2], [chimneys, 200, 1.2], [needle, 1800, 0.9]])] as const;
const TOWERS = [city([[spheres, -1500, 1.15], [spool, 0, 1.1], [spheres, 1500, 0.9]], 0.55), city([[spool, -1300, 0.95], [saucer, 200, 1.15], [spool, 1700, 1.1]], 0.55)] as const;
const SAND = [range(6000, 1500, 5), range(6200, 1150, 3, 0.62)] as const;
const PEAKS = range(6400, 2100, 6);
const RED = [range(6200, 1700, 4, 0.7), range(5400, 1500, 3, 0.55), discRocks(5, 1900), discRocks(4, 2300)] as const;
const raisedCity = [raised(city([[twins, 0, 0.9], [saucer, 1500, 0.7]], 0.9)), raised(city([[sail, -700, 0.9], [spheres, 1000, 0.8]], 0.9))] as const;
const bigDome: Draw = (s, x, k) => { dome(s, x, k * 1.9); city([], 0.4)(s, x, k * 0.8); };
const FOREST: Views = [[0, PEAKS], [60, skull], [120, tree], [180, hillTown], [240, PEAKS], [300, skull]];
const SAND_VIEWS: Views = [0, 60, 120, 180, 240, 300].map((a, i) => [a, SAND[i % 2]] as const);
const SECTOR: Views = [[0, TOWERS[0]], [120, pyramid], [240, TOWERS[1]]];
const PORT_VIEWS: Views = [[0, PORT[0]], [120, PORT[1]], [240, PORT[2]]];
type Views = ReadonlyArray<readonly [degrees: number, draw: Draw]>;

const VIEWS: Readonly<Record<number, Views>> = {
  0: [[0, MUTE[0]], [60, MUTE[1]], [120, MUTE[2]], [150, MUTE[3]], [240, MUTE[0]], [300, MUTE[1]]],
  1: [[180, spheroid]],
  2: SAND_VIEWS,
  3: FOREST,
  4: [[0, raisedCity[0]], [60, bigDome], [120, raisedCity[1]], [180, joined], [240, MUTE[0]], [300, bigDome]],
  5: PORT_VIEWS,
  6: SECTOR,
  7: [[0, RED[0]], [60, RED[1]], [120, RED[2]], [180, RED[3]], [240, RED[0]], [300, RED[1]]],
  8: [[0, PEAKS], [60, tree], [120, tree], [180, hillTown], [240, PEAKS], [300, skull]],
  9: [[0, MUTE[0]], [60, MUTE[1]], [120, MUTE[2]], [180, MUTE[3]], [240, MUTE[0]], [300, MUTE[1]]],
  10: [[0, MUTE[2]], [120, bigDome], [240, rig]],
  11: [[0, rocket(0, 1.15)], [120, rocket(-400, 1)], [240, rocket(300, 1.3)]],
  14: SECTOR,
  17: [[0, MUTE[0]], [60, MUTE[1]], [120, MUTE[2]], [150, MUTE[3]], [240, MUTE[0]], [300, MUTE[1]]],
  20: SECTOR,
  22: PORT_VIEWS,
  23: [[0, statue], [60, RED[2]], [120, castle], [180, RED[3]], [300, RED[2]]],
};

/** @returns lo que se ve a lo lejos, o nada: hay pistas del original con el horizonte desnudo */
export function createHorizon(look: ClassicLook): THREE.Mesh | null {
  const views = VIEWS[look.number];
  if (!views) return null;
  const s = new Silhouettes(look);
  views.forEach(([degrees, view], i) => view(s.face(degrees, 100 + look.number * 11 + i), 0, SCALE));
  return s.mesh();
}
