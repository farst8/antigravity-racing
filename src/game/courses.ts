import type { RaceTheme } from '../audio/localAudio';
import type { ClassicLook } from '../rendering/classic/look';
import type { Theme } from '../rendering/palette';
import { ABYSS_NIGHT, ARENA_NIGHT, CANYON_DUSK, CITY_NIGHT, CLOUD_NIGHT, DESERT_DAY, DISTRICT_NIGHT, GLACIER_NIGHT, OCEAN_NIGHT, PORT_NIGHT } from '../rendering/palette';
import type { CircuitSpec } from '../track/circuitBuilder';
import { buildCircuit } from '../track/circuitBuilder';
import { BOX_CIRCUIT } from '../track/boxCircuit';
import { CANYON_CIRCUIT } from '../track/canyonCircuit';
import { EIGHT_CIRCUIT } from '../track/eightCircuit';
import { HAND_CIRCUIT } from '../track/handCircuit';
import { LEAP_CIRCUIT } from '../track/leapCircuit';
import { METRO_CIRCUIT } from '../track/metroCircuit';
import { OCEAN_CIRCUIT } from '../track/oceanCircuit';
import { PORT_CIRCUIT } from '../track/portCircuit';
import { RIBBON_CIRCUIT } from '../track/ribbonCircuit';
import { TEST_CIRCUIT } from '../track/testCircuit';
import type { OriginalCircuit } from '../original/layout';
import { buildOriginal } from '../original/layout';
import type { Track } from '../track/track';
import { codeOf, generatedCourse } from './generatedCourses';
import { originalCourse } from './originalCourses';
import { ownCourse } from './ownCourses';

/** Una pista tal como se ofrece en el menú: aún no se ha construido nada de ella. */
export interface CourseSpec {
  /** Nombre en la dirección: ?pista=… */
  readonly id: string;
  readonly name: string;
  /** Una línea para el menú, y el color con el que se dibuja en él. */
  readonly about: string;
  readonly neon: number;
  /** De dónde sale el trazado: hecho con piezas, o leído del cartucho de quien juega. */
  readonly circuit: CircuitSpec | OriginalCircuit;
  /** El trazado, si ya viene construido. */
  readonly track?: Track;
  /** Código de una pista generada. */
  readonly code?: string;
  /** Con esto se reparte el decorado de una pista que no tiene uno propio. */
  readonly seed?: string;
  readonly theme: Theme;
  /** Con qué aspecto se ve si se elige el fiel al original: solo lo tienen las pistas leídas del cartucho. */
  readonly look?: ClassicLook;
  readonly music: RaceTheme;
  /** Vueltas de una carrera, si no son las de siempre. */
  readonly laps?: number;
  /** Ritmo de los rivales respecto a una pista normal. */
  readonly pace?: number;
  /** Prefijos con los que se guardan las marcas de esta pista. */
  readonly lapKey: string;
  readonly raceKey: string;
}

/** Pista lista para correr. */
export interface Course extends CourseSpec { readonly track: Track }

/** Las nuestras están hechas con piezas. */
interface HandmadeSpec extends CourseSpec { readonly circuit: CircuitSpec }

