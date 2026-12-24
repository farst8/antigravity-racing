import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { Vec3 } from '../math/vec3';
import type { Arcology, Island } from './cityPlans';
import type { Blinkers } from './cityLife';
import { createBlinkers } from './cityLife';
import { MeshBuilder, mixedMaterial } from './meshBuilder';

/** Altura de los muelles sobre el agua. */
export const DECK = 84;

const QUAY_WALL = 0x232b35;
const PAVING = 0x12171e;
const STEEL = 0x1b222c;
const HAZARD = 0x8a5a1c;
const CRANE = 0x5a3324;
const LAMP = 0xffb866;
const COLD_LAMP = 0x7fdcee;

type Box = (m: MeshBuilder, x: number, y: number, z: number, w: number, h: number, d: number, color: number, top?: number) => void;
/** Caja con el centro de su base en `x`, `y`, `z`. */
export const standBox: Box = (m, x, y, z, w, h, d, color, top = color) =>
  m.box((i, j, k) => new Vec3(x + (i - 0.5) * w, y + j * h, z + (k - 0.5) * d), color, top);

/** Barra de sección cuadrada entre dos puntos. */
export function strut(m: MeshBuilder, a: Vec3, b: Vec3, t: number, color: number): void {
  const along = new Vec3().subVectors(b, a).normalize();
  const side = new Vec3().crossVectors(along, Math.abs(along.y) > 0.9 ? new Vec3(1, 0, 0) : new Vec3(0, 1, 0)).normalize(), up = new Vec3().crossVectors(along, side);
  m.box((i, j, k) => new Vec3().copy(k ? b : a).addScaled(side, (i - 0.5) * t).addScaled(up, (j - 0.5) * t), color);
}

/** Grúa de muelle: cuatro patas, brazo sobre el agua y cable con contenedor. `out` es la dirección del mar. */
function crane(solid: MeshBuilder, glow: MeshBuilder, x: number, y: number, z: number, out: readonly [number, number], reach: number): Vec3 {
  const [ox, oz] = out, at = (o: number, h: number, a: number): Vec3 => new Vec3(x + ox * o - oz * a, y + h, z + oz * o + ox * a);
  for (const a of [-70, 70]) {
    strut(solid, at(60, 0, a), at(40, 330, a * 0.8), 17, CRANE); strut(solid, at(-90, 0, a), at(-60, 330, a * 0.8), 17, CRANE);
    strut(solid, at(60, 90, a), at(-85, 90, a), 12, CRANE); strut(solid, at(52, 90, a), at(-62, 320, a * 0.8), 8, CRANE);
    strut(solid, at(-230, 344, a * 0.4), at(reach, 344, a * 0.4), 15, CRANE);
  }
  strut(solid, at(-10, 340, 0), at(-10, 520, 0), 18, CRANE);
  strut(solid, at(-10, 515, 0), at(reach * 0.82, 350, 0), 6, STEEL); strut(solid, at(-10, 515, 0), at(-225, 350, 0), 6, STEEL);
  strut(solid, at(reach * 0.6, 340, 0), at(reach * 0.6, 190, 0), 4, STEEL);
  const load = at(reach * 0.6, 150, 0), cab = at(20, 300, 0), end = at(reach, 352, 0);
  standBox(solid, load.x, load.y, load.z, 60, 42, 60, HAZARD); standBox(solid, cab.x, cab.y, cab.z, 46, 40, 46, STEEL);
  standBox(glow, cab.x, cab.y + 12, cab.z, 49, 14, 49, COLD_LAMP);
  for (const o of [reach * 0.3, reach * 0.75]) { const lamp = at(o, 330, 0); standBox(glow, lamp.x, lamp.y, lamp.z, 14, 6, 14, 0xfff0cc); }
  return end;
}

/**
 * Islas artificiales: muelle de hormigón sobre pilotes, con farolas en el borde, norays, contenedores y grúas.
 * Las de las pirámides son solo un zócalo.
 */
export function createIslands(islands: readonly Island[], arcologies: readonly Arcology[], sea: number): Blinkers {
  const solid = new MeshBuilder(), glow = new MeshBuilder(), random = seededRandom(606), tips: THREE.Vector3[] = [];
  const top = sea + DECK;
  const slab = ({ x, z, w, d }: Island): void => {
    standBox(solid, x, top - 46, z, w, 46, d, QUAY_WALL, PAVING);
    standBox(solid, x, sea - 30, z, w - 150, DECK, d - 150, STEEL);
    // Filo de luz bajo el canto del muelle: es lo que más se refleja.
    for (const s of [-1, 1]) {
      standBox(glow, x, top - 30, z + (s * d) / 2, w * 0.985, 6, 3, 0x2b98ac); standBox(glow, x + (s * w) / 2, top - 30, z, 3, 6, d * 0.985, 0x2b98ac);
    }
  };
  for (const { x, z, base } of arcologies) slab({ x, z, w: base + 700, d: base + 700 });
  for (const island of islands) {
    slab(island);
    const { x, z, w, d } = island;
    for (const alongX of [true, false]) for (const side of [-1, 1]) {
      const long = alongX ? w : d, face = side * (alongX ? d : w) / 2, out: [number, number] = alongX ? [0, side] : [side, 0];
      const at = (a: number, inset: number): readonly [number, number] => (alongX ? [x + a, z + face - side * inset] : [x + face - side * inset, z + a]);
      for (let a = -long / 2 + 90; a < long / 2; a += 240) {
        const [px, pz] = at(a, 26), [qx, qz] = at(a, -6);
        standBox(solid, px, top, pz, 7, 62, 7, STEEL); standBox(glow, px, top + 62, pz, 20, 6, 20, LAMP);
        // Pilote y defensa contra el agua.
        standBox(solid, qx, sea - 30, qz, 34, DECK + 10, 34, STEEL);
      }
      // Contenedores apilados junto al agua.
      for (let a = -long / 2 + 300; a < long / 2 - 300; a += 300 + random() * 700) {
        const [px, pz] = at(a, 92), stack = 1 + Math.floor(random() * 3);
        for (let n = 0; n < stack; n++) standBox(solid, px, top + n * 40, pz, alongX ? 150 : 44, 38, alongX ? 44 : 150, [0x3b2a24, 0x20333a, 0x2f3026, 0x2a2434][Math.floor(random() * 4)]);
      }
      const cranes = Math.max(1, Math.round(long / 3400));
      for (let c = 0; c < cranes; c++) {
        const [px, pz] = at(((c + 0.5 + (random() - 0.5) * 0.5) / cranes - 0.5) * long * 0.86, 110), tip = crane(solid, glow, px, top, pz, out, 320 + random() * 120);
        tips.push(new THREE.Vector3(tip.x, tip.y + 10, tip.z));
      }
    }
  }
  const group = new THREE.Group(), lamps = createBlinkers(tips, 'vec3( 1.0, 0.3, 0.1 )', 110000, 0.7, '0.2 + 0.8 * step( beat, 0.3 )');
  group.add(new THREE.Mesh(solid.build({ glow }), mixedMaterial()), lamps.group);
  return { group, animate: lamps.animate };
}
