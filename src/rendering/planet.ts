import type * as THREE from 'three';
import { seededRandom } from '../math/random';
import { blob, draw } from './canvas';

/** Lado del cuadro en el que se dibuja el planeta con sus anillos, a la distancia de la luna. */
export const PLANET_SPAN = 9800;

const S = 1024;
const R = S * 0.185;
/** Inclinación de los anillos y cuánto se aplastan vistos casi de canto. */
const TILT = -0.34;
const FLAT = 0.2;
/** Bandas del planeta, de polo a polo. */
const BANDS = ['#6b4a3a', '#8f6648', '#b98a5e', '#7c5340', '#c79a6c', '#a06f4c', '#d8b184', '#8a5a42', '#b07c54', '#6f4a3c', '#94694c', '#5a3f38'] as const;
/** Anillos: radio respecto al planeta, grosor y opacidad. */
const RINGS = [[1.36, 0.1, 0.25], [1.5, 0.13, 0.62], [1.66, 0.15, 0.85], [1.82, 0.1, 0.7], [2.02, 0.09, 0.5], [2.16, 0.12, 0.66], [2.34, 0.05, 0.3]] as const;

/** Media vuelta de los anillos: la de detrás del planeta o la de delante. */
function rings(g: CanvasRenderingContext2D, front: boolean): void {
  g.save();
  g.translate(S / 2, S / 2);
  g.rotate(TILT);
  g.scale(1, FLAT);
  for (const [radius, thick, opacity] of RINGS) {
    const light = g.createLinearGradient(-R * 2.4, 0, R * 2.4, 0);
    // El sol le da por la derecha; a la izquierda, por detrás, cae la sombra del planeta.
    light.addColorStop(0, `rgba(120,96,88,${opacity * 0.5})`);
    light.addColorStop(front ? 0.3 : 0.42, front ? `rgba(196,164,132,${opacity * 0.8})` : `rgba(20,16,24,${opacity * 0.3})`);
    light.addColorStop(1, `rgba(255,232,200,${opacity})`);
    g.strokeStyle = light;
    g.lineWidth = R * thick;
    g.beginPath();
    g.arc(0, 0, R * radius, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

/** Gigante gaseoso con anillos, iluminado de lado: el lado oscuro se pierde en la noche. */
export function planetTexture(): THREE.CanvasTexture {
  return draw(S, S, (g) => {
    const random = seededRandom(77);
    rings(g, false);
    g.save();
    g.beginPath(); g.arc(S / 2, S / 2, R, 0, Math.PI * 2); g.clip();
    g.translate(S / 2, S / 2);
    g.rotate(TILT);
    const high = (R * 2) / BANDS.length;
    BANDS.forEach((color, i) => { g.fillStyle = color; g.fillRect(-R, -R + i * high, R * 2, high + 1); });
    // Los bordes de las bandas se enredan en remolinos.
    for (let i = 0; i < 620; i++) {
      const y = (random() * 2 - 1) * R, x = (random() * 2 - 1) * R, wide = 8 + random() * 34, color = BANDS[Math.floor(random() * BANDS.length)];
      g.save(); g.translate(x, y); g.scale(1, 0.16); blob(g, 0, 0, wide, color, 0.55); g.restore();
    }
    g.save(); g.translate(R * 0.42, R * 0.3); g.scale(1, 0.55); blob(g, 0, 0, R * 0.2, '#e8c49a', 0.9); blob(g, 0, 0, R * 0.12, '#9a5a3c', 0.9); g.restore();
    // Sombra que echan los anillos sobre las nubes.
    g.strokeStyle = 'rgba(24,14,16,0.4)'; g.lineWidth = R * 0.13;
    g.save(); g.scale(1, FLAT * 0.8); g.beginPath(); g.arc(0, -R * 0.9, R * 1.5, 0, Math.PI); g.stroke(); g.restore();
    g.restore();
    // Terminador: luz por la derecha, noche por la izquierda.
    g.save();
    g.beginPath(); g.arc(S / 2, S / 2, R + 1, 0, Math.PI * 2); g.clip();
    const night = g.createRadialGradient(S / 2 + R * 0.62, S / 2 - R * 0.3, R * 0.25, S / 2 + R * 0.4, S / 2 - R * 0.2, R * 1.62);
    night.addColorStop(0, 'rgba(8,7,16,0)'); night.addColorStop(0.42, 'rgba(8,7,16,0.28)'); night.addColorStop(0.78, 'rgba(8,7,16,0.9)'); night.addColorStop(1, 'rgba(8,7,16,0.97)');
    g.fillStyle = night;
    g.fillRect(S / 2 - R - 2, S / 2 - R - 2, R * 2 + 4, R * 2 + 4);
    g.restore();
    rings(g, true);
  });
}
