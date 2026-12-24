import * as THREE from 'three';
import { valueNoise } from '../math/noise';
import { Vec3, lerp } from '../math/vec3';
import type { Finger } from '../track/handCircuit';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import type { TrackClearance } from './clearance';
import { standBox, strut } from './islands';
import { MeshBuilder } from './meshBuilder';

export const STEEL = 0x55606e;
export const DARK = 0x222833;
const HAZARD = 0xc07a1e;
export const HUT = 0x9a4a2c;
export const AMBER = 0xffb050;
export const COLD = 0xa8f0ff;
export const ICE_LIGHT = 0x9cd4e6;
export const ICE_DEEP = 0x3f7f9c;
const ROCK = 0x1d2733;
export const SNOW = 0xb4d2de;
/** Losas de hielo levantadas, como mucho. */
const SLABS = 620;

/** Dónde va un campamento, en planta, y hacia dónde mira. */
export type Camp = readonly [x: number, z: number, facing: number];
export type Lights = { readonly solid: MeshBuilder; readonly glow: MeshBuilder; readonly pools: MeshBuilder; readonly beacons: THREE.Vector3[] };

const rough = valueNoise(91);
const tone = new THREE.Color(), white = new THREE.Color();
/** Mezcla de dos colores. */
export const blend = (a: number, b: number, t: number): number => tone.set(a).lerp(white.set(b), t).getHex();

/** Pico de roca y nieve: anillos quebrados que se estrechan, con la nieve en las repisas. */
export function peak(m: MeshBuilder, x: number, y: number, z: number, radius: number, tall: number, random: () => number): void {
  const sides = 11, rows = 6, seed = random() * 50, turn = random() * 6, leanX = (random() - 0.5) * radius * 0.5, leanZ = (random() - 0.5) * radius * 0.5;
  const ring = (r: number): Vec3[] => {
    const t = r / rows, wide = radius * (1 - t) ** 1.25;
    return Array.from({ length: sides }, (_, k) => {
      const a = turn - (k / sides) * Math.PI * 2, w = wide * (0.62 + 0.76 * rough(k * 1.15 + seed, r * 0.8 + seed));
      return new Vec3(x + Math.cos(a) * w + leanX * t, y - 60 + tall * t * (0.86 + 0.28 * rough(k * 1.7 + seed, r * 1.9)), z + Math.sin(a) * w + leanZ * t);
    });
  };
  const rings = Array.from({ length: rows }, (_, r) => ring(r)), top = new Vec3(x + leanX, y + tall * 1.02, z + leanZ), u = new Vec3(), v = new Vec3(), n = new Vec3();
  const shade = (a: Vec3, b: Vec3, c: Vec3): number => {
    n.crossVectors(u.subVectors(b, a), v.subVectors(c, a)).normalize();
    return blend(ROCK, SNOW, Math.min(1, Math.max(0, (n.y - 0.3) * 3.2) + 0.55 * Math.max(0, (a.y - y) / tall - 0.5)) * (0.75 + 0.25 * random()));
  };
  for (let r = 0; r + 1 < rows; r++) for (let k = 0; k < sides; k++) {
    const a = rings[r][k], b = rings[r][(k + 1) % sides], c = rings[r + 1][(k + 1) % sides], d = rings[r + 1][k];
    m.tri(a, b, c, shade(a, b, c));
    m.tri(a, c, d, shade(a, c, d));
  }
  for (let k = 0; k < sides; k++) { const a = rings[rows - 1][k], b = rings[rows - 1][(k + 1) % sides]; m.tri(a, b, top, shade(a, b, top)); }
}

