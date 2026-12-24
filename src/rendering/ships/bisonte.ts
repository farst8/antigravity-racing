import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Nozzle, Section, ShipDesign } from './shipBuilder';
import { ShipBuilder, outline, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -12.5, y: 5.4, z: 32, radius: 7 },
  { x: 19, y: 1.8, z: 28.5, radius: 2.8 },
  { x: 11, y: 1.8, z: 28.5, radius: 2.8 },
];

/**
 * Bisonte, carguero trucado: a la izquierda un solo motor descomunal, a la derecha contenedores, y la cabina
 * colgada de un brazo a un lado. Remolcador viejo, tuberías a la vista y franjas de peligro.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder();
  const { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, cockpit, cockpitDeep, cockpitLight, metal, metalDark, dark, white } = PALETTE;
  const rust = 0x9a5a34, warn = 0xffb81c;

  // Bastidor: losa ancha con el morro en cuña, como una quitanieves.
  const body: Section[] = [
    { z: -34, outline: outline(13, 1.2, 0, -2.6, 0.5) },
    { z: -28, outline: outline(17, 3.4, 0.6, -3.4, 0.5) },
    { z: -14, outline: outline(20, 5.4, 1.2, -3.8, 0.5) },
    { z: 8, outline: outline(21, 5.8, 1.4, -4, 0.5) },
    { z: 24, outline: outline(19, 5.4, 1.4, -3, 0.5) },
  ];
  b.loft(body, (seg, strip) => (strip === 0 ? (seg === 0 ? hull : hullDark) : strip === 1 ? (seg === 0 ? hull : seg === 2 ? hullDeep : hull) : strip === 2 ? hull : strip === 3 ? metalDark : dark));
  b.both(v(0, 5.4, 24), v(0, -3, 24), v(13, -3, 24), v(19, 1.4, 24), dark);
  // Pala delantera con franjas de peligro.
  for (let i = 0; i < 9; i++) {
    const x0 = -15 + i * 3.4, x1 = x0 + 3.4;
    b.quad(v(x0 + 1.4, 1.7, -36), v(x0, -2.8, -37.4), v(x1, -2.8, -37.4), v(x1 + 1.4, 1.7, -36), i % 2 ? dark : warn);
  }
  b.box(0.6, -0.6, -35.2, 32, 4, 1.2, metalDark, metal);
  b.boxes(10, -0.4, -33, 2, 2, 4, metal);
  for (const x of [-13, 14.4]) {
    b.box(x, 3, -34, 3.4, 2.4, 2.6, hullDark, metal);
    b.lamp(x, 3, -35.4, 2.6, 1.5, 0.5, 0xfff0c8, false);
  }

  // Motor gigante: tambor escalonado con cinchas y toma enrejada.
  const [big] = NOZZLES;
  b.turned(big.x, big.y, [[-15, 5.6], [-17, 7.2], [-16, 8.4], [-10, 8.8], [-9.4, 9.4], [-6.4, 9.4], [-5.8, 8.8], [6, 8.8], [6.6, 9.6], [10, 9.6], [10.6, 8.8], [19, 8.6], [19.6, 9.2], [22.6, 9.2], [23.2, 8], [29, 7.6]], 16, (seg, face) => {
    if (seg < 2) return metal;
    if (seg === 4 || seg === 12) return warn;
    if (seg === 8) return hullLight;
    if (seg === 6) return face % 5 === 2 ? hullLight : hull;
    if (seg === 10) return face % 4 ? hullDeep : rust;
    return seg > 13 ? (face % 2 ? metal : metalDark) : hullDark;
  }, false);
  b.turned(big.x, big.y, [[-14.4, 5.8], [-14.2, 0.2]], 16, (_, face) => (face % 2 ? dark : hullDark), false);
  for (let i = -2; i <= 2; i++) {
    b.box(big.x + i * 2.2, big.y, -15.4, 0.6, 2 * Math.sqrt(36 - (i * 2.2) ** 2), 0.6, metal);
    b.box(big.x, big.y + i * 2.2, -15.2, 2 * Math.sqrt(36 - (i * 2.2) ** 2), 0.6, 0.6, metalDark);
  }
  b.lamp(big.x, big.y, -14.6, 3, 3, 0.3, 0xff7a2a, false);
  // Colectores por encima del tambor.
  for (const [dx, h, color] of [[-3.4, 9.2, metal], [-1, 10, rust], [1.6, 9.8, metalDark], [4, 8.8, metal]] as const) {
    b.pipe([v(big.x + dx, big.y + h - 2.2, -12), v(big.x + dx, big.y + h, -8), v(big.x + dx, big.y + h + 0.3, 14), v(big.x + dx * 0.8, big.y + h - 2, 20)], 1.3, color, false);
  }
  b.box(big.x - 0.2, big.y + 10.6, 3, 8.6, 1.8, 6, hullDark, metalDark);
  b.greebles([big.x - 4, big.x + 4], [0.4, 5.8], big.y + 11.5, 7, 41, [metal, metalDark, rust], false);
  // Chimeneas de alivio.
  for (const [x, z] of [[-2.4, 14], [-2.4, 19]] as const) {
    b.box(x, 9, z, 2.6, 9, 2.6, metalDark, dark);
    b.box(x, 13.4, z, 3.3, 1.4, 3.3, metal, dark);
    b.lamp(x, 14.2, z, 1.7, 0.3, 1.7, 0xff7a2a, false);
  }

  // Contenedores amarrados en la banda derecha.
  const crate = (z: number, depth: number, y: number, height: number, color: number, label: string): void => {
    b.box(13, y + height / 2, z, 13, height, depth, color, color);
    for (let i = 0; i < Math.floor(depth / 2); i++) b.box(19.6, y + height / 2, z - depth / 2 + 1 + i * 2, 0.5, height - 1.2, 0.8, dark);
    for (const x of [6.8, 19.2]) for (const e of [-1, 1]) b.box(x, y + height / 2, z + (e * (depth - 0.8)) / 2, 1, height + 0.6, 1, metalDark, metal);
    b.number(label, v(9.2, y + height + 0.08, z - 3.6), v(1.4, 0, 0), v(0, 0, 1.8), hullLight);
    b.box(13, y + height + 0.3, z + depth * 0.3, 13.6, 0.5, 1, metalDark, warn);
  };
  crate(-1, 14, 5.6, 6.4, accent === warn ? hullDeep : accent, '71');
  crate(15.4, 13, 5.4, 7.6, hullLight === white ? hull : hullDeep, '04');
  b.box(13, 14, 11, 7, 1.6, 5, hullDark, metalDark);
  // Antena parabólica.
  b.beam(v(13, 14.6, 11), v(13, 17.2, 11), 0.9, 0.9, metal, metal, false);
  for (let i = 0; i < 10; i++) {
    const p = (r: number, k: number, d: number): ReturnType<typeof v> => v(13 + Math.cos((k / 10) * Math.PI * 2) * r, 18.8 + Math.sin((k / 10) * Math.PI * 2) * r * 0.9 + d * 0.3, 10 - d);
    b.quad(p(0.3, i, 0), p(3.6, i, 1.6), p(3.6, i + 1, 1.6), p(0.3, i + 1, 0), i % 2 ? hullLight : metal);
  }
  b.beam(v(13, 18.8, 10), v(13, 19.6, 7), 0.4, 0.4, metal, metal, false);
  b.lamp(13, 19.7, 6.8, 0.7, 0.7, 0.7, 0xff2a2a, false);

  // Cabina acristalada al final de un brazo, a la derecha del morro.
  b.box(16.5, 4.6, -15, 5.6, 4.6, 13, hullDark, metalDark);
  b.box(20, 5.4, -16, 1.2, 1.2, 14, metal);
  b.box(13.2, 5.4, -16, 0.8, 0.8, 14, rust);
  const cab = (w: number, top: number, low: number): ReadonlyArray<readonly [number, number]> => [[0, top], [w * 0.6, top], [w, (top * 2 + low) / 3], [w, (top + low * 2) / 3], [w * 0.6, low], [0, low]];
  const cabin = [{ z: -32, w: 2, t: 6.4, l: 3.6 }, { z: -29, w: 4.2, t: 9, l: 2.4 }, { z: -28.4, w: 4.5, t: 9.4, l: 2.2 }, { z: -22, w: 4.8, t: 10.2, l: 1.8 }, { z: -21.2, w: 5, t: 10.4, l: 1.6 }, { z: -15, w: 4.2, t: 9.4, l: 2.2 }];
  b.loftAt(16.5, cabin.map(({ z, w, t, l }) => ({ z, outline: cab(w, t, l) })), (seg, strip) => {
    if (seg === 1 || seg === 3) return hullDark;
    if (seg === 4) return strip < 2 ? hull : hullDeep;
    return strip === 4 ? hullDark : seg === 0 ? cockpitLight : strip === 0 ? cockpit : strip === 1 ? cockpitLight : cockpitDeep;
  });
  for (const dx of [-2.4, 0, 2.4]) b.beam(v(16.5 + dx * 0.6, 6.6, -32.1), v(16.5 + dx, 10.4, -22), 0.4, 0.4, hullDark, metalDark, false);
  b.box(16.5, 10.9, -19, 5, 1, 3, metalDark, metal);
  b.lamp(16.5, 11.6, -19, 3.4, 0.6, 0.8, 0xffb347, false);

  // Maquinaria del lomo, pasarela central y bajos.
  b.greebles([-4, 5.4], [-24, 12], 5.6, 34, 43, [metal, metalDark, hullDark, rust, dark], false);
  b.box(2.6, 7, -4, 3.2, 3.2, 12, metalDark, metal);
  for (let i = 0; i < 6; i++) b.box(2.6, 8.9, -8.8 + i * 1.9, 2.8, 0.7, 0.9, i % 2 ? dark : metal);
  b.pipe([v(5.4, 6, -22), v(5.4, 7.6, -18), v(5.4, 7.6, 18), v(5.4, 5, 24)], 0.9, rust, false);
  b.number('71', v(-9.4, 4.3, -27), v(1.7, 0, 0), v(0, 0.28, 2), white);
  for (const { x, y } of NOZZLES.slice(1)) b.turned(x, y, [[18, 3.4], [21, 4.4], [25, 4.4], [27, 3.6]], 10, (seg, face) => (seg === 1 ? (face % 2 ? metal : metalDark) : hullDark), false);
  b.box(15, 1.8, 24, 14, 1.6, 3, metalDark, metal);
  b.lamp(22.4, 3.4, 24.2, 1.4, 1, 0.6, 0xff2a2a, false);
  b.lamp(-22, 2.8, 24.2, 1.4, 1, 0.6, 0xff2a2a, false);
  b.lamp(21.2, 0.9, -4, 0.4, 0.6, 20, warn);
  b.plate([v(20.6, 2.4, -10), v(20.6, 2.4, 18), v(25.4, 1, 14), v(25.4, 1, -5)], 1, hullDeep, metalDark);

  for (const n of NOZZLES) b.nozzle(n.x, n.y, n.z, n.radius);
  return b.finish();
}

/** Verde de maquinaria. */
const PAINT: Paint = { hull: 0x6d8a45, hullDeep: 0x3b4f24, hullLight: 0xe6e2c6, accent: 0xf2a33a };

export const BISONTE: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