/** Las que se eligen en el menú, por orden. */
export const COURSES: readonly HandmadeSpec[] = [
  {
    id: 'metro', name: 'Midnight Metro',
    about: 'Rooftop straights and a tube over a city that never switches off its signs', neon: 0xffa23c,
    circuit: METRO_CIRCUIT, theme: CITY_NIGHT, music: 'muteCity', lapKey: 'mejor-vuelta.metro2', raceKey: 'mejor-carrera.metro2',
  },
  {
    id: 'marea', name: 'Blue Tide',
    about: 'Islands, a harbour and long sweepers over black water', neon: 0x43d9e8,
    circuit: OCEAN_CIRCUIT, theme: OCEAN_NIGHT, music: 'bigBlue', lapKey: 'mejor-vuelta.marea', raceKey: 'mejor-carrera.marea',
  },
  {
    id: 'cinta', name: 'Silent Ribbon',
    about: 'A twisting ribbon in the clouds. Learn the order of the boost pads', neon: 0x9a6bff,
    circuit: RIBBON_CIRCUIT, theme: CLOUD_NIGHT, music: 'silence', pace: 1.25, lapKey: 'mejor-vuelta.cinta', raceKey: 'mejor-carrera.cinta',
  },
  {
    id: 'ocho', name: 'Neon Eight',
    about: 'A loop, a crossing and a jump just before the line', neon: 0xff3f8e,
    circuit: EIGHT_CIRCUIT, theme: DISTRICT_NIGHT, music: 'muteCity', lapKey: 'mejor-vuelta.ocho', raceKey: 'mejor-carrera.ocho',
  },
  {
    id: 'canon', name: 'Scarlet Canyon',
    about: 'A roller coaster through red rock at sunset', neon: 0xff7a3c,
    circuit: CANYON_CIRCUIT, theme: CANYON_DUSK, music: 'redCanyon', lapKey: 'mejor-vuelta.canon2', raceKey: 'mejor-carrera.canon2',
  },
  {
    id: 'abismo', name: 'Abyss Leap',
    about: 'Leap bands between skyscrapers. Cut the corner if you dare', neon: 0x59e07a,
    circuit: LEAP_CIRCUIT, theme: ABYSS_NIGHT, music: 'muteCity', lapKey: 'mejor-vuelta.abismo', raceKey: 'mejor-carrera.abismo',
  },
  {
    id: 'mano', name: "Titan's Hand",
    about: 'Ice, mud and nine hairpins between the fingers of a giant', neon: 0x9fe8ff,
    circuit: HAND_CIRCUIT, theme: GLACIER_NIGHT, music: 'whiteLand', lapKey: 'mejor-vuelta.mano2', raceKey: 'mejor-carrera.mano2',
  },
  {
    id: 'puerto', name: 'Catapult Bay',
    about: 'A ramp full of boost pads, a huge jump and one long banked left', neon: 0xffd23c,
    circuit: PORT_CIRCUIT, theme: PORT_NIGHT, music: 'portTown', pace: 1.04, lapKey: 'mejor-vuelta.puerto', raceKey: 'mejor-carrera.puerto',
  },
];
/** La de Death Race: como en el original, es solo suya y no se elige (main_menu.c, COURSE_DEATH_RACE). */
export const DEATH_COURSE: HandmadeSpec = {
  id: 'caja', name: 'Kill Box',
  about: 'Floor, wall, ceiling, wall. Nobody leaves until one is left', neon: 0xff3b2a,
  circuit: BOX_CIRCUIT, theme: ARENA_NIGHT, music: 'deathRace', lapKey: 'mejor-vuelta.caja', raceKey: 'mejor-carrera.caja',
};
/** Solo para probar el manejo: se entra con ?pista=pruebas. */
const TEST: CourseSpec = {
  id: 'pruebas', name: 'Test Track',
  about: 'A plain circuit to try things out', neon: 0xffc61a,
  circuit: TEST_CIRCUIT, theme: DESERT_DAY, music: 'muteCity', lapKey: 'mejor-vuelta.pruebas', raceKey: 'mejor-carrera.pruebas',
};

const KEY = 'pista';

/** @param id la pedida en la dirección, que puede ser generada; sin ella vale la última elegida, y si no, la primera */
export function findCourse(id: string | null): CourseSpec {
  const find = (name: string | null): CourseSpec | undefined => {
    const code = codeOf(name ?? '');
    return code ? generatedCourse(code) : ownCourse(name ?? '') ?? originalCourse(name ?? '') ?? [...COURSES, DEATH_COURSE, TEST].find((c) => c.id === name);
  };
  let last: string | null = null;
  try { last = localStorage.getItem(KEY); } catch { /* Sin almacenamiento se empieza por la primera. */ }
  return find(id) ?? find(last) ?? COURSES[0];
}

/** Se puede correr a distancia en las que tiene todo el mundo: las nuestras y las generadas, que salen de su código. */
export const isShared = (id: string): boolean => Boolean(codeOf(id)) || COURSES.some((course) => course.id === id);

/** Será la que se ofrezca la próxima vez. */
export function rememberCourse({ id }: CourseSpec): void {
  try { localStorage.setItem(KEY, id); } catch { /* Sin almacenamiento, la próxima vez se ofrece la primera. */ }
}

const tracks = new WeakMap<CourseSpec['circuit'], Track>();

/** El trazado de una pista. Se calcula una vez, la primera que hace falta: para dibujarlo en el menú o para correr en él. */
export function trackOf({ circuit, track: built }: CourseSpec): Track {
  if (built) return built;
  const track = tracks.get(circuit) ?? ('knots' in circuit ? buildOriginal(circuit) : buildCircuit(circuit));
  tracks.set(circuit, track);
  return track;
}
