import * as exact from '../math/exact';
import type { Corner, Loop } from '../track/circuitBuilder';
import { loopAdvance } from '../track/circuitBuilder';
import type { Random } from './courseCode';
import { between, chance, pick } from './courseCode';
import type { Shape, Size, Speed } from './traits';

/** Rampa de salto: lo que sube, lo que cae detrás y la recta que hay que dejarle libre al vuelo desde el filo. */
export interface Ramp { readonly rise: number; readonly drop: number; readonly flight: number }
/** Looping: radio en lo más alto y cuánto se aparta la salida, a izquierda o a derecha. */
export interface Coil { readonly radius: number; readonly shift: number }

/** Para qué es la recta que sigue a cada vértice del trazado. */
export type Use = { readonly kind: 'plain' | 'start' | 'approach' | 'exit' } | { readonly kind: 'jump'; /** Una detrás de otra. */ readonly ramps: readonly Ramp[] };

export interface Layout {
  readonly corners: ReadonlyArray<Corner | Loop>;
  readonly uses: readonly Use[];
  readonly startAt: number;
}

/** Lo que manda sobre el dibujo antes de empezarlo. */
export interface Brief {
  readonly shape: Shape;
  readonly size: Size;
  readonly speed: Speed;
  /** Semiancho normal de la pista. */
  readonly half: number;
  readonly ramps: readonly Ramp[];
  readonly coils: readonly Coil[];
  /** Entre qué medidas tiene que quedar la vuelta. */
  readonly lengths: readonly [number, number];
}

interface Point { x: number; z: number }
/** Un motivo ya medido: por dónde pasa, a lo largo y hacia un lado, el sitio que pide y lo que alarga la vuelta. */
interface Detour { readonly via: ReadonlyArray<readonly [along: number, aside: number]>; readonly room: number; readonly extra: number; readonly radius: number }
type Task = { readonly kind: 'plain' | 'start' } | { readonly kind: 'jump'; readonly ramps: readonly Ramp[] } | { readonly kind: 'loop'; readonly coil: Coil };
/** Cómo se trata un dibujo al redondearlo. */
interface Manner {
  /** Lo que se deja que una curva muy cerrada se coma de sus rectas. */
  readonly longestCut: number;
  /** Vértices que tienen que quedar, como poco. */
  readonly fewest: number;
  /** Las esquinas son lo que cuenta: antes de quitar una, se alargan sus lados. */
  readonly rigid: boolean;
}
/** Polígono a medio hacer. Cada lado va del vértice de su índice al siguiente, y lleva lo que tiene que caber en él. */
interface Outline { readonly points: Point[]; readonly tasks: Task[]; readonly radii: number[]; readonly manner: Manner }
/** Un dibujo recién hecho: sin escala, o ya a la suya si sus medidas dependen de las curvas. */
interface Drawing { readonly points: Point[]; readonly scaled?: boolean; readonly manner?: Partial<Manner>; readonly detours?: readonly Detour[]; /** Lo que miden los rizos que lleva en las esquinas. */ readonly curls?: readonly number[] }

/** Vuelta por el centro de la pista, en unidades. Las hechas a mano van de 52 000 a 100 000. */
export const LENGTHS: Readonly<Record<Size, readonly [number, number]>> = { sprint: [27000, 38000], short: [44000, 58000], medium: [66000, 88000], long: [102000, 134000], marathon: [156000, 200000] };
/** Vértices de una vuelta irregular: el original pone de 9 a 13 (course.c, Course_GenerateRandomCourse). */
const CORNERS: Readonly<Record<Size, readonly [number, number]>> = { sprint: [4, 6], short: [5, 9], medium: [8, 12], long: [11, 17], marathon: [15, 22] };
/** Lo más cerca del centro que puede caer un vértice, respecto al más alejado: cuanto menos, más se retuerce. */
const NEAREST: Readonly<Record<Speed, number>> = { fast: 0.6, twisty: 0.34, balanced: 0.46 };
/** Trazados con entrantes: los vértices van uno fuera y otro dentro. Probabilidad, y distancias al centro de unos y de otros. */
const LOBED: Readonly<Record<Speed, number>> = { fast: 0.25, twisty: 0.6, balanced: 0.45 };
const LOBES = { out: [0.8, 1], in: [0.3, 0.52] } as const;
/** Lo mismo en una estrella: puntas mucho más afiladas. Y cuántas tiene. */
const SPIKES = { out: [0.82, 1], in: [0.2, 0.38] } as const;
const TIPS: Readonly<Record<Size, readonly [number, number]>> = { sprint: [2, 3], short: [3, 4], medium: [3, 5], long: [5, 7], marathon: [6, 9] };
/** Vértices de un óvalo, y de la base de la que salen las eses y los nudos. */
const FEW_CORNERS: Readonly<Record<Size, readonly [number, number]>> = { sprint: [3, 4], short: [3, 5], medium: [3, 5], long: [4, 6], marathon: [4, 7] };
const KNOT_CORNERS: Readonly<Record<Size, readonly [number, number]>> = { sprint: [5, 6], short: [5, 7], medium: [6, 9], long: [7, 12], marathon: [9, 14] };
/** Rizos de los que llevan las esquinas de un nudo, y lo menos que mide el lado de uno. */
const CURLS: Readonly<Record<Size, readonly [number, number]>> = { sprint: [1, 1], short: [1, 2], medium: [2, 3], long: [3, 5], marathon: [4, 6] }, CURL_LEAST = 3400;
/** Manzanas que rodea una pista de ángulos rectos. */
const BLOCKS: Readonly<Record<Size, readonly [number, number]>> = { sprint: [1, 3], short: [2, 5], medium: [4, 8], long: [6, 12], marathon: [9, 16] };
/** Lo largo que es, respecto a su ancho, un trazado de dos rectas. */
const STRETCH = [3.2, 7] as const;

