import * as THREE from 'three';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import { draw } from './canvas';
import { MeshBuilder } from './meshBuilder';
import { PALETTE } from './palette';
import { SLAB_DEPTH, WALL_HEIGHT, WALL_WIDTH, point, roadHalf } from './roadShape';
import type { TrackDetail } from './trackDetail';
import { LIGHT_BLENDING } from './wetRoad';

const SLICE = 40;
/** Largo de la zona señalizada antes del filo y de cada galón. */
const APPROACH = 1150;
const TILE = 230;
const AMBER = 0xffa01f;

/** Galones anchos de luz, sobre negro: se suman al asfalto. */
function arrows(): THREE.CanvasTexture {
  const texture = draw(256, 128, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 128);
    g.shadowColor = '#ff7a10'; g.shadowBlur = 14;
    g.strokeStyle = '#ffb347';
    g.lineWidth = 17;
    // Arriba en la imagen es hacia delante en la pista.
    g.beginPath(); g.moveTo(10, 104); g.lineTo(128, 34); g.lineTo(246, 104); g.stroke();
  });
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Rampas de salto: galones que corren hacia el filo, borde encendido y una cascada de luz en el escalón. */
export function createJumpRamps(track: Track): TrackDetail {
  const group = new THREE.Group(), { jumps } = track.zones;
  if (jumps.length === 0) return { group, animate: () => undefined };
  const a = createFrame(), b = createFrame(), floor = new MeshBuilder(), solid = new MeshBuilder();
  // En una serie de dobles (track/mounds.ts) se señala la rampa que lanza y la espalda donde se cae; lo de en medio, no.
  const paired = jumps.some(({ aim }) => aim !== undefined);
  for (const { start, lip, end, aim } of jumps) {
    const launch = !paired || aim !== undefined, landing = !paired || jumps.some((jump) => jump.aim !== undefined && jump.aim > lip && jump.aim < end);
    if (!launch && !landing) continue;
    const approach = aim === undefined ? APPROACH : lip - start + 80, slices = Math.round(approach / SLICE);
    for (let i = 0; launch && i < slices; i++) {
      const s0 = lip - 30 - approach + i * SLICE, s1 = s0 + SLICE;
      track.sample(s0, a); track.sample(s1, b);
      const wa = a.halfWidth * 0.8, wb = b.halfWidth * 0.8, v0 = (i * SLICE) / TILE, v1 = ((i + 1) * SLICE) / TILE;
      // Se van encendiendo al acercarse al filo.
      const tone = new THREE.Color(0xffffff).multiplyScalar(0.12 + 0.6 * (i / slices) ** 1.5).getHex();
      floor.quad(point(a, wa, 2), point(a, -wa, 2), point(b, -wb, 2), point(b, wb, 2), tone, [[0, v0], [1, v0], [1, v1], [0, v1]]);
    }
    // Filo.
    track.sample(lip - 26, a); track.sample(lip - 8, b);
    const w = roadHalf(track, lip, a);
    if (launch) solid.quad(point(a, w, 2), point(a, -w, 2), point(b, -w, 2), point(b, w, 2), PALETTE.white);
    for (const side of launch ? [1, -1] : []) {
      const out = side * (w + WALL_WIDTH + 14);
      solid.box((x, y, z) => point(z ? a : b, out + side * (x ? 16 : 0), y ? WALL_HEIGHT + 120 : -SLAB_DEPTH), AMBER);
    }
    // Escalón: barras a todo lo ancho, cada vez más separadas hacia abajo.
    for (let s = lip + 30, i = 0; landing && s < end - 40; i++) {
      const thick = 26 - Math.min(16, i * 1.6);
      track.sample(s, a); track.sample(s + thick, b);
      solid.quad(point(a, w, 2), point(a, -w, 2), point(b, -w, 2), point(b, w, 2), i % 2 ? AMBER : PALETTE.arrow);
      s += 62 + i * 9;
    }
  }
  const map = arrows();
  group.add(
    new THREE.Mesh(floor.build(), new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, ...LIGHT_BLENDING, depthWrite: false, fog: false })),
    new THREE.Mesh(solid.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  return { group, animate: (seconds) => { map.offset.y = -(seconds * 1.7) % 1; } };
}
