import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Nozzle, RotorGlow, ShipDesign, Turn } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -3.8, y: 5.4, z: 25, radius: 2 },
  { x: 3.8, y: 5.4, z: 25, radius: 2 },
];
const ROTORS: RotorGlow = { x: 20.6, y: 5.6, z: 3, radius: 7.6, tilt: 0.3 };

/**
 * Abejorro: una esfera de cristal y blindaje colgada entre dos grandes anillos rotores inclinados. No tiene alas:
 * se apoya en el aire de los anillos, que brillan más cuanto más empuja.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder();
  const { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, cockpit, cockpitDeep, cockpitLight, metal, metalDark, dark, white } = PALETTE;

  // Esfera: delante cristal con montantes; detrás, bandas de abejorro.
  const R = 10.6, Y = 6, sides = 18;
  const ball: Turn[] = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * Math.PI;
    return [-Math.cos(a) * R, Math.max(0.2, Math.sin(a) * R)] as const;
  });
  b.turned(0, Y, ball, sides, (seg, face) => {
    const low = face > 5 && face < 12;
    if (seg < 5) {
      if (low) return seg === 4 ? hullDark : seg % 2 ? hull : hullDeep;
      return seg === 0 ? accent : seg === 1 ? cockpitLight : face % 3 === 0 ? cockpit : cockpitDeep;
    }
    if (seg === 5) return hullLight;
    return low ? hullDark : seg % 2 ? hull : dark;
  }, false);
  // Montantes de la cúpula: meridianos y un aro.
  for (let i = 0; i < 7; i++) {
    const a = ((i - 3) / 3) * 1.75, at = (t: number): Vec3 => v(Math.sin(a) * Math.sin(t) * R * 1.015, Y + Math.cos(a) * Math.sin(t) * R * 1.015, -Math.cos(t) * R * 1.015);
    b.pipe([at(0.24), at(0.55), at(0.85), at(1.15), at(1.4)], 0.55, hullDark, false);
  }
  b.turned(0, Y, [[-5.6, 9.2], [-5, 9.6], [-4.4, 9.9]], sides, () => hullDark, false);
  b.turned(0, Y, [[-1.6, 10.7], [-1.2, 11.3], [1.2, 11.3], [1.6, 10.7]], sides, (seg, face) => (seg === 1 ? (face % 3 ? metal : accent) : metalDark), false);
  // Ojos compuestos: dos focos bajo la cúpula, y mandíbula.
  for (const s of [1]) {
    b.turned(4.6 * s, 1.2, [[-9.6, 1.4], [-10.6, 1.9], [-10.2, 2.4], [-7, 2.6]], 10, (seg) => (seg < 2 ? metal : hullDark));
    b.lamp(4.6, 1.2, -9.9, 2, 2, 0.4, 0xfff0c8);
  }
  b.boxes(0, -1.8, -7, 5, 1.6, 5, metalDark, metal);
  b.boxes(1.5, -1.6, -10, 0.6, 0.8, 3, metal);
  // Antenas.
  b.pipe([v(2, 15, -6), v(4, 18.4, -9), v(6.4, 19.6, -14)], 0.35, metal);
  b.lamp(6.5, 19.7, -14.4, 0.8, 0.8, 0.8, accent);

  // Lomo: bloque motor entre la esfera y la cola.
  b.turned(0, 5.4, [[7, 7.6], [12, 7], [12.6, 7.5], [15, 7.4], [15.6, 6.6], [20, 5.4], [22, 4.6]], 12, (seg, face) => (seg === 2 ? accent : seg === 5 ? metalDark : seg === 3 ? hullDark : face % 4 === 1 ? hullDeep : hull), false, 0.86);
  b.both(v(0, 9.2, 22), v(0, 1.6, 22), v(3.4, 1.8, 22), v(4.6, 5.4, 22), dark);
  b.boxes(0, 12.2, 13, 4, 2.6, 8, hullDark, metalDark);
  b.greebles([0.2, 2], [9.4, 16.6], 13.4, 8, 71, [metal, metalDark, accent]);
  for (let i = 0; i < 4; i++) b.boxes(5.6, 8.4 - i * 0.2, 10 + i * 1.7, 2.4, 1.4, 0.8, metal);
  // Cola: aguijón y deriva doble.
  b.turned(0, 5.4, [[22, 1.6], [27, 1.2], [34, 0.3]], 8, (seg) => (seg ? accent : hullDark), false);
  b.both(v(2.4, 9.6, 14), v(2.4, 9, 21), v(7.4, 17.6, 28), v(7.4, 17.6, 23.6), hull);
  b.both(v(1.8, 9.6, 14), v(1.8, 9, 21), v(6.8, 17.6, 28), v(6.8, 17.6, 23.6), hullDeep);
  b.both(v(7.4, 17.6, 23.6), v(7.4, 17.6, 28), v(6.6, 15.4, 26.4), v(6.6, 15.4, 21), accent);
  b.lamp(7.2, 17.8, 27.6, 0.7, 0.6, 1.4, 0xff2a2a);
  b.number('86', v(-2.4, 16.75, -1.4), v(0.95, 0, 0), v(0, 0, 0.9), hullDark);

  // Anillos rotores.
  const c = Math.cos(ROTORS.tilt), s = Math.sin(ROTORS.tilt), n = 20;
  /** Punto del rotor: ángulo, radio y altura sobre su plano inclinado. */
  const at = (a: number, r: number, h: number): Vec3 => {
    const x = Math.cos(a) * r;
    return v(ROTORS.x + x * c - h * s, ROTORS.y + x * s + h * c, ROTORS.z + Math.sin(a) * r);
  };
  const rim: ReadonlyArray<readonly [number, number]> = [[8.4, 1.5], [9.6, 2], [11, 1], [11, -0.8], [9.8, -1.8], [8.6, -1.5]];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    rim.forEach(([r0, h0], k) => {
      const [r1, h1] = rim[(k + 1) % rim.length];
      const paint = k === 5 ? dark : k === 0 ? metal : k === 1 ? (i % 5 === 0 ? accent : i % 5 === 1 ? hullLight : hull) : k === 2 ? hullDeep : hullDark;
      b.both(at(a0, r0, h0), at(a1, r0, h0), at(a1, r1, h1), at(a0, r1, h1), paint);
    });
    // Aro interior encendido.
    b.glow(at(a0, 8.3, 0.7), at(a1, 8.3, 0.7), at(a1, 8.3, -0.7), at(a0, 8.3, -0.7), 0x7fdcff);
  }
  // Buje, palas y brazo de unión con la esfera.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.both(at(a, 1.4, 0.5), at(a + 0.12, 8.2, 0.3), at(a + 0.34, 8.2, -0.5), at(a + 0.7, 1.4, -0.4), i % 2 ? metalDark : hullDark);
    b.both(at(a, 0.1, 1.6), at(a, 1.8, 0.7), at(a + Math.PI / 3, 1.8, 0.7), at(a + Math.PI / 3, 0.1, 1.6), metal);
  }
  b.beam(v(9, 6.4, -1), at(Math.PI + 0.5, 9.6, 0.4), 2, 2.4, hullDark, metalDark);
  b.beam(v(8.6, 6.4, 5), at(Math.PI - 0.5, 9.6, 0.4), 2, 2.4, hullDark, metalDark);
  b.pipe([v(8.4, 9.8, 1), v(10, 9.6, 2), at(Math.PI, 9.6, 2.2)], 0.8, accent);
  // Luces de posición y alerones de los anillos.
  const tip = at(0, 11.4, 0.2);
  b.lamp(tip.x, tip.y, tip.z, 0.7, 1, 4, 0xff5a3c);
  b.plate([at(0.9, 10.6, 1.2), at(1.5, 10.6, 1.2), v(26, 13, 20), v(28.6, 13.4, 17)], 0.6, hullLight, metal, hullDark);

  for (const nozzle of NOZZLES) b.nozzle(nozzle.x, nozzle.y, nozzle.z, nozzle.radius);
  b.boxes(0, 5.4, 22.6, 12, 5, 1.6, metalDark, white);
  return b.finish();
}

/** Ámbar y negro. */
const PAINT: Paint = { hull: 0xeda313, hullDeep: 0x2d2822, hullLight: 0xf8eed4, accent: 0x5df2ff };

export const ABEJORRO: ShipDesign = { nozzles: NOZZLES, rotors: ROTORS, paint: PAINT, build };
