import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { Vec3, lerp } from '../../math/vec3';
import type { Landmark } from '../../track/landmarks';
import type { Track } from '../../track/track';
import { createFrame } from '../../track/track';
import type { TrackClearance } from '../clearance';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import { PALETTE } from '../palette';
import { SLAB_DEPTH, WALL_WIDTH, point, roadHalf } from '../roadShape';
import { roofSpans } from './holloway';
import type { JungleLand } from './land';
import type { StoneTone } from './masonry';
import { Masonry } from './masonry';
import { trunk } from './stilts';

/** Alto del arco en el centro; las naves que vuelan un poco pasan por debajo. */
const CROWN = 350;
/** Y donde se pasa saltando. */
const CROWN_ALOFT = 800;
const LANTERNS = 7;
const CHAIN = 0x2a2620;
/** Lo más hondo a lo que baja un pilar de piedra. */
const REACH = 1400;

/**
 * Los pórticos de la selva: dos árboles que se inclinan uno hacia el otro y se abrazan por encima de la pista, con farolillos colgados.
 * A la izquierda, amarillos; a la derecha, azules, como los bordes.
 */
export function createBowers(track: Track, landmarks: readonly Landmark[], clearance: TrackClearance, { foliage, seed, flights = [], roofs = [] }: JungleLand): THREE.Mesh | null {
  const solid = new MeshBuilder(), glow = new MeshBuilder(), f = createFrame(), random = seededRandom(seed + 31), dark = new THREE.Color(foliage.bark), light = new THREE.Color(foliage.barkLight), leaf = new THREE.Color(), closed = roofSpans(track, roofs);
  for (const { s, kind } of landmarks) {
    // Donde la selva ya hace de techo no hacen falta más arcos.
    if ((kind !== 'arch' && kind !== 'billboard') || closed.some(({ start, end }) => s > start - 300 && s < end + 300)) continue;
    track.sample(s, f);
    const aloft = flights.some(([from, to]) => s > from * track.length && s < to * track.length), crown = aloft ? CROWN_ALOFT : CROWN, stout = aloft ? 1.7 : 1;
    const w = roadHalf(track, s, f) + WALL_WIDTH + 28 + 38 * stout;
    // Por dentro del arco no baja nada de esta altura sobre el borde de la calzada.
    const at = (t: number, lift = 0): Vec3 => point(f, Math.cos(Math.PI * t) * w * (1 + 0.1 * Math.sin(Math.PI * t)), crown * Math.sin(Math.PI * t) ** 0.6 - (t < 0.02 || t > 0.98 ? SLAB_DEPTH + 40 : 0) + lift);
    if (Array.from({ length: 11 }, (_, i) => at(i / 10)).some((p) => clearance.blocks(p, s))) continue;
    for (const side of [0, 1]) {
      const path: Vec3[] = [], radii: number[] = [], steps = 8, reach = 0.62;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * reach, p = at(side ? 1 - t : t, i > 5 ? 16 * (side ? 1 : -0.4) * (i - 5) : 0);
        // Los dos troncos se cruzan arriba, uno por delante del otro.
        p.addScaled(f.basis.forward, (side ? 1 : -1) * 20 * (i / steps));
        path.push(p);
        radii.push(lerp(38, 9, (i / steps) ** 0.8) * stout);
      }
      trunk(solid, path, radii, 6, dark, light, s * 0.01 + side * 7);
      // Matas en el arranque y sobre el lomo.
      for (let i = 1; i <= steps; i++) for (let k = 0; k < 4; k++) {
        const p = path[i], a = random() * Math.PI * 2, r = (26 + random() * 44) * stout, tip = point(f, 0, 0).copy(p).addScaled(f.basis.up, 14 + random() * 46).addScaled(f.basis.forward, Math.cos(a) * r).addScaled(f.basis.left, Math.sin(a) * r * 0.6);
        const base = new Vec3().copy(p).addScaled(f.basis.forward, -Math.sin(a) * 13), other = new Vec3().copy(p).addScaled(f.basis.forward, Math.sin(a) * 13).addScaled(f.basis.up, 5);
        solid.tri(base, other, tip, leaf.set(foliage.shade).lerp(new THREE.Color(k % 3 ? foliage.light : foliage.other), 0.35 + 0.5 * random()).getHex());
      }
    }
    for (let i = 0; i < LANTERNS; i++) {
      const t = 0.2 + (0.6 * i) / (LANTERNS - 1), top = at(t), drop = 26 + 20 * ((i * 7) % 3), size = i === 3 ? 0 : 9 * stout;
      if (!size) continue;
      const hang = (dx: number, dy: number, dz: number): Vec3 => new Vec3().copy(top).addScaled(f.basis.up, -dy).addScaled(f.basis.left, dx).addScaled(f.basis.forward, dz);
      solid.quad(hang(-1.2, 0, 0), hang(1.2, 0, 0), hang(1.2, drop, 0), hang(-1.2, drop, 0), CHAIN);
      // Farolillo de seis lados, más ancho por el medio.
      const rim = (k: number, r: number, down: number): Vec3 => hang(Math.cos((k / 6) * Math.PI * 2) * r, drop + down, Math.sin((k / 6) * Math.PI * 2) * r), color = t < 0.5 ? PALETTE.edgeLeft : PALETTE.edgeRight;
      for (let k = 0; k < 6; k++) {
        glow.quad(rim(k + 1, size * 0.55, 3), rim(k, size * 0.55, 3), rim(k, size, size), rim(k + 1, size, size), color);
        glow.quad(rim(k + 1, size, size), rim(k, size, size), rim(k, size * 0.5, size * 2.1), rim(k + 1, size * 0.5, size * 2.1), color);
        solid.tri(hang(0, drop - 5, 0), rim(k + 1, size * 0.75, 4), rim(k, size * 0.75, 4), CHAIN);
      }
    }
  }
  return solid.isEmpty ? null : new THREE.Mesh(solid.build({ glow }), mixedMaterial({ side: THREE.DoubleSide }));
}

