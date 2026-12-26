import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { seededRandom } from '../../math/random';
import { Vec3 } from '../../math/vec3';
import { alpha, draw } from '../canvas';
import { HAZE } from '../monuments/monument';
import type { Quad, UV } from '../meshBuilder';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';

/** Colores de una obra de piedra: sillares, sus juntas, musgo y lo que brilla. */
export interface StoneTone { readonly stone: number; readonly dark: number; readonly moss: number; readonly glow: number }

/** Lo que mide a lo ancho el dibujo, y qué franja ocupa cada cosa: sillares, greca y piedra lisa. */
const TILE = 640;
const BANDS = { blocks: [0.01, 0.49], frieze: [0.51, 0.74], plain: [0.78, 0.98] } as const;
export type Finish = keyof typeof BANDS;
const WEAR = valueNoise(617);
const UP = new Vec3(0, 1, 0);

/** Piedra labrada, en grises: sillares con musgo en las juntas, una greca escalonada y una franja lisa. */
function stoneTexture(): THREE.CanvasTexture {
  const size = 512, random = seededRandom(389);
  const texture = draw(size, size, (g) => {
    g.fillStyle = '#b4b4b4';
    g.fillRect(0, 0, size, size);
    // El dibujo cuelga de arriba abajo: la v crece hacia arriba.
    const rows = 4, tall = size / 2 / rows, top = size / 2;
    for (let r = 0; r < rows; r++) for (let x = r % 2 ? -40 : 0, w = 0; x < size; x += w) {
      w = 60 + Math.floor(random() * 3) * 22;
      if (x + w > size - 40) w = size - x;
      const light = Math.round(130 + 90 * random());
      g.fillStyle = `rgb(${light},${light},${light})`;
      g.fillRect(x + 2, top + r * tall + 2, w - 4, tall - 4);
      g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(x + 2, top + r * tall + 2, w - 4, 3);
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x, top + r * tall + tall - 3, w, 4); g.fillRect(x + w - 2, top + r * tall, 3, tall);
      if (random() < 0.35) { g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + w * random(), top + r * tall); g.lineTo(x + w * random(), top + r * tall + tall * 0.5); g.lineTo(x + w * random(), top + (r + 1) * tall); g.stroke(); }
    }
    // Greca: una escalera y un gancho, cuatro veces.
    const y0 = size * 0.26, high = size * 0.23, unit = high / 6, step = size / 4;
    g.fillStyle = '#8c8c8c'; g.fillRect(0, y0, size, high);
    for (let k = 0; k < 4; k++) {
      const at = (cx: number, cy: number, w: number, h: number): void => {
        g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(k * step + cx * unit + 2, y0 + cy * unit + 3, w * unit, h * unit);
        g.fillStyle = '#e6e6e6'; g.fillRect(k * step + cx * unit, y0 + cy * unit, w * unit, h * unit);
      };
      for (let i = 0; i < 4; i++) at(0.3 + i * 0.75, 4.2 - i, 0.75, 1.2 + i);
      at(3.3, 1.2, 1.7, 0.7); at(4.5, 1.2, 0.6, 2.6); at(3.9, 3.2, 1.1, 0.6); at(3.3, 4.9, 1.9, 0.5);
    }
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, y0, size, 4); g.fillRect(0, y0 + high - 4, size, 4);
    for (let i = 0; i < 900; i++) { const light = random() < 0.5 ? '#000000' : '#ffffff'; g.fillStyle = alpha(light, 0.05 + 0.1 * random()); g.fillRect(random() * size, random() * size, 2 + 9 * random(), 2 + 5 * random()); }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Obra de sillares: muros, gradas, cajas y mascarones. */
export class Masonry {
  readonly solid = new MeshBuilder();
  readonly glow = new MeshBuilder();
  private readonly tone = new THREE.Color();
  private readonly stone: THREE.Color;
  private readonly dark: THREE.Color;
  private readonly moss: THREE.Color;

  constructor(readonly tones: StoneTone) {
    this.stone = new THREE.Color(tones.stone);
    this.dark = new THREE.Color(tones.dark);
    this.moss = new THREE.Color(tones.moss);
  }

  /** Cada piedra, algo distinta; las que miran arriba, con musgo. */
  shade(p: Vec3, flat: boolean, k = 1): number {
    const wear = WEAR(p.x / 330 + 9, (p.z + p.y) / 330), damp = WEAR(p.x / 900, p.z / 900 + 21);
    return this.tone.copy(this.stone).lerp(this.dark, 0.75 * wear).lerp(this.moss, flat ? 0.25 + 0.6 * damp : 0.5 * damp * damp).multiplyScalar(k).getHex();
  }

