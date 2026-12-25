import * as THREE from 'three';
import { valueNoise } from '../math/noise';
import { seededRandom } from '../math/random';
import { Vec3, lerp } from '../math/vec3';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import type { Living } from './cityLife';
import { createBeacons } from './cityLife';
import type { CanyonGround, Narrows, PathPoint, Sunlight } from './canyonTerrain';
import { raiseCanyon } from './canyonTerrain';
import { TrackClearance } from './clearance';
import { createTrestle } from './trestle';
import { standBox, strut } from './islands';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import type { Theme } from './palette';
import type { Flood } from './rock';
import type { Pool } from './monuments/monument';
import { RockBuilder, rockMaterials } from './rock';
import { lightFrom } from './sky';

/** Lo que el cañón le pone a una pista en sitios concretos de la vuelta, en fracción. */
export interface CanyonRocks {
  /** Arcos de roca: siempre en lo llano, lejos de los vuelos. */
  readonly arches: readonly number[];
  /** Desfiladeros, donde la pared se cierra hasta rozar la pista: sitio, alcance y cuánto se cierra. */
  readonly gorges: ReadonlyArray<readonly [at: number, reach: number, squeeze: number]>;
}
const SCARLET_ROCKS: CanyonRocks = {
  arches: [0.147, 0.216, 0.264, 0.4, 0.692, 0.826, 0.866, 0.929],
  gorges: [[0.15, 1500, 1.3], [0.225, 1300, 0.8], [0.265, 1100, 0.9], [0.4, 1500, 1.1], [0.69, 1500, 1.4], [0.826, 1500, 1.3], [0.9, 1500, 0.9]],
};
const LAMP_EVERY = 900;
/** Por encima de esto, sobre el río, aún da el sol. */
const LAMP_LIMIT = 2700;
const SODIUM = 0xffa04a;
const FLOOD_COLORS = [SODIUM, 0xff8a3c, SODIUM, 0x46c8d8, SODIUM, 0xff5a4a] as const;
const SPIRES = 90;
/** Calzada más ancha que esto: lo que se planta a los lados se aparta lo que sobre. */
const ROOMY = 430;
/** Más arriba de esto, una chimenea sería una aguja sin sentido. */
const SPIRE_MAX = 1700;
/** Alrededor de un claro no se levantan agujas que tapen lo que hay en él. */
const VIEW = 3000;
/** Focos alrededor de un lago de lava, y su color. */
const POOL_LIGHTS = 15;
const MAGMA = 0xff4a14;
const STEEL = 0x54433c;
const DARK = 0x2c211e;

const bumps = valueNoise(33);

/** Arco natural sobre la pista: un cordón de roca que sale del suelo a un lado y vuelve a él por el otro. */
function rockArch(rock: RockBuilder, track: Track, s: number, heightAt: CanyonGround['heightAt'], random: () => number): void {
  const f = track.sample(s, createFrame()), { left, forward } = f.basis;
  const wide = f.halfWidth + 330 + random() * 160, tall = 430 + random() * 170, lean = (random() - 0.5) * 340, seed = random() * 50;
  const foot = (side: number): number => Math.min(0, heightAt(f.pos.x + left.x * side * wide * 1.35, f.pos.z + left.z * side * wide * 1.35) - 120 - f.pos.y);
  const steps = 20, sides = 9, rings: Vec3[][] = [], bases = [foot(1), foot(-1)];
  for (let i = 0; i <= steps; i++) {
    // De pie a pie: las patas bajan rectas y el vano es media elipse.
    const t = i / steps, a = Math.PI * t, x = Math.cos(a) * wide * (1 + 0.35 * Math.abs(Math.cos(a)) ** 3), y = Math.sin(a) ** 0.62 * tall + bases[t < 0.5 ? 0 : 1] * Math.abs(Math.cos(a)) ** 5;
    const thick = lerp(120, 330, Math.abs(Math.cos(a)) ** 1.6), out = new Vec3(Math.cos(a), Math.sin(a) + 0.02, 0);
    rings.push(Array.from({ length: sides }, (_, k) => {
      const b = (k / sides) * Math.PI * 2, r = thick * (0.72 + 0.56 * bumps(i * 0.55 + seed, k * 0.8 + seed)), c = Math.cos(b) * r;
      // Hacia dentro del vano solo crece un poco: el hueco para las naves es fijo.
      const radial = c < 0 ? c * 0.42 : c;
      return new Vec3().copy(f.pos).addScaled(left, x + out.x * radial).addScaled(forward, Math.sin(b) * r * 1.15 + lean * (t - 0.5)).addScaled(new Vec3(0, 1, 0), y + out.y * radial);
    }));
  }
  for (let i = 0; i < steps; i++) for (let k = 0; k < sides; k++) {
    const n = (k + 1) % sides;
    rock.face([rings[i][k], rings[i][n], rings[i + 1][n], rings[i + 1][k]]);
  }
}

