import type { RaceTheme } from '../audio/localAudio';
import type { ClassicLook } from '../rendering/classic/look';
import type { Theme } from '../rendering/palette';
import {
  ABYSS_NIGHT, ARENA_NIGHT, CALDERA_NIGHT, CANYON_DUSK, CITY_NIGHT, CLOUD_NIGHT, DESERT_DAY, DISTRICT_NIGHT, DUNE_DUSK, GLACIER_NIGHT, HELIX_NIGHT, MAINFRAME_NIGHT, OCEAN_NIGHT, PORT_NIGHT, STORM_NIGHT,
} from '../rendering/palette';
import type { CircuitSpec } from '../track/circuitBuilder';
import { buildCircuit } from '../track/circuitBuilder';
import { BOX_CIRCUIT } from '../track/boxCircuit';
import { CALDERA_CIRCUIT } from '../track/calderaCircuit';
import { CANOPY_CIRCUIT } from '../track/canopyCircuit';
import { CANYON_CIRCUIT } from '../track/canyonCircuit';
import { CAUSEWAY_CIRCUIT } from '../track/causewayCircuit';
import { EIGHT_CIRCUIT } from '../track/eightCircuit';
import { FALLS_CIRCUIT } from '../track/fallsCircuit';
import { FLUME_CIRCUIT } from '../track/flumeCircuit';
import { HAND_CIRCUIT } from '../track/handCircuit';
import { HELIX_CIRCUIT } from '../track/helixCircuit';
import { HOLLOW_CIRCUIT } from '../track/hollowCircuit';
import { HOURGLASS_CIRCUIT } from '../track/hourglassCircuit';
import { LEAP_CIRCUIT } from '../track/leapCircuit';
import { MAINFRAME_CIRCUIT } from '../track/mainframeCircuit';
import { METRO_CIRCUIT } from '../track/metroCircuit';
import { OCEAN_CIRCUIT } from '../track/oceanCircuit';
import { PORT_CIRCUIT } from '../track/portCircuit';
import { RIBBON_CIRCUIT } from '../track/ribbonCircuit';
import { TEMPLE_CIRCUIT } from '../track/templeCircuit';
import { TEST_CIRCUIT } from '../track/testCircuit';
import { WORLDROOT_CIRCUIT } from '../track/worldrootCircuit';
import { CANOPY_DUSK, FALLS_NIGHT, FLUME_STORM, HOLLOW_NIGHT, ROOT_NIGHT, TEMPLE_DUSK } from '../rendering/jungle/themes';
import type { MonumentKind } from '../rendering/monuments';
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
  /** Lo que se ve desde toda la vuelta y la distingue de las demás. */
  readonly monument?: MonumentKind;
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
  {
    id: 'placa', name: 'Dark Mainframe',
    about: 'Nothing but right angles: a square spiral, a tunnel and a staircase, all dead flat', neon: 0x3dffa0,
    circuit: MAINFRAME_CIRCUIT, theme: MAINFRAME_NIGHT, seed: 'placa', monument: 'core', music: 'devilsForest', lapKey: 'mejor-vuelta.placa', raceKey: 'mejor-carrera.placa',
  },
  {
    id: 'duna', name: 'Hourglass Dunes',
    about: 'The road swells to twenty ships wide, then squeezes down to three', neon: 0xffc866,
    circuit: HOURGLASS_CIRCUIT, theme: DUNE_DUSK, seed: 'duna', monument: 'hourglass', music: 'sandOcean', pace: 1.06, lapKey: 'mejor-vuelta.duna', raceKey: 'mejor-carrera.duna',
  },
  {
    id: 'puente', name: 'Broken Causeway',
    about: 'A storm tore five spans out of the bridge. Fly over the gaps', neon: 0x9fd8d0,
    circuit: CAUSEWAY_CIRCUIT, theme: STORM_NIGHT, seed: 'puente', monument: 'spans', music: 'bigBlue', pace: 1.04, lapKey: 'mejor-vuelta.puente', raceKey: 'mejor-carrera.puente',
  },
  {
    id: 'helice', name: 'Twin Helix',
    about: 'Climb the coil inside and on edge, then dive back home through its eye', neon: 0x3de0ff,
    circuit: HELIX_CIRCUIT, theme: HELIX_NIGHT, seed: 'helice', monument: 'axis', music: 'sector', pace: 1.08, lapKey: 'mejor-vuelta.helice3', raceKey: 'mejor-carrera.helice3',
  },
  {
    id: 'caldera', name: 'Ember Caldera',
    about: 'A bobsleigh run down a crater, out through a lava tube and back up the outside', neon: 0xff5a1e,
    circuit: CALDERA_CIRCUIT, theme: CALDERA_NIGHT, seed: 'caldera', monument: 'crater', music: 'redCanyon', pace: 1.08, lapKey: 'mejor-vuelta.caldera', raceKey: 'mejor-carrera.caldera',
  },
  {
    id: 'copas', name: 'Canopy Run',
    about: 'Motocross over the treetops: clear two mounds at a time and land on the far slope', neon: 0xffb648,
    circuit: CANOPY_CIRCUIT, theme: CANOPY_DUSK, seed: 'copas', monument: 'wreck', music: 'whiteLand', pace: 1, lapKey: 'mejor-vuelta.copas2', raceKey: 'mejor-carrera.copas2',
  },
  {
    id: 'catarata', name: 'Thunder Falls',
    about: 'Dive down the face of a giant waterfall, slip in behind it and ride a geyser back up', neon: 0x6fd3ff,
    circuit: FALLS_CIRCUIT, theme: FALLS_NIGHT, seed: 'catarata', monument: 'falls', music: 'bigBlue', pace: 1, lapKey: 'mejor-vuelta.catarata2', raceKey: 'mejor-carrera.catarata2',
  },
  {
    id: 'arbol', name: 'Worldroot',
    about: 'Round and round a colossal tree up to its crown, then down through a hollow root', neon: 0x4dffd2,
    circuit: WORLDROOT_CIRCUIT, theme: ROOT_NIGHT, seed: 'arbol', monument: 'tree', music: 'sector', pace: 1, lapKey: 'mejor-vuelta.arbol', raceKey: 'mejor-carrera.arbol',
  },
  {
    id: 'templo', name: 'Serpent Temple',
    about: 'Hairpins up one side of a pyramid and a flat-out dive down the steps of the other', neon: 0xff8a3c,
    circuit: TEMPLE_CIRCUIT, theme: TEMPLE_DUSK, seed: 'templo', monument: 'temple', music: 'sandOcean', pace: 1, lapKey: 'mejor-vuelta.templo', raceKey: 'mejor-carrera.templo',
  },
  {
    id: 'tronco', name: 'Firefly Hollow',
    about: 'Swallowed by the jungle: tunnels of leaves and roots, and a leap out of a hollow log', neon: 0xc6ff4d,
    circuit: HOLLOW_CIRCUIT, theme: HOLLOW_NIGHT, seed: 'tronco', monument: 'logs', music: 'devilsForest', pace: 1, lapKey: 'mejor-vuelta.tronco2', raceKey: 'mejor-carrera.tronco2',
  },
  {
    id: 'torrente', name: 'Monsoon Flume',
    about: 'One giant dam, every way there is: over the crest, down the spillway and along its face', neon: 0x8fa8ff,
    circuit: FLUME_CIRCUIT, theme: FLUME_STORM, seed: 'torrente', monument: 'dam', music: 'redCanyon', pace: 1, lapKey: 'mejor-vuelta.torrente2', raceKey: 'mejor-carrera.torrente2',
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
