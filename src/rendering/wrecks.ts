import * as THREE from 'three';
import { Vec3, clamp } from '../math/vec3';
import { WRECK_DRAG, WRECK_PACE } from '../physics/constants';
import type { Vehicle } from '../physics/vehicle';
import type { Track, TrackFrame } from '../track/track';
import { Track as Surface, createFrame } from '../track/track';
import type { Effects } from './effects';
import type { Spot } from './nearest';
import { nearest } from './nearest';
import { roadHalf } from './roadShape';
import type { ShipLook } from './shipModel';
import { keyOf, scaleOf, shipGeometry } from './shipModel';
import type { ShipView } from './shipView';
import type { WreckMaterial } from './shipView';
import { wreckMaterial } from './shipView';
import type { WreckPiece } from './wreckModel';
import { buildWreck } from './wreckModel';

/** Naves destruidas que se conservan en la pista a la vez, y trozos de cada una. */
const WRECKS = 10;
const PIECES = 3;
/** Movimiento de los restos: gravedad, rebote y rozamiento por paso, en unidades de la pista. */
const GRAVITY = 0.42;
const BOUNCE = 0.34;
/** Golpe mínimo contra el suelo para rebotar; por debajo, el trozo ya se arrastra. */
const THUD = 2.2;
const AIR_DRAG = 0.996;
const SPIN_DRAG = 0.95;
const WALL_BOUNCE = 0.4;
/** Empujón hacia el arcén: los restos no deben quedarse en mitad de la trazada. */
const ASIDE = 0.03;
const STOPPED = 0.25;
const VISIBLE_DISTANCE = 9000;
const SHADOW_DISTANCE = 2600;
/** Distancia a la que se calculan humo, fuego y chispas, y pasos que dura el fuego vivo. */
const SMOKE_DISTANCE = 3800;
const FIRE_STEPS = 420;
const VOID_DEPTH = 900;

interface Body {
  readonly mesh: THREE.Mesh;
  readonly shadow: THREE.Object3D;
  used: boolean;
  s: number; lateral: number; height: number;
  /** Velocidad a lo largo de la pista, hacia la izquierda y hacia arriba. */
  along: number; across: number; climb: number;
  /** Giro respecto a la superficie, y velocidad de giro alrededor de sus tres ejes. */
  readonly turn: THREE.Quaternion;
  readonly spin: THREE.Vector3;
  rest: number; radius: number;
  falling: boolean;
  readonly pos: Vec3; readonly before: Vec3;
  readonly pose: THREE.Quaternion; readonly poseBefore: THREE.Quaternion;
  readonly up: Vec3; readonly forward: Vec3;
}
interface Wreck { readonly bodies: readonly Body[]; readonly material: WreckMaterial; ship: number; age: number }

const geometries = new Map<string, WreckPiece[]>();

/** Restos de una nave pintada; se calculan una vez. */
function wreckOf(look: ShipLook): WreckPiece[] {
  const key = `${keyOf(look.ship)}.${look.livery}.${look.size ?? 1}`, scale = scaleOf(look);
  let pieces = geometries.get(key);
  if (!pieces) {
    // El destrozo está ajustado al tamaño con que se modelaron las naves; después se lleva a escala de carrera.
    const whole = shipGeometry(look).clone().scale(1 / scale, 1 / scale, 1 / scale);
    pieces = buildWreck(whole, look.ship * 31 + look.livery).map(({ geometry, x, y, z, rest }) => ({
      geometry: geometry.scale(scale, scale, scale), x: x * scale, y: y * scale, z: z * scale, rest: rest * scale,
    }));
    whole.dispose();
    geometries.set(key, pieces);
  }
  return pieces;
}

/**
 * Restos de las naves destruidas. Se mueven en coordenadas de la pista, así que se arrastran siguiendo las curvas y
 * los peraltes, rebotan en los muros y se paran en el arcén, donde siguen humeando. Son solo imagen: no estorban.
 */
