import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { Vec3, lerp } from '../math/vec3';
import { HAND_FINGERS } from '../track/handCircuit';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import type { Living } from './cityLife';
import { createBeacons, createBlinkers } from './cityLife';
import { TrackClearance } from './clearance';
import type { Camp, Lights } from './glacierParts';
import { AMBER, COLD, DARK, HUT, SNOW, STEEL, camp, crane, createSlabs, peak, roadNear } from './glacierParts';
import { standBox, strut } from './islands';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import type { Titan } from './titan';
import { createTitan } from './titan';
import { LIGHT_BLENDING } from './wetRoad';

/** Campamentos de la excavación, en planta: siempre fuera de la mano. El último número es hacia dónde miran. */
const CAMPS: readonly Camp[] = [
  [-9700, 5200, 0.2], [-9100, -2400, 0.5], [10300, -3000, 2.6], [12900, 6400, 3.4], [7400, 13300, 4], [-7600, 13600, 5.4], [3600, -10600, 1.6], [-4600, -8700, 1.2],
];
const PEAKS = 26;

/** Guirnaldas de obra: cables de yema a yema, muy por encima de la pista, con sus bombillas. */
function festoons({ solid, glow }: Lights, tips: readonly Vec3[], clearance: TrackClearance): void {
  for (let i = 0; i + 1 < tips.length - 1; i++) {
    const a = tips[i], b = tips[i + 1], sag = 0.05 * new Vec3().subVectors(b, a).length(), n = 26;
    const at = (t: number): Vec3 => { const p = new Vec3().lerpVectors(a, b, t); p.y -= 4 * sag * t * (1 - t); return p; };
    if (Array.from({ length: n }, (_, k) => at(k / n)).some((p) => clearance.blocks(p))) continue;
    for (let k = 0; k < n; k++) {
      strut(solid, at(k / n), at((k + 1) / n), 9, DARK);
      if (k > 0) { const p = at(k / n); standBox(glow, p.x, p.y - 22, p.z, 14, 16, 14, AMBER); }
    }
  }
}

/** Focos fijos: haz de cada proyector, del suelo al dedo que alumbra. */
function createSpots(pairs: ReadonlyArray<readonly [Vec3, Vec3]>): THREE.Mesh {
  const m = new MeshBuilder(), sides = 10;
  for (const [from, to] of pairs) {
    const along = new Vec3().subVectors(to, from).normalize(), side = new Vec3().crossVectors(along, new Vec3(0, 1, 0)).normalize(), up = new Vec3().crossVectors(side, along);
    const ring = (p: Vec3, r: number, k: number): Vec3 => new Vec3().copy(p).addScaled(side, Math.cos((k / sides) * Math.PI * 2) * r).addScaled(up, Math.sin((k / sides) * Math.PI * 2) * r);
    for (const [near, far, light] of [[18, 260, 0x2a2214], [12, 120, 0x2e2718]] as const) for (let k = 0; k < sides; k++) m.gradient(ring(from, near, k), ring(to, far, k), ring(to, far, k + 1), ring(from, near, k + 1), light, 0);
  }
  const mesh = new THREE.Mesh(m.build(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, ...LIGHT_BLENDING, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false }));
  mesh.renderOrder = 2;
  return mesh;
}

export interface Glacier extends Living { readonly heightAt: Titan['heightAt'] }

