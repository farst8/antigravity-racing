import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { seededRandom } from '../../math/random';
import { Vec3, clamp } from '../../math/vec3';
import type { Track } from '../../track/track';
import { createFrame } from '../../track/track';
import type { TrackClearance } from '../clearance';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import { SLAB_DEPTH, WALL_WIDTH, point, roadHalf } from '../roadShape';
import type { JungleLand } from './land';

const EVERY = 980;
/** Lo más que baja un apoyo; más arriba la pista vuela sola. */
const DEEPEST = 5200;
const CHUNKS = 10;
/** Donde la sección se cierra en tubo no hay losa que sostener. */
const ROUND = 0.5;
const GRAIN = valueNoise(311);
const STONE = 0x6d7468;
const STONE_DARK = 0x454c44;

/** Tronco vivo de sección irregular que sigue una línea. */
export function trunk(m: MeshBuilder, path: readonly Vec3[], radii: readonly number[], sides: number, dark: THREE.Color, light: THREE.Color, seed: number): void {
  const tone = new THREE.Color(), rings = path.map((p, i) => {
    const along = new Vec3().subVectors(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
    const side = new Vec3().crossVectors(along, Math.abs(along.y) > 0.9 ? new Vec3(1, 0, 0) : new Vec3(0, 1, 0)).normalize(), other = new Vec3().crossVectors(side, along);
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2, r = radii[i] * (0.78 + 0.44 * GRAIN(k * 1.9 + seed, i * 0.6 + seed));
      return new Vec3().copy(p).addScaled(side, Math.cos(a) * r).addScaled(other, Math.sin(a) * r);
    });
  });
  for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < sides; k++) {
    const n = (k + 1) % sides;
    m.quad(rings[i][n], rings[i][k], rings[i + 1][k], rings[i + 1][n], tone.copy(dark).lerp(light, GRAIN(k * 2.3 + seed, i * 1.7)).getHex());
  }
}

/**
 * Lo que sostiene la pista: árboles vivos que se abren en horquilla bajo la losa, con las raíces agarradas al suelo, o pilares de sillares
 * con capitel. Ninguno atraviesa otro tramo. @param heightAt altura del terreno
 */
export function createStilts(track: Track, clearance: TrackClearance, heightAt: (x: number, z: number) => number, { stilts, foliage, seed }: JungleLand): THREE.Group {
  const group = new THREE.Group(), material = mixedMaterial({ side: THREE.DoubleSide }), f = createFrame(), random = seededRandom(seed + 77);
  const chunks = Array.from({ length: CHUNKS }, () => new MeshBuilder()), dark = new THREE.Color(foliage.bark), light = new THREE.Color(foliage.barkLight), count = Math.floor(track.length / EVERY);
  for (let i = 0; i < count; i++) {
    const s = ((i + 0.5) * track.length) / count;
    if (track.isLoop(s) || track.isGap(s) || track.isCovered(s) || track.sample(s, f).basis.up.y < 0.6 || Math.abs(f.bend) > ROUND) continue;
    const m = chunks[Math.min(CHUNKS - 1, Math.floor((s / track.length) * CHUNKS))], half = roadHalf(track, s, f) + WALL_WIDTH, under = (side: number, down: number): Vec3 => point(f, side * half, -SLAB_DEPTH - down);
    // El pie va por el centro; si por ahí cruza otro tramo, se prueba a cada lado.
    for (const shift of [0, 0.62, -0.62]) {
      const neck = under(shift, 0), floor = heightAt(neck.x, neck.z), drop = neck.y - floor;
      if (drop < 70 || drop > DEEPEST) break;
      const fork = new Vec3(neck.x, neck.y - clamp(drop * 0.4, 60, 330), neck.z), foot = new Vec3(neck.x, floor - 60, neck.z);
      if (clearance.crosses(neck, foot, s)) continue;
      if (stilts === 'wood') {
        const thick = clamp(46 + drop * 0.018, 50, 120), sway = (random() - 0.5) * thick * 1.6, mid = new Vec3().lerpVectors(fork, foot, 0.5);
        mid.x += sway; mid.z -= sway;
        trunk(m, [foot, new Vec3().lerpVectors(foot, mid, 0.25), mid, fork], [thick * 2.1, thick * 1.15, thick, thick * 1.1], 7, dark, light, i * 3.1);
        for (const side of shift ? [shift * 1.45, shift * 0.4] : [0.86, 0.36, -0.36, -0.86]) {
          // La punta se queda en la losa: más arriba asomaría por el asfalto.
          const end = under(side, thick * 0.26), bow = new Vec3().lerpVectors(fork, end, 0.55);
          bow.y -= Math.abs(side) * 60;
          trunk(m, [fork, bow, end], [thick * 0.72, thick * 0.5, thick * 0.32], 5, dark, light, i * 5.3 + side * 9);
        }
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + random(), out = thick * (3.4 + random() * 2.4), x = foot.x + Math.cos(a) * out, z = foot.z + Math.sin(a) * out;
          const elbow = new Vec3(foot.x + Math.cos(a) * out * 0.5, floor + thick * 0.5, foot.z + Math.sin(a) * out * 0.5), tip = new Vec3(x, heightAt(x, z) - 40, z);
          if (clearance.crosses(foot, elbow) || clearance.crosses(elbow, tip)) continue;
          trunk(m, [new Vec3(foot.x, floor + thick * 1.5, foot.z), elbow, tip], [thick * 0.6, thick * 0.42, thick * 0.18], 4, dark, light, k * 7 + i);
        }
      } else {
        const { left, forward } = f.basis, flat = Math.hypot(left.x, left.z) || 1, ahead = Math.hypot(forward.x, forward.z) || 1;
        const block = (y0: number, y1: number, w: number, d: number, color: number): void => m.box((a, b, c) => new Vec3(
          neck.x + (left.x / flat) * (a - 0.5) * w - (forward.x / ahead) * (c - 0.5) * d, b ? y1 : y0, neck.z + (left.z / flat) * (a - 0.5) * w - (forward.z / ahead) * (c - 0.5) * d), color);
        const top = neck.y - (Math.abs(left.y) * half * 0.8) / f.basis.up.y, base = floor - 60;
        block(top - 70, top - 8, half * 1.5, 210, STONE); block(top - 130, top - 70, half * 1.1, 180, STONE_DARK);
        const rows = clamp(Math.round((top - 130 - base) / 210), 1, 24), high = (top - 130 - base) / rows;
        for (let r = 0; r < rows; r++) { const wide = 1 + 0.5 * (1 - r / rows) ** 3 + (r % 2 ? 0.04 : 0); block(base + r * high, base + (r + 1) * high, 330 * wide, 150 * wide, r % 2 ? STONE : STONE_DARK); }
      }
      break;
    }
  }
  for (const m of chunks) if (!m.isEmpty) group.add(new THREE.Mesh(m.build(), material));
  return group;
}
