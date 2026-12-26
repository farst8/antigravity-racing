import type { Track } from './track';
import { createFrame } from './track';

/**
 * arch: pórtico de luces · billboard: pantalla publicitaria · ring: aro que rodea una pista que gira sobre sí misma ·
 * portal: boca de un túnel · rib: costilla de un looping.
 */
export type LandmarkKind = 'arch' | 'billboard' | 'ring' | 'portal' | 'rib';
/** Construcción que cruza la pista: se dibuja y además suena al pasar por debajo. */
export interface Landmark { readonly s: number; readonly kind: LandmarkKind }

const SPACING = 2600;
/** De cada tantos pórticos, uno lleva publicidad: dos o tres por vuelta. */
const BILLBOARD_EVERY = 12;
const RING_SPACING = 2350;
const START_CLEARANCE = 700;
const PORTAL_CLEARANCE = 500;
const RIB_SPACING = 640;
/** Tramo tras el filo de una rampa en el que las naves vuelan y nada puede cruzarse. */
const JUMP_FLIGHT = 4300;
/** Los saltos que caen más lejos que eso son grandes rampas: se deja libre la carrera hasta el filo, y se aterriza más allá de donde acaba la caída. */
const RUN_UP = 8000;
const LONG_DROP = 2600;
/** Donde las cuestas tiran de las naves se vuela más, y también al coronar una cima sin rampa: caída que cuenta como cima. */
const PULLED_FLIGHT = 6200;
const CREST_FLIGHT = 3600;
const CREST_RISE = -1 / 9000;
/** Lo mismo tras una banda de salto, y a cada lado de donde se cae al atajar. */
const LEAP_FLIGHT = 3200;
const LEAP_LANDING = 1500;
/** Y sobre los huecos sin pista, con un poco de margen antes de ellos. */
const GAP_RUN_UP = 400;

/** Izquierda casi vertical: la carretera está de canto, que no es lo mismo que empinada como en un looping o en una pared. */
const ON_EDGE = 0.9;
/** Carretera que gira sobre sí misma. */
const isTwisted = (track: Track): boolean => {
  const f = createFrame();
  for (let s = 0; s < track.length; s += 200) if (track.sample(s, f).bend === 0 && Math.abs(f.basis.left.y) > ON_EDGE) return true;
  return false;
};

/** Un pórtico de los que se tienen de pie no se pone donde la carretera va más inclinada que esto. */
const UPRIGHT = 0.2;

/**
 * Reparte pórticos a ritmo regular por los tramos de carretera, dejando libres salida, tubos, túneles y vuelos.
 * @param hoops si donde la carretera se pone de canto los pórticos son aros; si no, ahí no hay ninguno
 */
export function placeLandmarks(track: Track, hoops = true): Landmark[] {
  const f = createFrame(), onEdge = isTwisted(track), twisted = onEdge && hoops, out: Landmark[] = [];
  for (const { start, length } of track.zones.tunnels) out.push({ s: start, kind: 'portal' }, { s: track.wrap(start + length), kind: 'portal' });
  for (const { start, length } of track.zones.loops) {
    const ribs = Math.round(length / RIB_SPACING);
    for (let i = 0; i <= ribs; i++) out.push({ s: track.wrap(start + (i * length) / ribs), kind: 'rib' });
  }
  const flight = track.pull > 0 ? PULLED_FLIGHT : JUMP_FLIGHT;
  const overJump = ({ start, lip, end }: (typeof track.zones.jumps)[number], s: number): boolean =>
    end - lip > flight ? track.wrap(s - start + RUN_UP) < end - start + RUN_UP + LONG_DROP : track.wrap(s - start) < lip - start + flight;
  /** ¿Se llega aquí volando desde una cima? */
  const overCrest = (s: number): boolean => {
    if (track.pull === 0) return false;
    for (let d = 0; d <= CREST_FLIGHT; d += 150) if (!track.isLoop(s - d) && track.sample(s - d, f).rise < CREST_RISE) return true;
    return false;
  };
  const special = [...out], count = Math.floor(track.length / (twisted ? RING_SPACING : SPACING));
  for (let i = 1; i < count; i++) {
    const s = (i * track.length) / count;
    if (s < START_CLEARANCE || track.length - s < START_CLEARANCE) continue;
    if (Math.abs(track.sample(s, f).bend) > 0.001 || track.isCovered(s) || track.isLoop(s)) continue;
    if (onEdge && !hoops && Math.abs(f.basis.left.y) > UPRIGHT) continue;
    if (track.zones.jumps.some((jump) => overJump(jump, s)) || overCrest(s)) continue;
    if (track.zones.leaps.some(({ start, landing }) => track.wrap(s - start) < LEAP_FLIGHT || (landing && Math.min(track.wrap(s - landing.s), track.wrap(landing.s - s)) < LEAP_LANDING))) continue;
    if (track.zones.gaps.some(({ start, length }) => track.wrap(s - start + GAP_RUN_UP) < GAP_RUN_UP + length + LEAP_FLIGHT)) continue;
    if (special.some((l) => Math.abs(l.s - s) < PORTAL_CLEARANCE)) continue;
    out.push({ s, kind: twisted ? 'ring' : i % BILLBOARD_EVERY === 5 ? 'billboard' : 'arch' });
  }
  return out;
}