/** Chimenea de hadas: columna de capas que se estrecha y se ensancha, con una losa por sombrero. */
function spire(rock: RockBuilder, x: number, y: number, z: number, radius: number, tall: number, random: () => number): void {
  const sides = 7, rows = 8, seed = random() * 60, turn = random() * 6;
  const ring = (r: number): Vec3[] => {
    const t = r / rows, cap = r === rows ? 0.75 : r === rows - 1 ? 1.12 : 1;
    const wide = radius * lerp(1.5, 0.52, t ** 0.6) * cap * (0.8 + 0.42 * bumps(r * 1.7 + seed, seed));
    return Array.from({ length: sides }, (_, k) => {
      const a = turn - (k / sides) * Math.PI * 2, w = wide * (0.84 + 0.32 * bumps(k * 1.3 + seed, r * 0.5));
      return new Vec3(x + Math.cos(a) * w, y + tall * t, z + Math.sin(a) * w);
    });
  };
  const rings = Array.from({ length: rows + 1 }, (_, r) => ring(r));
  for (let r = 0; r < rows; r++) for (let k = 0; k < sides; k++) {
    const n = (k + 1) % sides;
    rock.face([rings[r][k], rings[r][n], rings[r + 1][n], rings[r + 1][k]]);
  }
  rock.face(rings[rows]);
}

/** Torre de perforación con su baliza, en un borde del cañón. */
function derrick(solid: MeshBuilder, glow: MeshBuilder, { x, y, z }: THREE.Vector3, tall: number, beacons: THREE.Vector3[]): void {
  const w = tall * 0.13, foot = (i: number, h: number): Vec3 => {
    const k = 1 - 0.72 * h;
    return new Vec3(x + (i % 3 === 0 ? -w : w) * k, y + tall * h, z + (i < 2 ? -w : w) * k);
  };
  for (let i = 0; i < 4; i++) {
    strut(solid, foot(i, 0), foot(i, 1), 15, STEEL);
    for (let r = 0; r < 4; r++) {
      strut(solid, foot(i, r / 4), foot((i + 1) % 4, (r + 1) / 4), 8, DARK);
      strut(solid, foot(i, (r + 1) / 4), foot((i + 1) % 4, (r + 1) / 4), 8, STEEL);
    }
  }
  standBox(solid, x, y, z, w * 3.4, 46, w * 2.6, DARK, STEEL);
  for (const side of [-1, 1]) standBox(glow, x + side * w * 1.1, y + 18, z + w * 1.32, 34, 16, 6, 0xffc070);
  standBox(glow, x, y + tall * 0.98, z, w * 0.7, 12, w * 0.7, SODIUM);
  beacons.push(new THREE.Vector3(x, y + tall + 24, z));
}

