import type { RaceTheme } from '../audio/localAudio';
import type { Reading, Source } from '../original/cartridge';
import { readCartridge, readExtract } from '../original/cartridge';
import type { OriginalLayout, Shape } from '../original/courseData';
import { readLayouts } from '../original/courseData';
import type { PackFile } from '../pack/pack';
import { isCartridge, isExtract } from '../pack/pack';
import type { Theme } from '../rendering/palette';
import { ABYSS_NIGHT, CANYON_DUSK, CITY_NIGHT, CLOUD_NIGHT, DISTRICT_NIGHT, EMBER_NIGHT, GLACIER_NIGHT, HUSH_NIGHT, OCEAN_NIGHT, SAND_DUSK } from '../rendering/palette';
import type { CourseSpec } from './courses';
import { listOf, thingsOf } from './generatedCourses';

/**
 * Las pistas originales, leídas del cartucho de quien juega. El juego no las trae: hasta que se elige el archivo, este apartado está
 * vacío. Lo leído se queda en el navegador, para no tener que elegirlo cada vez.
 */
const PREFIX = 'o-', KEY = 'pistas-originales';
/** Lo que se guarda cuando se quitan a propósito: así no vuelven solas al abrir el juego. */
const FORGOTTEN = '';
/** Lo que deja `jugar-con-nvidia.sh` junto al cartucho, en la carpeta que contiene la del juego, y el nombre con el que llega. */
const EXTRACT = '../pistas-originales.js', EXTRACT_NAME = 'pistasOriginales';

/** Las copas del original, de seis pistas cada una. */
export const CUP_NAMES = ['Jack Cup', 'Queen Cup', 'King Cup', 'Joker Cup'] as const;
export const PER_CUP = 6;
/** Las pistas de una copa, por su número y en su orden. */
export const originalsOfCup = (cup: number): string[] => Array.from({ length: PER_CUP }, (_, i) => idOf(cup * PER_CUP + i));

/** Lo nuestro de cada sitio: el decorado, que sale de los que ya hay, y el color con el que se dibuja en el menú. */
interface Venue {
  readonly theme: Theme;
  readonly neon: number;
  readonly music: RaceTheme;
  /** A qué altura del suelo, del mar o de las nubes va el punto más bajo de la pista. Por debajo tiene que caber un túnel, aunque vaya de lado. */
  readonly clearance: number;
}
const VENUES = {
  city: { theme: CITY_NIGHT, neon: 0xffa23c, music: 'muteCity', clearance: 760 },
  port: { theme: DISTRICT_NIGHT, neon: 0xff4fa3, music: 'portTown', clearance: 760 },
  sea: { theme: OCEAN_NIGHT, neon: 0x43d9e8, music: 'bigBlue', clearance: 900 },
  sand: { theme: SAND_DUSK, neon: 0xffc23c, music: 'sandOcean', clearance: 900 },
  forest: { theme: ABYSS_NIGHT, neon: 0x59e07a, music: 'devilsForest', clearance: 1900 },
  snow: { theme: GLACIER_NIGHT, neon: 0x9fe8ff, music: 'whiteLand', clearance: 900 },
  sector: { theme: CLOUD_NIGHT, neon: 0x9a7bff, music: 'sector', clearance: 1900 },
  canyon: { theme: CANYON_DUSK, neon: 0xff7a3c, music: 'redCanyon', clearance: 900 },
  fire: { theme: EMBER_NIGHT, neon: 0xff5a2c, music: 'sandOcean', clearance: 900 },
  silence: { theme: HUSH_NIGHT, neon: 0x7fc8ff, music: 'silence', clearance: 1900 },
} as const satisfies Record<string, Venue>;

/** Nombre y sitio de cada una, en el orden del cartucho (fzx_course.h, COURSE_*). Tres suenan distinto que las demás de su sitio. */
const COURSES: ReadonlyArray<readonly [name: string, venue: keyof typeof VENUES, music?: RaceTheme]> = [
  ['Mute City', 'city'], ['Silence', 'silence'], ['Sand Ocean', 'sand'], ["Devil's Forest", 'forest'], ['Big Blue', 'sea'], ['Port Town', 'port'],
  ['Sector Alpha', 'sector'], ['Red Canyon', 'canyon'], ["Devil's Forest 2", 'forest'], ['Mute City 2', 'city'], ['Big Blue 2', 'sea'], ['White Land', 'snow'],
  ['Fire Field', 'fire'], ['Silence 2', 'silence'], ['Sector Beta', 'sector'], ['Red Canyon 2', 'canyon'], ['White Land 2', 'snow'], ['Mute City 3', 'city'],
  ['Rainbow Road', 'sector'], ["Devil's Forest 3", 'forest'], ['Space Plant', 'port', 'redCanyon'], ['Sand Ocean 2', 'sand'], ['Port Town 2', 'port'], ['Big Hand', 'snow'],
];

const idOf = (index: number): string => `${PREFIX}${index + 1}`;

/** El número de una pista original, desde cero, o nada si no es una de ellas. */
export function originalIndexOf(id: string): number | null {
  const index = id.startsWith(PREFIX) ? Number(id.slice(PREFIX.length)) - 1 : -1;
  return Number.isInteger(index) && index >= 0 && index < COURSES.length ? index : null;
}

