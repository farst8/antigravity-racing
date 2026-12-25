import * as exact from '../math/exact';
import type { CircuitSpec, GroundSpec, JumpSpec, Profile, ZoneSpec } from '../track/circuitBuilder';
import { loopAdvance } from '../track/circuitBuilder';
import type { Random } from './courseCode';
import { between, chance, pick } from './courseCode';
import type { Span } from './lap';
import { Lap } from './lap';
import type { Brief, Coil, Ramp } from './layout';
import { FALL, LENGTHS, RUN, drawLayout, roomFor } from './layout';
import type { Bands } from './bands';
import { layBands } from './bands';
import { PAD, PIT, layPads, layStops, strips } from './supplies';
import type { Amount, Place, Size, Speed, Traits } from './traits';

export type Section = Exclude<Traits['section'], 'none' | 'many'>;
/** Lo que tiene de especial una pista, para contarlo en el menú. */
export interface Features {
  readonly jumps: number;
  readonly loops: number;
  /** Tramos redondos, por el orden en el que se pasan. */
  readonly sections: readonly Section[];
  readonly tunnel: boolean;
  /** Tramos sin muros. */
  readonly drops: number;
  /** Veces que la pista pasa por encima de sí misma. */
  readonly crossings: number;
  /** Manchas de cada suelo difícil. */
  readonly ice: number;
  readonly mud: number;
  /** Bandas de salto. En las pistas que no las piden no se apunta nada. */
  readonly leaps?: number;
  /** Zonas de recarga, si se han pedido unas cuantas. */
  readonly stops?: number;
}
export interface Blueprint {
  readonly circuit: CircuitSpec;
  readonly features: Features;
  /** Cuánto de lo pedido no ha cabido. */
  readonly missing: number;
  /** Bandas de salto con las que se da por bueno. */
  readonly leapsWanted: number;
}

/** Tramo que se queda a la misma altura, porque algo lo pide: la salida, un vuelo, un looping o un cruce. */
interface Hold {
  readonly from: number;
  readonly to: number;
  /** Altura obligada; sin ella, la que toque. */
  readonly level?: number;
  /** Lo que baja la pista dentro de él, si tiene un salto. */
  readonly drop?: number;
  /** Es el piso de un cruce. */
  readonly floor?: boolean;
  /** Loma en su mitad: a buena velocidad se despega un momento. */
  readonly hump?: { readonly at: number; readonly high: number };
}

interface Relief { readonly high: number; readonly slope: number }
/** Desnivel normal de cada sitio y cuesta media más empinada. En el cañón, como en la montaña rusa de Scarlet Canyon pero a la mitad. */
const RELIEF: Readonly<Record<Place, Relief>> = {
  city: { high: 1500, slope: 0.1 }, district: { high: 1300, slope: 0.1 }, ocean: { high: 1000, slope: 0.09 }, abyss: { high: 1700, slope: 0.115 }, canyon: { high: 2700, slope: 0.17 },
  glacier: { high: 1100, slope: 0.095 }, clouds: { high: 1600, slope: 0.11 },
};
/** Lo que cambian con los desniveles pedidos: altura y cuesta. */
const HILLS: Readonly<Record<Traits['hills'], Relief>> = { flat: { high: 0, slope: 0.8 }, gentle: { high: 0.55, slope: 0.75 }, steep: { high: 1.25, slope: 1.25 }, extreme: { high: 2.1, slope: 2.3 } };
/** Cuesta media de la que no pasa ninguna: a mitad de cuesta es la de Scarlet Canyon (canyonCircuit.ts). Y altura de la más alta. */
const STEEPEST_MEAN = 0.27, HIGHEST = 3600;
/** Hueco entre el punto más bajo y el suelo, donde no es el normal: el de las pistas a mano de cada sitio (oceanCircuit.ts, canyonCircuit.ts, leapCircuit.ts, handCircuit.ts, ribbonCircuit.ts). */
export const CLEARANCE: Partial<Record<Place, number>> = { ocean: 300, canyon: 520, abyss: 1900, glacier: 420, clouds: 700 };

/** Semiancho normal: el original va de 150 a 250 (course.c, Course_GenerateRandomCourse); aquí se quieren pistas con mucho sitio. */
const HALF: Readonly<Record<Traits['width'], readonly [number, number]>> = { narrow: [205, 265], normal: [310, 390], wide: [430, 520], huge: [580, 700] };
/** Peralte máximo, en radianes. Una de cada cuatro pistas del original no lo lleva. */
const BANK: Readonly<Record<Traits['banks'], readonly [number, number]>> = { none: [0, 0], gentle: [0.14, 0.32], steep: [0.42, 0.74] };

