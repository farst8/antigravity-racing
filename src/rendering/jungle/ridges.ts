import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { seededRandom } from '../../math/random';
import { draw } from '../canvas';
import type { Theme } from '../palette';
import { css, facing, hex, mix } from '../tones';

const W = 4096, H = 512;

/**
 * El horizonte de la selva: cuatro filas de lomas cubiertas de árboles, cada una más hundida en la bruma. Al atardecer la bruma
 * arde del lado del sol. Da la vuelta entera sin repetirse. @param sunk qué parte de la banda queda por debajo del horizonte
 */
export function ridgeTexture(theme: Theme, sun: THREE.Vector3, sunk: number): THREE.CanvasTexture {
  const flat = new THREE.Vector2(sun.x, sun.z).normalize(), haze = hex(theme.haze), glow = hex(theme.dusk?.glow ?? theme.haze);
  const dark = hex(theme.dusk?.sky?.buttes ?? theme.skyTop), base = H * sunk, broad = valueNoise(171), hump = valueNoise(172), leaf = valueNoise(173), random = seededRandom(174);
  return draw(W, H, (g) => {
    for (const [row, tall, veil] of [[0, 250, 0.8], [1, 185, 0.62], [2, 120, 0.42], [3, 66, 0.2]] as const) {
      // Árboles que se levantan por encima de los demás.
      const giants = Array.from({ length: 34 }, () => ({ at: random() * W, half: 5 + random() * 9, tall: 10 + random() * 16 }));
      for (let x = 0; x < W; x++) {
        const u = x / W, a = u * Math.PI * 2, air = mix(haze, glow, theme.dusk ? facing(Math.sin(a) * flat.x + Math.cos(a) * flat.y) : 0);
        const hill = tall * (0.24 + 0.52 * broad(u * 16, row * 9.3 + 0.5) ** 1.3 + 0.3 * hump(u * 64, row * 5.1 + 0.5));
        // El borde lo hacen las copas: redondas y de distinto tamaño.
        let crowns = 5 * Math.abs(Math.sin(leaf(u * 256, row) * 7 + x * 0.21)) + 5 * leaf((u * 1024) % 64, row + 0.5);
        for (const one of giants) { const d = Math.abs(x - one.at) / one.half; if (d < 1) crowns = Math.max(crowns, one.tall * Math.sqrt(1 - d * d)); else if (d < 1.2) crowns = Math.max(crowns, 0); }
        const h = base + hill + crowns, body = mix(dark, air, veil), fill = g.createLinearGradient(0, H - h, 0, H - base + 26);
        fill.addColorStop(0, css(body)); fill.addColorStop(0.5, css(mix(body, air, 0.4))); fill.addColorStop(1, css(air));
        g.fillStyle = fill;
        g.fillRect(x, H - h, 1, h);
      }
    }
  });
}
