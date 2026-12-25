import * as THREE from 'three';
import { valueNoise } from '../math/noise';
import { clamp } from '../math/vec3';
import { seededRandom } from '../math/random';
import type { Vec3 } from '../math/vec3';
import { draw } from './canvas';
import { packGeometry } from './packGeometry';
import type { Theme } from './palette';

/** Foco que baña la roca: sitio, color y alcance. */
export interface Flood { readonly at: THREE.Vector3; readonly color: number; readonly reach: number }

/** Luz del sol sobre la roca, calculada al construirla: así las paredes se dan sombra unas a otras. */
export interface RockLight {
  /** Hacia el sol. */
  readonly toSun: THREE.Vector3;
  readonly sun: THREE.Color;
  /** Luz del cielo, en lo que mira arriba, y rebotada del fondo, en lo que mira abajo. */
  readonly sky: THREE.Color;
  readonly bounce: THREE.Color;
  /** Cuánto sol llega a un punto, de 0 a 1. */
  reaches(x: number, y: number, z: number): number;
}

/** Capas del cañón, de abajo arriba: areniscas rojas, arcillas oscuras y alguna caliza clara. */
const STRATA = [0x5e2417, 0x8a3a20, 0x74301d, 0xa85530, 0x6b2a1c, 0xb8794c, 0x93421f, 0x7c3321, 0xc08e62, 0x8f3f25, 0x662719, 0xa24c2a, 0x7a3423, 0xb26a40].map((c) => new THREE.Color(c));
const LAYER = 88;
/** Alto de la serie completa de capas, que es lo que cubre la textura de los cortados. */
const SERIES = STRATA.length * LAYER;
/** Color de lo alto de cada escalón, que dibuja las capas de lejos. */
const DUSTY = new THREE.Color(0xc9a48c);
const FLOOD_GAIN = 2.2;
/** Cuánto ondulan las capas. */
const FOLD = 150;
/** Unidades que cubre una repetición de la textura. */
const TILE = 900;

const warp = valueNoise(61), grain = valueNoise(62);

/** Altura dentro de la serie de capas, contando lo que se ondulan. */
const depthAt = (x: number, y: number, z: number): number => y + FOLD * warp(x / 2600, z / 2600) + 4000;

/** Color de la capa que asoma a una altura y en un sitio. */
function strataAt(x: number, y: number, z: number, out: THREE.Color): THREE.Color {
  const layer = Math.floor(depthAt(x, y, z) / LAYER) % STRATA.length;
  return out.copy(STRATA[layer]).multiplyScalar(0.82 + 0.36 * grain(x / 330, z / 330));
}

interface Heap { readonly positions: number[]; readonly colors: number[]; readonly uvs: number[] }
const heap = (): Heap => ({ positions: [], colors: [], uvs: [] });

/** Acumula roca pintada por capas e iluminada por el sol y los focos: la luz se calcula al construir y no cuesta nada al dibujar. */
export class RockBuilder {
  /** Las paredes llevan vetas; lo que se pisa, tierra. */
  private readonly walls = heap();
  private readonly tops = heap();
  private readonly tint = new THREE.Color();
  private readonly lamp = new THREE.Color();
  private readonly glow = new THREE.Color();

  private readonly day = new THREE.Color();

  constructor(private readonly floods: readonly Flood[], private readonly light: RockLight) {}

