import * as THREE from 'three';

/** Dibuja una textura por código: da detalle sin archivos externos. */
export function draw(width: number, height: number, paint: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Cannot create the texture canvas');
  paint(g);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export const grey = (v: number): string => `rgb(${v},${v},${v})`;

/** Color `#rrggbb` con transparencia. */
export const alpha = (color: string, a: number): string => {
  const n = parseInt(color.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

export const css = (color: number, k = 1): string => `#${new THREE.Color(color).multiplyScalar(k).getHexString()}`;

const stamps = new Map<string, HTMLCanvasElement>();
/** Mancha redonda de `color`. Se pinta una vez y se estampa: el tramado de cientos de degradados se vería como una trama. */
function stamp(color: string): HTMLCanvasElement {
  let canvas = stamps.get(color);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Cannot create the texture canvas');
  const fill = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, k] of [[0, 1], [0.25, 0.8], [0.5, 0.42], [0.75, 0.12], [1, 0]] as const) fill.addColorStop(at, alpha(color, k));
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 128);
  stamps.set(color, canvas);
  return canvas;
}

/** Estampa un degradado radial de `color` hasta transparente. */
export function blob(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, strength: number): void {
  const before = g.globalAlpha;
  g.globalAlpha = Math.min(1, before * strength);
  g.drawImage(stamp(color), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = before;
}
