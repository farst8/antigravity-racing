import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { alpha, css, draw } from '../canvas';
import { PAINT_GAIN } from '../textures';

/** Madera por la que se corre: oscura, clara y el hongo que alumbra entre las vetas. */
export interface WoodTone { readonly dark: number; readonly light: number; readonly glow: number }

/**
 * Calzada de los tubos y cilindros que son un tronco: vetas en el sentido de la marcha, que se abren alrededor de los nudos, y anillos
 * atravesados que marcan el ritmo de la velocidad como las juntas del asfalto.
 */
export function woodRoadTexture({ dark, light, glow }: WoodTone): THREE.CanvasTexture {
  const W = 1024, H = 2048, random = seededRandom(41);
  const knots = Array.from({ length: 15 }, () => ({ x: random() * W, y: random() * H, r: 26 + 50 * random() }));
  /** Lo que se aparta una veta al pasar junto a los nudos. */
  const part = (x: number, y: number): number => knots.reduce((shift, k) => {
    const dy = Math.min(Math.abs(y - k.y), H - Math.abs(y - k.y)), dx = x - k.x, near = Math.exp(-((dy / (k.r * 2.6)) ** 2)) * Math.exp(-((dx / (k.r * 2.2)) ** 2));
    return shift + Math.sign(dx || 1) * k.r * 0.95 * near;
  }, 0);
  const texture = draw(W, H, (g) => {
    g.fillStyle = css(dark, 1.5 / PAINT_GAIN);
    g.fillRect(0, 0, W, H);
    // Tablas anchas de tonos distintos, sin bordes rectos.
    for (let i = 0; i < 90; i++) {
      const x = random() * W, w = 16 + 80 * random(), from = random() * H, tall = 300 + 900 * random();
      g.strokeStyle = alpha(css(random() < 0.55 ? light : dark), 0.1 + 0.3 * random());
      g.lineWidth = w;
      for (const wrap of [0, -H]) { g.beginPath(); for (let t = 0; t <= 24; t++) { const y = from + (tall * t) / 24; g.lineTo(x + part(x, (y + H) % H), y + wrap); } g.stroke(); }
    }
    for (let i = 0; i < 300; i++) {
      const x = (i / 300) * W + random() * 4, deep = random() < 0.24;
      g.strokeStyle = deep ? `rgba(0,0,0,${0.35 + 0.4 * random()})` : alpha(css(light), 0.12 + 0.34 * random());
      g.lineWidth = deep ? 2 + 4 * random() : 1.5 + 2.5 * random();
      g.beginPath();
      for (let y = 0; y <= H; y += 32) g.lineTo(x + part(x, y % H) + 5 * Math.sin((y / H) * Math.PI * 4 + i), y);
      g.stroke();
    }
    for (const { x, y, r } of knots) for (const wrap of [-H, 0, H]) {
      for (let k = 5; k > 0; k--) {
        g.fillStyle = k % 2 ? alpha(css(dark), 0.9) : alpha(css(light), 0.55);
        g.beginPath(); g.ellipse(x, y + wrap, (r * k) / 9, (r * k) / 5, 0, 0, Math.PI * 2); g.fill();
      }
    }
    // Anillos: una banda oscura y su canto claro cada poco.
    for (let y = 0; y < H; y += 256) {
      const wave = (x: number): number => y + 12 * Math.sin((x / W) * Math.PI * 6 + y) + 6 * Math.sin((x / W) * Math.PI * 14);
      for (const [shift, width, tone] of [[0, 15, 'rgba(0,0,0,0.55)'], [12, 6, alpha(css(light), 0.7)]] as const) {
        g.strokeStyle = tone; g.lineWidth = width;
        g.beginPath(); for (let x = 0; x <= W; x += 32) g.lineTo(x, wave(x) + shift); g.stroke();
      }
    }
    for (let i = 0; i < 150; i++) {
      const x = random() * W, y = random() * H, r = 2 + 6 * random();
      g.fillStyle = alpha(css(glow), 0.35 + 0.5 * random());
      g.beginPath(); g.arc(x + part(x, y), y, r, 0, Math.PI * 2); g.fill();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
