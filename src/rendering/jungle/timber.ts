import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { seededRandom } from '../../math/random';
import { Vec3, clamp } from '../../math/vec3';
import type { Track } from '../../track/track';
import { createFrame } from '../../track/track';
import { draw } from '../canvas';
import { MeshBuilder, settleDepth } from '../meshBuilder';
import { SLAB_DEPTH } from '../roadShape';
import { HAZE } from '../monuments/monument';
import { brushMaterial } from './brush';
import type { JungleLand } from './land';
import { icosahedron } from './flora';

/** Lo que mide el dibujo de la corteza: a lo ancho y a lo largo del tronco. */
const GRAIN = { wide: 520, long: 1300 } as const;
const ROUGH = valueNoise(523);

/** Corteza que se repite sin costuras: en el rojo, claros y oscuros; en el verde, las grietas por donde corre la savia. */
function barkTexture(): THREE.CanvasTexture {
  const wide = 256, long = 512, random = seededRandom(733);
  const texture = draw(wide, long, (g) => {
    g.fillStyle = 'rgb(150,0,0)';
    g.fillRect(0, 0, wide, long);
    /** Una fibra de arriba abajo que se cierra sobre sí misma. */
    const fibre = (x: number, sway: number, color: string, width: number, from = 0, to = 1): void => {
      const a = random() * 6.28, b = random() * 6.28;
      g.strokeStyle = color;
      g.lineWidth = width;
      for (const shift of [-wide, 0, wide]) {
        g.beginPath();
        for (let i = 0; i <= 40; i++) {
          const t = from + ((to - from) * i) / 40, w = t * Math.PI * 2;
          g.lineTo(x + shift + sway * (Math.sin(w + a) + 0.45 * Math.sin(w * 3 + b)), t * long);
        }
        g.stroke();
      }
    };
    for (let i = 0; i < 260; i++) {
      const light = Math.round(60 + 190 * random()), from = random() < 0.35 ? 0 : random() * 0.7;
      fibre(random() * wide, 7, `rgba(${light},0,0,0.4)`, 1 + 4 * random(), from, from === 0 ? 1 : from + 0.12 + 0.3 * random());
    }
    for (let i = 0; i < 15; i++) {
      const x = ((i + 0.35 + random() * 0.5) * wide) / 15;
      fibre(x + 2.5, 7, 'rgba(235,0,0,0.55)', 3);
      fibre(x, 7, 'rgba(26,0,0,0.95)', 3 + 2.5 * random());
    }
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x = ((i + 0.3 + random() * 0.4) * wide) / 4;
      for (const [width, tone] of [[7, 40], [3, 90], [1.5, 200]] as const) vein(g, x, width, tone, i, wide, long);
    }
    g.globalCompositeOperation = 'source-over';
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  // Son proporciones, no colores.
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Una veta de savia: baja serpenteando y se cierra sobre sí misma. */
function vein(g: CanvasRenderingContext2D, x: number, width: number, tone: number, phase: number, wide: number, long: number): void {
  g.strokeStyle = `rgb(0,${tone},0)`;
  g.lineWidth = width;
  for (const shift of [-wide, 0, wide]) {
    g.beginPath();
    for (let i = 0; i <= 60; i++) { const w = (i / 60) * Math.PI * 2; g.lineTo(x + shift + 13 * Math.sin(w + phase * 2) + 6 * Math.sin(w * 4 + phase), (i / 60) * long); }
    g.stroke();
  }
}

/** Madera con su corteza. @param sap color de la savia que sube por las grietas, si brilla */
export function barkMaterial(time: { value: number }, sap?: number): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), bark = { value: barkTexture() }, glow = { value: new THREE.Color(sap ?? 0) };
  // Lo que se hace con ella se ve desde la otra punta de la pista.
  material.defines = { HAZE };
  material.onBeforeCompile = (shader) => {
    settleDepth(shader);
    Object.assign(shader.uniforms, { bark, sap: glow, time });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBark;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBark = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D bark;\nuniform vec3 sap;\nuniform float time;\nvarying vec2 vBark;')
      .replace('#include <color_fragment>', `vec2 barked = texture2D( bark, vBark ).rg;
  diffuseColor.rgb *= vColor.rgb * vColor.a * ( 0.25 + 1.15 * barked.r );`)
      .replace('#include <emissivemap_fragment>', `float pulse = 0.5 + 0.5 * sin( vBark.y * 5.0 - time * 1.6 + 2.0 * sin( vBark.x * 0.7 ) );
  totalEmissiveRadiance += vColor.rgb * ( 1.0 - vColor.a ) + sap * vColor.a * barked.g * ( 0.35 + 1.3 * pulse * pulse );`);
  };
  return material;
}