/** Banquisa rota: losas de hielo levantadas donde el coloso atravesó el lago, y crestas de presión sueltas. */
export function createSlabs(fingers: readonly Finger[], busy: (x: number, z: number) => boolean, clearance: TrackClearance, ice: number, reach: THREE.Box2, random: () => number): THREE.InstancedMesh {
  const shape = new MeshBuilder(), corner = (i: 0 | 1, j: 0 | 1, k: 0 | 1): Vec3 => new Vec3((i - 0.5) * (j ? 0.72 : 1), j, (k - 0.5) * (j ? 0.6 : 1) + (j ? 0.12 : 0));
  shape.box(corner, 0xffffff, 0xffffff, false);
  const material = new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true, emissive: ICE_DEEP, emissiveIntensity: 0.12 });
  const mesh = new THREE.InstancedMesh(shape.build(), material, SLABS), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), lean = new THREE.Euler(), color = new THREE.Color();
  let count = 0;
  const put = (x: number, z: number, size: number, heading: number, tilt: number): void => {
    if (count >= SLABS || busy(x, z)) return;
    const tall = size * (0.5 + random() * 0.9);
    if ([0, 0.5, 1].some((t) => clearance.blocks(new Vec3(x, ice + tall * t, z)))) return;
    turn.setFromEuler(lean.set((random() - 0.5) * 0.5 + tilt, heading + (random() - 0.5) * 0.7, (random() - 0.5) * 0.6));
    mesh.setMatrixAt(count, m.compose(new THREE.Vector3(x, ice - size * 0.2, z), turn, new THREE.Vector3(size * (0.9 + random()), tall, size * (0.28 + random() * 0.4))));
    mesh.setColorAt(count++, color.set(ICE_DEEP).lerp(white.set(ICE_LIGHT), 0.25 + random() * 0.75));
  };
  // Al pie de cada dedo del coloso, si lo hay.
  for (const { x, z, lean: tilt, length, half } of fingers) for (let i = 0; i < 24; i++) {
    const a = (tilt * Math.PI) / 180, along = 500 + random() * (length - half - 600) * 0.6, side = (random() < 0.5 ? -1 : 1) * (345 + random() * 160);
    put(x + Math.cos(a) * side + Math.sin(a) * along, z + Math.sin(a) * side - Math.cos(a) * along, 70 + random() * 130, -a + Math.PI / 2, 0.5 * Math.sign(side));
  }
  // Crestas que cruzan el lago a quiebros.
  for (let i = 0; i < 26; i++) {
    let x = lerp(reach.min.x, reach.max.x, random()), z = lerp(reach.min.y, reach.max.y, random()), heading = random() * Math.PI * 2;
    for (let k = 0; k < 22; k++) {
      heading += (random() - 0.5) * 0.7;
      x += Math.cos(heading) * 130;
      z += Math.sin(heading) * 130;
      put(x, z, 60 + random() ** 2 * 260, -heading, 0.35);
    }
  }
  mesh.count = count;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Torre de perforación con su baliza. */
export function rig({ solid, glow, beacons }: Lights, x: number, y: number, z: number, tall: number): void {
  const w = tall * 0.12, foot = (i: number, h: number): Vec3 => { const k = 1 - 0.74 * h; return new Vec3(x + (i % 3 === 0 ? -w : w) * k, y + tall * h, z + (i < 2 ? -w : w) * k); };
  for (let i = 0; i < 4; i++) {
    strut(solid, foot(i, 0), foot(i, 1), 15, HAZARD);
    for (let r = 0; r < 5; r++) {
      strut(solid, foot(i, r / 5), foot((i + 1) % 4, (r + 1) / 5), 8, DARK);
      strut(solid, foot(i, (r + 1) / 5), foot((i + 1) % 4, (r + 1) / 5), 8, STEEL);
    }
  }
  standBox(solid, x, y, z, w * 3.2, 44, w * 2.6, DARK, STEEL);
  for (const h of [0.3, 0.62]) standBox(glow, x, y + tall * h, z, w * 2.1 * (1 - 0.74 * h), 7, w * 2.1 * (1 - 0.74 * h), AMBER);
  strut(solid, new Vec3(x, y + tall * 0.9, z), new Vec3(x, y, z), 18, 0xb8c2cc);
  beacons.push(new THREE.Vector3(x, y + tall + 24, z));
}