/**
 * Lo que rompe un lado largo: chicane, un quiebro a cada lado; pocket, un entrante en U; switchback, dos horquillas seguidas que
 * obligan a volver sobre los pasos; slalom, eses.
 */
type Motif = 'chicane' | 'pocket' | 'switchback' | 'slalom';
/** Probabilidad de cada uno de los que puede llevar una vuelta irregular, y entre cuáles se elige. */
const MOTIFS: Readonly<Record<Speed, { readonly odds: readonly number[]; readonly kinds: readonly Motif[] }>> = {
  fast: { odds: [0.6, 0.2, 0.2, 0.2, 0.1], kinds: ['chicane', 'pocket', 'pocket', 'slalom'] },
  twisty: { odds: [1, 0.85, 0.5, 0.6, 0.5], kinds: ['chicane', 'pocket', 'switchback', 'switchback', 'slalom'] },
  balanced: { odds: [0.9, 0.5, 0.35, 0.4, 0.3], kinds: ['chicane', 'pocket', 'switchback', 'slalom'] },
};
/** Los que caben según lo que mide la vuelta. */
const MOST_MOTIFS: Readonly<Record<Size, number>> = { sprint: 0, short: 2, medium: 3, long: 4, marathon: 5 };
/** Lados de eses en un slalom, y curvas en cada uno. */
const WEAVES: Readonly<Record<Size, readonly [sides: number, turns: number]>> = { sprint: [1, 3], short: [1, 5], medium: [2, 5], long: [3, 6], marathon: [4, 6] };
type Radii = Readonly<Record<Speed, readonly [number, number]>>;
/** Radio que se intenta dar a las curvas, según el dibujo. */
const RADII: Readonly<Record<Shape, Radii>> = {
  ring: { fast: [1900, 3900], twisty: [1000, 1700], balanced: [1150, 2700] },
  oval: { fast: [5200, 9000], twisty: [2400, 4200], balanced: [3600, 6600] },
  straights: { fast: [2300, 4200], twisty: [1000, 1500], balanced: [1500, 2500] },
  blocks: { fast: [1700, 2900], twisty: [980, 1200], balanced: [1200, 1800] },
  hairpins: { fast: [1600, 2300], twisty: [1000, 1250], balanced: [1200, 1650] },
  spikes: { fast: [1500, 2400], twisty: [980, 1200], balanced: [1100, 1650] },
  slalom: { fast: [2500, 3900], twisty: [1100, 1600], balanced: [1700, 2600] },
  knot: { fast: [1900, 3600], twisty: [1050, 1700], balanced: [1300, 2600] },
};
/** Radio de las horquillas más cerradas del juego (canyonCircuit.ts), y lo menos que puede medir respecto al semiancho. */
const TIGHTEST = 980;
const ROUNDNESS = 2.6;
const MANNER: Manner = { longestCut: 3600, fewest: 5, rigid: false };
/** De aquí no pasa ni la que da la vuelta entera: ese vértice se quitará. */
const HOPELESS_CUT = 9000;
/** Tangente de medio giro por debajo de la que un vértice no es una curva. */
const STRAIGHT = 0.004;

/** Detrás de la salida caben la parrilla de 30 naves y la recarga; delante, sitio para lanzarse. */
const BEHIND = [5200, 6400] as const;
const AHEAD = 3800;
/** Lo que mide una rampa, y la caída que tiene detrás. */
export const RUN = 1300;
export const FALL = 950;
/** Recta antes de la rampa, y antes y después de un looping. */
export const RUN_IN = 1000;
const COIL_ROOM = [2400, 2000] as const;
const PLAIN_ROOM = 150;
/** Más vértices que estos, el editor no los admite (editor/sketch.ts, LIMITS). */
const MOST_CORNERS = 40;
/** Veces que se alarga un dibujo para que quepan sus curvas antes de tirarlo. */
const PULLS = 6, RIGID_PULLS = 24;
/** Mitad del lado que se le pone a una punta afilada, respecto al radio de las curvas que lo cierran. */
const BLUNT = 1.1;
/** Esquinas en las que cabe un rizo, en radianes de giro, y el radio de sus curvas respecto a su lado. */
const CURL_TURN = [1, 2.05] as const, CURL_ROUND = 0.44;
/** Lo que se come de su recta una curva corriente, y lo más que se encoge un dibujo para hacer sitio a los encargos. */
const USUAL_CUT = 1500;
const SMALLEST = 0.3;
const SPILL = 1.4;

