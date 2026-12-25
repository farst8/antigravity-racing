import * as THREE from 'three';
import { seededRandom } from '../math/random';
import type { Living } from './cityLife';
import { glowTexture } from './textures';
import { LIGHT_BLENDING } from './wetRoad';

/** Rayos distintos, lo lejos que caen y la altura de la que salen. Siempre detrás de todo lo demás. */
const BOLTS = 7;
const AWAY = 16500;
const TALL = 7200;
/** Cada cuántos segundos cae uno, y lo que dura: un golpe de luz y un rescoldo, sin parpadeos. */
const EVERY = 6.5;
const LASTS = 0.55;

/** Un rayo: línea quebrada que baja, con ramas que se apagan. En dos anchos, el resplandor y el hilo. */
function bolt(random: () => number): THREE.BufferGeometry {
  const positions: number[] = [], tones: number[] = [];
  const branch = (x: number, y: number, end: number, wide: number, power: number, depth: number): void => {
    let lean = (random() - 0.5) * 0.7;
    while (y > end) {
      const step = 170 + random() * 330, nx = x + (lean + (random() - 0.5) * 1.5) * step, ny = Math.max(end, y - step);
      for (const [w, k] of [[wide * 3.4, 0.16], [wide, 1]] as const) {
        const shine = k * power;
        for (const [px, py] of [[x - w, y], [nx - w, ny], [nx + w, ny], [x - w, y], [nx + w, ny], [x + w, y]]) { positions.push(px, py, 0); tones.push(0.72 * shine, 0.84 * shine, shine); }
      }
      if (depth < 2 && random() < 0.24) branch(nx, ny, Math.max(end, ny - 900 - random() * 2100), wide * 0.55, power * 0.5, depth + 1);
      x = nx; y = ny;
      lean += (random() - 0.5) * 0.3;
    }
  };
  branch(0, TALL, -900, 17, 1, 0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3));
  return geometry;
}

/** Temporal lejano: de vez en cuando cae un rayo en el horizonte y enciende las nubes de esa parte del cielo. */
export function createLightning(): Living {
  const group = new THREE.Group(), random = seededRandom(377), look = { transparent: true, depthWrite: false, fog: false, ...LIGHT_BLENDING } as const, map = glowTexture();
  const bolts = Array.from({ length: BOLTS }, (_, i) => {
    const turn = ((i * 3) % BOLTS + 0.25 + random() * 0.5) / BOLTS * Math.PI * 2, spot = new THREE.Group();
    const line = new THREE.Mesh(bolt(random), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, ...look })), light = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0x8fb4d8, ...look }));
    spot.position.set(Math.sin(turn) * AWAY, 0, Math.cos(turn) * AWAY);
    spot.rotation.y = turn + Math.PI;
    light.position.y = TALL * 0.72;
    light.scale.set(17000, 9500, 1);
    for (const part of [line, light]) { part.renderOrder = -6; part.frustumCulled = false; }
    spot.add(line, light);
    spot.visible = false;
    group.add(spot);
    return { spot, line, light };
  });
  return {
    group,
    animate(seconds, camera) {
      group.position.set(camera.position.x, Math.min(camera.position.y, 1500) - 700, camera.position.z);
      // Uno detrás de otro, con un poco de retraso distinto cada vez para que no lleven compás.
      const turn = Math.floor(seconds / EVERY), late = (turn * 0.618) % 1 * (EVERY - LASTS), t = (seconds - turn * EVERY - late) / LASTS;
      bolts.forEach(({ spot, line, light }, i) => {
        const on = i === turn % BOLTS && t >= 0 && t < 1;
        spot.visible = on;
        if (!on) return;
        const power = t < 0.12 ? t / 0.12 : (1 - (t - 0.12) / 0.88) ** 2;
        line.material.opacity = Math.min(1, power * 1.5);
        light.material.opacity = 0.34 * power;
      });
    },
  };
}
