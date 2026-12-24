import type { DriveInput } from '../input/driveInput';
import * as exact from '../math/exact';
import { Vec3, clamp } from '../math/vec3';
import * as C from '../physics/constants';
import type { Vehicle } from '../physics/vehicle';
import type { LeapPad, Track } from './track';
import { createFrame } from './track';

/** Distancia a la banda a la que deja de ocupar su carril y apunta ya al sitio de la caída. */
const AIM_FROM = 520;
/** Tramo final del vuelo en el que se endereza con la pista de llegada. */
const STRAIGHTEN = 1100;
const AIM_GAIN = 4;
/** Error de alcance, en unidades, que pide la palanca a tope. */
const RANGE_GAIN = 380;
const LONGEST_FLIGHT = 150;

/** Lo que queda de vuelo con el morro neutro hasta bajar `drop`, contando rozamiento y peso (racer.c, arrastre vertical 0,94). */
function flightRange(v: Vehicle, drop: number): number {
  let height = 0, climb = v.vel.y, steps = 0;
  for (; steps < LONGEST_FLIGHT && (height > drop || climb > 0); steps++) {
    height += climb;
    climb = climb * C.DRAG_VERTICAL - C.GRAVITY;
  }
  return exact.hypot(v.vel.x, v.vel.z) * steps;
}

/** Morro más alto con el que todavía se planea, como seno de su inclinación, y más bajo que hace falta. Con más, la nave se encabrita y se para. */
const GLIDE_NOSE = [-0.34, 0.3] as const;
const GLIDE_TRIES = 7;
const NOSE_GAIN = 12;

/** Lo que se vuela hasta bajar `drop` con el morro a esa inclinación: la nave acaba yendo casi hacia donde apunta. */
function glideRange({ vel, thrust }: Vehicle, nose: number, drop: number): number {
  const level = Math.sqrt(1 - nose * nose);
  let speed = exact.hypot(vel.x, vel.z), climb = vel.y, height = 0, distance = 0;
  for (let steps = 0; steps < LONGEST_FLIGHT; steps++) {
    // La velocidad se reparte entre el eje de la nave y el que va hacia su techo, que frena mucho más.
    const along = (speed * level + climb * nose) * C.DRAG_FORWARD, above = (climb * level - speed * nose) * C.DRAG_VERTICAL;
    speed = along * level - above * nose + thrust * level;
    climb = along * nose + above * level - C.GRAVITY;
    if (climb < 0 && height + climb < drop) return distance;
    height += climb;
    distance += speed;
  }
  return distance;
}

/** Vuelo largo: dónde poner la palanca para caer a esa distancia, `drop` más arriba o más abajo. */
export function glide(v: Vehicle, distance: number, drop: number): number {
  let [low, high] = GLIDE_NOSE as readonly [number, number];
  for (let i = 0; i < GLIDE_TRIES; i++) {
    const nose = (low + high) / 2;
    if (glideRange(v, nose, drop) < distance) low = nose; else high = nose;
  }
  return clamp((high - v.basis.forward.y) * NOSE_GAIN, -1, 1);
}

/** Pilota un atajo por el aire: apunta al tramo de llegada, mide el alcance con el morro y se endereza antes de caer. */
export class LeapPilot {
  private readonly there = createFrame();
  private readonly target = new Vec3();
  private readonly way = new Vec3();

  constructor(private readonly track: Track) {}

  /** Carril con el que acercarse a la banda. */
  static lane(pad: LeapPad): number { return pad.lateral * 0.8; }

  /** Corrige dirección y morro. Antes de llegar cerca de la banda no toca nada. @param aim sitio exacto de la caída */
  steer(v: Vehicle, pad: LeapPad, aim: { readonly s: number; readonly lateral: number }, input: DriveInput): void {
    const ahead = this.track.wrap(pad.start - v.s);
    if (!v.leaping && ahead > AIM_FROM && ahead < this.track.length / 2) return;
    const { there, target, way } = this;
    this.track.sample(aim.s, there);
    target.copy(there.pos).addScaled(there.basis.left, aim.lateral);
    way.subVectors(target, v.pos);
    const drop = way.y;
    way.y = 0;
    const distance = way.length();
    way.scale(1 / Math.max(1, distance));
    // Al final manda la dirección de la pista de llegada: caer cruzado es irse al muro.
    const late = clamp(1 - distance / STRAIGHTEN, 0, 1);
    way.lerpVectors(way, there.basis.forward, v.leaping ? late * late : 0);
    input.steer = clamp(-way.dot(v.basis.left) * AIM_GAIN * (way.dot(v.basis.forward) < 0 ? 10 : 1), -1, 1);
    input.strafeLeft = input.strafeRight = false;
    input.pitch = v.leaping ? clamp((distance - flightRange(v, drop)) / RANGE_GAIN, -1, 1) : 0;
  }
}
