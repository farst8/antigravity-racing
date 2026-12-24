import type { CameraPose } from '../camera/chaseCamera';
import type { Lens } from '../camera/lens';
import type { Basis } from '../math/vec3';
import { Vec3, clamp } from '../math/vec3';

/** Lo que ocupa la pantalla voladora desde su centro, sin escalar: hasta la antena, hasta la cámara de abajo y hasta las luces de las turbinas. */
export const TALL = 108;
export const DEEP = 94;
export const WIDE = 200;

/** Tamaño y distancia a la nave que tiene donde cabe entera de sobra. */
export const SIZE = 0.86;
export const AHEAD = 330;
/** Lo más cerca que se pone de la nave, y lo que deja libre sobre el asfalto. */
const NEAR = 52;
const CLEAR = 13;
/** Parte de la imagen que puede ocupar a lo ancho, y altura máxima, de -1 a 1: el resto es margen para el balanceo. */
const FILL = 0.86;
const TOP = 0.92;
/** Tamaño aparente que no se pasa nunca: el que tiene con la cámara normal y su sitio de siempre. */
const LOOK = SIZE / (AHEAD + 105);
const MIN_SIZE = 0.12;

/** Dónde y cómo de grande se pone: distancia por delante de la nave, altura sobre el asfalto y escala. */
export interface Place { ahead: number; above: number; size: number }

const axis = new Vec3(), gap = new Vec3();

/**
 * Encuadra la pantalla de la salida para que un jugador la vea entera. En una vista apaisada, como la de pantalla partida arriba y
 * abajo, el horizonte queda pegado al borde de arriba: allí no basta con alejarla, así que se hace pequeña y se acerca a la nave.
 * @param pose cámara de persecución en reposo; @param ground asfalto bajo la nave; @param basis ejes de la pista en ese punto
 */
export function frameStart({ eye, target }: CameraPose, { tanX, tanY, shift }: Lens, ground: Vec3, { forward, up }: Basis, out: Place): Place {
  gap.subVectors(ground, eye);
  const behind = Math.max(0, gap.dot(forward)), height = -gap.dot(up);
  axis.subVectors(target, eye).normalize();
  // Pendiente, respecto a la pista, del rayo que pasa por la altura máxima permitida.
  const rise = Math.tan(Math.atan((TOP + shift) * tanY) + Math.asin(clamp(axis.dot(up), -1, 1)));
  const look = Math.min(LOOK, (FILL * tanX) / WIDE), slack = look * (TALL + DEEP) - rise, room = height - CLEAR;
  // Lo más lejos que se puede poner sin asomar por arriba con el tamaño aparente de siempre.
  const reach = clamp(slack > 0 ? room / slack : Infinity, behind + NEAR, Math.max(behind + NEAR, SIZE / look));
  out.size = clamp(Math.min(look * reach, (room + reach * rise) / (TALL + DEEP)), MIN_SIZE, SIZE);
  out.ahead = reach - behind;
  out.above = CLEAR + DEEP * out.size;
  return out;
}