/** Donde la selva se comió una ciudad, los pórticos son de piedra. @param heightAt altura del terreno */
export function createGates(track: Track, landmarks: readonly Landmark[], clearance: TrackClearance, heightAt: (x: number, z: number) => number, tones: StoneTone): THREE.Mesh | null {
  const work = new Masonry(tones), f = createFrame();
  for (const { s, kind } of landmarks) {
    if (kind !== 'arch' && kind !== 'billboard') continue;
    track.sample(s, f);
    const half = roadHalf(track, s, f) + WALL_WIDTH + 14, at = (side: number, up: number): Vec3 => { const p = point(f, side, 0); p.y += up; return p; }, feet = [1, -1].map((side) => at(side * (half + 62), 0));
    // Son derechas: en una curva con peralte, una jamba se metería en la calzada.
    if (track.isCovered(s) || Math.abs(f.bend) > 0.01 || Math.abs(f.basis.left.y) > 0.2) continue;
    // Los pilares llegan al suelo; si queda muy abajo, nacen de la propia losa.
    const drop = Math.max(...feet.map(({ x, y, z }) => y - heightAt(x, z))) + 60, foot = drop < REACH ? drop : SLAB_DEPTH + 90;
    if ([...feet, at(half, 350), at(0, 350), at(-half, 350)].some((p) => clearance.blocks(p, s)) || (drop < REACH && feet.some((p) => clearance.crosses(p, new Vec3(p.x, p.y - drop, p.z), s)))) continue;
    work.gate(at, f.basis.left, f.basis.forward, half, foot, [PALETTE.edgeLeft, PALETTE.edgeRight]);
  }
  return work.solid.isEmpty ? null : work.build();
}
