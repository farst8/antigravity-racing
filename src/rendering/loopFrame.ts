import * as THREE from 'three';
import { Vec3 } from '../math/vec3';
import type { Landmark } from '../track/landmarks';
import type { Track, TrackFrame } from '../track/track';
import { createFrame } from '../track/track';
import { TrackClearance } from './clearance';
import { strut } from './islands';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import { PALETTE } from './palette';
import { SLAB_DEPTH, WALL_WIDTH, point, roadHalf } from './roadShape';
import type { TrackDetail } from './trackDetail';

/** Aspecto de la estructura: acero, luces alternas de las costillas y, si lo lleva, el ocho luminoso del centro. */
export interface LoopLook { readonly steel: number; readonly dark: number; readonly lights: readonly [number, number]; readonly sign: number | null }
export const NEON_LOOP: LoopLook = { steel: 0x2a303d, dark: 0x141822, lights: [0x43d9e8, 0xff3f8e], sign: 0xff3f8e };
/** Montaña rusa del cañón: acero pintado de claro y bombillas. */
export const COASTER_LOOP: LoopLook = { steel: 0xb9a58e, dark: 0x7d6656, lights: [0xffc46a, 0xffc46a], sign: null };
/** Costilla: un arco por debajo de la pista, abierto por arriba para que se vea la ciudad. Su radio, más allá del muro. */
const RIB_GAP = 230;
const RIB_DEPTH = 58;
const RIB_THICK = 50;
const RIB_SIDES = 22;
/** Medio ángulo que abarca, desde el punto más bajo. */
const RIB_SPAN = 2.05;
/** Torres que sostienen el looping: separación del borde y fracciones de la vuelta en que se agarran. */
const TOWER_GAP = 520;
const TOWER_WIDTH = 210;
/** Ocho luminoso que gira en el centro, en proporción al radio. */
const EIGHT_HEIGHT = 0.72;
const EIGHT_WIDTH = 0.42;
const EIGHT_SPEED = 0.22;

/** Curva en forma de ocho, de pie. */
class Eight extends THREE.Curve<THREE.Vector3> {
  constructor(private readonly half: number, private readonly wide: number, private readonly bulge: number) { super(); }
  getPoint(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    const a = t * Math.PI * 2;
    // Los dos trazos se separan en el cruce para que uno pase por delante del otro.
    return out.set(Math.sin(2 * a) * this.wide, Math.cos(a) * this.half, Math.sin(a) * this.bulge);
  }
}

