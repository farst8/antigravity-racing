import * as THREE from 'three';
import { Vec3 } from '../math/vec3';
import type { Landmark } from '../track/landmarks';
import type { Track, TrackFrame } from '../track/track';
import { createFrame } from '../track/track';
import { TrackClearance } from './clearance';
import { strut } from './islands';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import { PALETTE } from './palette';
import { SLAB_DEPTH, WALL_WIDTH, point, roadHalf } from './roadShape';

/** Radio interior de los aros, lo que dejan a cada lado de una pista muy ancha y altura de su centro sobre el asfalto. */
const RADIUS = 640;
const ASIDE = 95;
const LIFT = 95;
const THICK = 54;
const DEPTH = 62;
/** Puntos del aro en los que se mira si estorba a otro tramo. */
const PROBES = 12;
const SIDES = 36;
const STEEL = 0x2a303d;
const DARK = 0x141822;
const VIOLET = 0x9a6bff;
const PALE = 0xdfe6ff;
/** Tramos de pista por malla, para descartar lo que no se ve. */
const CHUNKS = 10;

/**
 * Aros que sostienen una pista que gira sobre sí misma. El aro es siempre igual y la pista va cambiando de postura
 * dentro de él, así que de un vistazo se sabe cuánto falta para volver a estar derecho. De su punto más bajo baja un
 * pilar hasta perderse en las nubes. Lo que atravesaría otro tramo de la pista no se pone.
 */
export function createRingGates(track: Track, landmarks: readonly Landmark[], ground: number): THREE.Group {
  const group = new THREE.Group(), a = createFrame(), b = createFrame(), clearance = new TrackClearance(track);
  const chunks = Array.from({ length: CHUNKS }, () => ({ solid: new MeshBuilder(), glow: new MeshBuilder() }));
  for (const { s, kind } of landmarks) {
    if (kind !== 'ring') continue;
    const { solid, glow } = chunks[Math.min(CHUNKS - 1, Math.floor((s / track.length) * CHUNKS))];
    track.sample(s, a); track.sample(s + DEPTH, b);
    const radius = Math.max(RADIUS, Math.max(a.halfWidth, b.halfWidth) + ASIDE);
    /** Punto del aro: `i` de 0 a SIDES desde el centro del asfalto hacia la izquierda. */
    const at = (f: TrackFrame, i: number, r: number): Vec3 => {
      const angle = (i / SIDES) * Math.PI * 2;
      return new Vec3().copy(f.pos).addScaled(f.basis.up, LIFT - Math.cos(angle) * r).addScaled(f.basis.left, Math.sin(angle) * r);
    };
    if (Array.from({ length: PROBES }, (_, k) => at(a, (k * SIDES) / PROBES, radius + THICK / 2)).some((p) => clearance.blocks(p, s))) continue;
    for (let i = 0; i < SIDES; i++) {
      const broad = i % 6 === 0 ? 26 : 0;
      solid.box((x, y, z) => at(z ? a : b, i + (x ? 0 : 1), radius + (y ? THICK + broad : 0)), i % 2 ? STEEL : DARK);
      // Luces por la cara que mira a quien llega: amarillas a la izquierda y azules a la derecha, como los bordes.
      const side = i < SIDES / 2 ? PALETTE.edgeLeft : PALETTE.edgeRight, color = i % 6 === 0 || i % 6 === 5 ? PALE : side;
      const lamp = (i0: number, i1: number, r0: number, r1: number, tone: number): void =>
        glow.quad(at(a, i0, r0), at(a, i1, r0), at(a, i1, r1), at(a, i0, r1), tone);
      if (i % 3 !== 2) lamp(i + 0.1, i + 0.9, radius + 12, radius + 24, color);
      // Filo interior, que tiñe el asfalto al pasar.
      glow.quad(at(a, i + 0.08, radius - 1), at(b, i + 0.08, radius - 1), at(b, i + 0.92, radius - 1), at(a, i + 0.92, radius - 1), i % 2 ? 0x3a2a66 : VIOLET);
    }
    // Brazos: de la losa al aro, a los dos lados, y contrafuertes por debajo.
    const w = roadHalf(track, s, a) + WALL_WIDTH + 8;
    for (const side of [1, -1]) {
      for (const [f, tilt] of [[a, 0.4], [b, -0.4]] as const) {
        strut(solid, point(f, side * w, -20), at(f, side * 8.2 + tilt, radius + 10), 24, STEEL);
        strut(solid, point(f, side * (w - 60), -SLAB_DEPTH), at(f, side * 5.2, radius + 10), 18, DARK);
        strut(solid, point(f, side * w * 0.35, -SLAB_DEPTH), at(f, side * 2.2, radius + 10), 18, DARK);
      }
      strut(glow, point(a, side * (w + 6), -8), at(a, side * 8, radius), 5, side > 0 ? PALETTE.edgeLeft : PALETTE.edgeRight);
    }
    // Pilar, siempre vertical, con balizas cada tanto.
    const foot = new Vec3().copy(a.pos).addScaled(a.basis.up, LIFT);
    const top = foot.y - radius - THICK, bottom = ground - 500, { forward } = a.basis, across = new Vec3(-forward.z, 0, forward.x).normalize();
    if (clearance.crosses(new Vec3(foot.x, top, foot.z), new Vec3(foot.x, bottom, foot.z), s)) continue;
    const pillar = (m: MeshBuilder, y0: number, y1: number, w0: number, w1: number, d: number, color: number): void =>
      m.box((x, y, z) => new Vec3(foot.x, y ? y1 : y0, foot.z).addScaled(across, (x - 0.5) * (y ? w1 : w0)).addScaled(forward, (z - 0.5) * d), color);
    pillar(solid, top - 150, top + 30, 250, 560, 96, STEEL);
    pillar(solid, bottom, top - 150, 190, 250, 80, DARK);
    for (let y = top - 260; y > bottom + 300; y -= 330) {
      pillar(solid, y, y + 34, 262, 262, 112, STEEL);
      pillar(glow, y + 44, y + 50, 246, 246, 88, VIOLET);
    }
  }
  const material = mixedMaterial({ side: THREE.DoubleSide });
  for (const { solid, glow } of chunks) if (!solid.isEmpty) group.add(new THREE.Mesh(solid.build({ glow }), material));
  return group;
}
