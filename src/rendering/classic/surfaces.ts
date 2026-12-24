import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { seededRandom } from '../../math/random';
import { draw } from '../canvas';
import type { Grain } from './look';

const SIZE = 1024;
/** Unidades de pista que cubre una repetición del dibujo, a lo ancho y a lo largo. */
export const GRAIN_TILE = 640;
/** El dibujo multiplica al color: su tono medio es éste, y el material devuelve lo que quita. */
const MIDDLE = 176;
export const GRAIN_GAIN = 255 / MIDDLE;

/** Ruido que se repite sin costuras en la loseta. @param cells celdas por lado: potencia de dos, hasta 64 */
const tiled = (seed: number): ((u: number, v: number, across: number, along: number) => number) => {
  const noise = valueNoise(seed);
  return (u, v, across, along) => {
    const x = u * across, y = v * along;
    // Las rejillas de menos de 64 celdas se cierran mezclando el último tramo con el primero.
    const blend = (t: number): number => Math.max(0, (t - 0.85) / 0.15), bx = blend(u), by = blend(v);
    const at = (dx: number, dy: number): number => noise(x - dx * across + 64, y - dy * along + 64);
    return (at(0, 0) * (1 - bx) + at(1, 0) * bx) * (1 - by) + (at(0, 1) * (1 - bx) + at(1, 1) * bx) * by;
  };
};

type Tint = readonly [number, number, number];
/** Pinta la loseta punto por punto: `shade` da el tono, alrededor de cero. */
function speckle(g: CanvasRenderingContext2D, shade: (u: number, v: number, random: () => number) => number | Tint): void {
  const random = seededRandom(311), image = g.createImageData(SIZE, SIZE), { data } = image;
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i += 4) {
    const k = shade(x / SIZE, y / SIZE, random);
    for (let c = 0; c < 3; c++) data[i + c] = MIDDLE + (typeof k === 'number' ? k : k[c]);
    data[i + 3] = 255;
  }
  g.putImageData(image, 0, 0);
}

const dark = (a: number): string => `rgba(0,0,0,${a})`, pale = (a: number): string => `rgba(255,255,255,${a})`;

/** Junta entre dos placas: surco oscuro y canto claro. */
function seam(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.fillStyle = dark(0.5);
  g.fillRect(x, y, w, h);
  g.fillStyle = pale(0.2);
  if (w > h) g.fillRect(x, y + h, w, 2);
  else g.fillRect(x + w, y, 2, h);
}

/** Hormigón en losas, con remiendos y rodadas. */
function concrete(g: CanvasRenderingContext2D): void {
  const fine = tiled(12), broad = tiled(13), random = seededRandom(17);
  speckle(g, (u, v, chance) => (broad(u, v, 8, 8) - 0.5) * 34 + (fine(u, v, 64, 64) - 0.5) * 26 + (chance() - 0.5) * 34);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
    const x = col * 256, y = row * 256, k = random() - 0.5;
    g.fillStyle = k > 0 ? pale(k * 0.16) : dark(-k * 0.3);
    g.fillRect(x, y, 256, 256);
    if (random() < 0.24) {
      g.fillStyle = dark(0.2);
      g.fillRect(x + 30 + random() * 60, y + 30 + random() * 60, 60 + random() * 80, 50 + random() * 90);
    }
  }
  for (let k = 0; k < 4; k++) { seam(g, 0, k * 256, SIZE, 5); seam(g, k * 256, 0, 4, SIZE); }
  for (let i = 0; i < 26; i++) { g.fillStyle = dark(0.05 + random() * 0.09); g.fillRect(random() * SIZE, 0, 8 + random() * 26, SIZE); }
}

/** Vetas a lo largo, como agua o cristal estirado. */
function streaks(g: CanvasRenderingContext2D): void {
  const long = tiled(21), fine = tiled(22), random = seededRandom(23);
  speckle(g, (u, v, chance) => (long(u, v, 64, 4) - 0.5) * 62 + (fine(u, v, 32, 16) - 0.5) * 24 + (chance() - 0.5) * 12);
  for (let i = 0; i < 60; i++) {
    const x = random() * SIZE, y = random() * SIZE, h = 120 + random() * 300;
    g.fillStyle = random() < 0.5 ? pale(0.09) : dark(0.14);
    g.fillRect(x, y, 2 + random() * 5, h);
    g.fillRect(x, y - SIZE, 2 + random() * 5, h);
  }
  for (let k = 0; k < 2; k++) seam(g, 0, k * 512, SIZE, 5);
}