/** Todo lo que sostiene y adorna los loopings: costillas, raíles, torres y, en la ciudad, un gran ocho de luz en el centro. */
export function createLoopFrames(track: Track, landmarks: readonly Landmark[], ground: number, look: LoopLook): TrackDetail {
  const { steel, dark, lights: [light, other] } = look;
  const group = new THREE.Group(), a = createFrame(), b = createFrame(), spinning: THREE.Object3D[] = [];
  const clearance = new TrackClearance(track);
  const material = mixedMaterial({ side: THREE.DoubleSide });
  for (const { start, length } of track.zones.loops) {
    const solid = new MeshBuilder(), glow = new MeshBuilder();
    /** Punto de una costilla: `angle` desde lo más bajo hacia la izquierda. */
    const at = (f: TrackFrame, angle: number, r: number): Vec3 =>
      new Vec3().copy(f.pos).addScaled(f.basis.up, 60 - Math.cos(angle) * r).addScaled(f.basis.left, Math.sin(angle) * r);
    /** Radio de las costillas: el mismo en todo el looping, según su parte más ancha. */
    let ribRadius = 0;
    for (let s = start; s <= start + length; s += 200) ribRadius = Math.max(ribRadius, roadHalf(track, s, track.sample(s, a)) + WALL_WIDTH + RIB_GAP);
    // Abajo, la entrada y la salida van una al lado de la otra: ahí no cabe una costilla sin atravesar la otra calzada.
    const ribs = landmarks.filter(({ s, kind }) => {
      if (kind !== 'rib' || track.wrap(s - start) > length + 1) return false;
      track.sample(s, a);
      return !Array.from({ length: RIB_SIDES + 1 }, (_, i) => at(a, (i / RIB_SIDES - 0.5) * 2 * RIB_SPAN, ribRadius + RIB_THICK)).some((p) => clearance.blocks(p, s));
    });
    ribs.forEach(({ s }, n) => {
      track.sample(s, a); track.sample(s + RIB_DEPTH, b);
      const angle = (i: number): number => (i / RIB_SIDES - 0.5) * 2 * RIB_SPAN, tone = n % 2 ? other : light;
      for (let i = 0; i < RIB_SIDES; i++) {
        const broad = i % 5 === 0 ? 22 : 0;
        solid.box((x, y, z) => at(z ? a : b, angle(i + (x ? 0 : 1)), ribRadius + (y ? RIB_THICK + broad : 0)), i % 2 ? steel : dark);
        const lamp = (f: TrackFrame, r0: number, r1: number, color: number): void =>
          glow.quad(at(f, angle(i + 0.06), r0), at(f, angle(i + 0.94), r0), at(f, angle(i + 0.94), r1), at(f, angle(i + 0.06), r1), color);
        lamp(a, ribRadius + 14, ribRadius + 28, tone);
        lamp(b, ribRadius + 14, ribRadius + 28, tone);
        // Neón por la cara de fuera: dibuja el looping en el cielo visto desde el resto de la pista.
        glow.quad(at(a, angle(i + 0.1), ribRadius + RIB_THICK + 24), at(b, angle(i + 0.1), ribRadius + RIB_THICK + 24), at(b, angle(i + 0.9), ribRadius + RIB_THICK + 24), at(a, angle(i + 0.9), ribRadius + RIB_THICK + 24), tone);
      }
      // Puntas encendidas y brazos hasta la losa.
      const w = roadHalf(track, s, a) + WALL_WIDTH + 8;
      for (const side of [1, -1]) {
        const tip = at(a, side * RIB_SPAN, ribRadius + 25);
        strut(glow, tip, at(b, side * RIB_SPAN, ribRadius + 25), 40, side > 0 ? PALETTE.edgeLeft : PALETTE.edgeRight);
        for (const f of [a, b]) {
          strut(solid, point(f, side * w, -20), at(f, side * 1.25, ribRadius + 10), 24, steel);
          strut(solid, point(f, side * w * 0.5, -SLAB_DEPTH), at(f, side * 0.5, ribRadius + 10), 18, dark);
        }
      }
    });
    // Cuatro raíles que atan las costillas por fuera, uno de ellos encendido de punta a punta.
    const bays = Math.round(length / 160);
    for (let i = 0; i < bays; i++) {
      track.sample(start + (i * length) / bays, a); track.sample(start + ((i + 1) * length) / bays, b);
      const rail = (angle: number, r: number, thick: number, out: MeshBuilder, color: number): void => {
        const from = at(a, angle, r), to = at(b, angle, r);
        if (!clearance.crosses(from, to, start + (i * length) / bays)) strut(out, from, to, thick, color);
      };
      for (const angle of [-1.1, -0.36, 0.36, 1.1]) rail(angle, ribRadius + 34, 30, solid, steel);
      for (const [angle, color] of [[-1.1, light], [1.1, other]] as const) if (i % 5 !== 4) rail(angle, ribRadius + 58, 9, glow, color);
    }

    // Centro y plano del looping, y torres a los dos lados.
    const low = track.sample(start, a).pos.y;
    let high = low;
    const middle = new Vec3(), n = 60;
    for (let i = 0; i <= n; i++) {
      track.sample(start + (i * length) / n, a);
      high = Math.max(high, a.pos.y);
    }
    let top = 0, bestY = -Infinity;
    for (let s = start; s < start + length; s += 25) if (track.sample(s, a).pos.y > bestY) { bestY = a.pos.y; top = s; }
    track.sample(top, a);
    const radius = 1 / a.rise;
    middle.copy(a.pos).addScaled(a.basis.up, radius);
    const forward = new Vec3(a.basis.forward.x, 0, a.basis.forward.z).normalize(), left = new Vec3(a.basis.left.x, 0, a.basis.left.z).normalize();
    const reach = roadHalf(track, top, a) + TOWER_GAP + Math.abs(new Vec3().subVectors(track.sample(start + length, b).pos, track.sample(start, a).pos).dot(left)) / 2;
    for (const side of [1, -1]) for (const end of [1, -1]) {
      const foot = new Vec3().copy(middle).addScaled(left, side * (reach + 260)).addScaled(forward, end * radius * 1.35), head = new Vec3().copy(middle).addScaled(left, side * reach).addScaled(forward, end * radius * 0.62);
      foot.y = ground; head.y = high + 320;
      const levels = 13, leg = (k: number): Vec3 => new Vec3().lerpVectors(foot, head, k / levels);
      for (let k = 0; k < levels; k++) {
        const from = leg(k), to = leg(k + 1), size = (t: number): number => TOWER_WIDTH * (1 - (0.45 * t) / levels);
        const corner = (p: Vec3, w: number, i: number, j: number): Vec3 => new Vec3().copy(p).addScaled(forward, (i - 0.5) * w).addScaled(left, (j - 0.5) * w);
        for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
          strut(solid, corner(from, size(k), i, j), corner(to, size(k + 1), i, j), 38, steel);
          const ni = j ? (i ? 0 : 0) : 1, nj = i ? 1 : 0;
          strut(solid, corner(from, size(k), i, j), corner(to, size(k + 1), ni === i && nj === j ? 1 - i : ni, nj), 16, dark);
        }
        solid.box((x, y, z) => { const p = corner(to, size(k + 1) + 40, x, z); p.y += y ? 14 : -14; return p; }, dark);
        if (k % 2) glow.box((x, y, z) => { const p = corner(to, size(k + 1) + 46, x, z); p.y += y ? 5 : -5; return p; }, end > 0 ? other : light);
      }
      // Tirantes de la torre a las costillas que le quedan cerca.
      for (const { s } of ribs) {
        track.sample(s, b);
        const across = b.pos.y < low + 500 ? 0 : Math.sign(new Vec3().subVectors(b.pos, middle).dot(forward)) === end ? 1 : 0;
        if (!across) continue;
        const grip = at(b, 1.1 * (b.basis.left.dot(left) > 0 ? side : -side), ribRadius + 34), k = Math.min(1, Math.max(0, (grip.y - ground) / (head.y - ground)));
        const anchor = new Vec3().lerpVectors(foot, head, k);
        if (!clearance.crosses(grip, anchor, s)) strut(solid, grip, anchor, 26, steel);
      }
    }
    // Puente que une las cabezas de las torres por encima.
    for (const side of [1, -1]) {
      const p = (end: number): Vec3 => { const v = new Vec3().copy(middle).addScaled(left, side * reach).addScaled(forward, end * radius * 0.62); v.y = high + 300; return v; };
      strut(solid, p(1), p(-1), 70, steel);
      strut(glow, p(0.96).addScaled(left, side * 40), p(-0.96).addScaled(left, side * 40), 12, light);
    }
    group.add(new THREE.Mesh(solid.build({ glow }), material));

    if (look.sign === null) continue;
    // El ocho: un tubo blanco dentro de un halo que se suma al cielo.
    const sign = new THREE.Group(), curve = new Eight(radius * EIGHT_HEIGHT, radius * EIGHT_WIDTH, 90);
    const halo = new THREE.MeshBasicMaterial({ color: look.sign, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    sign.add(
      new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 26, 8, true), new THREE.MeshBasicMaterial({ color: 0xffd9ea, fog: false })),
      new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 58, 10, true), halo), new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 100, 10, true), halo));
    sign.position.set(middle.x, middle.y, middle.z);
    spinning.push(sign);
    group.add(sign);
  }
  return { group, animate: (seconds) => { for (const sign of spinning) sign.rotation.y = seconds * EIGHT_SPEED; } };
}
