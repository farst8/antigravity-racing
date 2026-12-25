import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { Vec3, clamp } from '../../math/vec3';
import type { TrackFrame } from '../../track/track';
import { createFrame } from '../../track/track';
import { createBeacons } from '../cityLife';
import { standBox, strut } from '../islands';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import { PALETTE } from '../palette';
import { SLAB_DEPTH, WALL_WIDTH, point, roadHalf } from '../roadShape';
import type { Monument, MonumentPlan } from './monument';
import { HAZE } from './monument';

/** Torres a los dos lados de cada hueco: a cuánto del filo, cuánto por fuera del muro y cuánto suben sobre la calzada. */
const TOWER = { back: 300, aside: 190, tall: 1150, wide: 150 } as const;
/** Cable principal, desde lo alto hasta la calzada, y separación de las péndolas. */
const CABLE = { reach: 2600, hanger: 200, thick: 26 } as const;
/** Lo que se deja libre bajo el vuelo de las naves. */
const FLIGHT = 460;
const STUMPS = 560;

const CONCRETE = 0x4c5453;
const WET = 0x2a3031;
const PAINT = 0x8c4a2e;
const RUST = 0x5e3524;
const ROPE = 0x1a1f21;
const ASPHALT = 0x23292c;
const AMBER = 0xffa23c;
const RED = 0xff4a32;

/**
 * Lo que queda de un puente colgante tras el temporal: torres de pie a los dos lados de cada hueco, cables que aún sujetan la calzada o que
 * cuelgan partidos, pilas sin nada encima y tableros caídos al agua. Todo por fuera del asfalto y muy por debajo del vuelo.
 */
