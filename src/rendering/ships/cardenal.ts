import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats, vent } from './decals';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, patch, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -4, y: 7.4, z: 46, radius: 3.8 },
  { x: 4, y: 7.4, z: 46, radius: 3.8 },
];

/** Rojo cereza con galones amarillos y filos naranja en todas las derivas. */
const PAINT: Paint = { hull: 0xb8101c, hullDeep: 0x650a12, hullLight: 0xf0dcd0, accent: 0xffa826 };

/**
 * Cardenal: dardo de morro ancho y plano, cuello largo con la cabina atrás, una deriva alta en el lomo y dos paneles verticales
 * sujetos a los costados por un brazo.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.2), dusk = shade(hull, 0.76), low = shade(hullDeep, 0.72), gold = shade(accent, 1.12);

  // Morro: paleta plana que se estrecha hacia el cuello, con galones en V.
  const beak = v(0, 2.4, -49), corner = v(11, 1.6, -44), neck = v(5.4, 5.6, -15), crest = v(0, 7, -15);
  const lipTip = v(0, -0.8, -48), lipCorner = v(10, -1, -43), waist = v(6.4, -1.6, -15), keel = v(0, -2.4, -15);
  const paddle: Panel = [beak, crest, neck, corner];
  b.both(...paddle, hull);
  b.both(beak, corner, lipCorner, lipTip, dusk);
  b.both(corner, neck, waist, lipCorner, hullDeep);
  b.both(lipTip, lipCorner, waist, keel, low);
  for (const [from, to, tone] of [[0.44, 0.53, gold], [0.55, 0.62, accent], [0.68, 0.79, gold], [0.81, 0.86, accent]] as const) patch(b, paddle, [from, 0, to, 1], tone, 0.16);
  mark(b, '36', [v(-7, 2.6, -36), v(7, 2.6, -36), v(8.4, 2.4, -46), v(-8.4, 2.4, -46)], [0.5, 0.4], v(-1, 0, 0), 1.2, hullLight, [1]);
  patch(b, paddle, [0.2, 0.62, 0.34, 0.82], dark, 0.18);
  frame(b, [beak, corner, neck], 0.4, hullLight);

  // Cuello y fuselaje.
  const body = [
    [v(0, 7, -15), v(3.6, 6.8, -15), v(5.4, 5.6, -15), v(6.4, -1.6, -15), v(0, -2.4, -15)],
    [v(0, 9.8, -4), v(4.2, 9.4, -4), v(6.4, 7.4, -4), v(7.4, -2, -4), v(0, -2.8, -4)],
    [v(0, 11.6, 6), v(4.8, 11, 6), v(7, 8.4, 6), v(8.2, -2.2, 6), v(0, -3, 6)],
    [v(0, 13, 22), v(6.2, 12.8, 22), v(8.2, 9, 22), v(9, -1.8, 22), v(0, -2.6, 22)],
    [v(0, 12.6, 40), v(5.8, 12, 40), v(8.4, 8.4, 40), v(8.4, -0.6, 40), v(0, -1.2, 40)],
  ];
  skin(b, body, (i, k) => (k === 0 ? hull : k === 1 ? lit : k === 2 ? (i % 2 ? hull : shade(hull, 0.9)) : low));
  frame(b, body.map((r) => r[2]), 0.34, hullLight);
  const flank: Panel = [body[0][2], body[2][2], body[2][3], body[0][3]], aft: Panel = [body[2][2], body[3][2], body[3][3], body[2][3]];
  mark(b, 'CARDINAL', flank, [0.52, 0.42], v(0, 0, -1), 0.72, hullLight);
  patch(b, aft, [0.24, 0.12, 0.6, 0.34], dark, 0.18);
  for (let i = 0; i < 4; i++) patch(b, aft, [0.7 + i * 0.06, 0.2, 0.73 + i * 0.06, 0.7], dark, 0.2);

  // Toma pequeña tras el morro, galones del capó y fuelle ante la cabina.
  b.boxes(0, 8.2, -15, 6, 2.4, 1, dark);
  for (let i = 0; i < 3; i++) b.boxes(0, 7.6 + i * 0.8, -15.6, 5.8, 0.36, 0.6, i % 2 ? metalDark : shade(metalDark, 1.4));
  const hood = [[v(0, 9.6, -15), v(3, 9.5, -15), v(3.6, 6.8, -15)], [v(0, 11.8, -4), v(3.6, 11.6, -4), v(4.4, 9.2, -4)]];
  skin(b, hood, (_, k) => (k ? dusk : lit));
  for (const [from, to] of [[0.42, 0.56], [0.62, 0.76], [0.82, 0.94]] as const) for (let k = 0; k < 2; k++) {
    patch(b, [hood[0][k], hood[1][k], hood[1][k + 1], hood[0][k + 1]], [from, 0, to, 1], k ? accent : gold, 0.16);
  }
  const bellows = [[v(0, 11.6, -4), v(3.8, 11.4, -4), v(5.6, 8.4, -4)], [v(0, 14.8, 3), v(4.4, 13.8, 3), v(6.8, 9.6, 3)]];
  skin(b, bellows, () => dark);
  for (let i = 0; i < 5; i++) {
    const t = (i + 0.3) / 5, row = bellows[0].map((p, k) => between(p, bellows[1][k], t));
    frame(b, row.map((p) => v(p.x, p.y + 0.2, p.z - 0.2)), 0.7, i % 2 ? metalDark : shade(metalDark, 1.35));
  }

  // Cabina larga de cristal malva y ámbar.
  const GLASS = 0xb99aa0, GLASS_SIDE = 0xb4a45a, SOOT = 0x1a1216;
  const sill = [v(5, 11, 2.4), v(7, 12.4, 23)], eave = [v(1.6, 14.4, 3), v(5, 18.6, 21.6)], ridge = [v(0, 14.8, 3), v(0, 19.8, 21)];
  b.both(ridge[0], ridge[1], eave[1], eave[0], GLASS);
  b.both(eave[0], eave[1], sill[1], sill[0], GLASS_SIDE);
  patch(b, [ridge[0], ridge[1], eave[1], eave[0]], [0.4, 0.1, 0.7, 0.9], shade(GLASS, 1.22), 0.12);
  patch(b, [eave[0], eave[1], sill[1], sill[0]], [0.5, 0.12, 0.92, 0.46], shade(GLASS_SIDE, 1.24), 0.12);
  frame(b, [eave[0], eave[1], sill[1], sill[0]], 0.42, SOOT);
  frame(b, [ridge[1], eave[1]], 0.6, SOOT);

  // Grupa: carenado que cae hasta los reactores, con un respiradero redondo.
  const rump = [
    [v(0, 20, 21.6), v(5.2, 18.8, 22), v(7.4, 12.6, 23.4)],
    [v(0, 17.4, 34), v(5.4, 16, 34), v(7.6, 10.8, 34)],
    [v(0, 14.4, 45), v(5.2, 13.2, 45), v(7.8, 8.6, 44)],
  ];
  skin(b, rump, (i, k) => (k ? (i ? hull : dusk) : i ? lit : hull));
  frame(b, rump.map((r) => r[1]), 0.34, hullLight);
  vent(b, [rump[1][1], rump[2][1], rump[2][2], rump[1][2]], [0.46, 0.46], 1.5);
  b.both(rump[2][0], rump[2][1], rump[2][2], v(0, 8.6, 44), hullDark);
  b.both(v(0, 8.6, 44), rump[2][2], body[4][3], body[4][4], hullDark);

  // Deriva central: filo naranja y emblema propio, una cresta de tres plumas.
  const fin: Panel = [v(0.7, 18.4, 25), v(0.5, 28.6, 36.4), v(0.4, 28.8, 46), v(0.7, 15.4, 42)];
  b.both(...fin, hull);
  patch(b, fin, [0, 0, 1, 0.2], accent, 0.14);
  patch(b, fin, [0.9, 0.2, 1, 1], gold, 0.14);
  for (const [w, u] of [[0.44, 0.66], [0.56, 0.72], [0.68, 0.66]] as const) patch(b, fin, [0.4, w, u, w + 0.07], hullLight, 0.16);
  patch(b, fin, [0.32, 0.42, 0.38, 0.77], hullLight, 0.16);
  b.boxes(0, 28.8, 45.6, 0.8, 0.7, 1.2, 0xff3a2a);

  // Brazos y paneles laterales.
  const arm = [[v(7, 11.4, 21), v(7, 11.4, 33), v(7, 7.6, 35), v(7, 7.6, 20)], [v(20, 10.4, 25), v(20, 10.4, 35), v(20, 7.4, 36.4), v(20, 7.4, 24)]];
  for (let k = 0; k < 4; k++) b.both(arm[0][k], arm[1][k], arm[1][(k + 1) % 4], arm[0][(k + 1) % 4], [lit, hullDeep, low, dusk][k]);
  slats(b, [arm[0][0], arm[1][0], arm[1][1], arm[0][1]], [0.12, 0.2, 0.86, 0.7], 5, false, hullDeep);
  const shield: Panel = [v(20.4, 15, 21), v(20.4, 15.2, 45), v(21.8, 4.2, 42), v(22.4, 1.4, 12.6)], inside = shield.map((p) => v(p.x - 1.3, p.y, p.z)) as unknown as Panel;
  b.both(...shield, hull);
  b.both(...inside, dusk);
  for (let k = 0; k < 4; k++) b.both(shield[k], shield[(k + 1) % 4], inside[(k + 1) % 4], inside[k], k === 1 || k === 2 ? hullDeep : accent);
  patch(b, shield, [0, 0, 1, 0.14], accent, 0.16);
  patch(b, shield, [0, 0.14, 0.1, 1], gold, 0.16);
  patch(b, inside, [0, 0, 1, 0.14], accent, 0.16);
  mark(b, '36', shield, [0.62, 0.52], v(0, 0, -1), 1.7, hullLight);
  b.lamp(20.2, 14.6, 45, 0.8, 1, 0.8, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CARDENAL: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
