import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, mark, onPanel, patch, rivets, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

/** Distancia de cada casco al centro. */
const AXIS = 19.4;

const NOZZLES: readonly Nozzle[] = [
  { x: -AXIS, y: 3, z: 43, radius: 3.5 },
  { x: AXIS, y: 3, z: 43, radius: 3.5 },
];

/** Añil en las dos caras de arriba, plata en el resto. */
const PAINT: Paint = { hull: 0x4a45b4, hullDeep: 0x272372, hullLight: 0xc9c7cc, accent: 0xf3f4f8 };
/** Cristal de babor y de estribor: cada piloto con el suyo. */
const GLASS = [0xb98cc4, 0x79c9b8] as const;

/** Sección del casco: cresta, canto donde acaba el añil, faldón y quilla. Medidas desde el eje del casco. */
const HULL: ReadonlyArray<readonly [z: number, ridge: number, edge: number, edgeY: number, skirt: number, skirtY: number]> = [
  [-46, 3.6, 3.7, -0.7, 2.6, -1.5], [-24, 6, 6.2, 0.6, 4.6, -2.3], [0, 8.8, 8.8, 2.2, 6.6, -3], [24, 9.6, 10, 3.6, 7.4, -3.6], [33, 9.4, 9.2, 4, 6.8, -3.2], [40, 7.4, 6.4, 3.8, 4.8, -1.4],
];

