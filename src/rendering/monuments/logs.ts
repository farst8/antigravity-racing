import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { valueNoise } from '../../math/noise';
import { Vec3, clamp } from '../../math/vec3';
import { HOLLOW_LOG, HOLLOW_ROOFS } from '../../track/hollowCircuit';
import { createFrame } from '../../track/track';
import { TrackClearance } from '../clearance';
import { HOLLOW_LAND } from '../jungle/lands';
import { Timber, barkMaterial } from '../jungle/timber';
import type { WaterTone } from '../jungle/water';
import { createWater } from '../jungle/water';
import { SLAB_DEPTH, point } from '../roadShape';
import type { Monument, MonumentPlan } from './monument';
import { livingLight, turned } from './monument';

/** Radio de la mitad del tronco por la que se corre al aire libre. */
const KEEL = 350;

/**
 * El cenote de Firefly Hollow, a la medida de su trazado (track/hollowCircuit.ts): un pozo redondo con agua al fondo, justo debajo del
 * salto, y las cascadas que le caen de la orilla, en grados alrededor de su centro.
 */
const CENOTE = { x: -300, z: 9300, radius: 2750 } as const;
const SPRINGS = [[202, 248], [256, 284], [293, 338], [22, 44], [130, 148]] as const;
const WATER: WaterTone = { deep: 0x0c3a34, light: 0x4fae94, foam: 0xdffbe8 };
/** Troncos caídos por el bosque: de dónde a dónde, y su radio. */
const FALLEN = [
  { from: [-4600, -4500], to: [600, -3700], radius: 330 }, { from: [1500, 11000], to: [5300, 11700], radius: 300 }, { from: [2300, 6300], to: [5600, 4500], radius: 360 },
  { from: [-4900, 12700], to: [-2900, 9100], radius: 280 }, { from: [-9900, -10800], to: [-5200, -10300], radius: 380 }, { from: [2100, -9900], to: [5900, -10600], radius: 300 },
] as const;
/** Los tocones de los que cayeron. */
const STUMPS = [{ x: 2300, z: -4600, radius: 700, tall: 820 }, { x: -3700, z: 6300, radius: 620, tall: 760 }, { x: 3600, z: 8700, radius: 760, tall: 900 }, { x: -10700, z: -4100, radius: 560, tall: 620 }] as const;

const rough = valueNoise(389);
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** La orilla no es un círculo perfecto. */
const brim = (angle: number): number => CENOTE.radius * (0.92 + 0.16 * rough(2 + Math.cos(angle) * 1.6, 2 + Math.sin(angle) * 1.6));
function sink(x: number, z: number, height: number): number {
  const dx = x - CENOTE.x, dz = z - CENOTE.z, r = Math.hypot(dx, dz), edge = brim(Math.atan2(dz, dx));
  // A pico hasta el agua; por fuera, la orilla un poco levantada.
  return r < edge ? Math.min(height, DEEP + (height - DEEP) * smooth(edge - 420, edge, r) ** 0.6) : height + 70 * smooth(edge + 700, edge + 60, r);
}
/** El fondo queda bajo el agua. */
const DEEP = -900;

