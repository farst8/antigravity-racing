import type { RaceTheme } from '../audio/localAudio';
import { SECTIONS } from '../generator/blueprint';
import type { Place } from '../generator/traits';
import { LEAP_PAD_LENGTH } from '../physics/constants';
import type { CircuitSpec, Corner, Loop, Profile, ZoneSpec } from '../track/circuitBuilder';
import { profileAt } from '../track/circuitBuilder';
import { routeOf } from './compile';
import type { Item, Piece, Sketch } from './sketch';

interface Look { readonly name: string; readonly place: Place; readonly music: RaceTheme; readonly neon: number }

const NEAR = 1;

/** De un perfil a puntos con su distancia. El último es el mismo sitio que el primero. */
const pointsOf = (profile: Profile, total: number): Array<readonly [number, number]> => profile.filter(([f]) => f * total < total - NEAR).map(([f, value]) => [f * total, value] as const);

/** Prepara una pista generada para editarla: los mismos sitios y las mismas medidas, pero cada cosa por su lado. */
export function sketchOf(circuit: CircuitSpec, { name, place, music, neon }: Look): Sketch {
  if (!Array.isArray(circuit.corners)) throw new Error('Only courses drawn with corners can be edited');
  const drawn = circuit.corners as ReadonlyArray<Corner | Loop>, { route, loops } = routeOf(drawn, circuit.startAt), { total } = route, { jumps = [] } = circuit;
  const corners = drawn.filter((c): c is Corner => !('loop' in c)), pieces: Piece[] = [], items: Item[] = [];
  drawn.filter((c): c is Loop => 'loop' in c).forEach(({ loop, shift }, i) => pieces.push({ kind: 'loop', radius: loop, shift, ...route.spotAt(loops[i]) }));
  for (const { at, rise, drop } of jumps) pieces.push({ kind: 'jump', rise, drop, ...route.spotAt(at * total) });

  // Los tramos redondos traen su anchura: en lo que se edita la llevan ellos, y no la calzada.
  const bends = pointsOf(circuit.bends, total);
  let widths = pointsOf(circuit.halfWidths, total);
  bends.forEach(([from, value], i) => {
    const next = bends[i + 1], end = bends[i + 3];
    if (value !== 0 || !next || next[1] === 0 || !end) return;
    const kind = (Object.keys(SECTIONS) as Array<keyof typeof SECTIONS>).find((key) => Math.abs(SECTIONS[key].bend - next[1]) < 0.01);
    if (!kind) return;
    pieces.push({ kind, length: end[0] - from, half: profileAt(circuit.halfWidths, (from + end[0]) / 2 / total), ...route.spotAt(from) });
    widths = widths.filter(([d]) => d < from - NEAR || d > end[0] + NEAR);
  });
  for (const [kind, spans] of [['open', circuit.open], ['tunnel', circuit.tunnels ?? []]] as const) for (const [from, to] of spans) pieces.push({ kind, length: (to - from) * total, ...route.spotAt(from * total) });

  const put = (kind: Item['kind'], { at, length, lateral, halfWidth }: ZoneSpec): void => { items.push({ kind, length, lateral, half: halfWidth, ...route.spotAt(at * total) }); };
  for (const pad of circuit.boostPads) put('boost', pad);
  for (const { at, lateral, halfWidth } of circuit.leaps ?? []) put('leap', { at, length: LEAP_PAD_LENGTH, lateral, halfWidth });
  for (const pit of circuit.pits) put('energy', pit);
  for (const ground of circuit.grounds ?? []) put(ground.kind, ground);

  /** Lo que se ha bajado en los saltos hasta ahí: el perfil no lo descuenta. */
  const lost = (d: number): number => jumps.reduce((sum, { at, drop }) => sum + (at * total < d ? drop : 0), 0);
  return {
    name, place, music, neon, bank: circuit.maxBank, start: route.spotAt(0),
    corners: corners.map(({ x, z, radius }) => ({ x, z, radius, bank: null })),
    heights: pointsOf(circuit.heights, total).map(([d, value]) => ({ ...route.spotAt(d), y: value - lost(d) })),
    widths: widths.map(([d, half]) => ({ ...route.spotAt(d), half })), pieces, items,
  };
}