/** Lo que la vuelta puede salirse de la medida pedida, por abajo y por arriba. */
const SLACK = [0.86, 1.18] as const;
/** Lo que se llevan las curvas de los dos extremos de una recta, respecto al semiancho. */
const ENDS = 6;
/** Lo que mide una vuelta por cada unidad que piden la salida, los saltos y lo demás: el resto son curvas para volver. */
const FILLING = 1.45;
/** Lo que se cuenta que pide cada tramo redondo cuando van varios: casi lo que mide el más corto, porque también caen en las curvas. */
const MANY_ROOM = 6500;
/** Lo que alarga la vuelta cada tramo sin muros y cada mancha: menos de lo que miden, porque también caen en las curvas. */
const SPOT = { drop: 2600, ice: 1500, mud: 1100 } as const;

/** Lo que no se pide y sale de vez en cuando: un túnel, un cruce y lomas en las rectas. */
const TUNNEL_ODDS = 0.42;
const HUMP_ODDS: Readonly<Record<Traits['hills'], readonly number[]>> = { flat: [], gentle: [0.25], steep: [0.5, 0.25], extreme: [0.8, 0.6, 0.4] };
type PerSize = Readonly<Record<Size, number>>;
const NOTHING: PerSize = { sprint: 0, short: 0, medium: 0, long: 0, marathon: 0 };
/** Tramos sin muros y manchas de cada suelo, según la cantidad pedida y la longitud de la vuelta. */
const DROPS: Readonly<Record<Amount, PerSize>> = {
  none: NOTHING, some: { sprint: 1, short: 1, medium: 1, long: 2, marathon: 3 }, lots: { sprint: 1, short: 2, medium: 3, long: 4, marathon: 6 }, all: { sprint: 2, short: 3, medium: 5, long: 7, marathon: 10 },
};
const PATCHES: Readonly<Record<Traits['ice'], PerSize>> = {
  none: NOTHING, some: { sprint: 1, short: 2, medium: 3, long: 5, marathon: 7 }, lots: { sprint: 3, short: 6, medium: 9, long: 13, marathon: 16 },
};
/** Tramos redondos cuando se piden de todas clases. */
const MANY_SECTIONS: PerSize = { sprint: 2, short: 2, medium: 3, long: 5, marathon: 7 };
/** Curva más cerrada en la que se dejan sin muros. */
const DROP_ROUND: Readonly<Record<Amount, number>> = { none: Infinity, some: 3400, lots: 2500, all: 1500 };
/** Lo que mide un tramo sin muros. */
const DROP_LENGTH: Readonly<Record<Amount, readonly [number, number]>> = { none: [0, 0], some: [2300, 4200], lots: [2300, 5200], all: [2300, 9000] };

/** Estrechamientos y explanadas: cuántos puede haber, lo que cambian el ancho y lo que miden. */
const SWELLS: PerSize = { sprint: 1, short: 1, medium: 2, long: 3, marathon: 4 };
const PINCH = { odds: 0.4, by: [0.55, 0.75], least: 175, length: [2600, 5200] } as const, PLAZA = { by: [1.4, 1.9], most: 760, length: [3200, 7000] } as const, SWELL_EASE = 900;

/** Hasta dónde va el pelotón apretado, y lo que tiene que haber de margen entre una curva más cerrada que esa y un borde sin muro. */
const CROWDED = 16000;
const SETTLE = 900;
const SETTLED = 2600;

interface Patch { readonly length: readonly [number, number]; readonly round: number }
/** Manchas, como las de Titan's Hand (handCircuit.ts): lo que miden y la curva más cerrada en la que se ponen. */
const PATCH: Readonly<Record<GroundSpec['kind'], Patch>> = { ice: { length: [1100, 2200], round: 1500 }, mud: { length: [700, 1300], round: 1300 } };
/** Semiancho de una mancha y hueco hasta el borde, respecto al de la pista: siempre queda un carril limpio. */
const PATCH_HALF = [0.32, 0.5] as const;
const PATCH_ASIDE = 0.18;
/** Con mucho hielo, placas de lado a lado; solo en recta, para poder entrar ya enderezado. */
const SHEET_ODDS = 0.4, SHEET_LENGTH = [1400, 3400] as const;
const PATCH_GAP = 420;

interface SectionShape { readonly bend: number; readonly half: number; readonly round: number; readonly length: readonly [number, number] }
/** Las formas de las pistas a mano (metroCircuit.ts, oceanCircuit.ts), y la curva más cerrada que se deja dentro de cada una. */
export const SECTIONS: Readonly<Record<Section, SectionShape>> = {
  tube: { bend: Math.PI * 2, half: 760, round: 1800, length: [8500, 13500] },
  cylinder: { bend: -Math.PI * 2, half: 760, round: 3600, length: [9000, 13500] },
  'half pipe': { bend: Math.PI * 0.94, half: 430, round: 1600, length: [7000, 11000] },
};
/** Lo que tarda la carretera en cerrarse y en volver a abrirse. */
export const MORPH = 2700;
/** Lo menos que miden cuando van varios: lo que admite el editor (editor/sketch.ts, LIMITS). */
const SHORT_SECTION = 6300;

