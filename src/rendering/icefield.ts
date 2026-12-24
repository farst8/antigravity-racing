import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { Vec3 } from '../math/vec3';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import type { Living } from './cityLife';
import { createBeacons } from './cityLife';
import { TrackClearance } from './clearance';
import type { Camp, Lights } from './glacierParts';
import { COLD, ICE_DEEP, ICE_LIGHT, blend, camp, createSlabs, peak, roadNear } from './glacierParts';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import { LIGHT_BLENDING } from './wetRoad';

/** Un ramillete de agujas de hielo que sale del lago. */
export interface Crystals { readonly x: number; readonly z: number; readonly radius: number; readonly tall: number }
/** Una montaña suelta. */
export interface Mountain { readonly x: number; readonly z: number; readonly radius: number }
/** Lo que hay en un glaciar sin coloso: el de las pistas generadas. */
export interface IcefieldPlan { readonly camps: readonly Camp[]; readonly crystals: readonly Crystals[]; readonly mountains: readonly Mountain[] }

const RANGE = 30;
const SIDES = 6;

/** Agujas de hielo de seis caras, vencidas hacia fuera, con las aristas encendidas y un charco de luz al pie. */
function cluster({ solid, glow, pools }: Lights, { x, z, radius, tall }: Crystals, y: number, random: () => number): void {
  const count = 7 + Math.floor(random() * 5), turn = random() * 6;
  for (let i = 0; i < count; i++) {
    // La primera, la más alta, va en el centro y casi derecha.
    const a = turn + (i / Math.max(1, count - 1)) * Math.PI * 2, out = i === 0 ? 0 : radius * (0.42 + random() * 0.5), long = tall * (i === 0 ? 1 : 0.34 + random() * 0.42), wide = long * (0.1 + random() * 0.05), lean = i === 0 ? 0.06 : 0.22 + random() * 0.4;
    const foot = new Vec3(x + Math.cos(a) * out, y - 80, z + Math.sin(a) * out), up = new Vec3(Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean));
    const u = new Vec3().crossVectors(up, new Vec3(-Math.sin(a), 0, Math.cos(a))).normalize(), v = new Vec3().crossVectors(up, u), spin = random();
    const at = (k: number, h: number, r: number): Vec3 => { const t = ((k + spin) / SIDES) * Math.PI * 2; return new Vec3().copy(foot).addScaled(up, long * h).addScaled(u, Math.cos(t) * wide * r).addScaled(v, Math.sin(t) * wide * r); };
    const tip = new Vec3().copy(foot).addScaled(up, long).addScaled(u, wide * 0.3 * (random() - 0.5)), lit = i % 3 === 0;
    for (let k = 0; k < SIDES; k++) {
      const shade = 0.18 + 0.62 * ((k * 5) % SIDES) / SIDES, low = blend(ICE_DEEP, ICE_LIGHT, shade * 0.6), high = blend(ICE_DEEP, ICE_LIGHT, 0.3 + shade * 0.7);
      solid.quad(at(k, 0, 1.12), at(k + 1, 0, 1.12), at(k + 1, 0.4, 1), at(k, 0.4, 1), low);
      solid.quad(at(k, 0.4, 1), at(k + 1, 0.4, 1), at(k + 1, 0.76, 0.86), at(k, 0.76, 0.86), high);
      solid.tri(at(k, 0.76, 0.86), at(k + 1, 0.76, 0.86), tip, k % 2 ? ICE_LIGHT : high);
      // Un filo de luz por arista, en las más grandes: de lejos dibujan la aguja contra el cielo.
      if (lit && k % 2 === 0) for (const [h0, r0, h1, r1] of [[0.05, 1.13, 0.4, 1.01], [0.4, 1.01, 0.76, 0.87]] as const) glow.quad(at(k - 0.03, h0, r0), at(k + 0.03, h0, r0), at(k + 0.03, h1, r1), at(k - 0.03, h1, r1), COLD);
    }
  }
  const center = new Vec3(x, y + 5, z), light = blend(0, COLD, 0.34), reach = radius * 2.4;
  for (let i = 0; i < 18; i++) {
    const p = (k: number): Vec3 => new Vec3(x + Math.cos((k / 18) * Math.PI * 2) * reach, y + 5, z + Math.sin((k / 18) * Math.PI * 2) * reach);
    pools.vertex(center, light); pools.vertex(p(i + 1), 0); pools.vertex(p(i), 0);
  }
}

/** Lago helado con agujas de hielo, campamentos y montañas, puestos alrededor de cualquier trazado. */
export function createIcefield(track: Track, bounds: THREE.Box2, { camps, crystals, mountains }: IcefieldPlan): Living {
  const ice = track.ground, group = new THREE.Group(), random = seededRandom(1187), clearance = new TrackClearance(track), f = createFrame();
  const solid = new MeshBuilder(), glow = new MeshBuilder(), pools = new MeshBuilder(), beacons: THREE.Vector3[] = [], lights: Lights = { solid, glow, pools, beacons };
  for (const spot of camps) camp(lights, spot, ice, random);
  for (const one of crystals) cluster(lights, one, ice, random);
  const metal = mixedMaterial();
  metal.defines = { ...metal.defines, HAZE: '0.7' };
  group.add(new THREE.Mesh(solid.build({ glow }), metal));
  const light = new THREE.Mesh(pools.build(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, ...LIGHT_BLENDING, depthWrite: false }));
  light.renderOrder = 1;
  group.add(light);

  // La cordillera del fondo, las montañas sueltas entre los tramos y las agujas de roca junto a la pista.
  const rocks = new MeshBuilder(), center = bounds.getCenter(new THREE.Vector2()), span = bounds.getSize(new THREE.Vector2());
  for (let i = 0; i < RANGE; i++) {
    const a = (i / RANGE) * Math.PI * 2 + random() * 0.16, k = 0.8 + random() * 0.24, radius = 1900 + random() * 1700, x = center.x + Math.cos(a) * span.x * k, z = center.y + Math.sin(a) * span.y * k;
    if (!roadNear(track, x, z, radius * 1.4 + 700)) peak(rocks, x, ice, z, radius, radius * (0.9 + random() * 0.75), random);
  }
  for (const { x, z, radius } of mountains) peak(rocks, x, ice, z, radius, radius * (1 + random() * 0.8), random);
  for (let i = 0, count = Math.min(90, Math.max(30, Math.round(track.length / 2200))); i < count; i++) {
    const s = random() * track.length, side = (random() < 0.5 ? 1 : -1) * (1500 + random() * 2600);
    track.sample(s, f);
    const x = f.pos.x + f.basis.left.x * side, z = f.pos.z + f.basis.left.z * side, r = 130 + random() * 260;
    if (camps.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 1900) || crystals.some((c) => Math.hypot(c.x - x, c.z - z) < c.radius + r + 300) || roadNear(track, x, z, r + 950)) continue;
    peak(rocks, x, ice, z, r, r * (1.5 + random() * 1.6), random);
  }
  const stone = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  stone.defines = { ...stone.defines, HAZE: '0.55' };
  const taken = (x: number, z: number): boolean => camps.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 1300) || crystals.some((c) => Math.hypot(c.x - x, c.z - z) < c.radius * 1.1);
  group.add(new THREE.Mesh(rocks.build(), stone), createSlabs([], taken, clearance, ice, bounds, random));

  const blinkers = createBeacons(beacons);
  group.add(blinkers.group);
  return { group, animate: (seconds) => blinkers.animate(seconds) };
}