/** Campamento: naves de medio cañón con las ventanas encendidas, contenedores, orugas, focos y un helipuerto. */
export function camp({ solid, glow, pools, beacons }: Lights, [cx, cz, facing]: Camp, y: number, random: () => number): void {
  const c = Math.cos(facing), s = Math.sin(facing), at = (a: number, h: number, b: number): Vec3 => new Vec3(cx + a * c - b * s, y + h, cz + a * s + b * c);
  const block = (m: MeshBuilder, a: number, h: number, b: number, w: number, t: number, d: number, color: number, top = color): void => m.box((i, j, k) => at(a + (i - 0.5) * w, h + j * t, b + (k - 0.5) * d), color, top);
  const pool = (a: number, b: number, r: number, color: number): void => {
    const lit = tone.set(color).multiplyScalar(0.42).getHex();
    for (let i = 0; i < 12; i++) {
      const u = (i / 12) * Math.PI * 2, v = ((i + 1) / 12) * Math.PI * 2, mid = at(a, 5, b);
      pools.vertex(mid, lit); pools.vertex(at(a + Math.cos(v) * r, 5, b + Math.sin(v) * r), 0); pools.vertex(at(a + Math.cos(u) * r, 5, b + Math.sin(u) * r), 0);
    }
  };
  for (let i = 0; i < 4; i++) {
    const a = -620 + i * 380 + random() * 60, b = -260 + (i % 2) * 560, long = 360 + random() * 160, r = 92 + random() * 26, arc = 8, color = i % 3 === 1 ? 0x6b7480 : HUT;
    const rib = (k: number, end: number): Vec3 => at(a + Math.cos((k / arc) * Math.PI) * r, Math.sin((k / arc) * Math.PI) * r * 1.1, b + end * long / 2);
    for (let k = 0; k < arc; k++) {
      solid.quad(rib(k, 1), rib(k, -1), rib(k + 1, -1), rib(k + 1, 1), k > 2 && k < 5 ? SNOW : color);
      for (const end of [1, -1]) { const mid = at(a, 0, b + end * long / 2); if (end > 0) solid.tri(mid, rib(k, end), rib(k + 1, end), DARK); else solid.tri(mid, rib(k + 1, end), rib(k, end), DARK); }
    }
    for (const side of [1, -1]) for (let k = 0; k < 5; k++) block(glow, a + side * r * 0.985, 34, b - long * 0.36 + k * long * 0.18, 8, 22, 34, random() < 0.8 ? AMBER : COLD);
    for (const end of [1, -1]) block(glow, a, 12, b + end * (long / 2 + 2), 46, 62, 4, AMBER);
    pool(a, b + long / 2 + 110, 260, AMBER);
  }
  for (let i = 0; i < 9; i++) {
    const a = 420 + (i % 3) * 78, h = Math.floor(i / 3) * 58;
    if (h > 0 && random() < 0.4) continue;
    block(solid, a, h, 520 + random() * 12, 70, 56, 190, [0x2f6f82, HAZARD, 0x7a8490][i % 3], SNOW);
  }
  for (let i = 0; i < 3; i++) {
    // Orugas: cabina, caja y faros que alumbran la nieve.
    const a = -300 + i * 330 + random() * 80, b = 760 + random() * 120;
    for (const side of [-1, 1]) block(solid, a + side * 40, 0, b, 26, 30, 170, DARK);
    block(solid, a, 24, b - 40, 96, 74, 80, HAZARD, SNOW);
    block(solid, a, 24, b + 42, 90, 40, 76, STEEL);
    block(glow, a, 62, b - 82, 78, 22, 3, COLD);
    for (const side of [-1, 1]) block(glow, a + side * 30, 34, b - 83, 16, 10, 4, 0xffffff);
    pool(a, b - 270, 210, COLD);
  }
  // Helipuerto.
  for (let i = 0; i < 16; i++) { const u = (i / 16) * Math.PI * 2; block(glow, 900 + Math.cos(u) * 210, 14, -160 + Math.sin(u) * 210, 16, 8, 16, i % 4 ? AMBER : 0xff4030); }
  block(solid, 900, 0, -160, 470, 13, 470, DARK, 0x323b47);
  block(glow, 900, 14, -160, 26, 2, 170, 0xd8e4ea); block(glow, 850, 14, -160, 26, 2, 170, 0xd8e4ea); block(glow, 875, 14, -160, 60, 2, 26, 0xd8e4ea);
  for (const [a, b] of [[-820, 420], [0, 520], [640, 200]] as const) {
    strut(solid, at(a, 0, b), at(a, 420, b), 16, STEEL);
    block(solid, a, 410, b, 120, 40, 26, DARK);
    for (const side of [-1, 0, 1]) block(glow, a + side * 38, 416, b, 28, 26, 30, 0xfff0d0);
    pool(a, b, 520, AMBER);
  }
  beacons.push(new THREE.Vector3().copy(at(0, 440, 520) as unknown as THREE.Vector3));
  rig({ solid, glow, pools, beacons }, at(-1000, 0, -300).x, y, at(-1000, 0, -300).z, 900 + random() * 700);
}