/** Lo que queda en llano detrás y delante de la salida. */
const START_HOLD = 3600;
/** Desnivel entre las dos pistas de un cruce, y tramo llano a cada lado. */
const CROSSING = { gap: 1050, room: 1500, slope: 0.16 } as const;
const HUMP = { half: 900, before: 1800, after: 3400 } as const;
/** Tramos a esa distancia, o menos, van a la misma altura: no da tiempo a cambiarla entre dos cruces. */
const SAME_LEVEL = 4200;
/** Lo de lado que se pueden cruzar dos tramos, como seno: muy de lado irían encimados un buen rato. */
const CROSS_ANGLE = 0.45;
/** Cada cuánto puede cambiar la pendiente, y en una montaña rusa. */
const KNOTS = [4200, 8200] as const, ROLLER_KNOTS = [3400, 6400] as const;
/** Parte de la cuesta posible que se usa: lo que sobra asegura llegar a la altura siguiente. */
const EASE = 0.88;

const PAD_SPACING: Readonly<Record<Speed, readonly [number, number]>> = { fast: [2800, 5600], balanced: [4800, 9500], twisty: [5600, 10500] };
/** Antes de una curva más cerrada que esto no se ponen turbos: se llegaría sin poder girar. */
const PAD_ROUND = 1900;
const PAD_SIGHT = 1700;
/** Dónde pueden ir las bandas de salto: ni en la salida ni en la recta de la recarga. */
const BANDS_FROM = START_HOLD + 1600, BANDS_TO = 1800;

/** Vuelta más corta en la que cabe cada dibujo: lo que mide de por sí, y lo que crece por cada unidad de semiancho. */
const ROOMY: Partial<Readonly<Record<Traits['shape'], readonly [number, number]>>> = { knot: [38000, 55], hairpins: [24000, 60] };
/** Pasos elevados que se le piden a un nudo. */
const FLYOVERS: PerSize = { sprint: 1, short: 1, medium: 1, long: 2, marathon: 3 };

/** Lo que se decide antes de dibujar. */
function briefOf(random: Random, { shape, size, speed, width, hills, jumps, loops, section, drops, ice, mud }: Traits, stretch: number): Brief {
  const half = between(random, ...HALF[width]), flat = hills === 'flat', many = jumps > 3;
  // Cuando son muchos van en serie, y son más bajos: se aterriza a tiempo de coger el siguiente.
  const ramps = Array.from({ length: jumps }, (): Ramp => { const drop = flat || many ? between(random, 100, 260) : between(random, 220, 640); return { rise: many ? between(random, 85, 150) : between(random, 110, 185), drop, flight: (many ? 2700 : 3300) + drop * 3 }; });
  const coils = Array.from({ length: loops }, (): Coil => ({ radius: between(random, 1100, 1900), shift: (chance(random, 0.5) ? 1 : -1) * Math.min(1690, half * 2 + between(random, 260, 420)) }));
  // Si lo pedido no cabe en la medida pedida, manda lo pedido: la vuelta crece lo justo.
  const needs = [{ kind: 'start' } as const, ...ramps.map((ramp) => ({ kind: 'jump', ramps: [ramp] }) as const), ...coils.map((coil) => ({ kind: 'loop', coil }) as const)].reduce((sum, task) => sum + roomFor(task) + half * ENDS, 0);
  const rounds = section === 'none' ? 0 : section === 'many' ? MANY_SECTIONS[size] * MANY_ROOM : SECTIONS[section].length[0];
  const spots = DROPS[drops][size] * SPOT.drop + PATCHES[ice][size] * SPOT.ice + PATCHES[mud][size] * SPOT.mud;
  const [shortest, longest] = LENGTHS[size], [least, wide] = ROOMY[shape] ?? [0, 0], more = Math.max(0, (needs + rounds) * FILLING + spots - shortest, least + wide * half - shortest);
  return { shape, size, speed, half, ramps, coils, lengths: [(shortest + more) * stretch, (longest + more) * stretch] };
}