/** Lo que tiene, dicho cosa por cosa. */
function describe({ knots }: OriginalLayout): string {
  const runs = (fits: (shape: Shape) => boolean): number => knots.filter(({ shape }, i) => fits(shape) && !fits(knots[(i + knots.length - 1) % knots.length].shape)).length;
  const count = (shape: Shape): number => runs((one) => one === shape), bands = knots.filter(({ jump }) => jump !== null).length;
  const sections = ([['tube', 'pipe'], ['cylinder', 'cylinder'], ['half pipe', 'halfPipe']] as const).flatMap(([name, shape]) => Array.from({ length: count(shape) }, () => name));
  const spots = (thing: 'ice' | 'dirt' | 'mines'): number => knots.filter((knot) => knot[thing] !== null).length;
  const has = [
    ...(bands > 0 ? ['leap bands'] : []), ...(spots('mines') > 0 ? ['mines'] : []),
    ...thingsOf({ jumps: count('air'), loops: 0, sections, tunnel: count('tunnel') > 0, drops: count('open'), crossings: 0, ice: spots('ice'), mud: spots('dirt') }),
  ];
  const text = has.length > 0 ? listOf(has) : 'corners and boost pads, and nothing else';
  return `The original layout, from your cartridge: ${text}`;
}

function specOf(layout: OriginalLayout, index: number): CourseSpec {
  const [name, place, music] = COURSES[index], venue: Venue = VENUES[place], id = idOf(index);
  return { id, name, about: describe(layout), neon: venue.neon, circuit: { ...layout, clearance: venue.clearance }, theme: venue.theme, look: { layout, number: index }, music: music ?? venue.music, seed: id, lapKey: `mejor-vuelta.${id}`, raceKey: `mejor-carrera.${id}` };
}

const NONE: readonly CourseSpec[] = [];
/** Las que hay, o nulo si aún no se ha mirado en el navegador. */
let courses: readonly CourseSpec[] | null = null;

const pack = (bytes: Uint8Array): string => {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
};
const unpack = (text: string): Uint8Array => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

/** Las 24, por copas, o ninguna si todavía no se ha elegido el cartucho. */
export function originalCourses(): readonly CourseSpec[] {
  if (courses) return courses;
  courses = NONE;
  try {
    const saved = localStorage.getItem(KEY);
    courses = (saved ? readLayouts(unpack(saved))?.map(specOf) : null) ?? NONE;
  } catch { /* Sin almacenamiento, o con lo guardado estropeado, hay que elegir el archivo otra vez. */ }
  return courses;
}

export function originalCourse(id: string): CourseSpec | null {
  const index = originalIndexOf(id);
  return index === null ? null : originalCourses()[index] ?? null;
}

/** Cómo ha ido la lectura de un cartucho. */
export type Import = { readonly problem: string } | { readonly kept: boolean };

/** Lee las pistas de un archivo de cartucho y las deja guardadas en el navegador. Del archivo no se copia nada más. */
export async function importCartridge(file: Source): Promise<Import> {
  let reading: Reading;
  try { reading = await readCartridge(file); } catch { return { problem: 'That file could not be read' }; }
  return keep(reading);
}

function keep(reading: Reading): Import {
  if ('problem' in reading) return reading;
  const layouts = readLayouts(reading.bytes);
  if (!layouts) return { problem: 'The courses in that file have been changed or are damaged' };
  courses = layouts.map(specOf);
  try {
    localStorage.setItem(KEY, pack(reading.bytes));
    return { kept: true };
  } catch { return { kept: false }; }
}

/** Un guion de otro archivo, que un navegador sí deja cargar desde una página abierta con doble clic; leer el cartucho, no. */
const loadScript = (address: string): Promise<void> => new Promise((done) => {
  const script = document.createElement('script');
  script.dataset.optional = '';
  script.onload = script.onerror = () => { script.remove(); done(); };
  script.src = address;
  document.head.append(script);
});

/**
 * Si no hay pistas en este navegador, las coge de lo que `jugar-con-nvidia.sh` haya sacado del cartucho que encontró en la carpeta. No hace
 * nada si no hay ninguno o si se quitaron a propósito.
 */
export async function findOriginals(load = loadScript): Promise<void> {
  if (originalCourses().length > 0) return;
  try { if (localStorage.getItem(KEY) === FORGOTTEN) return; } catch { /* Sin almacenamiento se cogen cada vez. */ }
  await load(EXTRACT);
  const box = globalThis as unknown as Record<string, unknown>, extract = box[EXTRACT_NAME];
  delete box[EXTRACT_NAME];
  if (typeof extract !== 'string') return;
  const result = keepExtract(extract);
  if ('problem' in result) console.warn('The original courses beside the game could not be used:', result.problem);
}

function keepExtract(extract: string): Import {
  let reading: Reading;
  try { reading = readExtract(unpack(extract)); } catch { return { problem: 'That file is damaged' }; }
  return keep(reading);
}

/** Lo mismo con el archivo que deja el lanzador, leído como texto: no se ejecuta. */
export function importExtract(script: string): Import {
  const [, extract] = new RegExp(`${EXTRACT_NAME}="([A-Za-z0-9+/=]+)"`).exec(script) ?? [];
  return extract ? keepExtract(extract) : { problem: 'That is not the file the launcher makes' };
}

/** Las pistas del cartucho que haya en la carpeta del jugador. Primero lo ya sacado de él, que ocupa mucho menos. @returns falso si no hay ninguno que valga */
export async function importFrom(files: readonly PackFile[]): Promise<boolean> {
  for (const { path, file } of files.filter((one) => isCartridge(one.path)).sort((a, b) => a.file.size - b.file.size)) {
    const result = isExtract(path) ? importExtract(await file.text()) : await importCartridge(file);
    if (!('problem' in result)) return true;
    console.warn(`${path} could not be used:`, result.problem);
  }
  return false;
}

/** Quita del navegador lo leído. Las marcas se quedan, por si se vuelve a elegir el cartucho. */
export function forgetOriginals(): void {
  courses = NONE;
  try { localStorage.setItem(KEY, FORGOTTEN); } catch { /* Tampoco se había guardado. */ }
}
