import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { alpha, draw } from '../canvas';

/** Hojas amontonadas, en grises: aclaran y oscurecen el color de cada copa. Se repite sin costuras. */
export function leafTexture(): THREE.CanvasTexture {
  const size = 256, random = seededRandom(661);
  const texture = draw(size, size, (g) => {
    g.fillStyle = '#4a4a4a';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 620; i++) {
      const x = random() * size, y = random() * size, long = 13 + random() * 15, turn = random() * Math.PI * 2, depth = i / 620, light = Math.round(58 + 150 * depth * (0.55 + 0.45 * random()));
      for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
        if (Math.abs(x + dx - size / 2) > size / 2 + 32 || Math.abs(y + dy - size / 2) > size / 2 + 32) continue;
        g.save();
        g.translate(x + dx, y + dy);
        g.rotate(turn);
        // Cada hoja, con su sombra debajo y el nervio marcado.
        for (const [shift, tone] of [[2.5, alpha('#000000', 0.34)], [0, `rgb(${light},${light},${light})`]] as const) {
          g.fillStyle = tone;
          g.beginPath();
          g.moveTo(-long * 0.5 + shift, shift);
          g.quadraticCurveTo(shift, -long * 0.34 + shift, long * 0.5 + shift, shift);
          g.quadraticCurveTo(shift, long * 0.34 + shift, -long * 0.5 + shift, shift);
          g.fill();
        }
        g.strokeStyle = alpha('#000000', 0.22);
        g.beginPath(); g.moveTo(-long * 0.42, 0); g.lineTo(long * 0.42, 0); g.stroke();
        g.restore();
      }
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  // Son proporciones, no colores.
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}