/** Grava: motas de varios tamaños. */
function grit(g: CanvasRenderingContext2D): void {
  const broad = tiled(31), middle = tiled(32), random = seededRandom(33);
  speckle(g, (u, v, chance) => (broad(u, v, 8, 8) - 0.5) * 60 + (middle(u, v, 64, 64) - 0.5) * 52 + (chance() - 0.5) * 46);
  for (let i = 0; i < 2600; i++) {
    const r = 1.5 + random() ** 4 * 7, x = random() * SIZE, y = random() * SIZE;
    g.fillStyle = dark(0.2);
    g.fillRect(x + 1.5, y + 2, r * 1.3, r);
    g.fillStyle = random() < 0.6 ? pale(0.2) : dark(0.14);
    g.fillRect(x, y, r * 1.3, r);
  }
  // Franjas de otro tono, de lado a lado: es lo que se ve correr bajo la nave.
  for (let k = 0; k < 4; k++) {
    g.fillStyle = k % 2 ? dark(0.14) : pale(0.05);
    g.fillRect(0, k * 256, SIZE, 128);
  }
}

/** Chapa: paneles con remaches y brillo cepillado. */
function sheet(g: CanvasRenderingContext2D): void {
  const brush = tiled(41), random = seededRandom(43);
  speckle(g, (u, v, chance) => (brush(u, v, 64, 8) - 0.5) * 22 + (chance() - 0.5) * 10);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
    const x = col * (SIZE / 3), y = row * 256, w = SIZE / 3, k = random() - 0.5, shine = g.createLinearGradient(x, y, x, y + 256);
    shine.addColorStop(0, pale(0.14 + k * 0.1)); shine.addColorStop(0.55, pale(0)); shine.addColorStop(1, dark(0.16 - k * 0.1));
    g.fillStyle = shine;
    g.fillRect(x, y, w, 256);
    g.fillStyle = dark(0.45);
    for (const [bx, by] of [[16, 18], [w - 24, 18], [16, 236], [w - 24, 236]] as const) g.fillRect(x + bx, y + by, 8, 8);
    if (random() < 0.34) for (let n = 0; n < 5; n++) g.fillRect(x + w * 0.3, y + 90 + n * 16, w * 0.4, 7);
  }
  for (let k = 0; k < 4; k++) seam(g, 0, k * 256, SIZE, 6);
  for (let k = 0; k < 3; k++) seam(g, k * (SIZE / 3), 0, 4, SIZE);
}

/** Nieve pisada: copos claros y huellas azuladas. */
function snow(g: CanvasRenderingContext2D): void {
  const broad = tiled(51), middle = tiled(52), fine = tiled(53);
  speckle(g, (u, v, chance) => {
    const k = (broad(u, v, 16, 8) - 0.5) * 66 + (middle(u, v, 64, 32) - 0.5) * 58 + (fine(u, v, 64, 64) - 0.5) * 24 + (chance() - 0.5) * 30, crisp = k > 26 ? 34 : 0;
    return [k + crisp, k + crisp, k * 0.7 + crisp * 0.6];
  });
}

/** Vetas de mármol, con el tono cambiando de una a otra. */
function marble(g: CanvasRenderingContext2D): void {
  const warp = tiled(61), broad = tiled(62), hue = tiled(63), fine = tiled(64);
  speckle(g, (u, v, chance) => {
    const bend = (warp(u, v, 8, 8) - 0.5) * 0.16, a = broad((u + bend + 1) % 1, (v + bend + 1) % 1, 16, 16), vein = 1 - Math.min(1, Math.abs(a - 0.5) * 9);
    const k = (a - 0.5) * 50 + vein * 20 + (fine(u, v, 64, 64) - 0.5) * 30 + (chance() - 0.5) * 24, shift = (hue(u, v, 4, 4) - 0.5) * 58;
    return [k + shift, k - Math.abs(shift) * 0.2, k - shift * 0.6];
  });
}

const PAINTERS: Readonly<Record<Grain, (g: CanvasRenderingContext2D) => void>> = { concrete, streaks, grit, sheet, snow, marble };

export function grainTexture(grain: Grain): THREE.CanvasTexture {
  const texture = draw(SIZE, SIZE, PAINTERS[grain]);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