export const BROKEN_SPANS: MonumentPlan = {
  raise(track, sea): Monument {
    const group = new THREE.Group(), random = seededRandom(1213), blinks: THREE.Vector3[] = [], f = createFrame(), g = createFrame();
    for (const [n, { start, length }] of track.zones.gaps.entries()) {
      const solid = new MeshBuilder(), glow = new MeshBuilder();
      for (const end of [-1, 1] as const) {
        // `away` se aleja del hueco: por la calzada que queda en pie.
        const lip = end < 0 ? start : start + length, along = (away: number): number => lip + end * away, s = along(TOWER.back);
        track.sample(s, f);
        const half = roadHalf(track, s, f) + WALL_WIDTH + TOWER.aside, broken = end > 0 ? n % 2 === 0 : n % 3 === 1;
        for (const side of [1, -1]) {
          const ruined = broken && side > 0, head = point(f, side * half, 0), top = head.y + TOWER.tall * (ruined ? 0.42 : 1), foot = sea - 70;
          // Pila de hormigón hasta la calzada y torre de acero por encima.
          standBox(solid, head.x, foot, head.z, 330, 160, 330, WET, CONCRETE);
          standBox(solid, head.x, foot, head.z, 220, head.y - 120 - foot, 220, CONCRETE);
          strut(solid, new Vec3(head.x, head.y - 130, head.z), new Vec3(head.x, top, head.z), TOWER.wide, PAINT);
          for (let y = head.y + 160; y < top - 60; y += 210) {
            strut(solid, new Vec3(head.x, y, head.z), new Vec3(head.x, y + 34, head.z), TOWER.wide + 30, RUST);
            strut(glow, new Vec3(head.x, y + 70, head.z), new Vec3(head.x, y + 78, head.z), TOWER.wide + 6, side > 0 ? PALETTE.edgeLeft : PALETTE.edgeRight);
          }
          // Se apoya en la calzada por debajo de la losa.
          strut(solid, new Vec3(head.x, head.y - 170, head.z), point(f, side * (half - TOWER.aside - 60), -SLAB_DEPTH - 60), 70, RUST);
          if (ruined) {
            // Partida: hierros doblados hacia el hueco.
            const { forward } = f.basis;
            for (let k = 0; k < 5; k++) {
              const lean = 130 + random() * 230, root = new Vec3(head.x + (random() - 0.5) * 110, top - 20, head.z + (random() - 0.5) * 110);
              strut(solid, root, new Vec3(root.x - end * forward.x * lean, top + 90 + random() * 170, root.z - end * forward.z * lean), 20, RUST);
            }
            strut(glow, new Vec3(head.x, top - 6, head.z), new Vec3(head.x, top + 6, head.z), 60, AMBER);
            continue;
          }
          const peak = new Vec3(head.x, top, head.z);
          standBox(solid, head.x, top, head.z, TOWER.wide + 60, 60, TOWER.wide + 60, RUST);
          blinks.push(new THREE.Vector3(head.x, top + 90, head.z));
          // Hacia tierra, el cable baja en curva con sus péndolas, por fuera del muro.
          const steps = CABLE.reach / CABLE.hanger;
          let last = peak;
          for (let k = 1; k <= steps; k++) {
            const at = along(TOWER.back + k * CABLE.hanger);
            if (track.isGap(at)) break;
            track.sample(at, g);
            const t = k / steps, out = roadHalf(track, at, g) + WALL_WIDTH + 60 + (TOWER.aside - 60) * (1 - t), hook = point(g, side * out, -10), next = new Vec3(hook.x, hook.y + TOWER.tall * (1 - t) ** 2 + 24, hook.z);
            strut(solid, last, next, CABLE.thick, ROPE);
            strut(solid, next, hook, 9, ROPE);
            if (k % 3 === 0) strut(glow, new Vec3(next.x, next.y - 7, next.z), new Vec3(next.x, next.y + 7, next.z), 40, AMBER);
            last = next;
          }
          // Hacia el hueco, cuelga partido.
          const { forward } = f.basis, drop = top - sea - 60;
          let from = peak;
          for (const [ahead, down] of [[90, 0.12], [170, 0.34], [205, 0.62], [215, 0.86 + random() * 0.12]] as const) {
            const to = new Vec3(head.x - end * forward.x * ahead, top - drop * down, head.z - end * forward.z * ahead);
            strut(solid, from, to, 20, ROPE);
            from = to;
          }
        }
        // Filo de la calzada: vigas al aire y hierros torcidos, por debajo del asfalto.
        track.sample(lip - end * -4, f);
        const wide = roadHalf(track, lip + end * 4, f);
        for (let k = 0; k < 9; k++) {
          const side = ((k + 0.5) / 9 - 0.5) * 2 * wide, root = point(f, side, -SLAB_DEPTH - 22), long = 60 + random() * 230, { forward } = f.basis;
          strut(solid, root, new Vec3(root.x - end * forward.x * long, root.y - 20 - random() * 150, root.z - end * forward.z * long), k % 3 ? 14 : 34, k % 3 ? RUST : CONCRETE);
        }
        strut(glow, point(f, wide, -SLAB_DEPTH - 12), point(f, -wide, -SLAB_DEPTH - 12), 9, RED);
      }

      // Entre filo y filo: pilas sueltas y tableros caídos. Nada sube hasta donde se vuela.
      const lipAt = (s: number): number => track.sample(s, g).pos.y, ceiling = Math.min(lipAt(start), lipAt(start + length)) - FLIGHT;
      const count = Math.floor(length / STUMPS);
      for (let i = 1; i <= count; i++) {
        track.sample(start + (i * length) / (count + 1), f);
        for (const side of [0.62, -0.62]) {
          const { x, z } = point(f, side * f.halfWidth, 0), tall = clamp(150 + random() * 620, 110, Math.max(110, ceiling - sea));
          standBox(solid, x, sea - 70, z, 250, 120, 250, WET, CONCRETE);
          standBox(solid, x, sea - 70, z, 150, tall + 70, 150, CONCRETE, WET);
          for (let k = 0; k < 4; k++) strut(solid, new Vec3(x + (random() - 0.5) * 90, sea + tall - 10, z + (random() - 0.5) * 90), new Vec3(x + (random() - 0.5) * 200, sea + tall + 40 + random() * 70, z + (random() - 0.5) * 200), 9, RUST);
          if ((i + (side > 0 ? 0 : 1)) % 2 === 0) blinks.push(new THREE.Vector3(x, sea + tall + 60, z));
        }
        fallenDeck(solid, glow, f, sea, 0.3 + random() * 0.32, (random() - 0.5) * 0.5, i % 2 ? 1 : -1);
      }
      const steel = mixedMaterial();
      steel.defines = { ...steel.defines, HAZE };
      group.add(new THREE.Mesh(solid.build({ glow }), steel));
    }
    const beacons = createBeacons(blinks);
    group.add(beacons.group);
    return { group, animate: (seconds) => beacons.animate(seconds) };
  },
};

/** Tablero caído: medio hundido y de lado, con la pintura de la calzada y alguna luz del borde todavía encendida. */
function fallenDeck(solid: MeshBuilder, glow: MeshBuilder, { pos, halfWidth, basis }: TrackFrame, sea: number, dip: number, roll: number, sense: number): void {
  const flat = new Vec3(basis.forward.x, 0, basis.forward.z).normalize(), left = new Vec3(basis.left.x, 0, basis.left.z).normalize(), long = 330;
  const corner = (along: number, side: number, up: number): Vec3 => {
    const lift = along * long * Math.sin(dip) * sense + side * halfWidth * Math.sin(roll) + up;
    return new Vec3(pos.x, sea + 30 + lift, pos.z).addScaled(flat, along * long * Math.cos(dip)).addScaled(left, side * halfWidth * 0.94);
  };
  solid.box((i, j, k) => corner(k * 2 - 1, 1 - i * 2, j * 60 - 60), CONCRETE, ASPHALT);
  for (const side of [1, -1]) {
    glow.quad(corner(-1, side * 0.96, 4), corner(-1, side * 0.9, 4), corner(0.4, side * 0.9, 4), corner(0.4, side * 0.96, 4), side > 0 ? 0x8a6a10 : 0x10707c);
    glow.quad(corner(-1, side * 0.9, 4), corner(-1, side * 0.96, 4), corner(0.4, side * 0.96, 4), corner(0.4, side * 0.9, 4), side > 0 ? 0x8a6a10 : 0x10707c);
  }
}
