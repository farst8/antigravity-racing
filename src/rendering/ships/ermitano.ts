import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import type { Panel } from './parts';
import { bubble, darkNozzle, frame, mark, onPanel, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -6.6, y: 9.6, z: 41, radius: 4.4 },
  { x: 6.6, y: 9.6, z: 41, radius: 4.4 },
];

/** Verde de campaña sobre chasis gris piedra. */
const PAINT: Paint = { hull: 0x4a6a2a, hullDeep: 0x2a3c18, hullLight: 0xe8e2cc, accent: 0x9a9484 };

/**
 * Cangrejo ermitaño: lleva la casa a cuestas. Chasis gris con una torreta blanca, dos corazas verdes por banda, motores
 * apilados detrás y cuatro largueros con ventanas azules que se abren hacia la popa.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metal, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.24), dusk = shade(hull, 0.78), low = shade(hullDeep, 0.66), stone = accent, stoneLit = shade(accent, 1.18), stoneDark = shade(accent, 0.66);
  const COAL = 0x3c3d40, RED = 0xb8382c;

  // Chasis central con su morro de cuña y la ventana del piloto.
  const spine = [
    [v(0, 2.6, -46), v(4.6, 2.2, -46), v(6.4, -1.4, -44), v(0, -2, -44)],
    [v(0, 9, -32), v(5.6, 8.4, -32), v(9, -1.6, -32), v(0, -2.8, -32)],
    [v(0, 12, -16), v(6.4, 11.2, -16), v(10, -1.8, -16), v(0, -3, -16)],
    [v(0, 12.6, 6), v(6.6, 11.8, 6), v(10, -1.4, 6), v(0, -3, 6)],
    [v(0, 9.6, 34), v(6.6, 9, 34), v(9, 0, 34), v(0, -1.4, 34)],
  ];
  skin(b, spine, (i, k) => (k === 2 ? low : k ? stoneDark : i % 2 ? stone : stoneLit));
  b.both(spine[0][0], spine[0][1], spine[0][2], spine[0][3], stoneDark);
  const visor: Panel = [v(0, 5.4, -40.4), v(4.4, 5, -40.4), v(4.6, 9.2, -31), v(0, 9.8, -31)];
  b.both(...(visor.map((p) => v(p.x, p.y + 0.5, p.z)) as unknown as Panel), 0x8a80b4);
  patch(b, visor, [0.1, 0.3, 0.7, 0.62], 0xb8aed8, 0.8);
  frame(b, visor.map((p) => v(p.x, p.y + 0.6, p.z)), 0.5, stoneDark);

  // Torreta blanca, con su mirilla y sus marcas rojas.
  const headAt = (y: number, r: number): Vec3[] => Array.from({ length: 5 }, (_, k) => v(Math.sin((k * Math.PI) / 4) * r, y, -22 - Math.cos((k * Math.PI) / 4) * r * 1.1));
  const head = [headAt(11.6, 5.8), headAt(14.4, 6.2), headAt(16.4, 5.6), headAt(18.8, 4.4), headAt(20.4, 1.4)];
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) b.both(head[i][k], head[i][k + 1], head[i + 1][k + 1], head[i + 1][k], i === 1 && k < 2 ? 0x1c1e22 : (i + k) % 2 ? hullLight : shade(hullLight, 0.9));
  b.both(head[4][0], head[4][1], head[4][3], head[4][4], hullLight);
  patch(b, [head[2][1], head[2][2], head[3][2], head[3][1]], [0.2, 0.1, 0.5, 0.94], RED, 0.16);
  patch(b, [head[0][2], head[0][3], head[1][3], head[1][2]], [0.16, 0.2, 0.44, 0.8], RED, 0.16);
  patch(b, [head[0][2], head[0][3], head[1][3], head[1][2]], [0.54, 0.2, 0.82, 0.8], RED, 0.16);
  // Bloque detrás de la torreta y cable en espiral hasta los motores.
  const hutch = [[v(0, 17, -14), v(5, 16.4, -14), v(6.4, 11.4, -14)], [v(0, 17.6, -2), v(5.2, 17, -2), v(6.6, 11.8, -2)]];
  skin(b, hutch, (_, k) => (k ? stoneDark : stoneLit));
  for (const row of hutch) b.both(row[0], row[1], row[2], v(0, 11.6, row[2].z), stoneDark);
  for (let i = 0; i < 6; i++) b.boxes(2.4, 15 - i * 0.2, -0.6 + i * 1.8, 2.8, 2.8, 1, i % 2 ? metal : metalDark);

  // Motores apilados: cuatro módulos por lado, cada uno con su junta.
  for (let i = 0; i < 4; i++) b.boxes(6.6, 14 - i * 0.3, 12 + i * 6.6, 9.6, 9, 6, COAL, shade(COAL, i % 2 ? 1.36 : 1.2));
  for (let i = 0; i < 3; i++) b.boxes(6.6, 13.6 - i * 0.3, 15.3 + i * 6.6, 8.8, 8, 0.8, dark);
  // Hélice de tres palas y antena.
  const hub = v(0, 23, 5);
  b.beam(v(0, 12, 6), hub, 0.7, 0.7, stoneDark, stoneDark, false);
  for (const [x, y, z] of [[7, 21, 9], [-7.4, 22, 7], [0.6, 30, 3]] as const) {
    const tip = v(x, y, z), side = v(x ? 0.3 : 1.2, 1.4, 0.6);
    b.quad(hub, v(hub.x + (tip.x - hub.x) * 0.5 + side.x, hub.y + (tip.y - hub.y) * 0.5 + side.y, hub.z + (tip.z - hub.z) * 0.5 + side.z), tip, v(hub.x + (tip.x - hub.x) * 0.5 - side.x, hub.y + (tip.y - hub.y) * 0.5 - side.y, hub.z + (tip.z - hub.z) * 0.5 - side.z), stone);
  }
  b.beam(v(-4, 16, -4), v(-5.4, 35, -1), 0.36, 0.36, metalDark, metalDark, false);
  b.box(-5.4, 35.2, -1, 1, 1, 1, 0xff3a2a);

  // Coraza alta: cuña verde con branquias en el canto delantero, dorsal y tapa.
  const plate = [
    [v(9.6, 7, -26), v(13, 7.6, -27), v(22.4, 2.4, -38), v(23, -0.6, -38), v(9, -1, -28)],
    [v(9.6, 10.4, -4), v(14, 10.6, -4), v(25, 4.6, -10), v(25.4, 1, -10), v(9, -1, -4)],
    [v(9.6, 10.4, 10), v(13.6, 10.2, 10), v(23.4, 5.6, 9), v(24, 2, 9), v(9, -0.4, 10)],
  ];
  skin(b, plate, (i, k) => (k === 3 ? low : k === 2 ? dusk : k ? (i ? lit : hull) : i ? hull : dusk));
  for (const row of [plate[0], plate[2]]) { b.both(row[0], row[1], row[3], row[4], COAL); b.both(row[1], row[2], row[3], row[3], row === plate[0] ? hull : COAL); }
  const slab: Panel = [plate[0][1], plate[1][1], plate[1][2], plate[0][2]], rear: Panel = [plate[1][1], plate[2][1], plate[2][2], plate[1][2]];
  for (let i = 0; i < 6; i++) patch(b, slab, [0.06, 0.2 + i * 0.12, 0.17, 0.26 + i * 0.12], dark, 0.2);
  mark(b, '49', slab, [0.56, 0.6], v(0, 0, -1), 1.35, dark);
  slats(b, rear, [0.4, 0.14, 0.8, 0.7], 5, false, 0x20301a);
  frame(b, [plate[0][1], plate[0][2], plate[1][2], plate[2][2]], 0.4, lit);
  b.plate([v(10.4, 12.2, -20), v(14.4, 11.6, -20), v(14.8, 13, -2), v(10.4, 13.4, -2)], 3, lit, dusk);
  b.both(v(9.2, 6.6, -27), v(9.8, 6, -44), v(12, 0, -40), v(9.2, -0.6, -28), COAL);
  for (let i = 0; i < 4; i++) b.boxes(9.6, 4.4 - i * 1.3, -30 - i * 1.6, 2, 0.6, 5, i % 2 ? metal : metalDark);
  // Coraza baja, que asoma por debajo.
  const skirt = [v(20.4, -0.6, -40), v(27, -0.8, -20), v(27.4, 0.4, 0), v(22, 1.2, 10)], hem = skirt.map((p) => v(p.x - 3, -3.6, p.z + 1));
  skin(b, skirt.map((p, i) => [v(p.x - 5, p.y + 0.6, p.z), p, hem[i]]), (i, k) => (k ? hullDeep : i % 2 ? lit : hull));
  b.both(hem[0], hem[1], v(8, -3.4, -18), v(8, -3, -30), low);
  b.both(hem[1], hem[2], v(8, -3.4, 4), v(8, -3.4, -18), low);
  b.both(hem[2], hem[3], v(8, -3, 12), v(8, -3.4, 4), low);

  // Largueros: dos por banda, en punta, con ventanas azules de cristal facetado.
  const spar = (y: number, out: number, end: number, tall: number): void => {
    const face: Panel = [v(19.6, y + tall, 4), v(26 + out, y + tall + 4, end), v(26.6 + out, y + 1.6, end - 6), v(22, y, 5)], back = face.map((p) => v(p.x - 1.6, p.y, p.z)) as unknown as Panel;
    b.both(...face, stone);
    b.both(...back, stoneDark);
    for (let k = 0; k < 4; k++) b.both(face[k], face[(k + 1) % 4], back[(k + 1) % 4], back[k], k ? stoneDark : stoneLit);
    frame(b, [face[0], face[1]], 0.4, stoneDark);
    [[0.16, 0.36, 0.9], [0.44, 0.62, 0.8], [0.7, 0.84, 0.66]].forEach(([u0, u1, w], i) => {
      const m = (u0 + u1) / 2, pane = [onPanel(face, u0, 0.7, 0.2), onPanel(face, m, 0.18, 0.2), onPanel(face, u1, 0.3, 0.2), onPanel(face, m, w, 0.2)] as const;
      b.both(...pane, 0x1c2e4c);
      b.both(onPanel(face, m - 0.03, 0.4, 0.3), onPanel(face, m + 0.04, 0.3, 0.3), onPanel(face, m + 0.05, 0.5, 0.3), onPanel(face, m - 0.02, 0.62, 0.3), i % 2 ? 0x34588c : 0x2a466e);
      const spot = onPanel(face, m + 0.02, 0.56, 0.3);
      b.lamp(spot.x, spot.y, spot.z, 0.5, 0.8, 0.8, 0xd83aff);
    });
  };
  spar(3.4, 1.4, 48, 5);
  spar(-2.6, 0, 40, 4);
  b.beam(v(9, 8, 8), v(21, 7, 12), 3, 3, stoneDark, stone);
  b.beam(v(9, 7, 28), v(23.6, 8, 30), 2.4, 2.4, stoneDark, stone);

  // Popa.
  b.both(spine[4][0], spine[4][1], spine[4][2], spine[4][3], hullDark);
  bubble(b, [0, 9, 33], [3, 3, 3], 6, 2, (row) => (row ? metal : metalDark));
  b.lamp(6.6, 15.8, 35, 5, 1, 0.7, 0xff3a2a);
  seam(b, [spine[3][0], spine[4][0], spine[4][1], spine[3][1]], [0.6, 0.2, 0.94, 0.8], 0.3, stoneDark);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const ERMITANO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