/** Lo que mide la recta que pide cada lado, sin contar sus curvas. */
export function roomFor(task: Task): number {
  if (task.kind === 'start') return BEHIND[1] + AHEAD;
  if (task.kind === 'jump') return RUN_IN + task.ramps.reduce((sum, { flight }) => sum + RUN + flight, 0);
  if (task.kind === 'loop') return COIL_ROOM[0] + loopAdvance(task.coil.radius) + COIL_ROOM[1];
  return PLAIN_ROOM;
}

/**
 * Vértices repartidos alrededor de un centro, cada uno a una distancia al azar: así la vuelta nunca se cruza consigo misma. Es como
 * dibuja el original sus pistas (course.c, Course_GenerateRandomCourse: ángulo (i + azar·0.2)/n y radio 1000 + azar·10000).
 */
const around = (random: Random, count: number, reach: (i: number) => readonly [number, number], from: number, to: number): Point[] => Array.from({ length: count }, (_, i) => {
  const angle = from + ((i + between(random, -0.2, 0.2)) / (to - from === Math.PI * 2 ? count : count - 1)) * (to - from), radius = between(random, ...reach(i));
  return { x: exact.cos(angle) * radius, z: exact.sin(angle) * radius };
});

/** Dos lóbulos recorridos en sentidos contrarios; los dos lados que los unen se cruzan en el centro. */
function twoLobes(random: Random, count: number, nearest: number): Point[] {
  const first = Math.min(count - 3, Math.max(3, Math.round(count * between(random, 0.4, 0.6)))), open = between(random, 0.75, 1), small = between(random, 0.5, 0.95), apart = 1.35;
  const reach = (): readonly [number, number] => [nearest, 1], one = around(random, first, reach, open, Math.PI * 2 - open), two = around(random, count - first, reach, Math.PI - open, open - Math.PI);
  return [...one.map(({ x, z }) => ({ x: (x - apart) * small, z: z * small })), ...two.map(({ x, z }) => ({ x: x + apart, z }))];
}

/** Dos vueltas alrededor del mismo centro, una más abierta y otra más cerrada a cada lado: se cruzan varias veces. */
function twiceAround(random: Random, count: number): Point[] {
  const n = count + 1 - (count % 2), deep = between(random, 0.3, 0.45);
  // Con un número impar de vértices, la segunda vuelta cae entre los de la primera. En estrella, además, todos llegan igual de lejos.
  const star = chance(random, 0.35);
  return Array.from({ length: n }, (_, i) => {
    const angle = ((i + between(random, -0.12, 0.12)) / n) * Math.PI * 4, radius = star ? between(random, 0.85, 1) : 1 - deep * (1 - exact.cos((i / n) * Math.PI * 2)) - between(random, 0, 0.14);
    return { x: exact.cos(angle) * radius, z: exact.sin(angle) * radius };
  });
}

/** El borde de unas manzanas juntas, de calles a distancias desiguales. @returns nada si se tocan por una esquina o dejan un patio dentro */
function aroundBlocks(random: Random, count: number): Point[] | null {
  const across = Math.max(2, Math.ceil(Math.sqrt(count * 1.7))), key = (x: number, z: number): string => `${x},${z}`, blocks = new Set([key(0, 0)]), cells: Array<readonly [number, number]> = [[0, 0]];
  const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
  for (let tries = 0; blocks.size < count && tries < 200; tries++) {
    // Mejor desde las últimas: así salen brazos y no un bloque macizo.
    const [x, z] = cells[Math.floor(cells.length * Math.sqrt(random()))], [dx, dz] = pick(random, SIDES), nx = x + dx, nz = z + dz;
    if (blocks.has(key(nx, nz)) || Math.abs(nx) > across || Math.abs(nz) > across) continue;
    if (SIDES.filter(([ax, az]) => blocks.has(key(nx + ax, nz + az))).length > (chance(random, 0.12) ? 2 : 1)) continue;
    blocks.add(key(nx, nz));
    cells.push([nx, nz]);
  }
  const lines = (): number[] => { const out = [0]; for (let i = 0; i <= across * 2 + 2; i++) out.push(out[i] + between(random, 0.8, 2.1)); return out; };
  const xs = lines(), zs = lines(), edges = new Map<string, readonly [number, number]>();
  // Cada lado que da a la calle, en el mismo sentido: el final de uno es el principio del siguiente.
  for (const [x, z] of cells) for (const [i, [dx, dz]] of SIDES.entries()) {
    if (blocks.has(key(x + dx, z + dz))) continue;
    const CORNER = [[1, 0], [1, 1], [0, 1], [0, 0]] as const, [ax, az] = CORNER[i], [bx, bz] = CORNER[(i + 1) % 4], from = key(x + ax, z + az);
    if (edges.has(from)) return null;
    edges.set(from, [x + bx, z + bz]);
  }
  const out: Point[] = [], [first] = edges.keys();
  let at = first, before = '', walked = 0;
  do {
    const [x, z] = at.split(',').map(Number), next = edges.get(at)!, heading = `${Math.sign(next[0] - x)},${Math.sign(next[1] - z)}`;
    if (heading !== before) out.push({ x: xs[x + across], z: zs[z + across] });
    before = heading;
    at = key(...next);
    walked++;
  } while (at !== first);
  if (walked < edges.size) return null;
  // El primer punto puede estar en mitad de un lado.
  const [p] = out, q = out[1], o = out[out.length - 1];
  if ((p.x === q.x && p.x === o.x) || (p.z === q.z && p.z === o.z)) out.shift();
  return out;
}