export class Wrecks {
  readonly group = new THREE.Group();
  private readonly wrecks: readonly Wreck[];
  private next = 0;
  private readonly frame = createFrame();
  private readonly left = new Vec3();
  private readonly at = new Vec3();
  private readonly wind = new Vec3();
  private readonly matrix = new THREE.Matrix4();
  private readonly surface = new THREE.Quaternion();
  private readonly delta = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();
  private readonly level = new THREE.Vector3();
  private readonly x = new THREE.Vector3();
  private readonly y = new THREE.Vector3();
  private readonly z = new THREE.Vector3();

  constructor(private readonly track: Track, private readonly looks: readonly ShipLook[]) {
    const [sample] = wreckOf(looks[0]);
    this.wrecks = Array.from({ length: WRECKS }, () => {
      const material = wreckMaterial();
      return { ship: -1, age: 0, material,
      bodies: Array.from({ length: PIECES }, () => {
        const mesh = new THREE.Mesh(sample.geometry, material);
        mesh.visible = false;
        this.group.add(mesh);
        return {
          mesh, shadow: new THREE.Object3D(), used: false, s: 0, lateral: 0, height: 0, along: 0, across: 0, climb: 0,
          turn: new THREE.Quaternion(), spin: new THREE.Vector3(), rest: 5, radius: 10, falling: false,
          pos: new Vec3(), before: new Vec3(), pose: new THREE.Quaternion(), poseBefore: new THREE.Quaternion(),
          up: new Vec3(0, 1, 0), forward: new Vec3(0, 0, -1),
        };
      }),
      };
    });
  }

  /** Calcula de antemano los restos de todas las naves: hacerlo en plena explosión se notaría. */
  prepare(): void { for (const look of this.looks) wreckOf(look); }

  get shadows(): THREE.Object3D[] { return this.wrecks.flatMap((w) => w.bodies.map((b) => b.shadow)); }

  clear(): void {
    for (const w of this.wrecks) {
      w.ship = -1;
      for (const b of w.bodies) b.used = b.mesh.visible = b.shadow.visible = false;
    }
  }

  /** Quita los restos de una nave que al final no se había perdido. */
  remove(ship: number): void {
    for (const w of this.wrecks) {
      if (w.ship !== ship) continue;
      w.ship = -1;
      for (const b of w.bodies) b.used = b.mesh.visible = b.shadow.visible = false;
    }
  }

  /** Casco de una nave destruida, para que la cámara lo siga. */
  hullOf(ship: number): { readonly pos: Vec3; readonly up: Vec3; readonly forward: Vec3; readonly lateral: number } | null {
    return this.wrecks.find((w) => w.ship === ship && w.bodies[0].used)?.bodies[0] ?? null;
  }

  /** Cambia una nave por sus restos, con la misma postura y la misma inercia. */
  spawn(ship: number, v: Vehicle, view: ShipView): void {
    const w = this.wrecks[this.next], pieces = wreckOf(this.looks[ship]);
    this.next = (this.next + 1) % WRECKS;
    w.ship = ship;
    w.age = 0;
    const { surface, finalVel } = v, { forward, left, up } = surface.basis, pace = finalVel.dot(forward);
    this.surface.setFromRotationMatrix(this.matrix.makeBasis(this.x.set(-left.x, -left.y, -left.z), this.y.set(up.x, up.y, up.z), this.z.set(-forward.x, -forward.y, -forward.z)));
    w.bodies.forEach((b, i) => {
      const piece = pieces[i];
      b.used = b.mesh.visible = piece !== undefined;
      b.shadow.visible = false;
      if (!piece) return;
      b.mesh.geometry = piece.geometry;
      const { geometry } = piece;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      b.radius = Math.min(24, geometry.boundingSphere?.radius ?? 12);
      b.rest = piece.rest;
      b.falling = false;
      b.turn.copy(this.surface).invert().multiply(view.group.quaternion).multiply(view.attitude);
      // Sitio del trozo en la nave, ya girada: x derecha, y arriba, z atrás.
      this.axis.set(piece.x, piece.y, piece.z).applyQuaternion(b.turn);
      b.s = surface.s - this.axis.z;
      b.lateral = surface.lateral - this.axis.x;
      b.height = Math.max(b.rest, surface.height + this.axis.y);
      const kick = i === 0 ? 0.35 : 1, outward = i === 1 ? -Math.sign(this.axis.x || 1) : Math.random() - 0.5;
      // El casco sale siempre igual: la carrera cuenta con ello para saber si llega a la meta.
      b.along = i === 0 ? pace * WRECK_PACE : pace * (0.75 + 0.25 * Math.random()) + (Math.random() - 0.3) * 5;
      b.across = finalVel.dot(left) * 0.6 + outward * (2 + 3.5 * Math.random()) * kick;
      b.climb = 2.6 + (i === 0 ? 4.75 : 3 + 3.5 * Math.random()) * kick;
      const whirl = i === 0 ? 0.07 : 0.24;
      b.spin.set((Math.random() - 0.5) * 2 * whirl, (Math.random() - 0.5) * 2 * whirl + (i === 0 ? 0.12 * Math.sign(Math.random() - 0.5) : 0), (Math.random() - 0.5) * 2.6 * whirl);
      this.place(b);
      b.before.copy(b.pos);
      b.poseBefore.copy(b.pose);
    });
  }

