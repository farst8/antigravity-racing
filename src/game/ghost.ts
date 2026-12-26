import { Basis, Vec3, clamp, lerp } from '../math/vec3';
import { RULES } from '../physics/rules';
import type { Vehicle } from '../physics/vehicle';
import { inService } from '../race/roster';
import type { ShipLook } from '../rendering/shipModel';
import { admitShip, designOfShip, frozen } from '../shipyard/fleet';
import { keyUnder } from './records';

/**
 * Fantasma del contrarreloj: la mejor carrera de cada pista, grabada para volver a correr contra ella. En el original se
 * guarda la posición de la nave cada dos pasos (racer.c, sGhostReplayRecordingBuffer); aquí va cada tres, con la postura y
 * la distancia recorrida, que sirve para saber en todo momento cuánto se le saca.
 */
const STRIDE = 3;
/** Seis minutos: una carrera más larga se queda sin fantasma (racer.c, gUnableToRecordGhost). */
const MAX_SAMPLES = (6 * 60 * 60) / STRIDE;
/** Bytes por muestra: posición y distancia en coma flotante, morro y techo en enteros cortos y el turbo en uno. */
const SAMPLE_BYTES = 4 * 4 + 6 * 2 + 1;
const UNIT = 32767;
/** Por debajo de esta altura la nave se ve paralela al asfalto, y así se graba (rendering/shipView.ts). */
const FLYING_HEIGHT = 18;
const FORMAT = 1;

/** Cómo está el fantasma en un instante. */
export interface GhostPose { readonly pos: Vec3; readonly basis: Basis; boosting: boolean }
export const createGhostPose = (): GhostPose => ({ pos: new Vec3(), basis: new Basis(), boosting: false });

interface Saved {
  readonly format: number; readonly steps: number; readonly laps: readonly number[]; readonly ship: number; readonly livery: number; readonly data: string;
  /** Con una nave del astillero, cómo era: puede haber cambiado desde entonces, o no estar ya. */
  readonly design?: { readonly code: string; readonly name: string };
}

function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

const fromBase64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Una carrera grabada. */
export class Ghost {
  private readonly view: DataView;
  private readonly count: number;
  /** Lo más lejos que había llegado en cada muestra: si alguna vez retrocedió, no cuenta. */
  private readonly reach: Float64Array;
  private readonly ends = [new Vec3(), new Vec3(), new Vec3(), new Vec3()] as const;
  private readonly next = new Basis();

  /** @param steps lo que duró; @param laps y cada vuelta; @param bytes las muestras, una cada tres pasos desde la salida */
  constructor(readonly steps: number, readonly laps: readonly number[], readonly look: ShipLook, private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.count = Math.floor(bytes.byteLength / SAMPLE_BYTES);
    this.reach = new Float64Array(this.count);
    let best = -Infinity;
    for (let i = 0; i < this.count; i++) this.reach[i] = best = Math.max(best, this.view.getFloat32(i * SAMPLE_BYTES + 12, true));
  }

  /** Dónde estaba al cabo de `clock` pasos, que pueden no ser enteros. Pasada la meta sigue recto con lo que llevaba. */
  at(clock: number, out: GhostPose): GhostPose {
    const last = this.count - 1, k = Math.max(0, clock / STRIDE), i = Math.min(Math.floor(k), last - 1), t = k - i;
    const [a, b, c, d] = this.ends;
    this.position(i, b);
    this.position(i + 1, c);
    if (t > 1) {
      out.pos.copy(c).addScaled(a.subVectors(c, b), t - 1);
    } else {
      // Curva que pasa por todas las muestras (Catmull-Rom): a 1.000 km/h hay 140 unidades entre dos, y a tramos rectos se notaría.
      if (i > 0) this.position(i - 1, a);
      else a.copy(b).scale(2).addScaled(c, -1);
      if (i + 2 <= last) this.position(i + 2, d);
      else d.copy(c).scale(2).addScaled(b, -1);
      const wa = t * (t * (2 - t) - 1), wb = t * t * (3 * t - 5) + 2, wc = t * (t * (4 - 3 * t) + 1), wd = t * t * (t - 1);
      out.pos.copy(a).scale(wa / 2).addScaled(b, wb / 2).addScaled(c, wc / 2).addScaled(d, wd / 2);
    }
    const { basis } = out, { next } = this, blend = clamp(t, 0, 1);
    this.posture(i, basis);
    this.posture(i + 1, next);
    basis.forward.lerpVectors(basis.forward, next.forward, blend);
    basis.up.lerpVectors(basis.up, next.up, blend);
    basis.orthonormalizeAroundUp();
    out.boosting = this.view.getUint8((blend < 0.5 ? i : i + 1) * SAMPLE_BYTES + 28) > 0;
    return out;
  }