/** Filas de ida y vuelta, unidas por horquillas, y un lado de regreso. A su escala: el hueco entre dos filas lo pone el radio. */
function rowsOfHairpins(random: Random, target: number, radius: number, longest: number): Point[] {
  const gap = (): number => radius * (chance(random, 0.6) ? 2.04 : between(random, 2.1, 3.4)), usual = radius * 2.5;
  // Tantas filas como quepan sin que ninguna se quede corta.
  const most = Math.max(2, Math.floor(target / (longest + usual) / 2)), rows = 2 * Math.max(2, Math.min(6, Math.round(between(random, 0.55, 1) * most)));
  const long = Math.max(longest, (target - usual * 2 * (rows - 1)) / rows), out: Point[] = [], lean = between(random, -0.35, 0.35);
  let z = 0;
  const start = -radius * between(random, 2.1, 3);
  out.push({ x: start, z });
  for (let i = 0; i < rows - 1; i++) {
    // Las del centro se quedan más o menos lejos; la primera y la última, que cierran, llegan hasta el lado de regreso.
    const x = i % 2 === 0 ? long * between(random, 0.72, 1) : long * between(random, 0, 0.26), step = gap();
    out.push({ x: x + z * lean, z }, { x: x + (z + step) * lean, z: z + step });
    z += step;
  }
  out.push({ x: start + z * lean, z });
  return out;
}

const lengthOf = (points: readonly Point[], i: number): number => {
  const a = points[i], b = points[(i + 1) % points.length];
  return exact.hypot(b.x - a.x, b.z - a.z);
};

/** Rumbo de la recta de un lado con looping, que no apunta al vértice siguiente porque sale corrida, y lo que mide a lo largo. */
type Heading = { readonly hx: number; readonly hz: number; readonly long: number } | null;

/** En planta (x, z), la izquierda de (hx, hz) es (hz, −hx). Entre los dos vértices hay `long` a lo largo y `shift` a la izquierda. */
function headingOf(points: readonly Point[], tasks: readonly Task[], i: number): Heading {
  const task = tasks[i];
  if (task.kind !== 'loop') return null;
  const a = points[i], b = points[(i + 1) % points.length], d = lengthOf(points, i), ux = (b.x - a.x) / d, uz = (b.z - a.z) / d, { shift } = task.coil;
  const long = Math.sqrt(Math.max(1, d * d - shift * shift));
  return { hx: (ux * long - uz * shift) / d, hz: (uz * long + ux * shift) / d, long };
}

/** Tangente de medio giro en un vértice: lo que un arco de radio 1 se come de cada recta. */
function biteAt(points: readonly Point[], tasks: readonly Task[], i: number): number {
  const n = points.length, bearing = (k: number): number => {
    const a = points[k], b = points[(k + 1) % n], fixed = headingOf(points, tasks, k);
    return fixed ? exact.atan2(fixed.hz, fixed.hx) : exact.atan2(b.z - a.z, b.x - a.x);
  };
  const turn = bearing(i) - bearing((i + n - 1) % n);
  return exact.tan(Math.abs(exact.atan2(exact.sin(turn), exact.cos(turn))) / 2);
}

/** Lo que el arco de un vértice querría comerse de sus rectas. */
const wantedCut = (radius: number, bite: number, least: number, longest: number): number => Math.min(radius * bite, Math.max(longest, Math.min(HOPELESS_CUT, least * bite)));

/** Alarga un lado: corta el trazado por su mitad y separa las dos partes, así que lo que no se cruzaba sigue sin cruzarse. */
function pull(points: readonly Point[], i: number, extra: number): void {
  const a = points[i], b = points[(i + 1) % points.length], d = lengthOf(points, i), hx = (b.x - a.x) / d, hz = (b.z - a.z) / d;
  const middle = ((a.x + b.x) * hx + (a.z + b.z) * hz) / 2;
  for (const p of points) {
    if (p.x * hx + p.z * hz <= middle) continue;
    p.x += hx * extra;
    p.z += hz * extra;
  }
}

