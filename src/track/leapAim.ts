import * as exact from '../math/exact';
import { KMH_PER_UNIT } from '../physics/constants';
import { BALANCED, computeStats } from '../physics/machine';
import { Vehicle } from '../physics/vehicle';
import { Autopilot } from './autopilot';
import { LeapPilot } from './leapPilot';
import type { LeapLanding, LeapPad, Track } from './track';
import { createFrame, isClosedSection } from './track';

/** Hasta dónde se busca por la pista, a partir de la banda, y cada cuánto. */
const SEARCH = [1500, 11000] as const, STEP = 150;
/** Lo que se vuela en línea recta: por debajo se pasa de largo y por encima no se llega (medido con la nave equilibrada, de 700 a 1100 km/h). */
const FLIGHT = [1500, 3500] as const;
/** Vuelo que sale bien casi a cualquier velocidad. */
const HANDY = 2350;
/** Lo que hay que ahorrarse de pista para que sea un atajo. */
const SAVING = 450;
/** Coseno de lo que se puede apartar el vuelo del rumbo de la salida, y del de la llegada: unos 52 grados. */
const ASIDE = 0.62;
/** Escalón que se salva: hacia arriba y hacia abajo. */
const CLIMB = 160, DROP = 1500;
/** Donde se cae hay que poder seguir: pista poco ladeada y casi recta, durante un trecho. */
const LEVEL = 0.86, CALM = 1 / 1500, RUN_OUT = 700;
/** Sitios que se prueban volando, de los mejores que da el plano. */
const TRIES = 5;
/** Velocidades a las que se prueba, en km/h. La segunda tiene que salir bien siempre. */
const SPEEDS = [700, 800, 900, 1000] as const, SURE = 900;
/** Y las que se prueban para saber a cuánto se pasa uno de largo. */
const FASTER = [1000, 1100, 1200] as const;
const RUN_UP = 600, LONGEST = 360, SETTLED = 40;

/** Vuela el atajo con el piloto que usan los rivales. @returns si se cae en la pista de más adelante y se sigue corriendo */
export function flies(track: Track, pad: LeapPad, landing: LeapLanding, kmh: number): boolean {
  const v = new Vehicle(track, computeStats(BALANCED, 0.5)), pilot = new Autopilot(track), leaper = new LeapPilot(track), lane = LeapPilot.lane(pad);
  v.reset(track.wrap(pad.start - RUN_UP), lane);
  v.vel.copy(v.basis.forward).scale(kmh / KMH_PER_UNIT);
  let flown = false, landed = 0;
  for (let steps = 0; steps < LONGEST && landed < SETTLED; steps++) {
    const input = pilot.drive(v, flown && !v.leaping ? 0 : lane, flown && !v.leaping ? SURE : Infinity, true);
    if (!flown || v.leaping) leaper.steer(v, pad, landing, input);
    v.step(input);
    // La banda puede no estar puesta todavía en la pista: basta con saber dónde iría.
    if (!flown && !v.leaping && track.wrap(v.surface.s - pad.start) < pad.length + v.speed) v.leapOff();
    v.energy = 100;
    if (v.status !== 'racing') return false;
    if (v.leaping) flown = true;
    else if (flown) {
      // Si al caer sigue antes del sitio, no ha cruzado: ha vuelto al mismo tramo.
      if (landed === 0 && track.wrap(v.s - pad.start) < track.wrap(landing.s - pad.start) * 0.6) return false;
      landed++;
    }
  }
  return landed >= SETTLED;
}

/** Un sitio en el que se podría caer, a la vista del plano, y lo bueno que parece. */
export interface Sighting { readonly landing: LeapLanding; readonly score: number }

/** Los tramos de más adelante a los que apunta una banda, el mejor delante: el que más camino ahorra con un vuelo cómodo. Es rápido: no se vuela. */
export function sightings(track: Track, pad: LeapPad): Sighting[] {
  const from = track.sample(pad.start, createFrame()), there = createFrame(), lane = LeapPilot.lane(pad), { left, forward } = from.basis;
  const x = from.pos.x + left.x * lane, z = from.pos.z + left.z * lane, level = exact.hypot(forward.x, forward.z), found: Sighting[] = [];
  if (from.basis.up.y < LEVEL || isClosedSection(from.bend) || level < LEVEL) return found;
  for (let away = SEARCH[0]; away < Math.min(SEARCH[1], track.length / 2); away += STEP) {
    const s = track.wrap(pad.start + away), { pos, basis, bend, curvature } = track.sample(s, there), dx = pos.x - x, dz = pos.z - z, flight = exact.hypot(dx, dz);
    if (flight < FLIGHT[0] || flight > FLIGHT[1] || away - flight < SAVING) continue;
    if (basis.up.y < LEVEL || Math.abs(bend) > 0.3 || Math.abs(curvature) > CALM || pos.y - from.pos.y > CLIMB || from.pos.y - pos.y > DROP) continue;
    const out = (dx * forward.x + dz * forward.z) / (flight * level), into = (dx * basis.forward.x + dz * basis.forward.z) / flight;
    if (out < ASIDE || into < ASIDE || !calm(track, s)) continue;
    found.push({ landing: { s, lateral: 0 }, score: away - flight - Math.abs(flight - HANDY) * 0.9 + (out + into) * 900 });
  }
  return found.sort((a, b) => b.score - a.score || a.landing.s - b.landing.s);
}

/**
 * Dónde cae quien usa de atajo una banda de salto, si hay algún tramo de más adelante al que se llegue volando. Lo que dice el plano se
 * prueba en vuelo, así que un rival siempre puede intentarlo.
 * @returns nada si solo sirve para saltar hacia delante
 */
export function aimLeap(track: Track, pad: LeapPad, found: readonly Sighting[] = sightings(track, pad)): LeapLanding | null {
  const tried: number[] = [];
  for (const { landing } of found) {
    // Dos sitios casi iguales dicen lo mismo.
    if (tried.some((s) => Math.min(track.wrap(s - landing.s), track.wrap(landing.s - s)) < STEP * 2)) continue;
    if (tried.length >= TRIES) return null;
    tried.push(landing.s);
    if (!flies(track, pad, landing, SURE)) continue;
    // Desde la más baja a la que sale bien, y todas las de en medio.
    const least = [...SPEEDS].reverse().filter((kmh) => kmh < SURE).reduce((low, kmh) => (low === kmh + 100 && flies(track, pad, landing, kmh) ? kmh : low), SURE as number);
    const most = FASTER.find((kmh) => !flies(track, pad, landing, kmh));
    if (least < SURE || most !== FASTER[0]) return { ...landing, kmh: least, ...(most ? { most } : {}) };
  }
  return null;
}

/** Ni un salto, ni un looping, ni un hueco, ni otra curva cerrada nada más caer. */
function calm(track: Track, s: number): boolean {
  const f = createFrame();
  if (track.isLoop(s) || track.isLoop(s + RUN_OUT) || track.isCovered(s) || track.isCovered(s - RUN_OUT) || track.gapAhead(s, RUN_OUT)) return false;
  if (track.zones.jumps.some(({ start, end }) => track.wrap(s - start + RUN_OUT) < end - start + RUN_OUT * 2)) return false;
  return Math.abs(track.sample(s + RUN_OUT, f).curvature) < CALM * 1.3;
}