/** Grúa de celosía plantada en la palma: mástil, brazo, contrapeso y gancho con foco. */
export function crane({ solid, glow, beacons }: Lights, x: number, y: number, z: number, tall: number, arm: number, heading: number): void {
  const w = 34, dx = Math.cos(heading), dz = Math.sin(heading), at = (along: number, h: number, side: number): Vec3 => new Vec3(x + dx * along - dz * side, y + h, z + dz * along + dx * side);
  const lattice = (from: (i: number) => Vec3, to: (i: number) => Vec3, bays: number): void => {
    for (let i = 0; i < 4; i++) {
      strut(solid, from(i), to(i), 12, HAZARD);
      for (let b = 0; b < bays; b++) strut(solid, new Vec3().lerpVectors(from(i), to(i), b / bays), new Vec3().lerpVectors(from((i + 1) % 4), to((i + 1) % 4), (b + 1) / bays), 7, STEEL);
    }
  };
  const square = (i: number): readonly [number, number] => [i % 3 === 0 ? -w : w, i < 2 ? -w : w];
  lattice((i) => at(square(i)[0], 0, square(i)[1]), (i) => at(square(i)[0], tall, square(i)[1]), Math.round(tall / 150));
  lattice((i) => at(0, tall + square(i)[0], square(i)[1]), (i) => at(arm, tall + square(i)[0] * 0.5, square(i)[1] * 0.5), Math.round(arm / 150));
  strut(solid, at(0, tall, 0), at(-arm * 0.32, tall, 0), 46, HAZARD);
  strut(solid, at(0, tall + 230, 0), at(arm * 0.86, tall + 20, 0), 6, DARK); strut(solid, at(0, tall + 230, 0), at(-arm * 0.3, tall + 20, 0), 6, DARK); strut(solid, at(0, tall, 0), at(0, tall + 235, 0), 22, STEEL);
  const back = at(-arm * 0.3, tall - 90, 0), cab = at(60, tall - 70, 0), hook = at(arm * 0.7, tall * 0.42, 0);
  standBox(solid, back.x, back.y, back.z, 120, 96, 120, DARK); standBox(solid, cab.x, cab.y, cab.z, 70, 60, 70, HAZARD); standBox(glow, cab.x, cab.y + 18, cab.z, 74, 26, 74, COLD);
  strut(solid, at(arm * 0.7, tall, 0), hook, 5, DARK);
  standBox(solid, hook.x, hook.y - 70, hook.z, 150, 66, 90, 0x7a8490); standBox(glow, hook.x, hook.y - 78, hook.z, 90, 7, 50, AMBER);
  for (const t of [0.25, 0.5, 0.95]) { const p = at(arm * t, tall - 40, 0); standBox(glow, p.x, p.y, p.z, 20, 10, 20, AMBER); }
  beacons.push(new THREE.Vector3(x, y + tall + 250, z), new THREE.Vector3(...((p: Vec3) => [p.x, p.y + 40, p.z] as const)(at(arm, tall, 0))));
}

/** ¿Pasa la pista a menos de `room` de este punto, en planta? */
export function roadNear(track: Track, x: number, z: number, room: number): boolean {
  const f = createFrame();
  for (let s = 0; s < track.length; s += 300) if (Math.hypot(track.sample(s, f).pos.x - x, f.pos.z - z) < room) return true;
  return false;
}