/** Reparte los encargos: la salida va en el lado más largo, como en el original, y los demás, en otros lados largos. */
function assign(random: Random, points: readonly Point[], { ramps, coils }: Brief): Task[] {
  const tasks: Task[] = points.map(() => ({ kind: 'plain' }));
  const free = (): number[] => tasks.map((_, i) => i).filter((i) => tasks[i].kind === 'plain').sort((a, b) => lengthOf(points, b) - lengthOf(points, a));
  tasks[free()[0]] = { kind: 'start' };
  // Los saltos, de uno en uno mientras haya lados; si son muchos, de dos en dos o de tres en tres.
  const spare = Math.max(1, free().length - coils.length), rows = Math.min(spare, Math.max(1, Math.ceil(ramps.length / (ramps.length > 3 ? between(random, 1.6, 3.2) : 1)))), series: Ramp[][] = Array.from({ length: rows }, () => []);
  ramps.forEach((ramp, i) => series[i % rows].push(ramp));
  for (const task of [...coils.map((coil): Task => ({ kind: 'loop', coil })), ...series.filter((row) => row.length > 0).map((row): Task => ({ kind: 'jump', ramps: row }))]) {
    const sides = free();
    if (sides.length > 0) tasks[pick(random, sides.slice(0, Math.ceil(sides.length / 2)))] = task;
  }
  return tasks;
}

/** Mide un motivo. @param range entre qué radios van sus curvas; @param least el de la más cerrada que se admite */
function detourOf(random: Random, kind: Motif, range: readonly [number, number], least: number, turns = 4): Detour {
  if (kind === 'chicane') {
    const long = between(random, 2600, 3000 + range[1] * 0.4), aside = long * between(random, 0.34, 0.5);
    return { via: [[0, aside], [long, -aside]], room: long * 3, extra: aside * 1.4, radius: Math.max(least * 1.02, between(random, ...range)) };
  }
  if (kind === 'slalom') {
    // Cuanto más se apartan las eses, más cerradas: el arco de cada una llega justo hasta la siguiente.
    const radius = Math.max(least * 1.03, between(random, ...range)), sway = between(random, 0.27, 0.56), long = radius * 2.06 * exact.sin(exact.atan(sway * 2)) * 1.12, aside = long * sway;
    return { via: Array.from({ length: turns }, (_, i) => [i * long, i % 2 ? -aside : aside] as const), room: long * (turns + 1), extra: (exact.hypot(1, sway * 2) - 1) * long * turns, radius };
  }
  if (kind === 'pocket') {
    const radius = Math.max(least * 1.05, between(random, ...range) * 0.8), wide = radius * between(random, 2.05, 2.8), deep = radius * 2 + between(random, 400, 3600), lean = wide * between(random, -0.15, 0.25);
    return { via: [[0, 0], [lean, deep], [wide - lean, deep], [wide, 0]], room: wide + radius * 2.4, extra: deep * 2, radius };
  }
  const radius = least * between(random, 1.04, 1.25), long = radius * 2 + between(random, 1200, 5200), step = radius * 2.03;
  return { via: [[long, 0], [long, step], [0, step], [0, step * 2]], room: long + radius * 2.4, extra: long * 2 + step * 2, radius };
}

/** Cambia un lado sin encargo por un motivo; si no cabe, se alarga antes. */
function detour(random: Random, { points, tasks, radii }: Outline, { via, room, radius }: Detour): void {
  const sides = tasks.map((_, i) => i).filter((i) => tasks[i].kind === 'plain').sort((a, b) => lengthOf(points, b) - lengthOf(points, a));
  if (sides.length === 0) return;
  const i = pick(random, sides.slice(0, Math.ceil(sides.length / 2))), missing = room - lengthOf(points, i);
  if (missing > 0) pull(points, i, missing);
  const a = points[i], b = points[(i + 1) % points.length], d = lengthOf(points, i), hx = (b.x - a.x) / d, hz = (b.z - a.z) / d;
  const long = Math.max(...via.map(([along]) => along)), from = (d - long) * between(random, 0.35, 0.65), side = chance(random, 0.5) ? 1 : -1;
  points.splice(i + 1, 0, ...via.map(([along, aside]) => ({ x: a.x + hx * (from + along) + hz * aside * side, z: a.z + hz * (from + along) - hx * aside * side })));
  tasks.splice(i + 1, 0, ...via.map((): Task => ({ kind: 'plain' })));
  radii.splice(i + 1, 0, ...via.map(() => radius));
}

/**
 * Cambia una esquina por un rizo, como los enlaces de una autopista: se pasa de largo, se gira al revés y se sale cruzando por encima, o
 * por debajo, de por donde se ha venido.
 */
function curl(random: Random, { points, tasks, radii }: Outline, long: number): void {
  const n = points.length, able = points.map((_, i) => i).filter((i) => {
    const o = points[(i + n - 1) % n], p = points[i], q = points[(i + 1) % n], turn = exact.acos(Math.max(-1, Math.min(1, ((p.x - o.x) * (q.x - p.x) + (p.z - o.z) * (q.z - p.z)) / (lengthOf(points, (i + n - 1) % n) * lengthOf(points, i)))));
    return turn > CURL_TURN[0] && turn < CURL_TURN[1] && lengthOf(points, i) > long && lengthOf(points, (i + n - 1) % n) > long && tasks[i].kind !== 'loop' && tasks[(i + n - 1) % n].kind !== 'loop';
  });
  if (able.length === 0) return;
  const i = pick(random, able), o = points[(i + n - 1) % n], p = points[i], q = points[(i + 1) % n], before = lengthOf(points, (i + n - 1) % n), after = lengthOf(points, i);
  const ux = ((p.x - o.x) / before) * long, uz = ((p.z - o.z) / before) * long, vx = ((q.x - p.x) / after) * long, vz = ((q.z - p.z) / after) * long;
  points.splice(i, 1, { x: p.x + ux, z: p.z + uz }, { x: p.x + ux - vx, z: p.z + uz - vz }, { x: p.x - vx, z: p.z - vz });
  tasks.splice(i, 0, { kind: 'plain' }, { kind: 'plain' });
  radii.splice(i, 1, ...Array.from({ length: 3 }, () => long * CURL_ROUND));
}