  /** @param eyes posición de las cámaras: lejos de todas no hace falta echar humo */
  step(effects: Effects, eyes: readonly Spot[]): void {
    for (const w of this.wrecks) {
      if (w.ship < 0) continue;
      w.age++;
      w.material.fire.value = Math.max(0, 1 - w.age / FIRE_STEPS);
      w.bodies.forEach((b, i) => {
        if (!b.used) return;
        b.before.copy(b.pos);
        b.poseBefore.copy(b.pose);
        const near = nearest(b.pos, eyes) < SMOKE_DISTANCE;
        this.move(b, near ? effects : null);
        if (!near) return;
        this.at.copy(b.pos).addScaled(b.up, b.rest * 0.5);
        this.wind.copy(b.pos).addScaled(b.before, -1);
        effects.smolder(this.at, b.up, this.wind, b.radius, Math.max(0, 1 - w.age / (FIRE_STEPS * (i === 0 ? 1 : 0.45))), w.age + i * 3);
      });
    }
  }

  draw(viewer: THREE.Vector3, t: number): void {
    for (const w of this.wrecks) for (const b of w.bodies) {
      if (!b.used) continue;
      const { mesh, shadow } = b;
      this.at.lerpVectors(b.before, b.pos, t);
      const distance = Math.hypot(this.at.x - viewer.x, this.at.y - viewer.y, this.at.z - viewer.z);
      mesh.visible = distance < VISIBLE_DISTANCE;
      shadow.visible = distance < SHADOW_DISTANCE && !b.falling;
      if (!mesh.visible) continue;
      mesh.position.set(this.at.x, this.at.y, this.at.z);
      mesh.quaternion.slerpQuaternions(b.poseBefore, b.pose, t);
      if (!shadow.visible) continue;
      const drop = b.height - 1, { up, forward } = b;
      shadow.position.set(this.at.x - up.x * drop, this.at.y - up.y * drop, this.at.z - up.z * drop);
      this.y.set(forward.x, forward.y, forward.z);
      this.z.set(up.x, up.y, up.z);
      shadow.quaternion.setFromRotationMatrix(this.matrix.makeBasis(this.x.crossVectors(this.y, this.z), this.y, this.z));
      shadow.scale.setScalar(b.radius / 22 / (1 + drop * 0.008));
    }
  }