interface Point { readonly x: number; readonly z: number }
/** La vuelta en planta, a tramos rectos cortos en las curvas, con la distancia de cada punto a la salida. */
function traceOf(lap: Lap): Array<Point & { readonly d: number }> {
  const { layout: { corners }, pieces } = lap, out: Array<Point & { d: number }> = [], n = corners.length;
  const unit = (a: Point, b: Point): Point => { const long = exact.hypot(b.x - a.x, b.z - a.z) || 1; return { x: (b.x - a.x) / long, z: (b.z - a.z) / long }; };
  /** Por dónde se sale de un vértice hacia el siguiente. */
  const exitOf = (i: number): Point => {
    const c = corners[i];
    if (!('loop' in c)) return c;
    const h = unit(corners[(i + n - 1) % n], c), advance = loopAdvance(c.loop);
    return { x: c.x + h.x * advance + h.z * c.shift, z: c.z + h.z * advance - h.x * c.shift };
  };
  for (const { kind, from, to, corner } of pieces) {
    if (kind !== 'arc') continue;
    const c = corners[corner];
    if ('loop' in c) continue;
    const into = unit(exitOf((corner + n - 1) % n), c), away = unit(c, corners[(corner + 1) % n]), side = Math.sign(into.x * away.z - into.z * away.x), turn = (to - from) / c.radius, cut = c.radius * exact.tan(turn / 2);
    const cx = c.x - into.x * cut - into.z * side * c.radius, cz = c.z - into.z * cut + into.x * side * c.radius, steps = Math.max(1, Math.ceil(turn / 0.25));
    for (let k = 0; k <= steps; k++) {
      const t = (turn * k) / steps;
      out.push({ x: cx + (into.x * exact.sin(t) + into.z * side * exact.cos(t)) * c.radius, z: cz + (into.z * exact.sin(t) - into.x * side * exact.cos(t)) * c.radius, d: from + ((to - from) * k) / steps });
    }
  }
  return out;
}

/** Sitios en los que la pista se cruza en planta consigo misma, a qué distancias de la salida. Nada si en alguno va demasiado de lado. */
function crossingsOf(lap: Lap): Array<readonly [number, number]> | null {
  const trace = traceOf(lap), n = trace.length, out: Array<readonly [number, number]> = [];
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = trace[i], b = trace[(i + 1) % n], c = trace[j], d = trace[(j + 1) % n], ux = b.x - a.x, uz = b.z - a.z, vx = d.x - c.x, vz = d.z - c.z, cross = ux * vz - uz * vx;
    if (cross === 0) continue;
    const wx = c.x - a.x, wz = c.z - a.z, t = (wx * vz - wz * vx) / cross, r = (wx * uz - wz * ux) / cross;
    if (t < 0 || t >= 1 || r < 0 || r >= 1) continue;
    if (Math.abs(cross) < CROSS_ANGLE * exact.hypot(ux, uz) * exact.hypot(vx, vz)) return null;
    const along = (from: number, to: number, k: number): number => { const long = to > from ? to - from : to + lap.total - from; return (from + long * k) % lap.total; };
    out.push([along(a.d, b.d, t), along(c.d, d.d, r)]);
  }
  return out;
}

/** A qué piso va cada paso de cada cruce, para que en todos uno vaya por encima del otro. Nada si no hay manera. */
function floorsOf(random: Random, crossings: ReadonlyArray<readonly [number, number]>): Array<{ readonly d: number; readonly floor: number }> | null {
  const visits = crossings.flatMap(([a, b], i) => [{ d: a, i }, { d: b, i }]).sort((a, b) => a.d - b.d), groups: Array<{ readonly visits: typeof visits; floor: number }> = [];
  for (const visit of visits) {
    const last = groups[groups.length - 1];
    if (last && visit.d - last.visits[last.visits.length - 1].d < SAME_LEVEL) last.visits.push(visit);
    else groups.push({ visits: [visit], floor: -1 });
  }
  const order = groups.map((group) => ({ group, luck: random() })).sort((a, b) => a.luck - b.luck);
  for (const { group } of order) {
    const met = groups.filter((other) => other.visits.some(({ i }) => group.visits.some((own) => own.i === i))), taken = new Set(met.map(({ floor }) => floor));
    // Un tramo que se cruza a sí mismo no puede ir a dos alturas.
    if (new Set(group.visits.map(({ i }) => i)).size < group.visits.length) return null;
    group.floor = [0, 1, 2, 3].find((floor) => !taken.has(floor)) ?? -1;
    if (group.floor < 0) return null;
  }
  return groups.flatMap(({ visits: own, floor }) => own.map(({ d }) => ({ d, floor })));
}

/**
 * Alturas de la vuelta: cuestas al azar entre los tramos llanos, siempre a tiempo de llegar a la altura del siguiente que la tenga
 * obligada. @returns nada si no hay manera de llegar
 */