/** Lo que cada arco se come de sus rectas, repartiendo el sitio cuando no llega para los dos. */
function cutsOf({ points, tasks, radii, manner: { longestCut } }: Outline, least: number): { cuts: number[]; bites: number[]; headings: Heading[] } {
  const n = points.length, headings = points.map((_, i) => headingOf(points, tasks, i)), bites = points.map((_, i) => biteAt(points, tasks, i));
  const cuts = bites.map((bite, i) => wantedCut(radii[i], bite, least, longestCut));
  // Los lados con encargo mandan: se alargan antes, así que aquí solo se encogen las curvas entre los demás.
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < n; i++) {
    const next = (i + 1) % n, room = (headings[i]?.long ?? lengthOf(points, i)) - roomFor(tasks[i]), asked = cuts[i] + cuts[next];
    if (asked <= room || asked === 0) continue;
    const scale = Math.max(0, room) / asked;
    cuts[i] *= scale;
    cuts[next] *= scale;
  }
  return { cuts, bites, headings };
}

/** Alarga los lados con encargo hasta que quepa. Alargar uno cambia los ángulos de otros: se repasa varias veces. */
function makeRoom({ points, tasks, radii, manner: { longestCut } }: Outline, least: number): void {
  for (let pass = 0; pass < 5; pass++) for (let i = 0; i < points.length; i++) {
    if (tasks[i].kind === 'plain') continue;
    const cut = (k: number): number => wantedCut(radii[k], biteAt(points, tasks, k), least, longestCut);
    const extra = roomFor(tasks[i]) + cut(i) + cut((i + 1) % points.length) - (headingOf(points, tasks, i)?.long ?? lengthOf(points, i));
    if (extra > 0) pull(points, i, extra + 40);
  }
}

/** Cambia una punta muy afilada por dos vértices, uno a cada lado: así la vuelta se da en dos curvas. */
function blunt({ points, tasks, radii }: Outline, i: number, least: number): void {
  const n = points.length, p = points[i], before = lengthOf(points, (i + n - 1) % n), after = lengthOf(points, i), a = points[(i + n - 1) % n], b = points[(i + 1) % n];
  // De un brazo de la punta al otro, atravesado: del que viene al que se va.
  const tx = (b.x - p.x) / after - (a.x - p.x) / before, tz = (b.z - p.z) / after - (a.z - p.z) / before, t = exact.hypot(tx, tz) || 1, apart = least * BLUNT;
  points.splice(i, 1, { x: p.x - (tx / t) * apart, z: p.z - (tz / t) * apart }, { x: p.x + (tx / t) * apart, z: p.z + (tz / t) * apart });
  tasks.splice(i, 0, { kind: 'plain' });
  radii.splice(i, 0, radii[i]);
}

/** Arregla el vértice que no admite un arco decente: lo quita o, si de él sale una recta con encargo, alarga el lado que le falta. */
function mendWorst(shape: Outline, least: number): 'fits' | 'dropped' | 'pulled' | 'hopeless' {
  const { points, tasks, radii, manner: { fewest, rigid } } = shape, { cuts, bites } = cutsOf(shape, least), n = points.length;
  const loose = (i: number): boolean => n > fewest && tasks[i].kind === 'plain' && tasks[(i + n - 1) % n].kind === 'plain';
  // Los que han quedado en línea recta tampoco pintan nada.
  let worst = bites.findIndex((bite, i) => bite < STRAIGHT && loose(i));
  if (worst < 0) {
    let tightest = least;
    for (let i = 0; i < n; i++) {
      const radius = bites[i] < STRAIGHT ? Infinity : cuts[i] / bites[i];
      if (radius < tightest) { tightest = radius; worst = i; }
    }
    if (worst < 0) return 'fits';
    if (rigid || !loose(worst)) {
      const wanted = least * 1.03 * bites[worst], before = (worst + n - 1) % n, after = (worst + 1) % n;
      if (wanted > HOPELESS_CUT) { blunt(shape, worst, least); return 'pulled'; }
      let extra = 0;
      for (const [side, other] of [[before, before], [worst, after]]) {
        const lacking = tasks[side].kind === 'plain' ? PLAIN_ROOM + wanted + least * 1.03 * bites[other] - lengthOf(points, side) : 0;
        if (lacking <= 0) continue;
        pull(points, side, lacking + 20);
        extra += lacking;
      }
      return extra > 0 ? 'pulled' : 'hopeless';
    }
  }
  points.splice(worst, 1);
  tasks.splice(worst, 1);
  radii.splice(worst, 1);
  return 'dropped';
}