  /** Cara de muro: a y b abajo, c y d arriba, en sentido antihorario vista desde fuera. */
  face(a: Vec3, b: Vec3, c: Vec3, d: Vec3, finish: Finish = 'blocks', k = 1): void {
    const wide = Math.max(new Vec3().subVectors(b, a).length(), new Vec3().subVectors(c, d).length()) / TILE, [v0, v1] = BANDS[finish], u = WEAR(a.x * 0.013, a.z * 0.013), flat = Math.abs(d.y - a.y) < 1 && Math.abs(c.y - b.y) < 1;
    const uv: Quad<UV> = [[u, v0], [u + wide, v0], [u + wide, v1], [u, v1]];
    this.solid.quad(a, b, c, d, this.shade(a, flat, k), uv);
  }

  /** Caja orientada: centro de la base, ejes a lo ancho y a lo hondo, y medidas. */
  block(base: Vec3, right: Vec3, out: Vec3, wide: number, tall: number, deep: number, finish: Finish = 'plain', k = 1): void {
    const p = (x: number, y: number, z: number): Vec3 => new Vec3().copy(base).addScaled(right, (x - 0.5) * wide).addScaled(out, (z - 0.5) * deep).addScaled(UP, y * tall);
    this.face(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), finish, k); this.face(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), finish, k);
    this.face(p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), finish, k); this.face(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), finish, k);
    this.face(p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0), 'plain', k * 1.1);
  }

  /**
   * Pórtico sobre la calzada: dos pilares de sillares, dintel con greca y una fila de luces, amarillas a la izquierda y azules a la derecha.
   * @param at punto de la sección: hacia la izquierda y hacia arriba; @param half lo que hay libre a cada lado
   */
  gate(at: (side: number, up: number) => Vec3, left: Vec3, forward: Vec3, half: number, foot: number, colors: readonly [number, number]): void {
    const flat = new Vec3(left.x, 0, left.z).normalize(), out = new Vec3(-forward.x, 0, -forward.z).normalize();
    for (const side of [1, -1]) {
      const base = at(side * (half + 62), 0);
      base.y -= foot;
      this.block(base, flat, out, 118, foot + 330, 118);
      this.block(new Vec3(base.x, base.y + foot + 40, base.z), flat, out, 136, 60, 136, 'frieze', 1.1);
      this.block(new Vec3(base.x, base.y + foot + 300, base.z), flat, out, 158, 46, 158, 'plain', 1.1);
      this.lamp(new Vec3(base.x, base.y + foot + 130, base.z), flat, out, 40, 130, 126, colors[side > 0 ? 0 : 1]);
    }
    // El dintel, a trozos para que siga el peralte.
    for (let k = 0; k < 6; k++) {
      const t = 1 - (k + 0.5) / 3, c = at(t * (half + 70), 346), wide = (half + 70) / 3 + 4;
      this.block(c, flat, out, wide, 74, 104, 'frieze', 1.1);
      this.block(new Vec3(c.x, c.y + 74, c.z), flat, out, wide * (k % 5 === 0 ? 1.1 : 1), 26, 128, 'plain', 1.2);
      this.lamp(new Vec3(c.x, c.y - 12, c.z), flat, out, 46, 12, 60, colors[t > 0 ? 0 : 1]);
    }
  }

  /** Luz del mismo modo. */
  lamp(base: Vec3, right: Vec3, out: Vec3, wide: number, tall: number, deep: number, color = this.tones.glow): void {
    this.glow.box((x, y, z) => new Vec3().copy(base).addScaled(right, (x - 0.5) * wide).addScaled(out, (z - 0.5) * deep).addScaled(UP, y * tall), color);
  }

  /**
   * Mascarón: cara de piedra con los ojos encendidos y colmillos. Diseño propio.
   * @param base centro de la barbilla; @param right su derecha vista de frente; @param out hacia dónde mira; @param size alto
   */
  mask(base: Vec3, right: Vec3, out: Vec3, size: number): void {
    const u = size / 10, at = (x: number, y: number, z: number): Vec3 => new Vec3().copy(base).addScaled(right, x * u).addScaled(UP, y * u).addScaled(out, z * u);
    const stone = (x: number, y: number, z: number, w: number, h: number, d: number, finish: Finish = 'plain', k = 1): void => this.block(at(x, y, z), right, out, w * u, h * u, d * u, finish, k);
    stone(0, 0, 0, 10.5, 8.6, 1.6, 'blocks', 0.9);
    // Mandíbula, mejillas, frente y tocado.
    stone(0, 0.1, 1.2, 6.4, 1.5, 2.2); stone(-3.9, 1.4, 1, 1.9, 3.4, 1.7); stone(3.9, 1.4, 1, 1.9, 3.4, 1.7);
    stone(0, 6.5, 1.1, 9.6, 1.1, 2.4); stone(0, 7.6, 0.8, 8.4, 1.5, 1.7, 'frieze', 1.1); stone(0, 9.1, 0.5, 5.4, 0.9, 1.4);
    // Nariz ancha y ceño partido.
    stone(0, 3.5, 1.7, 1.9, 1.5, 2); stone(0, 4.9, 1.4, 1.2, 1.8, 1.6);
    for (const side of [-1, 1]) {
      stone(side * 2.4, 5.5, 1.5, 2.9, 0.8, 1.7); stone(side * 5.7, 2.4, 0.5, 1.3, 4.4, 1.3); stone(side * 5.7, 1.1, 0.7, 1.7, 1.2, 1.7);
      this.lamp(at(side * 2.3, 4.25, 0.9), right, out, 2.1 * u, 0.95 * u, 0.5 * u);
      // Colmillo.
      const root = at(side * 1.9, 3.2, 2.1);
      this.solid.tri(at(side * 1.9 - 0.5, 3.2, 2.1), at(side * 1.9, 1.5, 2.2), at(side * 1.9 + 0.5, 3.2, 2.1), 0xc8bca0);
      this.solid.tri(at(side * 1.9 - 0.5, 3.2, 2.1), root.addScaled(out, u * 0.7), at(side * 1.9, 1.5, 2.2), 0xb0a488);
      this.solid.tri(at(side * 1.9, 3.2, 2.8), at(side * 1.9 + 0.5, 3.2, 2.1), at(side * 1.9, 1.5, 2.2), 0xd8ccb0);
    }
    // Boca: al fondo, el resplandor.
    this.lamp(at(0, 1.7, 0.85), right, out, 4.6 * u, 1.5 * u, 0.3 * u);
    for (let k = -2; k <= 2; k++) if (k !== 0) stone(k * 0.95, 2.7, 1.2, 0.75, 0.6, 0.8, 'plain', 1.3);
  }

  /**
   * Coloso de pie con un cántaro entre las manos. Diseño propio.
   * @param base entre los pies; @param right su derecha vista de frente; @param out hacia dónde mira; @param size alto
   * @returns la boca del cántaro, de donde cae el agua
   */
  colossus(base: Vec3, right: Vec3, out: Vec3, size: number): Vec3 {
    const u = size / 20, at = (x: number, y: number, z: number): Vec3 => new Vec3().copy(base).addScaled(right, x * u).addScaled(UP, y * u).addScaled(out, z * u);
    const stone = (x: number, y: number, z: number, w: number, h: number, d: number, finish: Finish = 'plain', k = 1): void => this.block(at(x, y, z), right, out, w * u, h * u, d * u, finish, k);
    stone(0, -3, 0, 11, 3.6, 8.5, 'blocks', 0.85); stone(0, 0.6, 0, 9.8, 0.7, 7.4, 'frieze', 1.05);
    for (const side of [-1, 1]) {
      // Pies, piernas y grebas.
      stone(side * 2, 1.3, 0.7, 2.7, 0.9, 4.2); stone(side * 2, 2.2, 0, 2.3, 4.6, 2.6, 'blocks'); stone(side * 2, 4.2, 0.3, 2.6, 0.9, 2.7, 'frieze', 1.1);
      // Hombro, brazo y antebrazo hacia el cántaro.
      stone(side * 4.5, 11.6, 0, 2.9, 2, 3.6, 'frieze', 1.1); stone(side * 4.6, 8, 0, 2, 3.8, 2.4, 'blocks'); stone(side * 4.6, 8.6, 0.1, 2.3, 0.6, 2.6, 'frieze', 1.15);
      stone(side * 3.9, 7.2, 1.9, 1.8, 1.6, 4.6, 'blocks'); stone(side * 2.5, 7, 4, 1.9, 1.9, 1.7);
      // Penacho.
      for (let k = 0; k < 4; k++) stone(side * (1 + k * 1.25), 17.2 - k * 0.8, -0.9, 1, 4.2 - k * 0.7, 0.7, k % 2 ? 'frieze' : 'plain', 1.15 - 0.05 * k);
    }
    // Faldellín con su faja, torso y pectoral encendido.
    stone(0, 5.6, 0, 7, 2.4, 3.6, 'frieze'); stone(0, 3.4, 1.7, 2, 3.2, 0.7, 'frieze', 1.2); stone(0, 8, 0, 6.4, 4.4, 3.1, 'blocks'); stone(0, 12.2, 0, 7.6, 1.1, 3.3);
    stone(0, 10.2, 1.4, 4, 1.9, 0.9, 'plain', 1.15);
    this.lamp(at(0, 10.7, 1.9), right, out, 1.2 * u, 0.9 * u, 0.4 * u);
    stone(0, 13, 0, 2.6, 0.9, 2.2);
    this.mask(at(0, 13.4, 0.5), right, out, 5 * u);
    stone(0, 13.6, -0.6, 4.4, 4.4, 1.6, 'blocks', 0.8);
    // El cántaro, inclinado hacia delante a escalones.
    stone(0, 6.7, 3.7, 3, 2.2, 2.4, 'frieze', 1.1); stone(0, 7.2, 4.9, 3.6, 1.7, 1.6, 'plain', 1.1); stone(0, 6.9, 5.9, 3, 1.5, 0.7, 'plain', 0.7);
    return at(0, 8.3, 5.5);
  }

  build(): THREE.Mesh {
    const material = mixedMaterial({ map: stoneTexture(), side: THREE.DoubleSide });
    material.defines = { HAZE };
    return new THREE.Mesh(this.solid.build({ glow: this.glow }), material);
  }
}