  /** Cara de cuatro o tres puntos en sentido antihorario. @param color el de la capa; sin él se calcula por altura */
  face(points: readonly Vec3[], color?: THREE.Color): void {
    const [a, b, c] = points, mid = { x: 0, y: 0, z: 0 };
    for (const p of points) { mid.x += p.x / points.length; mid.y += p.y / points.length; mid.z += p.z / points.length; }
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const size = Math.hypot(nx, ny, nz);
    if (size < 1e-6) return;
    nx /= size; ny /= size; nz /= size;
    const flat = ny > 0.7;
    // En los cortados el color de cada capa lo pone la textura, que sigue la altura: así las vetas son continuas.
    const base = flat ? (color ? this.tint.copy(color) : strataAt(mid.x, mid.y, mid.z, this.tint)) : this.tint.setScalar(0.8 + 0.4 * grain(mid.x / 330, mid.z / 330));
    if (flat) base.lerp(DUSTY, 0.4);
    const { toSun, sun, sky, bounce } = this.light, slant = Math.max(0, nx * toSun.x + ny * toSun.y + nz * toSun.z);
    const { positions, colors, uvs } = flat ? this.tops : this.walls;
    const near = this.floods.filter(({ at, reach }) => Math.abs(at.x - mid.x) < reach * 2.4 && Math.abs(at.z - mid.z) < reach * 2.4);
    const vertex = (p: Vec3): void => {
      let light = 0;
      this.glow.setRGB(0, 0, 0);
      for (const { at, color: hue, reach } of near) {
        const dx = at.x - p.x, dy = at.y - p.y, dz = at.z - p.z, d = Math.hypot(dx, dy, dz);
        const e = Math.exp(-((d / reach) ** 2)) * (0.25 + 0.75 * Math.max(0, (dx * nx + dy * ny + dz * nz) / d));
        light += e;
        this.glow.add(this.lamp.set(hue).multiplyScalar(e));
      }
      this.day.lerpColors(bounce, sky, 0.5 + 0.5 * ny);
      // Un poco por fuera de la pared, para que no se dé sombra a sí misma.
      if (slant > 0) this.day.add(this.lamp.copy(sun).multiplyScalar(slant * this.light.reaches(p.x + nx * 60, p.y + 12, p.z + nz * 60)));
      const lit = Math.min(0.9, light), k = light > 0 ? FLOOD_GAIN / light : 0;
      positions.push(p.x, p.y, p.z);
      colors.push(
        base.r * (this.day.r * (1 - lit) + this.glow.r * k * lit), base.g * (this.day.g * (1 - lit) + this.glow.g * k * lit),
        base.b * (this.day.b * (1 - lit) + this.glow.b * k * lit), 1);
      if (flat) uvs.push(p.x / TILE, p.z / TILE);
      else uvs.push((Math.abs(nx) > Math.abs(nz) ? p.z : p.x) / TILE, depthAt(p.x, p.y, p.z) / SERIES);
    };
    for (let i = 1; i < points.length - 1; i++) for (const p of [a, points[i], points[i + 1]]) vertex(p);
  }

  /** Mallas con su material, sin las que hayan quedado vacías. */
  build({ wall, top }: RockMaterials): THREE.Mesh[] {
    return ([[this.walls, wall], [this.tops, top]] as const).filter(([{ positions }]) => positions.length > 0).map(([soup, material]) => new THREE.Mesh(packGeometry(soup, true), material));
  }
}

/** Ruido que casa por los cuatro lados, con `nx` por `ny` celdas en la imagen. Coordenadas de 0 a 1. */
function tiling(seed: number, nx: number, ny: number): (u: number, v: number) => number {
  const random = seededRandom(seed), grid = Float32Array.from({ length: nx * ny }, () => random());
  return (u, v) => {
    const x = (u - Math.floor(u)) * nx, y = (v - Math.floor(v)) * ny, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    const s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % nx, j0 = (j % ny) * nx, j1 = ((j + 1) % ny) * nx;
    return (grid[i % nx + j0] * (1 - s) + grid[i1 + j0] * s) * (1 - t) + (grid[i % nx + j1] * (1 - s) + grid[i1 + j1] * s) * t;
  };
}

