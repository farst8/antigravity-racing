import * as THREE from 'three';
import { css, draw } from '../canvas';

/** Pieza que hace falta pintar dos veces: tal como se ve de día, y solo lo que da luz, sobre negro. */
export class Painter {
  constructor(readonly g: CanvasRenderingContext2D, readonly W: number, readonly H: number, private readonly lights: boolean) {
    this.box(0, 0, W, H, 0x000000);
  }

  /** @param lit cuánta luz propia da, de 0 a 1 */
  private ink(color: number, lit: number, k = 1): string { return this.lights ? css(color, lit * k) : css(color, k); }

  box(x: number, y: number, w: number, h: number, color: number, lit = 0): this {
    this.g.fillStyle = this.ink(color, lit);
    this.g.fillRect(x, y, w, h);
    return this;
  }
  /** Bloque con el canto de arriba claro y el de abajo oscuro. */
  block(x: number, y: number, w: number, h: number, color: number, edge = 6): this {
    this.box(x, y, w, h, color);
    if (this.lights) return this;
    this.g.fillStyle = 'rgba(255,255,255,0.35)'; this.g.fillRect(x, y, w, edge); this.g.fillRect(x, y, edge, h);
    this.g.fillStyle = 'rgba(0,0,0,0.4)'; this.g.fillRect(x, y + h - edge, w, edge); this.g.fillRect(x + w - edge, y, edge, h);
    return this;
  }
  oval(x: number, y: number, rx: number, ry: number, color: number, lit = 0): this {
    this.g.fillStyle = this.ink(color, lit);
    this.g.beginPath(); this.g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); this.g.fill();
    return this;
  }
  /** Tubería a todo lo largo, redondeada con luz: del canto de arriba al de abajo. */
  pipe(y: number, h: number, color: number, lit = 0, x = 0, w = this.W): this {
    const fill = this.g.createLinearGradient(0, y, 0, y + h);
    for (const [at, k] of lit > 0 ? [[0, 0.5], [0.3, 1], [0.5, 1.6], [0.7, 1], [1, 0.4]] as const : [[0, 0.5], [0.3, 1.25], [0.55, 0.9], [1, 0.3]] as const) fill.addColorStop(at, this.ink(color, lit, k));
    this.g.fillStyle = fill;
    this.g.fillRect(x, y, w, h);
    return this;
  }
  /** Lo mismo atravesada: una abrazadera. */
  collar(x: number, y: number, w: number, h: number, color: number, lit = 0): this {
    const fill = this.g.createLinearGradient(0, y, 0, y + h);
    for (const [at, k] of [[0, 0.45], [0.35, 1.1], [0.6, 1.2], [1, 0.4]] as const) fill.addColorStop(at, this.ink(color, lit, k));
    this.g.fillStyle = fill;
    this.g.fillRect(x, y, w, h);
    if (this.lights) return this;
    this.g.fillStyle = 'rgba(0,0,0,0.6)'; this.g.fillRect(x - 5, y, 5, h); this.g.fillRect(x + w, y, 5, h);
    this.g.fillStyle = 'rgba(255,255,255,0.3)'; this.g.fillRect(x, y, 5, h);
    return this;
  }
  /** Lámpara rectangular: marco oscuro, color y centro casi blanco. */
  lamp(x: number, y: number, w: number, h: number, color: number): this {
    return this.box(x - 7, y - 7, w + 14, h + 14, 0x050708).box(x, y, w, h, color, 1).box(x + w * 0.28, y + h * 0.28, w * 0.44, h * 0.44, 0xf4fff8, 1);
  }
}

export interface Lamplit { readonly map: THREE.CanvasTexture; readonly lights: THREE.CanvasTexture }

/** Las dos imágenes de una pieza. Se repiten a lo largo. */
export function paintTwice(W: number, H: number, paint: (p: Painter) => void): Lamplit {
  const [map, lights] = [false, true].map((only) => {
    const texture = draw(W, H, (g) => paint(new Painter(g, W, H, only)));
    texture.wrapS = THREE.RepeatWrapping;
    return texture;
  });
  return { map, lights };
}
