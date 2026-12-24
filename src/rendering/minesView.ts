import * as THREE from 'three';
import { Vec3 } from '../math/vec3';
import * as C from '../physics/constants';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import { point } from './roadShape';
import type { TrackDetail } from './trackDetail';
import { LIGHT_BLENDING } from './wetRoad';

const HULL = 0x2a2d38;
const HULL_DARK = 0x15171e;
const EMBER = 0xff3a24;
const EMBER_CORE = 0xffd0b0;
/** Cúpula achatada: pisos y lados. */
const SIDES = 10;
const RINGS = [[1, 0], [0.92, 9], [0.66, 19], [0.3, 24]] as const;
const SPIKES = 6;
/** Mancha de luz roja en el asfalto, respecto a la mina, y lo que se alza sobre él. */
const HALO = 2.6;
const HALO_LIFT = 2;

/** Minas de la calzada (course_gadgets.c, Course_LandminesInit): cúpulas con púas y una luz roja que late. */
export function createMinesView(track: Track): TrackDetail {
  const group = new THREE.Group(), { mines } = track.zones;
  if (mines.length === 0) return { group, animate: () => undefined };
  const solid = new MeshBuilder(), glow = new MeshBuilder(), halo = new MeshBuilder(), f = createFrame();
  const radius = C.MINE_REACH * 0.8;
  for (const { s, lateral } of mines) {
    track.sample(s, f);
    /** Punto alrededor de la mina: ángulo en partes de vuelta, distancia y altura. */
    const at = (turn: number, away: number, height: number): Vec3 =>
      point(f, lateral + Math.cos(turn * Math.PI * 2) * away, height).addScaled(f.basis.forward, Math.sin(turn * Math.PI * 2) * away);
    const top = at(0, 0, RINGS[RINGS.length - 1][1] + 2);
    for (let i = 0; i < SIDES; i++) {
      const t0 = i / SIDES, t1 = (i + 1) / SIDES;
      for (let k = 1; k < RINGS.length; k++) {
        const [r0, h0] = RINGS[k - 1], [r1, h1] = RINGS[k];
        // El segundo piso es una corona de luz.
        (k === 2 && i % 2 === 0 ? glow : solid).quad(at(t0, r0 * radius, h0), at(t0, r1 * radius, h1), at(t1, r1 * radius, h1), at(t1, r0 * radius, h0), k === 2 && i % 2 === 0 ? EMBER : (i + k) % 2 ? HULL : HULL_DARK);
      }
      const [r, h] = RINGS[RINGS.length - 1];
      glow.tri(at(t0, r * radius, h), top, at(t1, r * radius, h), EMBER_CORE);
      halo.gradient(at(t0, radius, HALO_LIFT), at(t1, radius, HALO_LIFT), at(t1, radius * HALO, HALO_LIFT), at(t0, radius * HALO, HALO_LIFT), EMBER, 0);
    }
    for (let i = 0; i < SPIKES; i++) {
      const t = (i + 0.5) / SPIKES, tip = at(t, radius * 1.22, 20);
      const [p, q, r] = [at(t - 0.03, radius * 0.86, 8), at(t + 0.03, radius * 0.86, 8), at(t, radius * 0.72, 17)];
      for (const [m, n] of [[p, q], [q, r], [r, p]] as const) solid.tri(m, n, tip, HULL);
    }
  }
  const light = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, ...LIGHT_BLENDING, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
  group.add(new THREE.Mesh(solid.build({ glow }), mixedMaterial({ side: THREE.DoubleSide })), new THREE.Mesh(halo.build(), light));
  return { group, animate: (seconds) => { light.opacity = 0.35 + 0.5 * Math.max(0, Math.sin(seconds * 5)) ** 2; } };
}