/** Pinta una textura que se repite, a partir de su brillo de 0 a 1 en cada punto y, si no es gris, de su color. */
function stone(size: number, shade: (u: number, v: number) => number, colorAt?: (u: number, v: number) => THREE.Color): THREE.CanvasTexture {
  const texture = draw(size, size, (g) => {
    const image = g.createImageData(size, size), { data } = image;
    for (let j = 0, i = 0; j < size; j++) for (let k = 0; k < size; k++, i += 4) {
      // Las imágenes se guardan de arriba abajo y las coordenadas de textura van al revés.
      const u = k / size, v = 1 - j / size, light = clamp(shade(u, v), 0, 1.6) * 255, tone = colorAt?.(u, v);
      data[i] = Math.min(255, light * (tone?.r ?? 1)); data[i + 1] = Math.min(255, light * (tone?.g ?? 0.985)); data[i + 2] = Math.min(255, light * (tone?.b ?? 0.965)); data[i + 3] = 255;
    }
    g.putImageData(image, 0, 0);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Cortado: capas de colores que ondulan, repisas con su sombra debajo y regueros por donde baja el agua. */
function wallTexture(): THREE.CanvasTexture {
  const bend = tiling(1, 3, 5), beds = tiling(2, 2, 42), thin = tiling(3, 5, 150), runs = tiling(4, 46, 3), chips = tiling(5, 70, 90), grit = tiling(6, 240, 240), stain = tiling(7, 6, 4), edge = tiling(8, 24, 24);
  const mean = new THREE.Color(0x8c4a2e), screen = STRATA.map((c) => c.clone().lerp(mean, 0.28).convertLinearToSRGB()), tone = new THREE.Color();
  const wave = (u: number, v: number): number => v + 0.02 * (bend(u, v) - 0.5) + 0.007 * (chips(u, v) - 0.5);
  return stone(1024, (u, v) => {
    const y = wave(u, v), bed = beds(u, y), over = beds(u, y + 0.005);
    // Donde una capa dura asoma sobre una blanda queda una línea de sombra.
    const ledge = clamp((over - bed) * 7, 0, 1), gully = clamp((runs(u + 0.02 * (bend(v, u) - 0.5), v) - 0.62) * 4, 0, 1);
    return 1.02 + 0.36 * (bed - 0.5) + 0.18 * (thin(u, y) - 0.5) + 0.26 * (chips(u, v) - 0.5) + 0.2 * (grit(u, v) - 0.5) + 0.24 * (stain(u, v) - 0.4) - 0.36 * ledge - 0.2 * gully;
  }, (u, v) => {
    const at = (((wave(u, v) + 0.012 * (edge(u, v) - 0.5)) % 1) + 1) % 1 * STRATA.length, i = Math.floor(at), t = clamp((at - i - 0.9) * 10, 0, 1);
    return tone.lerpColors(screen[i % STRATA.length], screen[(i + 1) % STRATA.length], t);
  });
}

/** Lo alto de las mesetas: tierra, guijarros, matas secas y grietas de barro. */
function groundTexture(): THREE.CanvasTexture {
  const broad = tiling(11, 4, 4), patch = tiling(12, 13, 13), fine = tiling(13, 48, 48), grit = tiling(14, 256, 256), warp = tiling(15, 9, 9), veins = tiling(16, 22, 22), brush = tiling(17, 90, 90);
  return stone(1024, (u, v) => {
    const du = 0.03 * (warp(u, v) - 0.5), dv = 0.03 * (warp(v, u) - 0.5), crack = clamp(1 - Math.abs(veins(u + du, v + dv) - 0.5) * 26, 0, 1);
    const scrub = clamp((brush(u, v) - 0.8) * 7, 0, 1) * clamp((patch(u, v) - 0.45) * 5, 0, 1);
    return 0.56 + 0.3 * (broad(u, v) - 0.5) + 0.3 * (patch(u + du, v + dv) - 0.5) + 0.2 * (fine(u, v) - 0.5) + 0.16 * (grit(u, v) - 0.5) - 0.2 * crack * broad(v, u) - 0.36 * scrub;
  });
}

export interface RockMaterials { readonly wall: THREE.Material; readonly top: THREE.Material }

/** La luz ya va en los vértices: solo queda multiplicarla por el grano. @param tint para que la roca no sea roja; @param soil lo mismo para lo alto de las mesetas */
export function rockMaterials(tint: Theme['rock'] = [1, 1, 1], soil = tint): RockMaterials {
  const [wall, top] = [wallTexture(), groundTexture()].map((map, i) => {
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, map });
    material.color.setRGB(...(i ? soil : tint));
    // Las paredes lejanas se siguen leyendo a través de la bruma.
    material.defines = { ...material.defines, HAZE: '0.8' };
    return material;
  });
  return { wall, top };
}