/**
 * A qué escala hay que dibujar para que la vuelta mida lo que se busca, contando con lo que se alargarán los lados con encargo: al
 * estirar uno se estira también el de enfrente.
 */
function scaleFor(shape: Outline, target: number): number {
  const sides = shape.points.map((_, i) => lengthOf(shape.points, i)), rooms = shape.tasks.map((task) => (task.kind === 'plain' ? 0 : roomFor(task) + USUAL_CUT * 2));
  const lap = (scale: number): number => sides.reduce((sum, side, i) => sum + side * scale + Math.max(0, rooms[i] - side * scale) * 2, 0);
  const perimeter = sides.reduce((sum, side) => sum + side, 0);
  let low = (target * SMALLEST) / perimeter, high = target / perimeter;
  for (let i = 0; i < 14; i++) { const middle = (low + high) / 2; if (lap(middle) < target) low = middle; else high = middle; }
  return low;
}

/** El dibujo de cada clase, sin girar. Puede no salir. @param target lo que tiene que medir la vuelta */
function draft(random: Random, { shape, size, speed, ramps, coils }: Brief, target: number, least: number): Drawing | null {
  const range = RADII[shape][speed], whole = ([from, to]: readonly [number, number]): number => Math.round(between(random, from - 0.49, to + 0.49)), errands = Math.min(ramps.length, 3) + coils.length;
  const full = Math.PI * 2, nearest = NEAREST[speed];
  switch (shape) {
    case 'oval': {
      const count = Math.max(errands + 1, whole(FEW_CORNERS[size]));
      return { points: around(random, count, () => [0.72, 1], 0, full), manner: { longestCut: 15000, fewest: 3 } };
    }
    case 'straights': {
      // Un rectángulo larguísimo, con las puntas más anchas o más estrechas y, a veces, un codo en una de las rectas.
      const long = between(random, ...STRETCH), half = (): number => between(random, 0.35, 0.65), points = [{ x: -long / 2, z: -half() }, { x: long / 2, z: -half() }, { x: long / 2, z: half() }, { x: -long / 2, z: half() }];
      const elbows = Math.max(errands + 1 - 2, chance(random, 0.5) ? 1 : 0);
      for (let i = 0; i < elbows; i++) {
        const k = i % 2 === 0 ? 0 : points.length - 2, a = points[k], b = points[k + 1], t = between(random, 0.35, 0.65);
        points.splice(k + 1, 0, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t + between(random, 0.12, 0.4) * (chance(random, 0.5) ? 1 : -1) });
      }
      return { points, manner: { fewest: 4, longestCut: 6000 } };
    }
    case 'blocks': {
      const points = aroundBlocks(random, Math.max(errands, whole(BLOCKS[size])));
      return points && { points, manner: { fewest: 4, rigid: true } };
    }
    case 'hairpins': {
      const radius = Math.max(least * 1.03, between(random, ...range)), rooms = [roomFor({ kind: 'start' }), ...ramps.map((ramp) => roomFor({ kind: 'jump', ramps: [ramp] })), ...coils.map((coil) => roomFor({ kind: 'loop', coil }))];
      return { points: rowsOfHairpins(random, target, radius, Math.max(...rooms.slice(1), 7000) + radius * 2.2), scaled: true, manner: { rigid: true, fewest: 6 } };
    }
    case 'spikes': {
      const tips = Math.max(whole(TIPS[size]), Math.ceil((errands + 2) / 2));
      return { points: around(random, tips * 2, (i) => (i % 2 ? SPIKES.in : SPIKES.out), 0, full), manner: { fewest: 4 } };
    }
    case 'slalom': {
      const [sides, turns] = WEAVES[size], count = Math.max(errands + sides + 1, whole(FEW_CORNERS[size]));
      return { points: around(random, count, () => [0.7, 1], 0, full), detours: Array.from({ length: sides }, () => detourOf(random, 'slalom', range, least, whole([turns - 1, turns + 2]))), manner: { fewest: 3 } };
    }
    case 'knot': {
      const count = Math.max(errands + 3, whole(KNOT_CORNERS[size]));
      // Un ocho tiene un solo cruce, y dos vueltas al mismo centro, pocos: en las vueltas largas saben a poco.
      if (size !== 'long' && size !== 'marathon' && chance(random, 0.3)) return { points: twoLobes(random, Math.max(7, count), nearest) };
      if (size !== 'marathon' && chance(random, 0.35)) return { points: twiceAround(random, count) };
      // El lado del rizo da para subir al piso de arriba antes de volver a pasar por el mismo sitio.
      const base = Math.max(4, errands + 1, whole(FEW_CORNERS[size]) + 1);
      return { points: around(random, base, () => [0.75, 1], 0, full), curls: Array.from({ length: whole(CURLS[size]) }, () => Math.max(CURL_LEAST, least * between(random, 2.3, 3.1))), manner: { fewest: 4 } };
    }
    default: {
      const { odds, kinds } = MOTIFS[speed], detours = odds.slice(0, MOST_MOTIFS[size]).filter((p) => chance(random, p)).map(() => detourOf(random, pick(random, kinds), range, least));
      // Los motivos ya traen sus curvas: el anillo lleva menos.
      const lobed = chance(random, LOBED[speed]), count = Math.max(MANNER.fewest, errands + 3, whole(CORNERS[size]) - detours.length), even = lobed ? Math.max(6, count + (count % 2)) : count;
      return { points: around(random, even, (i) => (!lobed ? [nearest, 1] : i % 2 ? LOBES.in : LOBES.out), 0, full), detours };
    }
  }
}