const along = (a: readonly [number, number], b: readonly [number, number], t: number): readonly [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export const FALLEN_GIANTS: MonumentPlan = {
  land: {
    ...HOLLOW_LAND,
    roofs: HOLLOW_ROOFS,
    shape: sink,
    // Donde hay un tronco caído o un tocón no crece otro árbol.
    clear: (x, z, radius) => Math.hypot(x - CENOTE.x, z - CENOTE.z) > brim(Math.atan2(z - CENOTE.z, x - CENOTE.x)) + radius * 0.3 && FALLEN.every(({ from, to, radius: r }) => {
      const dx = to[0] - from[0], dz = to[1] - from[1], t = Math.min(1, Math.max(0, ((x - from[0]) * dx + (z - from[1]) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(from[0] + dx * t - x, from[1] + dz * t - z) > r + radius * 0.35;
    }) && STUMPS.every((s) => Math.hypot(s.x - x, s.z - z) > s.radius * 1.5 + radius * 0.35),
  },
  raise(track, ground, heightAt): Monument {
    const group = new THREE.Group(), time = { value: 0 }, material = barkMaterial(time), clearance = new TrackClearance(track), random = seededRandom(451);
    const shell = new Timber(HOLLOW_LAND, 71);
    const from = track.fromPlan(HOLLOW_LOG.from), to = track.fromPlan(HOLLOW_LOG.to), { lip } = track.zones.jumps[0], f = createFrame();
    shell.hollow(track, { from, to, thick: () => 95, holes: 0.42, seed: 12 });
    // La mitad de abajo sigue hasta el filo: por ella se despega.
    const keel = Array.from({ length: 12 }, (_, i) => { const s = to - 260 + ((lip - 25 - to + 260) * i) / 11; return point(track.sample(s, f), 0, -(SLAB_DEPTH + 20) - KEEL); });
    shell.column(keel, keel.map((_, i) => KEEL * (1.06 - 0.012 * i)), { sides: 20, seed: 3, ribs: 0.05, caps: [false, true] });
    for (let k = 0; k < 46; k++) {
      const p = keel[Math.floor(random() * 11)], side = random() < 0.5 ? 1 : -1, a = 0.1 + 0.9 * random(), out = new Vec3(side * Math.cos(a), -Math.sin(a), 0);
      if (random() < 0.4) shell.shelf(new Vec3().copy(p).addScaled(out, KEEL * 0.98), new Vec3(side, 0, 0), 50 + 70 * random());
      else shell.strand(new Vec3().copy(p).addScaled(out, KEEL * 0.96), 160 + 420 * random());
    }
    group.add(shell.build(material));

    const springs = SPRINGS.map(([a, b]) => {
      const lipOf = Array.from({ length: 5 }, (_, i) => { const angle = ((a + ((b - a) * i) / 4) * Math.PI) / 180, r = brim(angle) + 30; return [CENOTE.x + Math.cos(angle) * r, CENOTE.z + Math.sin(angle) * r] as const; });
      return { lip: lipOf, top: Math.min(...lipOf.map(([x, z]) => heightAt(x, z))) + 14, bottom: ground };
    });
    const water = createWater([], springs, WATER);
    group.add(water.group);
    // La luna entra a plomo en el pozo.
    const shaft = new THREE.Mesh(turned([[1650, ground], [1150, ground + 4200], [900, ground + 6400]], 40, CENOTE.x, 0, CENOTE.z), livingLight(time, `float face = abs( dot( normalize( vSide ), normalize( vToEye ) ) ), dust = 0.7 + 0.5 * drift( vec2( vUv.x * 30.0, vUv.y * 7.0 - time * 0.05 ) );
  color = vec3( 0.55, 0.9, 0.74 ) * 0.03 * face * face * face * dust * smoothstep( 1.0, 0.35, vUv.y ) * smoothstep( 900.0, 4200.0, length( vToEye ) );`));
    shaft.renderOrder = 5;
    group.add(shaft);

    const wood = new Timber(HOLLOW_LAND, 72);
    FALLEN.forEach(({ from, to, radius }, n) => {
      const path = Array.from({ length: 13 }, (_, i) => { const [x, z] = along(from, to, i / 12); return new Vec3(x, heightAt(x, z), z); });
      // Un tronco no se dobla con el terreno: se apoya en lo más alto de sus dos mitades.
      const lean = (path[12].y - path[0].y) / 12, rest = Math.max(...path.map((p, i) => p.y - lean * i));
      path.forEach((p, i) => { p.y = rest + lean * i + radius * 0.45; });
      if (path.some((p) => clearance.blocks(p) || clearance.blocks(new Vec3(p.x, p.y + radius, p.z)))) return;
      wood.column(path, path.map((_, i) => radius * (1.12 - 0.035 * i)), { sides: 16, seed: n * 5.3, ribs: 0.1, caps: [true, true] });
      for (let i = 1; i < 12; i++) for (let k = 0; k < 3; k++) {
        const p = new Vec3().copy(path[i]);
        p.x += (random() - 0.5) * radius * 0.8; p.z += (random() - 0.5) * radius * 0.8; p.y += radius * 0.88;
        wood.tuft(p, 60 + 90 * random());
      }
      for (let i = 1; i < 12; i += 1) {
        const side = new Vec3(-(to[1] - from[1]), 0, to[0] - from[0]).normalize().scale(random() < 0.5 ? 1 : -1);
        wood.shelf(new Vec3().copy(path[i]).addScaled(side, radius * 0.96), side, 60 + 90 * random());
      }
    });
    STUMPS.forEach(({ x, z, radius, tall }, n) => {
      const floor = heightAt(x, z);
      if (clearance.blocks(new Vec3(x, floor + tall, z)) || clearance.blocks(new Vec3(x, floor + 200, z))) return;
      wood.column([-160, 0, tall * 0.2, tall * 0.5, tall * 0.8, tall].map((h) => new Vec3(x, floor + h, z)), [1.5, 1.42, 1.2, 1.04, 1, 0.98].map((k) => radius * k), { sides: 20, seed: n * 3.7 + 40, ribs: 0.24, count: 7, caps: [false, true] });
      for (let k = 0; k < 14; k++) {
        const a = random() * Math.PI * 2, out = new Vec3(Math.cos(a), 0, Math.sin(a));
        wood.shelf(new Vec3(x, floor + tall * (0.25 + 0.65 * random()), z).addScaled(out, radius * 1.02), out, 60 + 100 * random());
      }
    });
    group.add(wood.build(material));
    return { group, animate: (seconds, camera) => { time.value = seconds % 3600; water.animate(seconds, camera); } };
  },
};