function heightsOf(random: Random, holds: readonly Hold[], { high, slope }: Relief, start: number, knots: readonly [number, number]): Array<[number, number]> | null {
  const steep = slope * EASE, out: Array<[number, number]> = [[0, start]];
  /** Lo que se puede subir o bajar desde ahí, y la altura con la que hay que contar en la próxima obligada. */
  const ahead = (d: number, from: number): { reach: number; goal: number } => {
    let reach = 0, at = d, lost = 0;
    for (let i = from; i < holds.length; i++) {
      reach += Math.max(0, holds[i].from - at);
      if (holds[i].level !== undefined) return { reach: reach * steep, goal: (holds[i].level ?? 0) + lost };
      at = holds[i].to;
      lost += holds[i].drop ?? 0;
    }
    return { reach: Infinity, goal: 0 };
  };
  let at = holds[0].to, level = start, lost = 0;
  out.push([at, level]);
  /** Avanza hasta `d` y elige altura, a partir de la que hay. @param next el primer tramo obligado que queda por delante */
  const move = (d: number, next: number, wanted: number): boolean => {
    const climb = (d - at) * steep, { reach, goal } = ahead(d, next), low = Math.max(level - climb, goal - reach), top = Math.min(level + climb, goal + reach);
    if (low > top + 1e-6) return false;
    level = Math.min(top, Math.max(low, wanted));
    at = d;
    out.push([d, level + lost]);
    return true;
  };
  for (let i = 1; i < holds.length; i++) {
    const { from, to, level: fixed, drop = 0, hump } = holds[i];
    for (let next = at + between(random, ...knots); next < from - knots[0] * 0.6; next = at + between(random, ...knots)) if (!move(next, i, random() * high)) return null;
    if (from > at && !move(from, i, fixed ?? drop + random() * high)) return null;
    if (fixed !== undefined && Math.abs(level - fixed) > 1) return null;
    if (hump) out.push([hump.at - HUMP.half, level + lost], [hump.at, level + lost + hump.high], [hump.at + HUMP.half, level + lost]);
    at = to;
    lost += drop;
    level -= drop;
    out.push([to, level + lost]);
  }
  return out;
}

/** Convierte puntos en unidades en un perfil de fracciones, sin puntos repetidos. */
const toProfile = (points: ReadonlyArray<readonly [number, number]>, total: number): Profile =>
  points.filter(([d], i) => i === 0 || d > points[i - 1][0] + 1).map(([d, v]) => [Math.min(1, d / total), v] as const);

/** Un valor normal que cambia en algunos tramos. Los que se pisan con el anterior se saltan. */
function bulges(total: number, normal: number, spans: ReadonlyArray<{ readonly from: number; readonly to: number; readonly value: number; readonly ease: number }>): Profile {
  const points: Array<[number, number]> = [[0, normal]];
  for (const { from, to, value, ease } of [...spans].sort((a, b) => a.from - b.from)) {
    if (from <= points[points.length - 1][0] + 1 || to >= total - 1 || to - from < ease * 2 + 2) continue;
    points.push([from, normal], [from + ease, value], [to - ease, value], [to, normal]);
  }
  points.push([total, normal]);
  return toProfile(points, total);
}

/** Un trozo de esa longitud, al azar dentro de los que hay. */
function choose(random: Random, runs: readonly Span[], shortest: number, longest: number): Span | null {
  if (runs.length === 0) return null;
  const [from, to] = pick(random, runs), length = Math.min(to - from, between(random, shortest, longest)), at = from + (to - from - length) * random();
  return [at, at + length];
}

/**
 * Plano completo de una pista: el dibujo en planta y todo lo que va encima. Nada si con estos números no sale.
 * @param extra azar de lo que se añadió después (traits.ts, EXTRAS): aparte, para que lo demás salga como si no estuviera
 * @param stretch cuánto más larga de lo pedido se deja que sea la vuelta: con mezclas muy difíciles, algo más larga sí sale
 * @param lenient cuántas cosas de las pedidas se perdona ya que falten
 */