export interface ColumnOptions {
  readonly sides?: number;
  readonly seed?: number;
  /** Cuánto sobresalen las costillas de la corteza, de 0 a 1, y cuántas hay. */
  readonly ribs?: number;
  readonly count?: number;
  /** Tapas en el corte: al principio y al final. */
  readonly caps?: readonly [boolean, boolean];
  /** Deja fuera las caras que caigan por donde pasa otra cosa. */
  readonly keep?: (x: number, y: number, z: number) => boolean;
}

/** Tronco hueco que envuelve la pista donde va dentro de un tubo. */
export interface HollowOptions {
  readonly from: number;
  readonly to: number;
  /** Grueso de la madera, en cada sitio de la vuelta. */
  readonly thick: (s: number) => number;
  /** Parte del techo que se ha caído. */
  readonly holes: number;
  readonly seed: number;
  /** Lo más lejos del centro del tubo que puede llegar la madera en cada sitio. */
  readonly limit?: (s: number) => number;
  /** Extremos astillados. */
  readonly ragged?: boolean;
}

const RING = 150;
const SIDES = 22;
const LUMP = icosahedron(2);
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Construye madera a lo grande: troncos, raíces, ramas y troncos huecos, con su musgo por encima. */
export class Timber {
  readonly solid = new MeshBuilder();
  readonly glow = new MeshBuilder();
  private readonly leaves = new MeshBuilder();
  private readonly dark: THREE.Color;
  private readonly light: THREE.Color;
  private readonly moss: THREE.Color;
  private readonly heart: THREE.Color;
  private readonly tone = new THREE.Color();
  private readonly random: () => number;

  constructor(readonly land: JungleLand, seed: number) {
    const { foliage, soil } = land;
    this.dark = new THREE.Color(foliage.bark);
    this.light = new THREE.Color(foliage.barkLight);
    this.moss = new THREE.Color(soil.grass);
    // La madera de dentro, que es lo que se ve en los cortes.
    this.heart = new THREE.Color(foliage.barkLight).lerp(new THREE.Color(0xd8a868), 0.55);
    this.random = seededRandom(seed);
  }

  /** Color de una cara de corteza. @param up cuánto mira hacia arriba, para el musgo */
  private bark(mix: number, up: number, patch: number): number {
    return this.tone.copy(this.dark).lerp(this.light, mix).lerp(this.moss, 0.85 * smooth(0.25, 0.8, up) * smooth(0.25, 0.6, patch)).getHex();
  }

