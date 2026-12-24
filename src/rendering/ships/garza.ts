import type * as THREE from 'three';
import { lerp } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Blade, Panel } from './parts';
import { between, blade, darkNozzle, frame, onBlade, onPanel, patch, seam, shade } from './parts';
import type { Nozzle, Section, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const POD_X = 12.6;
const NOZZLES: readonly Nozzle[] = [
  { x: -POD_X, y: 6.2, z: 29, radius: 3.5 },
  { x: POD_X, y: 6.2, z: 29, radius: 3.5 },
];

/** Gris de caza, morro y alas azul marino, cristal malva. */
const PAINT: Paint = { hull: 0x989ba7, hullDeep: 0x5f6373, hullLight: 0xc4c7d2, accent: 0x3d50a4 };
const GLASS = [0xe6c6ee, 0xc99ad8, 0xa474bd] as const;

/** Sección de caja: techo plano, costado inclinado, canto y panza. */
const box = (z: number, top: number, wide: number, mid: number, w: number, bottom: number): Section => ({ z, outline: [[0, top], [wide, top], [w, mid], [w * 0.82, bottom], [0, bottom]] });

/**
 * Garza: caza de combate. Morro largo y fino en dos tramos azules, cabina adelantada de planchas de cristal, dos góndolas con
 * su reactor a los lados del lomo y alas cortas rematadas por alerones verticales muy altos, con otro más corto hacia abajo.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark, white } = PALETTE;
  const navy = shade(accent, 0.62), blueLight = shade(accent, 1.18), hullShade = shade(hull, 0.84);

  // Morro: dos tramos que se ensanchan hacia la cabina, separados por una junta.
  const nose: Section[] = [
    box(-54, 3.4, 2.7, 2.2, 3.3, 0.8), box(-43.4, 4.9, 3.2, 2.8, 4.1, 0.1), box(-43.4, 4.6, 3, 2.7, 3.9, 0.3), box(-42.8, 4.7, 3, 2.7, 3.9, 0.3),
    box(-42.8, 5.2, 3.4, 2.9, 4.4, 0), box(-31.6, 6.7, 3.9, 3.4, 5.2, -0.6),
  ];
  b.loft(nose, (seg, strip) => (seg === 1 || seg === 2 || seg === 3 ? dark : strip === 3 ? navy : strip === 2 ? navy : strip === 1 ? (seg === 0 ? accent : blueLight) : seg === 0 ? accent : blueLight));
  // Boca del morro: rendija negra con su labio.
  b.both(v(0, 3.4, -54), v(2.7, 3.4, -54), v(3.3, 2.2, -54), v(0, 2.2, -54), navy);
  b.both(v(0, 2.2, -54), v(3.3, 2.2, -54), v(2.7, 0.8, -54), v(0, 0.8, -54), navy);
  b.boxes(0, 2.2, -54.2, 4.6, 1.1, 0.8, dark);
  b.boxes(0, 1.2, -54.4, 5, 0.5, 1.2, hullDeep);
  const cheek: Panel = [v(4.4, 2.9, -42.8), v(5.2, 3.4, -31.6), v(3.9, 6.7, -31.6), v(3.4, 5.2, -42.8)];
  for (let i = 0; i < 6; i++) patch(b, cheek, [0.4 + i * 0.075, 0.2, 0.44 + i * 0.075, 0.68], dark);
  const front: Panel = [v(3.3, 2.2, -54), v(4.1, 2.8, -43.4), v(3.2, 4.9, -43.4), v(2.7, 3.4, -54)];
  seam(b, front, [0.12, 0.16, 0.9, 0.84], 0.25, navy);

  // Rejilla que separa morro y cabina, y costados del puesto de pilotaje.
  b.loft([box(-31.6, 6.7, 3.9, 3.4, 5.2, -0.6), box(-29.4, 7, 4, 3.5, 5.4, -0.8)], (_, strip) => (strip === 0 ? dark : hullDark));
  b.loft([box(-29.4, 7, 4, 3.5, 5.4, -0.8), box(-16, 8, 6, 4, 7, -1.6), box(-6, 9.4, 7, 4.4, 8.2, -2)], (_, strip) => (strip === 0 ? hullDark : strip === 1 ? hull : strip === 2 ? hullShade : hullDeep));
  const flank: Panel = [v(7, 4, -16), v(8.2, 4.4, -6), v(7, 9.4, -6), v(6, 8, -16)];
  seam(b, flank, [0.1, 0.16, 0.62, 0.8], 0.25, hullDeep);
  // Triángulo oscuro bajo el cristal, donde el morro se hunde.
  b.both(v(4, 7, -29.4), v(5.4, 3.6, -29.3), v(6.4, 7.3, -17), v(5.9, 8.2, -17), shade(hullDeep, 0.72));

  // Cabina: parabrisas largo y tendido, costados altos y marco negro.
  const [tip, brow, top] = [v(3.7, 7.2, -29.6), v(4.7, 13, -14), v(4.6, 14.4, -6.4)];
  const [low, sill, heel] = [v(4.6, 6.9, -29), v(7.6, 8.4, -15.4), v(7.2, 10.8, -7.4)];
  b.both(v(0, 7.3, -29.6), tip, between(tip, brow, 0.5), v(0, 10, -21.5), GLASS[1]);
  b.both(v(0, 10, -21.5), between(tip, brow, 0.5), brow, v(0, 13.1, -14), GLASS[0]);
  b.both(v(0, 13.1, -14), brow, top, v(0, 14.5, -6.4), GLASS[1]);
  b.both(tip, low, sill, brow, GLASS[2]);
  b.both(brow, sill, heel, top, GLASS[1]);
  b.both(between(tip, brow, 0.45), between(low, sill, 0.35), between(low, sill, 0.6), between(tip, brow, 0.66), GLASS[0]);
  frame(b, [tip, brow, top], 0.7, dark);
  frame(b, [tip, low, sill, heel, top], 0.9, dark);
  frame(b, [v(0, 7.3, -29.6), tip], 0.9, dark);
  frame(b, [v(0, 14.5, -6.4), top], 0.9, dark);

  // Lomo: de la cabina a la popa, con costados que caen hacia las góndolas.
  const back: Section[] = [
    box(-6.6, 13.8, 4.4, 9.6, 7.4, -2), box(8, 13.6, 4.8, 9, 8, -2), box(17, 12, 4.6, 8, 7.4, -1), box(20.5, 9.4, 3.4, 6.6, 5.8, 1),
  ];
  b.loft(back, (seg, strip) => (seg === 2 ? (strip === 0 ? hullDeep : shade(hullDeep, 0.8)) : strip === 0 ? hull : strip === 1 ? shade(hull, 1.1) : strip === 2 ? hullShade : hullDeep));
  // Popa: tapa gris con tres ranuras de ventilación entre las dos toberas.
  b.both(v(0, 9.4, 20.5), v(3.4, 9.4, 20.5), v(5.8, 6.6, 20.5), v(0, 6.6, 20.5), hullDeep);
  b.both(v(0, 6.6, 20.5), v(5.8, 6.6, 20.5), v(4.8, 1, 20.5), v(0, 1, 20.5), shade(hullDeep, 0.8));
  for (let i = 0; i < 3; i++) b.boxes(0, 3 + i * 1.7, 20.8, 7.4 + i * 0.6, 0.8, 0.7, dark);
  b.boxes(0, 8.2, 20.8, 4, 0.7, 0.6, accent);
  const shoulder: Panel = [v(7.4, 9.6, -6.6), v(8, 9, 8), v(4.8, 13.6, 8), v(4.4, 13.8, -6.6)];
  seam(b, shoulder, [0.05, 0.1, 0.95, 0.92], 0.22, hullDeep);
  // Caja de equipo tras la cabina, con la rejilla mirando al frente.
  b.loft([
    { z: -7.4, outline: [[0, 14.4], [2.3, 14.4], [2.6, 13.4]] }, { z: -5, outline: [[0, 16.2], [2.2, 16.2], [2.8, 13.6]] },
    { z: 5, outline: [[0, 16], [2.2, 16], [2.8, 13.6]] }, { z: 8, outline: [[0, 13.8], [2, 13.8], [2.6, 13.4]] },
  ], (seg, strip) => (seg === 0 ? dark : strip ? hullDeep : hull));
  for (let i = 0; i < 3; i++) b.boxes(0, 14.8 + i * 0.5, -6.9 + i * 0.66, 3.6, 0.22, 0.5, metalDark);
  b.lamp(0, 16.4, -2.6, 0.8, 0.4, 0.8, 0xff3a2a);
  b.boxes(0, 13.8, 12.4, 3, 0.5, 5, hullDeep, hullShade);

  // Góndolas: cuña delante, techo con rejilla acanalada, banda blanca y tobera negra.
  const pod: Section[] = [
    { z: -11, outline: [[0, 5], [4, 5], [5, 3.6], [4.4, 0.6], [0, 0.6]] },
    { z: -4, outline: [[0, 10.4], [3.4, 10.4], [5.4, 7.2], [5, -0.2], [0, -0.2]] },
    { z: 14, outline: [[0, 11], [3.4, 11], [5.4, 7.6], [5, 0.2], [0, 0.2]] },
    { z: 17.4, outline: [[0, 10.8], [3.3, 10.8], [5.2, 7.6], [4.9, 0.6], [0, 0.6]] },
    { z: 23.6, outline: [[0, 9.6], [2.7, 9.6], [4.2, 7.2], [3.9, 2.2], [0, 2.2]] },
  ];
  b.pods(pod, POD_X, (seg, strip) => (strip === 3 ? hullDeep : seg === 2 ? (strip < 2 ? white : hullShade) : strip === 0 ? hull : strip === 1 ? (seg === 0 ? hullShade : hull) : hullShade));
  b.boxes(POD_X, 2.8, -10.9, 7.4, 3, 0.8, dark);
  for (let i = 0; i < 3; i++) b.boxes(POD_X, 1.9 + i * 0.95, -11.3, 7, 0.32, 0.6, metalDark);
  b.boxes(POD_X, 4.8, -11, 9, 0.7, 1, hullLight);
  b.boxes(POD_X, 5.9, 23.6, 7.4, 6.6, 0.6, dark);
  // Canal del techo: marco negro, fondo oscuro y costillas claras.
  b.boxes(POD_X, 10.95, 4.6, 4.2, 0.5, 15.4, dark);
  for (let i = 0; i < 12; i++) b.boxes(POD_X, 11.3, -2 + i * 1.2, 3, 0.4, 0.62, i % 2 ? hullLight : hull);
  for (const x of [-POD_X, POD_X]) darkNozzle(b, x, 6.2, 29, 3.5);
  const side: Panel = [v(POD_X + 5.2, 1, -3), v(POD_X + 5.2, 1, 13), v(POD_X + 5.4, 7, 13), v(POD_X + 5.4, 7, -3)];
  seam(b, side, [0.08, 0.14, 0.7, 0.86], 0.25, hullDeep);

  // Alas cortas azules: del costado de la góndola al arranque del alerón.
  b.plate([v(17.4, 5.4, -3), v(27.4, 4.2, 5), v(27.4, 4.2, 24), v(17.2, 5.4, 21)], 1.5, accent, navy, navy);
  const wing: Panel = [v(17.4, 5.4, -3), v(17.2, 5.4, 21), v(27.4, 4.2, 24), v(27.4, 4.2, 5)];
  for (const u of [0.3, 0.62]) patch(b, wing, [u, 0.02, u + 0.02, 0.96], navy);
  b.plate([v(8, 5, 6), v(12, 5, 6), v(12, 5, 20), v(8, 5, 18)], 1.4, navy, hullDark);

  // Raíz del alerón: carenado gris en punta.
  b.pods([
    { z: -2, outline: [[0, 3.6], [0.4, 3.6], [0.6, 3], [0.3, 2.4], [0, 2.4]] }, { z: 5, outline: [[0, 6.4], [1.4, 6.2], [2.4, 3.4], [1.4, 0.8], [0, 0.6]] },
    { z: 21, outline: [[0, 6.2], [1.3, 6], [2.2, 3.4], [1.3, 1], [0, 0.8]] }, { z: 26, outline: [[0, 4.6], [0.6, 4.4], [1, 3.4], [0.6, 2.4], [0, 2.2]] },
  ], 27.8, (_, strip) => (strip < 2 ? hull : hullShade));

  // Alerones: uno alto hacia arriba y otro corto hacia abajo, los dos echados hacia atrás.
  const tall: Blade = {
    root: [v(27.8, 5, -1), v(27.8, 5, 25)], tip: [v(30.2, 31, 17.5), v(30.2, 31, 32)], thick: [2.8, 1.5],
    bands: [[0.95, hull], [1, hullDeep]], under: hull, edge: hullLight,
  };
  const short: Blade = {
    root: [v(27.8, 2.4, 3), v(27.8, 2.4, 25)], tip: [v(31, -4.6, 18), v(31, -4.6, 31)], thick: [2, 1],
    bands: [[1, hullShade]], under: hullShade, edge: hullLight,
  };
  blade(b, tall);
  blade(b, short);
  /** Franja sobre una cara del alerón; `out` elige la de fuera. */
  const stripe = (fin: Blade, [k0, c0, k1, c1]: readonly [number, number, number, number], color: number, out: boolean): void => {
    const lift = (k: number, c: number): number => (lerp(fin.thick[0], fin.thick[1], k) * 0.5 * lerp(1, 0.4, Math.max(0, (c - 0.16) / 0.84)) + 0.16) * (out ? -1 : 1);
    b.both(onBlade(fin, k0, c0, lift(k0, c0)), onBlade(fin, k0, c1, lift(k0, c1)), onBlade(fin, k1, c1, lift(k1, c1)), onBlade(fin, k1, c0, lift(k1, c0)), color);
  };
  // Por fuera, plumas azules en el borde de salida; por dentro, un larguero y su registro.
  for (let i = 0; i < 8; i++) stripe(tall, [0.12 + i * 0.1, 0.5, 0.19 + i * 0.1, 0.98], blueLight, true);
  for (let i = 0; i < 3; i++) stripe(short, [0.14 + i * 0.27, 0.42, 0.34 + i * 0.27, 0.97], blueLight, false);
  for (const out of [true, false]) {
    stripe(tall, [0.08, 0.44, 0.95, 0.46], hullDeep, out);
    stripe(tall, [0.93, 0.18, 0.95, 0.98], hullDeep, out);
  }
  stripe(tall, [0.1, 0.52, 0.88, 0.95], hullShade, false);
  stripe(tall, [0.1, 0.52, 0.12, 0.95], hullDeep, false);
  stripe(tall, [0.86, 0.52, 0.88, 0.95], hullDeep, false);
  stripe(tall, [0.66, 0.6, 0.8, 0.9], accent, false);
  b.lamp(30.2, 31.3, 28, 0.9, 0.5, 4, 0xff3a2a);

  // Dorsal: en el morro y en el costado del lomo.
  b.number('48', v(2.3, 6.35, -36.4), v(-0.85, 0, 0), v(0, -0.115, -0.95), white);
  b.number('48', onPanel(shoulder, 0.86, 0.86, 0.2), v(-0.03, 0.02, -1.15), v(0.58, -0.78, 0), white);
  return b.finish();
}

export const GARZA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
