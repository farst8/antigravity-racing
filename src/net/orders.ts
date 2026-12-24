import type { DriveInput } from '../input/driveInput';
import { neutralInput } from '../input/driveInput';
import { clamp } from '../math/vec3';

/**
 * Las órdenes de un jugador en un paso, en 32 bits: es lo único que viaja por la red durante la carrera. Quien las da también corre con lo
 * que sale de empaquetarlas, para que en todos los equipos sean las mismas hasta la última cifra.
 */
const HELD = ['accelerate', 'brake', 'strafeLeft', 'strafeRight'] as const;
const PRESSED = ['acceleratePressed', 'boostPressed', 'strafeLeftPressed', 'strafeRightPressed', 'spinPressed'] as const;
const FLAGS = [...HELD, ...PRESSED] as const;
const LEVER = 127;
/** Las pulsaciones son de un solo paso: al suponer lo que hará otro no se repiten. */
const ONCE = PRESSED.reduce((bits, _, i) => bits | (1 << (HELD.length + i)), 0);

export const NO_ORDERS = 0;

export function pack(input: DriveInput): number {
  const lever = (value: number): number => Math.round(clamp(value, -1, 1) * LEVER) & 255;
  return FLAGS.reduce((bits, flag, i) => (input[flag] ? bits | (1 << i) : bits), (lever(input.steer) << 24) | (lever(input.pitch) << 16)) >>> 0;
}

/** Deja en `out` unas órdenes empaquetadas. */
export function unpack(orders: number, out: DriveInput): DriveInput {
  out.steer = (orders >> 24) / LEVER;
  out.pitch = ((orders << 8) >> 24) / LEVER;
  FLAGS.forEach((flag, i) => { out[flag] = (orders & (1 << i)) !== 0; });
  return out;
}

/** Lo que se supone que hará quien venía haciendo esto: lo mismo. */
export const keepGoing = (orders: number): number => (orders & ~ONCE) >>> 0;

export const blankOrders = (players: number): DriveInput[] => Array.from({ length: players }, neutralInput);