  /** Tronco macizo que sigue una línea, con costillas y dibujo de corteza. */
  column(path: readonly Vec3[], radii: readonly number[], { sides = 14, seed = 0, ribs = 0.16, count = 5, caps = [false, false], keep = () => true }: ColumnOptions = {}): void {
    let far = 0;
    const around = Math.max(1, Math.round((Math.PI * 2 * Math.max(...radii)) / GRAIN.wide)), up = new Vec3();
    const rings = path.map((p, i) => {
      const along = new Vec3().subVectors(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
      const side = new Vec3().crossVectors(along, Math.abs(along.y) > 0.9 ? new Vec3(1, 0, 0) : new Vec3(0, 1, 0)).normalize(), other = new Vec3().crossVectors(side, along);
      if (i > 0) far += up.subVectors(p, path[i - 1]).length();
      const at = Array.from({ length: sides + 1 }, (_, k) => {
        const a = ((k % sides) / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const r = radii[i] * (0.88 + 0.24 * ROUGH(c * 1.7 + seed, s * 1.7 + far / 900) + ribs * Math.cos(a * count + 2.4 * ROUGH(far / 1400, seed)) * 0.5);
        return new Vec3().copy(p).addScaled(side, c * r).addScaled(other, s * r);
      });
      return { at, far, centre: p };
    });
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
      const a = rings[i].at[k], b = rings[i].at[k + 1], c = rings[i + 1].at[k + 1], d = rings[i + 1].at[k], u0 = (k / sides) * around, u1 = ((k + 1) / sides) * around, v0 = rings[i].far / GRAIN.long, v1 = rings[i + 1].far / GRAIN.long;
      if (!keep((a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2)) continue;
      up.crossVectors(new Vec3().subVectors(d, b), new Vec3().subVectors(c, a)).normalize();
      this.solid.quad(b, a, d, c, this.bark(ROUGH(k * 1.9 + seed, i * 1.3), Math.abs(up.y) * (0.5 * (a.y + c.y) > 0.5 * (rings[i].centre.y + rings[i + 1].centre.y) ? 1 : 0), ROUGH(k * 0.7 + seed, i * 0.9 + 7)), [[u1, v0], [u0, v0], [u0, v1], [u1, v1]]);
    }
    if (caps[0]) this.cut(rings[0].at, rings[0].centre, -1);
    if (caps[1]) this.cut(rings[rings.length - 1].at, rings[rings.length - 1].centre, 1);
  }

  /** Corte de un tronco, con sus anillos. */
  private cut(rim: readonly Vec3[], centre: Vec3, facing: 1 | -1): void {
    const levels = [1, 0.93, 0.8, 0.68, 0.5, 0.36, 0.16, 0], at = (k: number, t: number): Vec3 => new Vec3().lerpVectors(centre, rim[k], t);
    for (let j = 0; j < levels.length - 1; j++) for (let k = 0; k < rim.length - 1; k++) {
      const color = this.tone.copy(j === 0 ? this.dark : this.heart).multiplyScalar(j === 0 ? 1 : (j % 2 ? 0.62 : 0.95) * (0.85 + 0.3 * ROUGH(k * 0.8, j))).getHex(), [a, b, c, d] = [at(k, levels[j]), at(k + 1, levels[j]), at(k + 1, levels[j + 1]), at(k, levels[j + 1])];
      if (facing > 0) this.solid.quad(a, b, c, d, color); else this.solid.quad(b, a, d, c, color);
    }
  }

  /** Tronco hueco alrededor de un tubo de la pista, astillado en las puntas y con agujeros en el techo por los que entra la noche. */
  hollow(track: Track, { from, to, thick, holes, seed, limit = () => Infinity, ragged = true }: HollowOptions): void {
    const length = track.wrap(to - from), count = Math.round(length / RING), f = createFrame(), { solid } = this;
    const missing = (i: number, k: number): boolean => {
      const a = ((k + 0.5) / SIDES) * Math.PI * 2;
      return Math.cos(a) < -0.1 && i > 1 && i < count - 2 && ROUGH(i * 0.31 + seed, k * 0.42 + 3) > 1 - holes;
    };
    const rings = Array.from({ length: count + 1 }, (_, i) => {
      const s = from + (i / count) * length;
      track.sample(track.wrap(s), f);
      const R = f.halfWidth / Math.PI, centre = new Vec3().copy(f.pos).addScaled(f.basis.up, R), most = limit(track.wrap(s)), low = R + SLAB_DEPTH + 26, wood = thick(track.wrap(s));
      const at = (outer: boolean): Vec3[] => Array.from({ length: SIDES + 1 }, (__, k) => {
        const a = ((k % SIDES) / SIDES) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), rough = ROUGH(c * 2.1 + seed, n * 2.1 + i * 0.35);
        const r = Math.min(most, outer ? low + 30 + wood * (0.6 + 0.8 * rough) : low + 30 * rough);
        // Las puntas, rotas: cada astilla llega hasta donde llega.
        const jag = ragged ? (i === 0 ? -1 : i === count ? 1 : 0) * (outer ? 40 : 0) + (i <= 1 ? -1 : i >= count - 1 ? 1 : 0) * 330 * ROUGH(k * 1.37 + seed, i < 3 ? 1 : 5) ** 1.6 * (i === 0 || i === count ? 1 : 0.25) : 0;
        return new Vec3().copy(centre).addScaled(f.basis.up, -c * r).addScaled(f.basis.left, n * r).addScaled(f.basis.forward, jag);
      });
      return { inner: at(false), outer: at(true), far: s - from, up: new Vec3().copy(f.basis.up) };
    });
    const around = 5;
    for (let i = 0; i < count; i++) for (let k = 0; k < SIDES; k++) {
      if (missing(i, k)) continue;
      const a = rings[i], b = rings[i + 1], u0 = (k / SIDES) * around, u1 = ((k + 1) / SIDES) * around, v0 = a.far / GRAIN.long, v1 = b.far / GRAIN.long, lift = -Math.cos(((k + 0.5) / SIDES) * Math.PI * 2), mix = ROUGH(k * 1.9 + seed, i * 1.3);
      solid.quad(a.outer[k + 1], a.outer[k], b.outer[k], b.outer[k + 1], this.bark(mix, lift, ROUGH(k * 0.6 + seed, i * 0.5 + 7)), [[u1, v0], [u0, v0], [u0, v1], [u1, v1]]);
      solid.quad(a.inner[k], a.inner[k + 1], b.inner[k + 1], b.inner[k], this.tone.copy(this.dark).lerp(this.heart, 0.25 + 0.4 * mix).getHex(), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
      const rim = (p: Vec3, q: Vec3, r: Vec3, t: Vec3): void => solid.quad(p, q, r, t, this.tone.copy(this.heart).multiplyScalar(0.7 + 0.5 * mix).getHex(), [[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]]);
      if (i === 0) rim(a.inner[k], a.outer[k], a.outer[k + 1], a.inner[k + 1]);
      if (i === count - 1) rim(b.outer[k], b.inner[k], b.inner[k + 1], b.outer[k + 1]);
      if (missing(i - 1, k)) rim(a.inner[k], a.outer[k], a.outer[k + 1], a.inner[k + 1]);
      if (missing(i + 1, k)) rim(b.outer[k], b.inner[k], b.inner[k + 1], b.outer[k + 1]);
      if (missing(i, (k + SIDES - 1) % SIDES)) rim(a.outer[k], a.inner[k], b.inner[k], b.outer[k]);
      if (missing(i, (k + 1) % SIDES)) rim(a.inner[k + 1], a.outer[k + 1], b.outer[k + 1], b.inner[k + 1]);
      // Setas de repisa: por dentro, en lo alto, alumbran a quien pasa; por fuera, donde caigan.
      if (this.random() < 0.055) this.shelf(new Vec3().lerpVectors(a.outer[k], b.outer[k + 1], 0.5), new Vec3().subVectors(a.outer[k], a.inner[k]).normalize(), 40 + 70 * this.random());
      if (lift > -0.3 && this.random() < 0.1) this.shelf(new Vec3().lerpVectors(a.inner[k], b.inner[k + 1], 0.5), new Vec3().subVectors(a.inner[k], a.outer[k]).normalize(), 20 + 14 * this.random());
      if (lift > 0.35 && this.random() < 0.5) this.tuft(new Vec3().lerpVectors(a.outer[k], b.outer[k + 1], this.random()), 45 + 60 * this.random());
    }
  }

  /** Seta de repisa: media rueda que brilla por debajo. */
  shelf(at: Vec3, out: Vec3, size: number): void {
    const { foliage } = this.land, side = new Vec3().crossVectors(out, Math.abs(out.y) > 0.8 ? new Vec3(1, 0, 0) : new Vec3(0, 1, 0)).normalize(), up = new Vec3().crossVectors(side, out).normalize(), n = 5;
    if (up.y < 0) up.scale(-1);
    const rim = (k: number, h: number, r: number): Vec3 => { const a = Math.PI * (k / n - 0.5); return new Vec3().copy(at).addScaled(out, Math.cos(a) * size * r - 6).addScaled(side, Math.sin(a) * size * r).addScaled(up, h * size); };
    const root = new Vec3().copy(at).addScaled(up, size * 0.3), lit = this.random() < 0.7 ? foliage.glow : foliage.glowOther;
    for (let k = 0; k < n; k++) {
      this.solid.tri(root, rim(k, 0.08, 1), rim(k + 1, 0.08, 1), this.tone.copy(this.light).lerp(this.heart, 0.5).getHex());
      this.glow.tri(at, rim(k + 1, 0, 0.94), rim(k, 0, 0.94), lit);
    }
  }

  /** Mata de hojas en punta. */
  tuft(at: Vec3, size: number, up = new Vec3(0, 1, 0)): void {
    const { foliage } = this.land, { random } = this;
    for (let k = 0; k < 5; k++) {
      const a = random() * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), w = size * 0.16, tip = new Vec3(at.x + x * size * (0.4 + 0.6 * random()), at.y, at.z + z * size * (0.4 + 0.6 * random())).addScaled(up, size * (0.35 + 0.65 * random()));
      this.solid.tri(new Vec3(at.x - z * w, at.y - 4, at.z + x * w), new Vec3(at.x + z * w, at.y - 4, at.z - x * w), tip, this.tone.set(foliage.shade).lerp(new THREE.Color(k % 3 ? foliage.light : foliage.other), 0.3 + 0.6 * random()).getHex());
    }
  }

  /** Masa de hojas a lo grande, más clara por arriba. */
  bough(at: Vec3, wide: number, tall: number): void {
    const { foliage } = this.land, seed = this.random() * 60, place = LUMP.points.map(({ x, y, z }) => {
      const r = 0.72 + 0.56 * ROUGH(x * 2.6 + seed, z * 2.6 + y * 1.7 + seed);
      return new Vec3(at.x + x * wide * r, at.y + (y < 0 ? y * 0.45 : y) * tall * r, at.z + z * wide * r);
    });
    const shade = new THREE.Color(foliage.shade), light = new THREE.Color(foliage.light).lerp(new THREE.Color(foliage.other), this.random() ** 2);
    for (const [a, b, c] of LUMP.faces) {
      const up = (LUMP.points[a].y + LUMP.points[b].y + LUMP.points[c].y) / 3;
      this.leaves.tri(place[a], place[b], place[c], this.tone.copy(shade).lerp(light, clamp(0.4 + 0.6 * up, 0, 1) ** 1.3).multiplyScalar(0.75 + 0.5 * this.random()).getHex());
    }
  }

  /** Hilo que cuelga, con sus farolillos de luz viva. */
  strand(at: Vec3, long: number): void {
    const { foliage } = this.land, color = this.random() < 0.75 ? foliage.glow : foliage.glowOther, turn = this.random() * Math.PI, x = Math.cos(turn), z = Math.sin(turn);
    const p = (side: number, down: number, across = 0): Vec3 => new Vec3(at.x + x * side - z * across, at.y - down, at.z + z * side + x * across);
    this.solid.quad(p(-2.5, 0), p(2.5, 0), p(2.5, long), p(-2.5, long), this.tone.copy(this.dark).getHex());
    for (let down = long * 0.3; down <= long; down += 60 + 60 * this.random()) {
      const r = 8 + 7 * this.random();
      for (const [a, b] of [[r, 0], [0, r], [-r, 0], [0, -r]].map((q, k, all) => [q, all[(k + 1) % 4]])) {
        this.glow.tri(p(a[0], down, a[1]), p(b[0], down, b[1]), p(0, down - r), color);
        this.glow.tri(p(b[0], down, b[1]), p(a[0], down, a[1]), p(0, down + r * 1.8), color);
      }
    }
  }

  /** @param material el de barkMaterial */
  build(material: THREE.Material): THREE.Mesh { return new THREE.Mesh(this.solid.build({ glow: this.glow }), material); }
  /** Las hojas van aparte, con su propio dibujo. */
  crown(): THREE.Mesh {
    const material = brushMaterial(900);
    material.defines = { HAZE };
    return new THREE.Mesh(this.leaves.build(), material);
  }
}