  /** Pasos que tardó en llegar a esa distancia de la línea de salida. */
  timeAt(distance: number): number {
    const { reach, count } = this;
    if (distance >= reach[count - 1]) return this.steps;
    if (distance <= reach[0]) return 0;
    let low = 0, high = count - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (reach[middle] <= distance) low = middle;
      else high = middle;
    }
    return Math.min(this.steps, STRIDE * lerp(low, high, (distance - reach[low]) / Math.max(1e-6, reach[high] - reach[low])));
  }

  /** Pasos que se le sacan (negativo) o que saca él, con las vueltas que se lleven terminadas. */
  gapAfter(laps: readonly number[]): number {
    const total = (list: readonly number[]): number => list.reduce((sum, steps) => sum + steps, 0);
    return total(laps) - total(this.laps.slice(0, laps.length));
  }

  /**
   * ¿Se grabó en una pista que mide esto? La última muestra es de menos de tres pasos antes de la meta. No lo es si la pista de un código ha
   * cambiado desde entonces, y entonces el fantasma iría por fuera del asfalto.
   */
  ranOn(lapLength: number): boolean {
    const { reach, count, laps } = this, last = reach[count - 1], left = laps.length * lapLength - last;
    return left > -1 && left < 2 * (last - reach[count - 2]) + 50;
  }

  encode(): string {
    const { steps, laps, look: { ship, livery }, bytes } = this;
    return JSON.stringify({ format: FORMAT, steps, laps, ship, livery, design: designOfShip(ship) ?? undefined, data: toBase64(bytes) } satisfies Saved);
  }

  /** @param known si existe ese aspecto de nave. @returns nada si lo guardado no se entiende */
  static decode(text: string | null, known: (look: ShipLook) => boolean): Ghost | null {
    if (!text) return null;
    try {
      const { format, steps, laps, ship, livery, design, data } = JSON.parse(text) as Saved, bytes = fromBase64(data);
      const look = { ship: design ? admitShip(design.code, design.name) ?? -1 : inService(ship), livery };
      const sound = format === FORMAT && steps > 0 && Array.isArray(laps) && bytes.length >= 2 * SAMPLE_BYTES && bytes.length % SAMPLE_BYTES === 0 && known(look);
      return sound ? new Ghost(steps, laps, look, bytes) : null;
    } catch { return null; }
  }

  private position(i: number, out: Vec3): Vec3 {
    const { view } = this, o = i * SAMPLE_BYTES;
    return out.set(view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true));
  }

  private posture(i: number, { forward, up }: Basis): void {
    const { view } = this, o = i * SAMPLE_BYTES + 16, read = (k: number): number => view.getInt16(o + 2 * k, true) / UNIT;
    forward.set(read(0), read(1), read(2));
    up.set(read(3), read(4), read(5));
  }
}

/** Va grabando la carrera en curso. */
export class GhostRecorder {
  private readonly bytes = new Uint8Array(MAX_SAMPLES * SAMPLE_BYTES);
  private readonly view = new DataView(this.bytes.buffer);
  private readonly basis = new Basis();
  private count = 0;
  private broken = false;

  reset(): void {
    this.count = 0;
    this.broken = false;
  }

  /** Se llama en todos los pasos desde la salida, antes de darlos. @param clock pasos desde la salida */
  note(clock: number, v: Vehicle, distance: number): void {
    if (this.broken || clock % STRIDE !== 0) return;
    // Sin sitio, o sin haber visto la salida, esta carrera no deja fantasma.
    if (this.count >= MAX_SAMPLES || clock !== this.count * STRIDE) {
      this.broken = true;
      return;
    }
    const { view, basis } = this, { pos: { x, y, z } } = v;
    let o = this.count++ * SAMPLE_BYTES;
    for (const value of [x, y, z, distance]) {
      view.setFloat32(o, value, true);
      o += 4;
    }
    basis.copy(v.basis);
    if (v.height < FLYING_HEIGHT) {
      basis.up.copy(v.surface.basis.up);
      basis.orthonormalizeAroundUp();
    }
    for (const axis of [basis.forward, basis.up]) {
      for (const value of [axis.x, axis.y, axis.z]) {
        view.setInt16(o, Math.round(clamp(value, -1, 1) * UNIT), true);
        o += 2;
      }
    }
    view.setUint8(o, v.boosting ? 1 : 0);
  }

  /** La carrera ha terminado: su fantasma, si se ha podido grabar entera. */
  finish(steps: number, laps: readonly number[], look: ShipLook): Ghost | null {
    if (this.broken || this.count < 2) return null;
    // Se queda con la nave como era en esta carrera, haga lo que haga después su dueño con ella en el astillero.
    return new Ghost(steps, [...laps], { ship: frozen(look.ship), livery: look.livery }, this.bytes.slice(0, this.count * SAMPLE_BYTES));
  }
}

/** Con qué nombre se guarda el fantasma de una pista, a partir del de sus carreras. */
export const ghostKeyOf = (raceKey: string): string => `${raceKey}.fantasma`;

/** Borra los fantasmas guardados de una pista, los de todas las físicas, para dejar sitio a otros. */
export function forgetGhosts(raceKey: string): void {
  try { for (const rules of RULES) localStorage.removeItem(ghostKeyOf(keyUnder(raceKey, rules))); } catch { /* Tampoco se habían guardado. */ }
}

/** El fantasma guardado de una pista. */
export class GhostStore {
  best: Ghost | null;

  constructor(private readonly key: string, known: (look: ShipLook) => boolean) {
    let saved: string | null = null;
    try { saved = localStorage.getItem(key); } catch { /* Sin almacenamiento, el fantasma dura la sesión. */ }
    this.best = Ghost.decode(saved, known);
  }

  /** El que hay que perseguir en una pista que mide eso. Si es de otro trazado se olvida, para que valga el siguiente que se grabe. */
  on(lapLength: number): Ghost | null {
    if (this.best && !this.best.ranOn(lapLength)) this.best = null;
    return this.best;
  }

  /** Se queda con el más rápido. */
  offer(ghost: Ghost | null): void {
    if (!ghost || (this.best && ghost.steps >= this.best.steps)) return;
    this.best = ghost;
    try { localStorage.setItem(this.key, ghost.encode()); } catch { /* No cabe o no se puede: vale para esta sesión. */ }
  }
}