/** Teleféricos de mineral: cables tendidos de borde a borde, con vagonetas encendidas que van y vienen. */
function cableways(perches: readonly THREE.Vector3[], solid: MeshBuilder, clearance: TrackClearance, random: () => number): Living {
  const group = new THREE.Group(), lines: Array<{ readonly a: THREE.Vector3; readonly b: THREE.Vector3; readonly sag: number }> = [];
  for (let tries = 0; tries < 400 && lines.length < 6; tries++) {
    const a = perches[Math.floor(random() * perches.length)], b = perches[Math.floor(random() * perches.length)], d = a.distanceTo(b);
    if (d < 2600 || d > 5200 || Math.abs(a.y - b.y) > 700 || lines.some((l) => l.a.distanceTo(a) < 3000)) continue;
    // Ni el cable ni lo que cuelga de él, ni quien vuele por encima, deben encontrarse con la pista.
    const span = (t: number, dy: number): Vec3 => new Vec3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + 190 - 4 * d * 0.055 * t * (1 - t) + dy, a.z + (b.z - a.z) * t);
    if (Array.from({ length: 24 }, (_, i) => i / 24).some((t) => [-500, -120, 0].some((dy) => clearance.crosses(span(t, dy), span(t + 1 / 24, dy))))) continue;
    lines.push({ a: a.clone().setY(a.y + 190), b: b.clone().setY(b.y + 190), sag: d * 0.055 });
  }
  const at = ({ a, b, sag }: (typeof lines)[number], t: number, out: THREE.Vector3): THREE.Vector3 => {
    out.lerpVectors(a, b, t);
    out.y -= 4 * sag * t * (1 - t);
    return out;
  };
  const p = new THREE.Vector3(), q = new THREE.Vector3(), vec = (v: THREE.Vector3, dy = 0): Vec3 => new Vec3(v.x, v.y + dy, v.z);
  for (const line of lines) {
    for (const end of [line.a, line.b]) standBox(solid, end.x, end.y - 190, end.z, 60, 200, 60, STEEL, DARK);
    for (let i = 0; i < 18; i++) strut(solid, vec(at(line, i / 18, p)), vec(at(line, (i + 1) / 18, q)), 7, DARK);
  }
  const body = new MeshBuilder(), glow = new MeshBuilder();
  standBox(body, 0, -96, 0, 92, 56, 62, 0x6a3a22, STEEL); standBox(body, 0, -40, 0, 8, 40, 8, DARK); standBox(body, 0, -8, 0, 40, 12, 16, STEEL);
  for (const z of [-32, 32]) standBox(glow, 0, -84, z, 60, 24, 3, 0xffc070);
  standBox(glow, 0, -101, 0, 40, 5, 30, 0x8fe8f0);
  const cars = new THREE.InstancedMesh(body.build({ glow }), mixedMaterial(), lines.length * 4), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  cars.frustumCulled = false;
  group.add(cars);
  return {
    group,
    animate(seconds) {
      lines.forEach((line, i) => {
        turn.setFromAxisAngle(up, Math.atan2(line.a.z - line.b.z, line.b.x - line.a.x));
        for (let k = 0; k < 4; k++) {
          const t = (seconds * 0.022 + k / 4 + i * 0.13) % 1;
          cars.setMatrixAt(i * 4 + k, m.compose(at(line, t, p), turn, one));
        }
      });
      cars.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Sol y cielo sobre la roca. El sol se calcula algo más alto que el que se ve, para que las sombras no lo cubran todo. */
function sunlightOf(theme: Theme): Sunlight {
  const from = lightFrom(theme);
  return {
    toSun: new THREE.Vector3(from.x, 0.24, from.z).normalize(), sun: new THREE.Color(theme.sun).multiplyScalar(3.1),
    sky: new THREE.Color(theme.ambientTop).multiplyScalar(0.78), bounce: new THREE.Color(theme.ambientGround).multiplyScalar(0.6),
  };
}

/**
 * Cañón al atardecer: paredes por capas que se dan sombra, la estructura que sostiene la pista, arcos de roca sobre ella,
 * chimeneas, casas excavadas y minas en los bordes. @param level altura del río; @param rocks arcos y desfiladeros; @param pools claros en el fondo
 */
export function createCanyon(track: Track, path: readonly PathPoint[], level: number, theme: Theme, { arches, gorges } = SCARLET_ROCKS, pools: readonly Pool[] = []): Living {
  const group = new THREE.Group(), random = seededRandom(2027), f = createFrame(), floods: Flood[] = [], solid = new MeshBuilder(), glow = new MeshBuilder();
  const clearance = new TrackClearance(track);
  // Focos a los dos lados de los tramos hundidos, donde ya no llega el sol.
  const lamps: Flood[] = [], planned = Math.floor(track.length / LAMP_EVERY);
  for (let i = 0; i < planned; i++) {
    const { pos, halfWidth, basis: { left } } = track.sample(((i + 0.5) / planned) * track.length, f), side = i % 2 ? 1 : -1, out = side * (760 + random() * 380 + Math.max(0, halfWidth - ROOMY)), high = pos.y - level;
    if (high > LAMP_LIMIT || track.isLoop(((i + 0.5) / planned) * track.length)) continue;
    lamps.push({ at: new THREE.Vector3(pos.x + left.x * out, pos.y - 260 + random() * 420, pos.z + left.z * out), color: FLOOD_COLORS[i % FLOOD_COLORS.length], reach: 700 + random() * 460 });
  }
  floods.push(...lamps);
  // Y bajo cada arco, uno por pata.
  arches.forEach((at, i) => {
    const { pos, halfWidth, basis: { left } } = track.sample(at * track.length, f);
    for (const side of [1, -1]) floods.push({ at: new THREE.Vector3(pos.x + left.x * side * (halfWidth + 120), pos.y + 30, pos.z + left.z * side * (halfWidth + 120)), color: side > 0 ? SODIUM : i % 2 ? 0x46c8d8 : 0xff5a4a, reach: 430 });
  });
  // La lava alumbra las paredes que tiene alrededor.
  if (theme.floor === 'lava') {
    for (const { x, z, radius } of pools) for (let i = 0; i < POOL_LIGHTS; i++) {
      const turn = (i / POOL_LIGHTS) * Math.PI * 2;
      floods.push({ at: new THREE.Vector3(x + Math.cos(turn) * (radius + 420), level + 260, z + Math.sin(turn) * (radius + 420)), color: MAGMA, reach: 1500 });
    }
  }
  const narrows: Narrows[] = gorges.map(([at, reach, squeeze]) => { const { pos } = track.sample(at * track.length, f); return { x: pos.x, z: pos.z, reach, squeeze }; });
  const ground: CanyonGround = raiseCanyon(path, level, narrows, floods, sunlightOf(theme), pools), rocky = rockMaterials(theme.rock, theme.soil);
  for (const part of ground.rock) group.add(...part.build(rocky));

  const loose = new RockBuilder(floods, ground.light);
  for (const at of arches) rockArch(loose, track, at * track.length, ground.heightAt, random);
  for (let i = 0; i < SPIRES; i++) {
    const { pos, halfWidth, basis: { left } } = track.sample(random() * track.length, f), out = (random() < 0.5 ? 1 : -1) * (640 + random() ** 1.6 * 1100 + Math.max(0, halfWidth - ROOMY)), x = pos.x + left.x * out, z = pos.z + left.z * out;
    // En las cabeceras, apartarse de un lado puede acercar a otro tramo.
    if (path.some(([px, pz, , extra]) => Math.hypot(px - x, pz - z) < 600 + extra) || pools.some((p) => Math.hypot(p.x - x, p.z - z) < p.radius + VIEW)) continue;
    const base = ground.heightAt(x, z), tall = pos.y - base + 40 + (0.1 + random() * 1.1) * 520;
    if (tall < 200 || tall > SPIRE_MAX) continue;
    spire(loose, x, base - 40, z, 62 + random() * 96 + tall * 0.04, tall, random);
  }
  group.add(...loose.build(rocky), createTrestle(track, clearance, ground.heightAt));

  const beacons: THREE.Vector3[] = [], posts = ground.perches.filter((p) => random() < 0.5 && path.every(([x, z, , extra]) => Math.hypot(x - p.x, z - p.z) > 620 + extra)).slice(0, 30);
  posts.forEach((spot, i) => { if (i % 2 === 0) derrick(solid, glow, spot, 300 + random() * 300, beacons); else { standBox(solid, spot.x, spot.y, spot.z, 14, 170, 14, STEEL); beacons.push(new THREE.Vector3(spot.x, spot.y + 180, spot.z)); } });
  for (const { at, color } of lamps) {
    const base = ground.heightAt(at.x, at.z);
    // Los que han quedado dentro de la roca iluminan igual, pero no se dibujan.
    if (at.y < base + 20 || at.y - base > 900 || clearance.crosses(new Vec3(at.x, base, at.z), new Vec3(at.x, at.y + 40, at.z))) continue;
    standBox(solid, at.x, base - 20, at.z, 16, at.y - base, 16, STEEL);
    standBox(glow, at.x, at.y - 20, at.z, 62, 26, 62, color);
  }
  const cables = ground.perches.length > 8 ? cableways(ground.perches, solid, clearance, random) : null;
  group.add(new THREE.Mesh(solid.build({ glow }), mixedMaterial({ side: THREE.DoubleSide })));
  if (!ground.windows.isEmpty) {
    const panes = new THREE.MeshBasicMaterial({ vertexColors: true });
    panes.defines = { ...panes.defines, HAZE: '0.8' };
    group.add(new THREE.Mesh(ground.windows.build(), panes));
  }
  const parts: Array<{ readonly group: THREE.Group; animate(seconds: number, camera: THREE.Camera): void }> = [createBeacons(beacons)];
  if (cables) parts.push(cables);
  for (const part of parts) group.add(part.group);
  return { group, animate: (seconds, camera) => { for (const part of parts) part.animate(seconds, camera); } };
}
