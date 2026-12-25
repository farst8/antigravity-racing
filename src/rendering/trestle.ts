import * as THREE from 'three';
import { Vec3, clamp } from '../math/vec3';
import type { Track, TrackFrame } from '../track/track';
import { createFrame } from '../track/track';
import type { TrackClearance } from './clearance';
import { strut } from './islands';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import { SLAB_DEPTH, WALL_WIDTH, point, roadHalf } from './roadShape';

const PAINT = 0xc4b094;
const SHADED = 0x8e7762;
const RUST = 0x7a3f28;
const BULB = 0xffc46a;

/** Separación entre caballetes y alto de cada piso. */
const BENT_EVERY = 760;
const STOREY = 430;
/** Lo que se abren las patas hacia abajo, y lo más que baja un caballete. */
const SPLAY = 0.12;
const DEEPEST = 4200;
/** Celosía bajo la losa: canto y paso. */
const TRUSS_DEPTH = 175;
const TRUSS_EVERY = 380;
/** Donde la calzada se cierra en tubo no hay losa de la que colgar nada. */
const ROUND = 0.4;
const CHUNKS = 10;

/**
 * Estructura de montaña rusa que sostiene la pista: caballetes de patas abiertas, arriostrados piso a piso, que bajan
 * hasta la roca, y una celosía continua bajo la losa con sus bombillas. Nada atraviesa otro tramo.
 * @param heightAt altura del terreno
 */
export function createTrestle(track: Track, clearance: TrackClearance, heightAt: (x: number, z: number) => number): THREE.Group {
  const group = new THREE.Group(), material = mixedMaterial({ side: THREE.DoubleSide }), f = createFrame(), g = createFrame();
  const chunks = Array.from({ length: CHUNKS }, () => ({ solid: new MeshBuilder(), glow: new MeshBuilder() }));
  const chunkAt = (s: number): (typeof chunks)[number] => chunks[Math.min(CHUNKS - 1, Math.floor((s / track.length) * CHUNKS))];
  /** Punto bajo la losa, a una fracción de su anchura. */
  const under = (frame: TrackFrame, s: number, side: number, depth: number): Vec3 => point(frame, side * (roadHalf(track, s, frame) + WALL_WIDTH), -SLAB_DEPTH - depth);

  const bents = Math.floor(track.length / BENT_EVERY);
  for (let i = 0; i < bents; i++) {
    const s = ((i + 0.5) * track.length) / bents;
    if (track.isLoop(s) || track.isGap(s) || track.sample(s, f).basis.up.y < 0.6 || Math.abs(f.bend) > ROUND) continue;
    const { solid, glow } = chunkAt(s), out = new Vec3(f.basis.left.x, 0, f.basis.left.z).normalize();
    // Las patas se abren si hay sitio; si no, bajan a plomo o más juntas.
    for (const [grip, splay] of [[0.86, SPLAY], [0.86, 0], [0.5, 0], [0.5, -0.05]] as const) {
      const heads = [1, -1].map((side) => under(f, s, side * grip, TRUSS_DEPTH)), feet = heads.map((head, k) => {
        const side = k ? -1 : 1, floor = heightAt(head.x, head.z), down = head.y - floor, foot = new Vec3().copy(head).addScaled(out, side * down * splay);
        foot.y = heightAt(foot.x, foot.z) - 30;
        return foot;
      });
      const drops = heads.map((head, k) => head.y - feet[k].y), drop = Math.max(...drops);
      // Si la roca de un lado queda por encima de la losa, esa pata subiría a través de la calzada.
      if (drop < 60 || Math.min(...drops) < -SLAB_DEPTH) break;
      if (drop > DEEPEST || heads.some((head, k) => clearance.crosses(head, feet[k], s))) continue;
      const storeys = clamp(Math.round(drop / STOREY), 1, 9), leg = (k: number, t: number): Vec3 => new Vec3().lerpVectors(heads[k], feet[k], t);
      for (const k of [0, 1]) {
        strut(solid, heads[k], feet[k], 46, PAINT);
        strut(solid, under(f, s, (k ? -1 : 1) * grip, 0), heads[k], 40, SHADED);
        // Zapata de hormigón y bombilla en la cabeza.
        const { x, y, z } = feet[k];
        solid.box((a, b, c) => new Vec3(x + (a - 0.5) * 130, y + (b ? 62 : -60), z + (c - 0.5) * 130), RUST);
        glow.box((a, b, c) => new Vec3(heads[k].x + (a - 0.5) * 58, heads[k].y - 40 - b * 16, heads[k].z + (c - 0.5) * 58), BULB);
      }
      for (let n = 0; n < storeys; n++) {
        const t0 = n / storeys, t1 = (n + 1) / storeys;
        if (n) strut(solid, leg(0, t0), leg(1, t0), 26, PAINT);
        strut(solid, leg(0, t0), leg(1, t1), 15, SHADED);
        strut(solid, leg(1, t0), leg(0, t1), 15, SHADED);
      }
      break;
    }
  }

  // Dos cordones inferiores unidos por un zigzag. Donde pasa otra pista justo debajo se interrumpe.
  const bays = Math.floor(track.length / TRUSS_EVERY);
  for (let i = 0; i < bays; i++) {
    const s0 = (i * track.length) / bays, s1 = ((i + 1) * track.length) / bays;
    if (track.isLoop(s0) || track.isLoop(s1) || track.gapAhead(s0, s1 - s0)) continue;
    track.sample(s0, f); track.sample(s1, g);
    if (Math.max(Math.abs(f.bend), Math.abs(g.bend)) > ROUND) continue;
    const { solid, glow } = chunkAt(s0);
    for (const side of [0.5, -0.5]) {
      const a = under(f, s0, side, TRUSS_DEPTH), b = under(g, s1, side, TRUSS_DEPTH);
      if (clearance.crosses(a, b, s0)) continue;
      strut(solid, a, b, 26, PAINT);
      strut(solid, under(f, s0, side, 0), new Vec3().lerpVectors(a, b, 0.5), 14, SHADED);
      strut(solid, new Vec3().lerpVectors(a, b, 0.5), under(g, s1, side, 0), 14, SHADED);
      for (const t of [0.25, 0.75]) {
        const p = new Vec3().lerpVectors(a, b, t);
        glow.box((x, y, z) => new Vec3(p.x + (x - 0.5) * 16, p.y - 30 + y * 16, p.z + (z - 0.5) * 16), BULB, BULB, false);
      }
    }
    strut(solid, under(f, s0, 0.5, TRUSS_DEPTH), under(f, s0, -0.5, TRUSS_DEPTH), 16, SHADED);
  }
  for (const { solid, glow } of chunks) if (!solid.isEmpty) group.add(new THREE.Mesh(solid.build({ glow }), material));
  return group;
}