/** Lago helado con el Titán caído, la excavación que lo rodea y las montañas. */
export function createGlacier(track: Track, bounds: THREE.Box2): Glacier {
  const ice = track.ground, group = new THREE.Group(), random = seededRandom(1204), clearance = new TrackClearance(track), f = createFrame();
  // Un proyector al pie de cada dedo, por fuera de la pista, y otros tres en la palma.
  const lamps = [[-8300, -900], [-3850, -7200], [-60, -8000], [4300, -8200], [8800, -5900], [13300, 1900]] as const;
  const targets = [[-6500, -1900], [-2300, -4300], [2050, -5300], [6500, -4200], [6500, -4200], [11000, 1300]] as const;
  const floods = targets.map(([x, z], i) => ({ at: new Vec3(lerp(x, lamps[i][0], 0.45), ice + 900, lerp(z, lamps[i][1], 0.45)), color: i % 3 === 2 ? COLD : AMBER, reach: 1500 }));
  floods.push({ at: new Vec3(-3300, ice + 1500, 4300), color: AMBER, reach: 1500 }, { at: new Vec3(3900, ice + 1700, 3300), color: AMBER, reach: 1500 }, { at: new Vec3(1300, ice + 1900, 13800), color: AMBER, reach: 1700 });
  const titan = createTitan(ice, floods);
  group.add(titan.group);

  const solid = new MeshBuilder(), glow = new MeshBuilder(), pools = new MeshBuilder(), beacons: THREE.Vector3[] = [], lights: Lights = { solid, glow, pools, beacons };
  for (const spot of CAMPS) camp(lights, spot, ice, random);
  const palmAt = (x: number, z: number): number => titan.heightAt(x, z) ?? ice;
  for (const [x, z, tall, arm, heading] of [[-3000, 4000, 1500, 1500, 0.55], [3700, 4700, 1750, 1650, 2.7], [1500, 9000, 1350, 1300, 4.4]] as const) crane(lights, x, palmAt(x, z) - 40, z, tall, arm, heading);
  // Casetas y barandillas de luz sobre la palma, para que se vea lo grande que es.
  for (const [x, z] of [[-3500, 4700], [3000, 4000], [-2100, 8300], [2700, 8300], [-1700, 3300], [4600, 6700]] as const) {
    const y = palmAt(x, z);
    standBox(solid, x, y, z, 190, 70, 100, HUT, SNOW); standBox(glow, x, y + 30, z, 194, 20, 70, AMBER); standBox(solid, x + 150, y, z + 60, 70, 56, 150, 0x2f6f82, SNOW);
    strut(solid, new Vec3(x - 150, y, z), new Vec3(x - 150, y + 260, z), 10, STEEL); standBox(glow, x - 150, y + 250, z, 44, 18, 30, 0xfff0d0);
  }
  festoons(lights, titan.tips, clearance);
  for (const { x, y, z } of titan.tips) { strut(solid, new Vec3(x, y - 60, z), new Vec3(x, y + 190, z), 14, STEEL); beacons.push(new THREE.Vector3(x, y + 205, z)); }
  const spots = lamps.map(([x, z], i): readonly [Vec3, Vec3] => {
    standBox(solid, x, ice, z, 130, 60, 130, DARK, STEEL); standBox(glow, x, ice + 60, z, 70, 34, 70, 0xfff0d0);
    return [new Vec3(x, ice + 80, z), new Vec3(targets[i][0], titan.tips[Math.min(i, 5) === 5 ? 4 : Math.min(i, 3)].y - 300, targets[i][1])];
  });
  // Los haces no deben cruzar la carretera a la altura de la vista.
  group.add(createSpots(spots.filter(([from, to]) => !clearance.crosses(from, to))));

  const metal = mixedMaterial();
  metal.defines = { ...metal.defines, HAZE: '0.7' };
  group.add(new THREE.Mesh(solid.build({ glow }), metal));
  const light = new THREE.Mesh(pools.build(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, ...LIGHT_BLENDING, depthWrite: false }));
  light.renderOrder = 1;
  group.add(light);

  const rocks = new MeshBuilder(), center = bounds.getCenter(new THREE.Vector2()), span = bounds.getSize(new THREE.Vector2());
  for (let i = 0; i < PEAKS; i++) {
    const a = (i / PEAKS) * Math.PI * 2 + random() * 0.16, near = i % 3 === 0, k = near ? 0.6 + random() * 0.08 : 0.78 + random() * 0.24, radius = near ? 900 + random() * 700 : 1900 + random() * 1700;
    peak(rocks, center.x + Math.cos(a) * span.x * k, ice, center.y + Math.sin(a) * span.y * k, radius, radius * (0.9 + random() * 0.75), random);
  }
  // Agujas sueltas entre los picos y la pista.
  for (let i = 0; i < 40; i++) {
    const s = random() * track.length, side = (random() < 0.5 ? 1 : -1) * (1500 + random() * 2600);
    track.sample(s, f);
    const x = f.pos.x + f.basis.left.x * side, z = f.pos.z + f.basis.left.z * side, r = 130 + random() * 260;
    if (titan.heightAt(x, z) !== null || CAMPS.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 1900) || roadNear(track, x, z, r + 950)) continue;
    peak(rocks, x, ice, z, r, r * (1.5 + random() * 1.6), random);
  }
  const stone = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  stone.defines = { ...stone.defines, HAZE: '0.55' };
  group.add(new THREE.Mesh(rocks.build(), stone), createSlabs(HAND_FINGERS, (x, z) => titan.heightAt(x, z) !== null, clearance, ice, bounds, random));

  const blinkers = [createBeacons(beacons), createBlinkers(titan.tips.map(({ x, y, z }) => new THREE.Vector3(x, y + 60, z)), 'vec3( 0.5, 1.0, 0.92 )', 120000, 0.2, '0.35 + 0.65 * smoothstep( 0.0, 0.3, beat ) * smoothstep( 0.9, 0.4, beat )')];
  for (const { group: lit } of blinkers) group.add(lit);
  return { group, heightAt: titan.heightAt, animate: (seconds, camera) => { titan.animate(seconds, camera); for (const part of blinkers) part.animate(seconds); } };
}