/** Dibuja la pista en planta. Puede no salir: entonces no devuelve nada y se prueba con otros números. */
export function drawLayout(random: Random, brief: Brief): Layout | null {
  const { shape: kind, speed, half, lengths: [shortest, longest] } = brief, least = Math.max(TIGHTEST, half * ROUNDNESS), target = between(random, shortest, longest) * between(random, 0.88, 1);
  const drawing = draft(random, brief, target, least);
  if (!drawing) return null;
  const { points, detours = [], curls = [], scaled = false } = drawing, manner: Manner = { ...MANNER, ...drawing.manner };
  const wide = scaled || kind === 'knot' || kind === 'straights' ? 1 : between(random, 1, kind === 'ring' || kind === 'oval' ? 2.3 : 1.5), turned = between(random, 0, Math.PI * 2), flip = chance(random, 0.5) ? -1 : 1;
  for (const p of points) {
    const x = p.x * wide, z = p.z * flip;
    p.x = x * exact.cos(turned) - z * exact.sin(turned);
    p.z = x * exact.sin(turned) + z * exact.cos(turned);
  }
  // Recorrido al revés, las curvas que eran a un lado son al otro.
  if (chance(random, 0.5)) points.reverse();
  const tasks = assign(random, points, brief), start = tasks.findIndex(({ kind: use }) => use === 'start');
  // El lado de la salida es el que cierra el trazado.
  const turn = <T>(list: T[]): T[] => [...list.slice(start + 1), ...list.slice(0, start + 1)];
  const shape: Outline = { points: turn(points), tasks: turn(tasks), radii: points.map(() => Math.max(least * 1.02, between(random, ...RADII[kind][speed]))), manner };
  if (!scaled) {
    // Los encargos y los motivos alargan la vuelta: se les hace sitio de antemano.
    const scale = scaleFor(shape, Math.max(target * 0.45, target - detours.reduce((sum, { extra }) => sum + extra, 0) - curls.reduce((sum, long) => sum + long * 4, 0)));
    for (const p of shape.points) { p.x *= scale; p.z *= scale; }
  }
  for (const one of detours) detour(random, shape, one);
  for (const long of curls) curl(random, shape, long);
  for (let pulls = 0; ;) {
    makeRoom(shape, least);
    // Las curvas recortan algo del contorno, pero no tanto: ya se ha ido de largo.
    if (shape.points.reduce((sum, _, i) => sum + lengthOf(shape.points, i), 0) > longest * SPILL) return null;
    const result = mendWorst(shape, least);
    if (result === 'fits') break;
    if (result === 'hopeless' || (result === 'pulled' && ++pulls > (manner.rigid ? RIGID_PULLS : PULLS))) return null;
  }
  return shape.points.length > MOST_CORNERS ? null : finish(random, shape, least);
}

/** Redondea las curvas, mete los loopings en su recta y coloca la salida. */
function finish(random: Random, shape: Outline, least: number): Layout | null {
  const { points, tasks } = shape, n = points.length, { cuts, bites, headings } = cutsOf(shape, least), corners: Array<Corner | Loop> = [], uses: Use[] = [];
  for (let i = 0; i < n; i++) {
    const { x, z } = points[i], task = tasks[i], heading = headings[i];
    corners.push({ x, z, radius: bites[i] < STRAIGHT ? 9000 : Math.min(9000, cuts[i] / bites[i]) });
    if (task.kind === 'loop' && heading) {
      const { hx, hz, long } = heading, { radius, shift } = task.coil, spare = long - cuts[i] - cuts[(i + 1) % n] - roomFor(task);
      if (spare < -1) return null;
      const at = cuts[i] + COIL_ROOM[0] + spare * between(random, 0.2, 0.8);
      corners.push({ x: x + hx * at, z: z + hz * at, loop: radius, shift });
      uses.push({ kind: 'approach' }, { kind: 'exit' });
    } else uses.push(task.kind === 'loop' ? { kind: 'plain' } : task);
  }
  const closing = lengthOf(points, n - 1) - cuts[n - 1] - cuts[0];
  // Al alargar lados se ha ido corriendo hacia uno: se vuelve a centrar.
  const xs = points.map((p) => p.x), zs = points.map((p) => p.z), midX = (Math.min(...xs) + Math.max(...xs)) / 2, midZ = (Math.min(...zs) + Math.max(...zs)) / 2;
  return { corners: corners.map((c) => ({ ...c, x: c.x - midX, z: c.z - midZ })), uses, startAt: between(random, BEHIND[0], Math.min(BEHIND[1], closing - AHEAD)) / closing };
}