  private move(b: Body, effects: Effects | null): void {
    const f = this.track.sample(b.s, this.frame), resting = Math.abs(b.along) + Math.abs(b.across) + Math.abs(b.climb) < STOPPED;
    if (resting && b.height <= b.rest && !b.falling) {
      this.settle(b, 0.06);
      this.place(b);
      return;
    }
    b.s = this.track.wrap(b.s + b.along / Math.max(0.3, 1 - f.curvature * b.lateral));
    b.lateral += b.across;
    b.height += b.climb;
    b.climb -= GRAVITY;
    this.collide(b, f, effects);

    if (b.height <= b.rest && !b.falling) {
      const impact = -b.climb;
      b.height = b.rest;
      b.climb = impact > THUD ? impact * BOUNCE : 0;
      if (impact > THUD) {
        // Cada golpe contra el suelo cambia el giro.
        b.spin.x += (Math.random() - 0.5) * 0.05 * impact;
        b.spin.z += (Math.random() - 0.5) * 0.06 * impact;
        this.place(b);
        effects?.scrape(b.pos, b.up, b.forward, b.along, clamp(impact / 7, 0.3, 1));
      } else if (Math.abs(b.along) > 3) {
        effects?.scrape(b.pos, b.up, b.forward, b.along, 0.16);
      }
      b.along *= WRECK_DRAG;
      b.across = b.across * WRECK_DRAG + Math.sign(b.lateral || 1) * ASIDE * Math.min(1, Math.abs(b.along) / 4);
      b.spin.multiplyScalar(SPIN_DRAG);
      if (Math.abs(b.along) < 9) this.settle(b, 0.05);
      if (Math.abs(b.along) < 0.3) { b.along = 0; b.across *= 0.8; }
    } else {
      b.along *= AIR_DRAG;
    }
    const rate = b.spin.length();
    if (rate > 1e-4) b.turn.premultiply(this.delta.setFromAxisAngle(this.axis.copy(b.spin).divideScalar(rate), rate));
    b.turn.normalize();
    this.place(b);
    if (b.falling && b.height < -VOID_DEPTH) b.used = b.mesh.visible = b.shadow.visible = false;
  }

  /** Muros, y vacío donde no los hay. */
  private collide(b: Body, f: TrackFrame, effects: Effects | null): void {
    if (Math.abs(f.bend) > Math.PI * 1.4 || b.falling) return;
    if (this.track.isOpen(b.s)) {
      if (Math.abs(b.lateral) > f.halfWidth) b.falling = true;
      return;
    }
    const limit = roadHalf(this.track, b.s, f) - b.radius * 0.55, side = Math.sign(b.lateral);
    if (Math.abs(b.lateral) <= limit) return;
    b.lateral = side * limit;
    if (b.across * side <= 0) return;
    if (Math.abs(b.across) > 0.8) effects?.scrape(b.pos, b.up, b.forward, b.along, clamp(Math.abs(b.across) / 6, 0.3, 1));
    b.across *= -WALL_BOUNCE;
    b.along *= 0.9;
    b.spin.y += side * 0.03 * Math.min(6, Math.abs(b.along)) * 0.4;
  }

  /** Lleva el trozo a apoyarse plano, del derecho o del revés, según cómo haya caído. */
  private settle(b: Body, rate: number): void {
    this.y.set(0, 1, 0).applyQuaternion(b.turn);
    this.delta.setFromUnitVectors(this.y, this.level.set(0, this.y.y >= 0 ? 1 : -1, 0));
    this.surface.identity().slerp(this.delta, rate);
    b.turn.premultiply(this.surface);
  }

  /** Pasa de coordenadas de la pista al mundo. */
  private place(b: Body): void {
    const f = this.track.sample(b.s, this.frame), angle = (f.bend / (2 * f.halfWidth)) * b.lateral, { forward, left, up } = f.basis;
    Surface.sectionPoint(f, b.lateral, b.height, b.pos);
    this.left.set(0, 0, 0).addScaled(left, Math.cos(angle)).addScaled(up, Math.sin(angle));
    b.up.crossVectors(forward, this.left);
    b.forward.copy(forward);
    const l = this.left;
    this.matrix.makeBasis(this.x.set(-l.x, -l.y, -l.z), this.y.set(b.up.x, b.up.y, b.up.z), this.z.set(-forward.x, -forward.y, -forward.z));
    b.pose.setFromRotationMatrix(this.matrix).multiply(b.turn);
  }
}
