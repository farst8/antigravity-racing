import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats, vent } from './decals';
import type { Panel } from './parts';
import { bubble, drumNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: 0, y: 8, z: 45, radius: 7 },
];

/** Tostado el lomo y blanca la panza, como el animal. */
const PAINT: Paint = { hull: 0xb07a30, hullDeep: 0x6c4618, hullLight: 0xdcdcde, accent: 0xa87088 };

/**
 * Hámster: cápsula corta y rechoncha. Bañera blanca de proa redonda, lomo de cuero con un barril a cada lado, cabina en forma
 * de píldora, un asa detrás y un solo motor enorme.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metal, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.2), dusk = shade(hull, 0.76), bone = hullLight, ash = shade(hullLight, 0.8), slate = shade(hullLight, 0.5), low = shade(hullLight, 0.34);

  // Bañera: borde alto, costado y panza, con la proa en gajos.
  const rim = [v(0, 5.6, -43), v(9, 5.8, -40.6), v(17, 6.4, -33), v(21.4, 7.4, -20), v(22.6, 8.4, 0), v(22.4, 8.6, 20), v(19, 8, 33), v(12, 7.2, 38)];
  const belt = rim.map((p, i) => v(p.x * 1.05, 0.6 + i * 0.1, p.z - (i < 3 ? 1.6 - i * 0.5 : 0))), foot = rim.map((p) => v(p.x * 0.86, -3.2, p.z * 0.94)), keel = rim.map((p) => v(0, -3.6, p.z * 0.94));
  skin(b, rim.map((p, i) => [v(p.x * 0.8, p.y + 2.4, p.z * 0.9), p, belt[i], foot[i], keel[i]]), (i, k) => (k === 3 ? low : k === 2 ? slate : k === 0 ? bone : i % 2 ? shade(bone, 0.93) : bone));
  for (let i = 1; i < 6; i++) if (i !== 4) frame(b, [rim[i], belt[i], foot[i]], 0.24, slate);
  const cheek: Panel = [rim[1], rim[2], belt[2], belt[1]], flank: Panel = [rim[3], rim[4], belt[4], belt[3]], hip: Panel = [rim[4], rim[5], belt[5], belt[4]];
  for (let i = 0; i < 4; i++) patch(b, cheek, [0.34, 0.2 + i * 0.18, 0.66, 0.29 + i * 0.18], dark, 0.2);
  patch(b, flank, [0.3, 0.36, 0.7, 0.74], slate, 0.16);
  patch(b, flank, [0.52, 0.4, 0.68, 0.7], dark, 0.22);
  mark(b, '16', hip, [0.36, 0.5], v(0, 0, -1), 1.5, dark);

  // Lomo de cuero: cabeza redonda, cuerpo y grupa.
  const half = (z: number, w: number, h: number, y: number): Vec3[] => [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => v(Math.sin((t * Math.PI) / 2) * w, y + Math.cos((t * Math.PI) / 2) * h, z));
  const hide = [half(-37.6, 1.5, 1, 7), half(-36, 8, 4.6, 7), half(-31, 13, 8, 7), half(-22, 15.6, 10, 7), half(0, 16, 10.6, 7), half(22, 15.4, 10.4, 7), half(30, 13.6, 9.2, 7), half(37, 9.6, 6.4, 7), half(40, 5, 3.4, 7.4)];
  skin(b, hide, (i, k) => (i === 3 || i === 4 ? (k < 3 ? hull : dusk) : (i + k) % 3 ? hull : lit));
  frame(b, hide[6], 0.3, hullDeep);
  frame(b, hide[2].slice(0, 5), 0.3, hullDeep);
  vent(b, [hide[6][1], hide[7][1], hide[7][3], hide[6][3]], [0.4, 0.4], 1.2);

  // Barriles laterales con zunchos remachados y el nombre.
  const BARREL = { x: 16.4, y: 11, n: 10 };
  b.turned(BARREL.x, BARREL.y, [[-21, 0.4], [-20.6, 5.6], [-17.4, 5.6], [-17.4, 4.9], [12.6, 4.9], [12.6, 5.6], [16, 5.6], [16.4, 0.4]], BARREL.n,
    (seg, face) => (seg === 1 || seg === 5 ? (face % 2 ? lit : hull) : seg === 0 || seg === 6 ? hullDeep : [hull, lit, hull, dusk, hullDeep, hullDeep, hullDeep, dusk, hull, lit][face]));
  const at = (face: number, z: number): Vec3 => { const a = (face / BARREL.n) * Math.PI * 2; return v(BARREL.x + Math.sin(a) * 4.9, BARREL.y + Math.cos(a) * 4.9, z); };
  const stave: Panel = [at(1.5, -16), at(1.5, 11), at(2.5, 11), at(2.5, -16)], top: Panel = [at(0.5, -16), at(0.5, 11), at(1.5, 11), at(1.5, -16)];
  mark(b, 'HAMSTER', stave, [0.52, 0.5], v(0, 0, -1), 0.6, 0xfaf4ea);
  seam(b, top, [0.12, 0.16, 0.34, 0.84], 0.26, hullDeep);

  // Cabina en píldora: media esfera delante, cuerpo y tapa.
  const GLASS = accent, pill = (z: number, w: number, h: number): Vec3[] => half(z, w, h, 15.4).slice(0, 6);
  const glass = [pill(-31, 0.6, 0.6), pill(-29.6, 3.6, 3.6), pill(-25.6, 5.8, 5.6), pill(-19, 6.8, 6.8), pill(0, 6.8, 6.8), pill(6, 5.4, 5.2), pill(9, 1.2, 1.2)];
  skin(b, glass, (i, k) => shade(GLASS, i > 2 && i < 4 ? [1.5, 1.04, 1.3, 0.86, 0.76][k] : (i + k) % 2 ? 1.1 : 0.84));
  frame(b, glass.slice(1, 6).map((r) => v(r[5].x, r[5].y, r[5].z)), 0.5, 0x24141c);
  b.both(v(0, 15, -34), v(5.4, 14.6, -30), v(8, 15, -20), v(0, 16, -20), dusk);

  // Asa: dos patas inclinadas y el puente, con la toma debajo.
  const leg: Panel = [v(6.6, 16, 8), v(6.6, 25, 17), v(6.6, 24.4, 25), v(6.6, 15.4, 21)], inner = leg.map((p) => v(p.x - 1.4, p.y, p.z)) as unknown as Panel;
  b.both(...leg, ash);
  b.both(...inner, slate);
  for (let k = 0; k < 4; k++) b.both(leg[k], leg[(k + 1) % 4], inner[(k + 1) % 4], inner[k], k ? slate : bone);
  b.plate([v(0, 25.6, 16.4), v(6.6, 25, 17), v(6.6, 24.4, 25), v(0, 25, 24.6)], 1.2, bone, ash, slate);
  slats(b, [v(0, 17.8, 9), v(0, 17.6, 20), v(4, 17, 20), v(4, 17.2, 9)], [0, 0, 1, 1], 5, false, metalDark);
  b.lamp(4.4, 24, 25.2, 2, 0.8, 0.7, 0xff3a2a);

  // Popa: escotilla y corona del motor.
  b.both(v(0, 13, 38.4), v(12, 7.2, 38), foot[7], keel[7], hullDark);
  bubble(b, [15.4, 5, 34], [3, 3, 5], 6, 2, (row) => (row ? metal : metalDark));

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const HAMSTER: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