/**
 * Géminis: dos agujas gemelas de sección triangular, unidas por una pasarela. Cada una lleva su piloto bajo un cristal
 * tallado como una gema y una aleta fina de cuadros echada hacia atrás.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const silver = shade(hullLight, 0.84), low = shade(hullLight, 0.56);

  for (const side of [1, -1]) {
    // `out` mide hacia fuera de la nave: los dos cascos son simétricos.
    const p = (out: number, y: number, z: number): Vec3 => v(side * (AXIS + out), y, z);
    const face = (q: readonly [Vec3, Vec3, Vec3, Vec3], color: number): void => b.quad(...q, color);
    for (let i = 0; i < HULL.length - 1; i++) {
      const [z0, r0, e0, y0, s0, k0] = HULL[i], [z1, r1, e1, y1, s1, k1] = HULL[i + 1], blue = i < 3;
      for (const o of [1, -1]) {
        // Cara de arriba, filete claro, costado y panza.
        const top = blue ? (o > 0 ? hull : hullDeep) : o > 0 ? hullLight : silver;
        const m0 = between(p(0, r0, z0), p(o * e0, y0, z0), 0.84), m1 = between(p(0, r1, z1), p(o * e1, y1, z1), 0.84);
        face([p(0, r0, z0), p(0, r1, z1), m1, m0], top);
        face([m0, m1, p(o * e1, y1, z1), p(o * e0, y0, z0)], blue ? accent : silver);
        face([p(o * e0, y0, z0), p(o * e1, y1, z1), p(o * s1, k1, z1), p(o * s0, k0, z0)], o > 0 ? silver : low);
        face([p(o * s0, k0, z0), p(o * s1, k1, z1), p(0, k1 - 0.6, z1), p(0, k0 - 0.4, z0)], hullDark);
      }
    }

    // Boca triangular de la proa, con láminas.
    const [z, r, e, y] = HULL[0], lip = [p(0, r, z), p(e, y, z), p(-e, y, z)];
    face([lip[0], lip[1], lip[2], lip[2]], hullLight);
    face([p(0, r - 0.9, z - 0.1), p(e - 0.9, y + 0.4, z - 0.1), p(-e + 0.9, y + 0.4, z - 0.1), p(-e + 0.9, y + 0.4, z - 0.1)], dark);
    for (let i = 0; i < 4; i++) {
      const h = y + 0.8 + i * 0.7, w = (e - 1.2) * (1 - (h - y) / (r - y));
      face([p(-w, h, z - 0.2), p(w, h, z - 0.2), p(w, h + 0.3, z - 0.2), p(-w, h + 0.3, z - 0.2)], metalDark);
    }
    face([p(-e, y, z), p(e, y, z), p(2.6, -1.5, z), p(-2.6, -1.5, z)], silver);

    // Costura discontinua sobre la cresta.
    for (let i = 0; i < 9; i++) {
      const a = 0.06 + i * 0.1, c = between(p(0, 3.9, -45), p(0, 9, 0), a), d = between(p(0, 3.9, -45), p(0, 9, 0), a + 0.05);
      b.box(c.x, (c.y + d.y) / 2, (c.z + d.z) / 2, 0.3, 0.3, 2.2, i % 2 ? accent : hullDeep);
    }

    // Cabina tallada: apunta a proa sobre la cresta, se abre hasta el canto y se cierra detrás.
    const glass = GLASS[side > 0 ? 1 : 0], nose = p(0, 9.2, -4), crown = p(0, 13.4, 13), tail = p(0, 12, 24);
    for (const o of [1, -1]) {
      const low0 = p(o * 7.6, 5.4, 12), low1 = p(o * 7.8, 6.6, 23), shoulder = p(o * 4.4, 11.4, 22);
      face([nose, low0, crown, crown], o > 0 ? shade(glass, 1.12) : shade(glass, 0.86));
      face([low0, low1, shoulder, crown], o > 0 ? glass : shade(glass, 0.72));
      face([crown, shoulder, tail, tail], shade(glass, 1.3));
      face([between(nose, crown, 0.3), between(low0, crown, 0.3), between(low0, crown, 0.62), between(nose, crown, 0.7)], shade(glass, o > 0 ? 1.36 : 1.04));
      // Asiento detrás del cristal y marco negro.
      face([between(low0, crown, 0.24), between(low1, shoulder, 0.24), between(low1, shoulder, 0.7), between(low0, crown, 0.6)], shade(glass, 0.62));
      for (const [f, g] of [[nose, low0], [low0, low1], [low1, shoulder], [shoulder, tail]] as const) b.beam(f, g, 0.9, 0.8, dark, dark, false);
      face([low1, p(o * 8.6, 4.4, 27), p(o * 3.4, 10.4, 28), shoulder], o > 0 ? hullLight : silver);
      face([shoulder, p(o * 3.4, 10.4, 28), p(0, 10.8, 28), tail], hullLight);
    }

    // Popa plateada con rejilla, tapa y tobera.
    const [zr, rr, er, yr, sr, kr] = HULL[5];
    face([p(0, rr, zr), p(er, yr, zr), p(-er, yr, zr), p(-er, yr, zr)], low);
    face([p(-er, yr, zr), p(er, yr, zr), p(sr, kr, zr), p(-sr, kr, zr)], hullDark);
    const rear: Panel = [p(8.9, 4.6, 27), p(8.9, 4.4, 33), p(3, 10, 33), p(3.2, 10.6, 27)];
    for (let i = 0; i < 6; i++) patch(b, rear, [0.12 + i * 0.13, 0.2, 0.18 + i * 0.13, 0.62], dark, 0.24, true);

    // Aleta fina y muy caída hacia atrás, con damero.
    const fin: Panel = [p(1, 9.8, 28), p(1, 9, 34.6), p(4.6, 23.6, 48), p(4.6, 23.8, 45)], thin = 0.8;
    const other = fin.map((q) => v(q.x - side * thin, q.y, q.z)) as unknown as Panel;
    for (const [plate, dir] of [[fin, 1], [other, -1]] as const) {
      face(plate, hull);
      for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) {
        if ((i + k) % 2) continue;
        const at = (u: number, w: number): Vec3 => { const q = onPanel(plate, u, w); return v(q.x + side * dir * 0.16, q.y, q.z); };
        face([at(k / 3, 0.1 + i * 0.1), at((k + 1) / 3, 0.1 + i * 0.1), at((k + 1) / 3, 0.2 + i * 0.1), at(k / 3, 0.2 + i * 0.1)], accent);
      }
    }
    for (let i = 0; i < 4; i++) face([fin[i], fin[(i + 1) % 4], other[(i + 1) % 4], other[i]], hullDeep);
    b.lamp(fin[2].x, 23.8, 47, 0.9, 0.6, 1.6, 0xff3a2a, false);
  }

  // Dorsal en el costado de fuera de cada casco.
  const flank: Panel = [v(AXIS + 8.8, 2.2, 0), v(AXIS + 10, 3.6, 24), v(AXIS + 7.4, -3.6, 24), v(AXIS + 6.6, -3, 0)];
  mark(b, '26', flank, [0.5, 0.48], v(0, 0, -1), 1.3, dark);

  // Pasarela: caja plana remachada.
  const deck: Panel = [v(-AXIS + 6, 2.6, 3), v(AXIS - 6, 2.6, 3), v(AXIS - 6, 3.6, 19), v(-AXIS + 6, 3.6, 19)];
  b.quad(...deck, silver);
  b.quad(...(deck.map((q) => v(q.x, q.y - 3.4, q.z)) as unknown as Panel), hullDark);
  for (const z of [3, 19]) b.quad(v(-AXIS + 6, z > 9 ? 3.6 : 2.6, z), v(AXIS - 6, z > 9 ? 3.6 : 2.6, z), v(AXIS - 6, z > 9 ? 0.2 : -0.8, z), v(-AXIS + 6, z > 9 ? 0.2 : -0.8, z), low);
  const half: Panel = [v(0, 2.6, 3), v(AXIS - 6, 2.6, 3), v(AXIS - 6, 3.6, 19), v(0, 3.6, 19)];
  seam(b, half, [0, 0.3, 0.36, 0.7], 0.3, low);
  rivets(b, half, 6, 3, 0.07, low, 0.5);
  b.lamp(0, 3.7, 18.4, 3, 0.5, 0.7, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const GEMINIS: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