export function drawBlueprint(random: Random, extra: Random, traits: Traits, stretch = 1, lenient = 0): Blueprint | null {
  const { place, size, speed, hills } = traits, brief = briefOf(random, traits, stretch), { half, lengths: [shortest, longest] } = brief;
  const layout = drawLayout(random, brief);
  if (!layout) return null;
  const lap = new Lap(layout), { total, pieces } = lap;
  if (total < shortest * SLACK[0] || total > longest * SLACK[1]) return null;
  const at = (d: number): number => d / total;
  const behind = pieces[pieces.length - 1], holds: Hold[] = [{ from: 0, to: Math.min(START_HOLD, pieces[0].to) }];
  lap.take(0, START_HOLD);
  lap.take(behind.from, total);

  // Saltos y loopings, en las rectas que el dibujo les ha guardado.
  let coils = 0;
  const jumps: JumpSpec[] = [], pads: ZoneSpec[] = [], wide: Array<{ from: number; to: number; value: number; ease: number }> = [];
  const pad = (d: number, lateral: number): void => { pads.push({ at: at(d), length: PAD.length, lateral, halfWidth: PAD.halfWidth }); };
  pieces.forEach((piece, i) => {
    const use = piece.kind === 'straight' ? layout.uses[piece.corner] : null;
    if (use?.kind === 'jump') {
      // La serie acaba al final de la recta: detrás de cada filo, lo que dura su vuelo.
      let end = piece.to;
      const first = end - use.ramps.reduce((sum, { flight }) => sum + RUN + flight, 0);
      for (const { rise, drop, flight } of [...use.ramps].reverse()) {
        const lip = end - flight, from = lip - RUN - (lip - RUN <= first + 1 ? 500 : 0);
        jumps.push({ at: at(lip), run: RUN, rise, fall: FALL, drop });
        holds.push({ from, to: end, drop });
        end = lip - RUN;
      }
      lap.take(first - 500, piece.to);
      wide.push({ from: first, to: piece.to, value: half + 60, ease: 900 });
      if (chance(random, 0.65)) pad(first - 600, pick(random, [-1, 0, 1]) * half * 0.45);
    }
    if (piece.kind === 'loop') {
      coils++;
      const from = piece.from - 1200, to = piece.to + 900;
      holds.push({ from, to });
      lap.take(from, to);
      // El turbo de antes asegura que hasta la nave más lenta llegue arriba con impulso.
      pad(pieces[i - 1].to - 900, 0);
    }
  });

  // Cruces: en cada uno, un tramo pasa por encima del otro. Solo los tienen los nudos.
  const knot = traits.shape === 'knot', crossings = crossingsOf(lap), floors = crossings && floorsOf(random, crossings);
  if (!crossings || !floors || crossings.length > 0 !== knot) return null;
  const relief = { high: Math.min(HIGHEST, RELIEF[place].high * HILLS[hills].high), slope: Math.min(STEEPEST_MEAN, Math.max(knot ? CROSSING.slope : 0, RELIEF[place].slope * HILLS[hills].slope)) };
  const start = relief.high * between(random, 0.1, 0.55), ground = between(random, 0, relief.high * 0.25);
  for (const { d, floor } of floors) {
    const from = d - CROSSING.room, to = d + CROSSING.room, level = ground + floor * CROSSING.gap, last = holds[holds.length - 1];
    if (from < 0 || to > total) return null;
    if (last.level === level && last.floor && from < last.to) holds[holds.length - 1] = { ...last, to };
    else holds.push({ from, to, level, floor: true });
    lap.take(from, to);
  }

  // Tramos de tubo, de cilindro o de medio tubo. El original también dedica alguna pista entera a ellos (course.c, trackSegmentInfo).
  const sections: Array<{ readonly kind: Section; readonly from: number }> = [], bends: Array<{ from: number; to: number; value: number; ease: number }> = [];
  const KINDS = Object.keys(SECTIONS) as Section[], rounds = traits.section === 'none' ? 0 : traits.section === 'many' ? MANY_SECTIONS[size] : size === 'marathon' ? 2 : 1;
  for (let i = 0; i < rounds; i++) {
    // De todas clases, por turnos; si la que toca no cabe, otra.
    const kinds = traits.section === 'many' ? KINDS.map((_, k) => KINDS[(i + k) % KINDS.length]) : [traits.section as Section];
    for (const kind of kinds) {
      const { bend, half: wider, round, length: [least, most] } = SECTIONS[kind], shortest = rounds > 1 ? Math.max(SHORT_SECTION, least * 0.8) : least;
      const span = choose(random, lap.runs(shortest, (d) => lap.isFree(d) && lap.radiusAt(d) >= round), shortest, most);
      if (!span) continue;
      const [from, to] = span;
      sections.push({ kind, from });
      lap.take(from - 300, to + 300);
      bends.push({ from, to, value: bend, ease: MORPH });
      wide.push({ from, to, value: wider, ease: MORPH });
      // Dentro hay sitio para buscarlos por las paredes.
      const turns = kind === 'half pipe' ? [0.6, -0.6] : [0.44, -0.44, 0.2];
      turns.forEach((side, k) => pad(from + MORPH + ((to - from - MORPH * 2) * (k + 0.5)) / turns.length, side * wider));
      break;
    }
  }

  // Lomas en rectas libres.
  for (const odds of HUMP_ODDS[hills]) {
    if (!chance(random, odds)) continue;
    const room = HUMP.before + HUMP.after, span = choose(random, lap.runs(room, (d) => lap.isFree(d) && lap.radiusAt(d) === Infinity), room, room);
    if (span) {
      holds.push({ from: span[0], to: span[1], hump: { at: span[0] + HUMP.before, high: between(random, 130, 195) } });
      lap.take(...span);
    }
  }

  holds.push({ from: behind.from, to: total, level: start });
  holds.sort((a, b) => a.from - b.from);
  if (holds.some(({ from }, i) => i > 0 && from < holds[i - 1].to)) return null;
  const heights = heightsOf(random, holds, relief, start, hills === 'extreme' ? ROLLER_KNOTS : KNOTS);
  if (!heights) return null;

  // Bandas de salto, y las recargas que se hayan pedido, antes que lo demás: necesitan sitios que no abundan.
  const { corners, startAt } = layout, [gentlest, steepest] = BANK[traits.banks], shape = { corners, startAt, heights: toProfile(heights, total), bends: bulges(total, 0, bends), byPlan: true, tight: true, clearance: CLEARANCE[place] } as const;
  let bands: Bands | null = null;
  const absent = Math.max(0, (knot ? FLYOVERS[size] : 0) - crossings.length) + traits.jumps - jumps.length + traits.loops - coils + Math.max(0, Math.ceil(rounds * 0.6) - sections.length);
  if (traits.bands !== 'none') {
    // Cuestan más que todo lo demás junto: no se buscan en un plano al que ya le falta algo.
    if (absent > lenient) return null;
    const bare: CircuitSpec = { ...shape, halfWidths: bulges(total, half, wide), maxBank: (gentlest + steepest) / 2, jumps: [...jumps].sort((a, b) => a.at - b.at), boostPads: [], pits: [], open: [] };
    bands = layBands(extra, traits.bands, traits, lap, bare, half, BANDS_FROM, behind.from - BANDS_TO);
    if (!bands) return null;
    for (const [d, lateral] of bands.pads) pad(d, lateral);
    wide.push(...bands.wide);
  }
  const asked = traits.pits === 'usual' ? null : layStops(extra, traits.pits - 1, lap);

  const tunnels: Array<[number, number]> = [], open: Array<[number, number]> = [];
  for (let i = 0; i < (size === 'long' || size === 'marathon' ? 2 : 1); i++) if (chance(random, TUNNEL_ODDS)) {
    const span = choose(random, lap.runs(3600, (d) => lap.isFree(d) && lap.radiusAt(d) >= 1400), 3600, 7500);
    if (span) {
      tunnels.push([at(span[0]), at(span[1])]);
      lap.take(span[0] - 300, span[1] + 300);
    }
  }
  // Hielo y barro, a manchas: por turnos, para que ninguno se quede sin sitio. Antes que los bordes sin muro, que se comerían todo el que hay.
  const grounds: GroundSpec[] = [], wanted = { ice: PATCHES[traits.ice][size], mud: PATCHES[traits.mud][size] }, laid = { ice: 0, mud: 0 };
  for (let i = 0; i < Math.max(wanted.ice, wanted.mud); i++) for (const kind of ['ice', 'mud'] as const) {
    if (i >= wanted[kind]) continue;
    const sheet = kind === 'ice' && traits.ice === 'lots' && chance(random, SHEET_ODDS), { round } = PATCH[kind], [least, most] = sheet ? SHEET_LENGTH : PATCH[kind].length;
    const span = choose(random, lap.runs(least + PATCH_GAP * 2, (d) => lap.isFree(d) && lap.radiusAt(d) >= (sheet ? Infinity : round)), least + PATCH_GAP * 2, most + PATCH_GAP * 2);
    if (!span) continue;
    const wide = sheet ? half - 10 : half * between(random, ...PATCH_HALF), side = pick(random, [-1, 1, -1, 1, 0]), aside = sheet ? 0 : side * (half * (1 - between(random, 0, PATCH_ASIDE)) - wide);
    grounds.push({ kind, at: at(span[0] + PATCH_GAP), length: span[1] - span[0] - PATCH_GAP * 2, lateral: aside, halfWidth: wide });
    laid[kind]++;
    lap.take(...span);
  }

  // En el primer tramo aún van todas juntas, a empujones: ahí, solo en recta. Y nunca nada más salir de una curva, sin haberse colocado.
  const drops = DROPS[traits.drops][size], flats = bands?.flats ?? [], bare = (d: number): boolean => (lap.isFree(d) || flats.some(([from, to]) => d >= from && d <= to)) && lap.radiusAt(d) >= (d < CROWDED ? Infinity : DROP_ROUND[traits.drops]) && lap.radiusAt(d - SETTLE) >= SETTLED && lap.radiusAt(d + SETTLE / 2) >= SETTLED;
  while (open.length < drops) {
    const [least, most] = DROP_LENGTH[traits.drops], span = choose(random, lap.runs(least, bare), least, most);
    if (!span) break;
    open.push([at(span[0]), at(span[1])]);
    lap.take(span[0] - 600, span[1] + 600);
  }

  // Donde se estrecha o se abre la calzada. Los estrechos, solo cuando ya no van todas juntas, y sin nada más en ellos.
  for (let i = 0; i < SWELLS[size]; i++) {
    if (!chance(random, 0.6)) continue;
    const tight = chance(random, PINCH.odds), { length } = tight ? PINCH : PLAZA, value = tight ? Math.max(PINCH.least, half * between(random, ...PINCH.by)) : Math.min(PLAZA.most, half * between(random, ...PLAZA.by));
    const span = choose(random, lap.runs(length[0], (d) => d > CROWDED && lap.isFree(d) && lap.radiusAt(d) > value / 0.4), length[0], length[1]);
    if (!span || Math.abs(value - half) < 40) continue;
    wide.push({ from: span[0], to: span[1], value, ease: SWELL_EASE });
    lap.take(span[0] - 100, span[1] + 100);
  }

  // Turbos sueltos: donde la pista no cambia de forma y se ve venir lo que sigue (course.c: solo si los tramos vecinos son iguales).
  const calm = (d: number): boolean => { for (let k = 0; k <= PAD_SIGHT; k += 200) if (lap.radiusAt(d + k) < PAD_ROUND) return false; return true; };
  const placed = pads.map((p) => p.at * total), loose: Array<readonly [d: number, lateral: number]> = [];
  for (let d = between(random, 1500, 5000); d < behind.from - 400; d += 200) {
    if (!lap.isFree(d) && d > START_HOLD) continue;
    if (!calm(d) || placed.some((p) => Math.abs(p - d) < PAD_SPACING[speed][0] * 0.6)) continue;
    loose.push([d, pick(random, [-1, 0, 1]) * (half - PAD.halfWidth - PAD.edge)]);
    placed.push(d);
    d += between(random, ...PAD_SPACING[speed]);
  }

  // Recarga a los dos lados al final de la vuelta, siempre (course.c: «Ensure there are pit zones»). En las vueltas largas, otras por el camino.
  const long = Math.min(PIT.longest, total - behind.from - PIT.before - 300), usual: Array<{ readonly span: Span; readonly side: number }> = [], stops = Math.floor(total / PIT.every);
  for (let i = 1; i < stops; i++) {
    const near = (total * i) / stops, runs = lap.runs(2600, (d) => Math.abs(d - near) < (total / stops) * 0.4 && lap.isFree(d) && lap.radiusAt(d) >= 2400), span = choose(random, runs, 2600, 3800);
    if (span) usual.push({ span, side: chance(random, 0.5) ? 1 : -1 });
  }
  const places = asked ?? usual, pits: ZoneSpec[] = [...strips(traits.pitWidth, half, at(total - PIT.before - long), long, [1, -1]), ...places.flatMap(({ span, side }) => strips(traits.pitWidth, half, at(span[0]), span[1] - span[0], [side]))];

  // Los turbos, como siempre o como se hayan pedido.
  if (traits.pads === 'normal' && traits.chain === 'mixed') for (const [d, lateral] of loose) pad(d, lateral);
  else {
    const near = PAD_SPACING.fast[0] * 0.4, over = (d: number, lateral: number): boolean =>
      pads.some((p) => Math.abs(p.at * total - d) < near) || (traits.pitWidth !== 'full' && pits.some((pit) => d + PAD.length > pit.at * total && d < pit.at * total + pit.length && Math.abs(pit.lateral - lateral) < pit.halfWidth + PAD.halfWidth * 0.8));
    if (traits.pads === 'none') pads.length = 0;
    for (const { d, lateral } of layPads(extra, traits, lap, () => half, START_HOLD * 0.4, behind.from - 400, over)) pad(d, lateral);
  }

  // Las curvas amplias se abren un poco más.
  for (const { kind, from, to, radius } of pieces) if (kind === 'arc' && radius > 2000 && to - from > 1800 && lap.isFree(from - 600) && lap.isFree(to + 600) && lap.isFree((from + to) / 2)) wide.push({ from: from - 500, to: to + 500, value: half + 55, ease: 900 });

  // De las manchas basta con que se note lo pedido: con la mitad vale.
  const lacking = (kind: 'ice' | 'mud'): number => Math.max(0, Math.ceil(wanted[kind] * 0.5) - laid[kind]);
  const missing = absent + Math.max(0, Math.ceil(drops * (traits.drops === 'all' || bands ? 0.5 : 1)) - open.length) + lacking('ice') + lacking('mud')
    + (asked && traits.pits !== 'usual' ? traits.pits - 1 - asked.length : 0);
  return {
    circuit: {
      corners, startAt, heights: shape.heights, halfWidths: bulges(total, half, wide), bends: shape.bends,
      maxBank: between(random, gentlest, steepest), byPlan: true, tight: true, jumps: jumps.sort((a, b) => a.at - b.at), boostPads: pads.sort((a, b) => a.at - b.at), pits, grounds, open, tunnels, clearance: shape.clearance,
      ...(bands ? { leaps: bands.leaps } : {}),
    },
    features: { jumps: jumps.length, loops: coils, sections: sections.sort((a, b) => a.from - b.from).map(({ kind }) => kind), tunnel: tunnels.length > 0, drops: open.length, crossings: crossings.length, ...laid, ...(bands ? { leaps: bands.leaps.length } : {}), ...(asked ? { stops: asked.length + 1 } : {}) },
    missing, leapsWanted: bands ? Math.ceil(bands.wanted * 0.4) : 0,
  };
}
