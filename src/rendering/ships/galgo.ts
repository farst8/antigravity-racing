import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { EnergyArc, Nozzle, Section, ShipDesign, Turn } from './shipBuilder';
import { ShipBuilder, outline, v } from './shipBuilder';

const ENGINE_X = 13.5, ENGINE_Y = 4.6;
const NOZZLES: readonly Nozzle[] = [
  { x: -ENGINE_X, y: ENGINE_Y, z: 2.5, radius: 3.9 },
  { x: ENGINE_X, y: ENGINE_Y, z: 2.5, radius: 3.9 },
  { x: 0, y: 3.2, z: 37.5, radius: 1.6 },
];
const ARC: EnergyArc = { x: 6.4, y: 5.4, z: -25 };

/**
 * Galgo, de tiro delantero: dos turbinas enormes unidas por un arco eléctrico arrastran con cables una cabina
 * diminuta. Los chorros pasan a los lados del piloto.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder();
  const { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, cockpit, cockpitLight, metal, metalDark, dark, white } = PALETTE;
  const X = ENGINE_X, Y = ENGINE_Y, hot = 0xff9a4a;

  // Turbina: labio pulido, carcasa pintada, cintura con las tripas al aire y tobera larga.
  const casing: readonly Turn[] = [
    [-41, 4.6], [-44, 5.6], [-43.4, 6.5], [-39, 7], [-37, 7], [-36.4, 7.3], [-28, 7.3], [-27.4, 7], [-23, 6.6], [-22.4, 5.2], [-13, 5], [-12.4, 6], [-6, 5.6], [-5.4, 5], [0, 4.6],
  ];
  b.turned(X, Y, casing, 14, (seg, face) => {
    if (seg < 2) return metal;
    if (seg === 2 || seg === 7) return seg === 2 ? accent : hullLight;
    if (seg === 5) return face % 7 === 0 ? hullLight : hull;
    if (seg === 9) return face % 2 ? dark : metalDark;
    if (seg === 11) return face % 7 === 3 ? accent : hullDeep;
    if (seg > 11) return face % 2 ? metal : metalDark;
    return seg === 4 || seg === 8 || seg === 10 ? metalDark : hull;
  });
  // Toma: cono central y doce álabes.
  b.turned(X, Y, [[-46.5, 0.1], [-43.6, 1.1], [-40.6, 1.7], [-39.4, 1.7]], 8, (seg, face) => (seg === 0 ? accent : face % 2 ? white : hullDark));
  b.turned(X, Y, [[-38.6, 5.2], [-38.4, 0.2]], 14, () => dark);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, next = a + 0.34;
    b.both(v(X + Math.cos(a) * 1.6, Y + Math.sin(a) * 1.6, -41), v(X + Math.cos(a) * 5, Y + Math.sin(a) * 5, -41),
      v(X + Math.cos(next) * 5, Y + Math.sin(next) * 5, -39.6), v(X + Math.cos(next) * 1.6, Y + Math.sin(next) * 1.6, -39.6), metal);
  }
  b.turned(X, Y, [[-39.2, 4.9], [-39, 4.3]], 14, () => hot, true);
  // Aerofrenos: tres pétalos abiertos alrededor de la boca.
  for (const turn of [0.25, 1.35, 2.5]) {
    const dx = Math.cos(turn), dy = Math.sin(turn), at = (r: number, side: number, z: number): ReturnType<typeof v> => v(X + dx * r - dy * side, Y + dy * r + dx * side, z);
    b.both(at(7.4, -2.6, -36), at(12, -3.2, -30.5), at(12, 3.2, -30.5), at(7.4, 2.6, -36), turn === 1.35 ? hullLight : hull);
    b.both(at(12, -3.2, -30.5), at(12.9, -3.2, -29.6), at(12.9, 3.2, -29.6), at(12, 3.2, -30.5), accent);
    b.beam(at(7, 0, -29), at(11, 0, -31.4), 0.8, 0.8, metal);
  }
  // Tripas de la cintura: anillo de tuberías, bombas y cuatro largueros.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3, dx = Math.cos(a), dy = Math.sin(a);
    b.beam(v(X + dx * 6, Y + dy * 6, -23.4), v(X + dx * 5.9, Y + dy * 5.9, -11.6), i % 3 ? 0.6 : 1.5, i % 3 ? 0.6 : 0.9, [metal, metalDark, hullDark][i % 3]);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.55;
    b.boxes(X + Math.cos(a) * 5.7, Y + Math.sin(a) * 5.7, -20 + (i % 3) * 3, 1.8, 1.8, 2, i % 2 ? metal : hullDeep);
  }
  b.turned(X, Y, [[-18, 5.15], [-16.6, 5.15]], 14, () => hot);
  b.pipe([v(X + 2, Y + 7, -28), v(X + 1, Y + 8.2, -24), v(X, Y + 7.6, -14), v(X, Y + 5.4, -9)], 1, metal);
  b.number('48', v(X - 2.6, Y + 7.42, -35.2), v(1.05, 0, 0), v(0, 0, 1.4), hullLight);
  // Aletas exteriores y patines.
  b.plate([v(X + 6, Y + 1.4, -14), v(X + 5, Y + 1.4, -3), v(X + 14, Y + 6.4, 3), v(X + 14, Y + 6.4, -2)], 0.7, hull, metal, hullDark);
  b.plate([v(X + 14, Y + 6.4, -2), v(X + 14, Y + 6.4, 3), v(X + 15.4, Y + 8.8, 4.4), v(X + 15.4, Y + 8.8, 0.8)], 0.7, accent, metal);
  b.boxes(X, Y - 7.4, -28, 3, 1.4, 14, hullDark, metalDark);

  // Emisores del arco eléctrico, uno frente a otro.
  b.boxes((X - 6.6 + ARC.x) / 2 + 0.6, ARC.y, ARC.z, 2.2, 3, 6, metalDark, metal);
  b.boxes(ARC.x + 0.8, ARC.y, ARC.z, 0.8, 4.2, 7.4, hullLight);
  b.lamp(ARC.x + 0.3, ARC.y, ARC.z, 0.6, 2, 2, 0xdff4ff);

  // Cables de tiro: caen un poco y entran en la cabina.
  const cable = (from: ReturnType<typeof v>, to: ReturnType<typeof v>, sag: number, thick: number, color: number): void => {
    b.pipe(Array.from({ length: 8 }, (_, i) => { const t = i / 7; return v(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * sag, from.z + (to.z - from.z) * t); }), thick, color);
  };
  cable(v(X - 5, Y + 2.5, -14), v(3.8, 5, 13), 2.2, 0.8, metalDark);
  cable(v(X - 5, Y - 1, -12), v(3.8, 2, 14), 2, 0.8, metal);
  cable(v(X - 4.6, Y + 3.6, -10), v(4.4, 6.2, 16), 3, 0.35, accent);

  // Cabina: casco corto, parabrisas, piloto y asiento a la vista.
  const pod: Section[] = [
    { z: 9, outline: outline(1.6, 4, 3, 1.4, 0.4) },
    { z: 13, outline: outline(4, 5.6, 2.8, 0, 0.4) },
    { z: 18, outline: outline(5.6, 6.6, 2.6, -1.2, 0.5) },
    { z: 27, outline: outline(6, 6.8, 2.8, -1.4, 0.5) },
    { z: 33, outline: outline(5, 6.6, 3, -0.8, 0.4) },
    { z: 36, outline: outline(3.2, 5.4, 3.2, 0.6, 0.4) },
  ];
  b.loft(pod, (seg, strip) => (strip === 0 ? (seg === 2 ? dark : seg === 0 ? accent : hull) : strip === 1 ? (seg === 1 ? hullLight : hull) : strip === 2 ? (seg === 2 ? hullLight : hullDeep) : strip === 3 ? accent : hullDark));
  b.both(v(0, 5.4, 36), v(0, 0.6, 36), v(2.2, 0.6, 36), v(3.2, 3.2, 36), metalDark);
  const shield: Section[] = [
    { z: 14.5, outline: [[0, 6], [2, 6], [3.8, 5.6]] },
    { z: 18, outline: [[0, 9.8], [2.4, 9.3], [4.4, 6.8]] },
    { z: 19.4, outline: [[0, 10.2], [2.6, 9.7], [4.6, 7]] },
  ];
  b.loft(shield, (seg, strip) => (seg === 1 ? hullDark : strip === 0 ? cockpitLight : cockpit));
  b.boxes(0, 8.4, 26.4, 4.6, 5.4, 1.6, hullDark, metal);
  b.boxes(0, 7, 23.4, 3.6, 2, 2.6, 0xd8482c);
  // Casco del piloto, con visera encendida.
  const head = (z: number, r: number, y: number): Section => ({ z, outline: [[0, y + r], [r * 0.7, y + r * 0.7], [r, y], [r * 0.7, y - r * 0.8], [0, y - r]] });
  b.loft([head(21.4, 0.8, 9.6), head(22.2, 1.6, 9.7), head(23.4, 1.8, 9.8), head(24.6, 1.2, 9.7)], (_, strip) => (strip === 0 ? accent : white));
  b.lamp(0, 9.6, 21.5, 2, 0.8, 0.5, 0x7fe8ff);
  // Motor auxiliar, derivas y luces de cola.
  b.boxes(0, 7.8, 31, 5, 2, 5, hullDark, metalDark);
  b.greebles([0.2, 2.6], [28.6, 33.4], 8.8, 6, 11, [metal, metalDark, dark]);
  b.both(v(4.6, 6, 26), v(4.8, 5.6, 34), v(8.4, 15.4, 39), v(8.4, 15.4, 34.5), hull);
  b.both(v(4, 6, 26), v(4.2, 5.6, 34), v(7.8, 15.4, 39), v(7.8, 15.4, 34.5), hullDeep);
  b.both(v(8.4, 15.4, 34.5), v(8.4, 15.4, 39), v(7.6, 13.2, 37.9), v(7.6, 13.2, 32.6), accent);
  b.plate([v(0, 15.2, 34), v(0, 15.8, 39), v(8.2, 15.8, 39), v(8.2, 15.2, 34.4)], 0.7, hullLight, metalDark, hullDark);
  b.lamp(4.6, 2.8, 35, 1.2, 0.8, 0.6, 0xff2a2a);
  b.boxes(5.4, -1.2, 22, 1.6, 1, 13, metalDark, metal);

  for (const n of NOZZLES) b.nozzle(n.x, n.y, n.z, n.radius);
  return b.finish();
}

/** Naranja quemado. */
const PAINT: Paint = { hull: 0xe0602a, hullDeep: 0x87320f, hullLight: 0xf6ead8, accent: 0x38d0ff };

export const GALGO: ShipDesign = { nozzles: NOZZLES, arc: ARC, paint: PAINT, build };
