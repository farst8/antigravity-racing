import type { RaceTheme } from '../audio/localAudio';
import type { Features } from '../generator/blueprint';
import type { Random } from '../generator/courseCode';
import { baseOf, cleanCode, isCode, pick, randomOf } from '../generator/courseCode';
import type { Generated } from '../generator/courseGenerator';
import { generate } from '../generator/courseGenerator';
import { LENGTHS } from '../generator/layout';
import type { Place, TraitKey, Traits, Wish } from '../generator/traits';
import { TRAITS, TRAIT_ROWS } from '../generator/traits';
import { clamp } from '../math/vec3';
import type { Theme } from '../rendering/palette';
import { ABYSS_NIGHT, CANYON_DUSK, CITY_NIGHT, CLOUD_NIGHT, DISTRICT_NIGHT, GLACIER_NIGHT, OCEAN_NIGHT } from '../rendering/palette';
import { LAPS } from '../race/race';
import type { CourseSpec } from './courses';

/** Las pistas generadas se piden por su código: ?pista=x-TURBOXX. */
const PREFIX = 'x-';

/** Cómo se llama en pantalla cada parámetro y cada uno de sus valores, por el orden de traits.ts. */
export const TRAIT_NAMES: Readonly<Record<TraitKey, { readonly label: string; readonly values: readonly string[] }>> = {
  place: { label: 'Setting', values: ['Metropolis', 'Old quarter', 'Open sea', 'Rooftops', 'Canyon', 'Frozen lake', 'Above the clouds'] },
  shape: { label: 'Layout', values: ['Free form', 'Speedway', 'Long straights', 'Right angles', 'Hairpins', 'Spikes', 'Slalom', 'Knot'] },
  size: { label: 'Length', values: ['Sprint', 'Short', 'Medium', 'Long', 'Marathon'] },
  width: { label: 'Width', values: ['Narrow', 'Normal', 'Wide', 'Huge'] },
  speed: { label: 'Speed', values: ['Technical', 'Balanced', 'Fast'] },
  hills: { label: 'Hills', values: ['Flat', 'Gentle', 'Steep', 'Extreme'] },
  banks: { label: 'Banking', values: ['None', 'Gentle', 'Steep'] },
  jumps: { label: 'Jumps', values: ['None', 'One', 'Two', 'Three', 'Five', 'Eight'] },
  loops: { label: 'Loops', values: ['None', 'One', 'Two', 'Three'] },
  section: { label: 'Tubes', values: ['None', 'Tube', 'Cylinder', 'Half pipe', 'Many of them'] },
  drops: { label: 'Open edges', values: ['None', 'Some', 'Lots', 'Everywhere'] },
  ice: { label: 'Ice', values: ['None', 'Some', 'Lots'] },
  mud: { label: 'Mud', values: ['None', 'Some', 'Lots'] },
  bands: { label: 'Leap bands', values: ['None', 'Some', 'Lots'] },
  pits: { label: 'Energy zones', values: ['Standard', 'One', 'Two', 'Three', 'Four', 'Five'] },
  pitWidth: { label: 'Energy width', values: ['Narrow', 'Normal', 'Wide', 'Whole road'] },
  pads: { label: 'Boost pads', values: ['None', 'Few', 'Normal', 'Many', 'Tons'] },
  chain: { label: 'Boost chains', values: ['Easy', 'Mixed', 'Hard'] },
};

/** Cómo se dice un parámetro cuando el valor solo no se entiende. */
const PHRASES: Partial<Readonly<Record<TraitKey, readonly [one: string, many: string]>>> = {
  hills: ['hills', 'hills'], banks: ['banking', 'banking'], jumps: ['jump', 'jumps'], loops: ['loop', 'loops'], drops: ['open edges', 'open edges'], ice: ['ice', 'ice'], mud: ['mud', 'mud'],
  bands: ['leap bands', 'leap bands'], pits: ['energy zone', 'energy zones'], pitWidth: ['energy strips', 'energy strips'], pads: ['boost pads', 'boost pads'], chain: ['boost chains', 'boost chains'],
};
/** Valores que delante de su palabra se dicen de otra manera. */
const BEFORE: Readonly<Record<string, string>> = { None: 'no', Flat: 'no', Lots: 'lots of', Tons: 'tons of', 'Whole road': 'road-wide' };

/** Los que no llevan esa palabra detrás y tampoco se entienden solos. */
const SPOKEN: Readonly<Record<string, string>> = { None: 'no tubes', 'Many of them': 'many tubes', Normal: 'normal width', Balanced: 'balanced speed' };

/** Lo que se le ha pedido al generador, en una línea: «Canyon, narrow, two loops, lots of ice». */
export function wishNames(wish: Wish): string {
  const parts = TRAIT_ROWS.flatMap((key) => {
    const at = (TRAITS[key] as readonly unknown[]).indexOf(wish[key]);
    if (at < 0) return [];
    const value = TRAIT_NAMES[key].values[at], phrase = PHRASES[key];
    if (!phrase) return [SPOKEN[value] ?? (key === 'place' ? value : value.toLowerCase())];
    if (value === 'Everywhere') return [`${phrase[1]} everywhere`];
    return [`${BEFORE[value] ?? value.toLowerCase()} ${phrase[value === 'One' ? 0 : 1]}`];
  });
  const text = parts.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface Setting {
  readonly theme: Theme;
  readonly music: readonly RaceTheme[];
  /** Con uno de cada lista se forma el nombre. */
  readonly first: readonly string[];
  readonly last: readonly string[];
}
export const SETTINGS: Readonly<Record<Place, Setting>> = {
  city: {
    theme: CITY_NIGHT, music: ['muteCity', 'portTown'],
    first: ['Chrome', 'Halogen', 'Mercury', 'Sodium', 'Voltage', 'Carbon', 'Static', 'Copper', 'Signal', 'Graphite', 'Ember', 'Vector'],
    last: ['Avenue', 'Heights', 'Junction', 'Terminal', 'Overpass', 'Boulevard', 'Interchange', 'Parkway', 'Central', 'Crossing'],
  },
  district: {
    theme: DISTRICT_NIGHT, music: ['silence', 'muteCity'],
    first: ['Crimson', 'Paper', 'Lantern', 'Lacquer', 'Velvet', 'Scarlet', 'Cherry', 'Smoke', 'Orchid', 'Cinnabar', 'Midnight', 'Copper'],
    last: ['Alley', 'Market', 'Quarter', 'Arcade', 'Bazaar', 'Steps', 'Backstreet', 'Row', 'Gate', 'Lane'],
  },
  ocean: {
    theme: OCEAN_NIGHT, music: ['bigBlue', 'whiteLand'],
    first: ['Cobalt', 'Salt', 'Storm', 'Pearl', 'Harbour', 'Coral', 'Drift', 'Undertow', 'Beacon', 'Monsoon', 'Tidal', 'Deep'],
    last: ['Causeway', 'Reach', 'Sound', 'Shoals', 'Strait', 'Lagoon', 'Breakwater', 'Current', 'Atoll', 'Channel'],
  },
  abyss: {
    theme: ABYSS_NIGHT, music: ['portTown', 'silence'],
    first: ['Vertigo', 'Amber', 'Antenna', 'Hollow', 'Gravity', 'Skyline', 'Echo', 'Girder', 'Updraft', 'Condor', 'Zenith', 'Raven'],
    last: ['Edge', 'Drop', 'Ledge', 'Rooftops', 'Spire', 'Crown', 'Terrace', 'Summit', 'Span', 'Ridge'],
  },
  canyon: {
    theme: CANYON_DUSK, music: ['redCanyon'],
    first: ['Copperhead', 'Dust', 'Rattlesnake', 'Mesa', 'Ochre', 'Sundown', 'Coyote', 'Buzzard', 'Sienna', 'Thunder', 'Rust', 'Flint'],
    last: ['Gulch', 'Gorge', 'Pass', 'Ravine', 'Bluff', 'Narrows', 'Rapids', 'Switchback', 'Divide', 'Trail'],
  },
  glacier: {
    theme: GLACIER_NIGHT, music: ['whiteLand', 'bigBlue'],
    first: ['Frost', 'Polar', 'Aurora', 'Glass', 'Boreal', 'Winter', 'Silver', 'Permafrost', 'Hail', 'Arctic', 'Crystal', 'Numb'],
    last: ['Crossing', 'Shelf', 'Crevasse', 'Fjord', 'Moraine', 'Tundra', 'Icefall', 'Basin', 'Drift', 'Field'],
  },
  clouds: {
    theme: CLOUD_NIGHT, music: ['silence', 'portTown'],
    first: ['Stratus', 'Moonlit', 'Astral', 'Violet', 'Halo', 'Nimbus', 'Lunar', 'Quiet', 'Feather', 'Orbital', 'Cirrus', 'Hushed'],
    last: ['Ribbon', 'Arc', 'Passage', 'Skyway', 'Promenade', 'Orbit', 'Veil', 'Horizon', 'Meridian', 'Drift'],
  },
};
export const NEONS = [0x37e8ff, 0xff4fa3, 0xffc23c, 0x7dff6a, 0xff7a3c, 0x9a7bff, 0x3cffc8, 0xff5a5a, 0x6fa8ff, 0xf5f06a] as const;

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'] as const;
const some = (count: number, name: string): string => (count === 1 ? `a ${name}` : `${NUMBERS[count] ?? count} ${name}s`);

export const listOf = (parts: readonly string[]): string => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]);

const ORDER = ['tube', 'cylinder', 'half pipe'] as const;
/** Lo que tiene una pista, dicho cosa por cosa. */
export function thingsOf({ jumps, loops, sections, tunnel, drops, crossings, ice, mud, leaps = 0, stops = 0 }: Features): string[] {
  return [
    ...(crossings ? [some(crossings, 'flyover')] : []), ...(jumps ? [some(jumps, 'jump')] : []), ...(leaps ? [some(leaps, 'leap band')] : []), ...(loops ? [some(loops, 'loop')] : []),
    ...ORDER.flatMap((kind) => { const count = sections.filter((one) => one === kind).length; return count ? [some(count, kind)] : []; }),
    ...(tunnel ? ['a tunnel'] : []), ...(drops ? [drops === 1 ? 'a stretch without walls' : `${NUMBERS[drops] ?? drops} stretches without walls`] : []),
    ...(ice ? ['ice'] : []), ...(mud ? ['mud'] : []), ...(stops > 1 ? [some(stops, 'energy zone')] : []),
  ];
}

/** Cómo se llama cada dibujo en la línea que cuenta cómo es la pista. */
const SHAPES: Readonly<Record<Traits['shape'], string>> = {
  ring: 'course', oval: 'speedway', straights: 'drag strip there and back', blocks: 'grid of right angles', hairpins: 'run of hairpins', spikes: 'star of sharp corners', slalom: 'slalom', knot: 'knot of roads',
};
/** Los turbos, si no son los de siempre. */
function boostsOf(pads: Traits['pads'], chain: Traits['chain']): string[] {
  const lined = { easy: ' in a row', mixed: '', hard: ' from edge to edge' }[chain];
  if (pads === 'none') return ['no boost pads at all'];
  return pads === 'normal' && chain === 'mixed' ? [] : [`${{ few: 'few boost pads', normal: 'boost pads', many: 'many boost pads', tons: 'boost pads everywhere' }[pads]}${lined}`];
}
/** Una línea con cómo es la pista y lo que tiene. Lo corriente no se dice. La medida es la que ha salido: con muchas cosas, una corta crece. */
function describe({ shape, width, speed, hills, banks, pads, chain }: Traits, length: number, features: Features): string {
  const has = [...thingsOf(features), ...boostsOf(pads, chain)], size = TRAITS.size.find((one) => length < LENGTHS[one][1] * 1.12) ?? 'marathon', kind = [size, ...(width === 'normal' ? [] : [width]), ...(speed === 'balanced' ? [] : [speed === 'twisty' ? 'technical' : speed])];
  const extremes = { flat: 'no', none: 'no', gentle: '', steep: 'steep', extreme: 'brutal' } as const, ground = [...(extremes[hills] ? [`${extremes[hills]} hills`] : []), ...(extremes[banks] ? [`${extremes[banks]} banking`] : [])];
  const text = `${listOf(kind)} ${SHAPES[shape]}${ground.length ? `, with ${listOf(ground)}` : ''}: ${has.length ? listOf(has) : 'nothing but corners'}`;
  return text[0].toUpperCase() + text.slice(1);
}

/** Vueltas de una carrera: las del original; en una pista muy corta, alguna más, para que dé tiempo a algo, y en una larguísima, una menos. */
const LAPS_UP_TO = [[34000, 6], [42000, 5], [50000, 4], [210000, LAPS]] as const, LEAST_LAPS = 2;
export const lapsFor = (length: number): number => LAPS_UP_TO.find(([most]) => length < most)?.[1] ?? LEAST_LAPS;

/** Media de una vuelta bien dada en una pista normal: en las hechas a mano va de 760 a 890 km/h. En las que se corre más, los rivales también. */
const USUAL_KMH = 850;
const PACES = [0.78, 1.3] as const;
export const paceOf = (kmh: number): number => clamp(kmh / USUAL_KMH, ...PACES);

/** Un nombre de los de ese sitio. */
export const nameFor = (place: Place, random: Random): string => `${pick(random, SETTINGS[place].first)} ${pick(random, SETTINGS[place].last)}`;

function courseOf(built: Generated): CourseSpec {
  const { code, traits, features, circuit, track, kmh } = built, { theme, music } = SETTINGS[traits.place], random = randomOf(baseOf(code), 'name'), id = PREFIX + code;
  return {
    id, name: nameFor(traits.place, random), about: describe(traits, track.length, features), neon: pick(random, NEONS), circuit, track, theme, music: pick(random, music), pace: paceOf(kmh), laps: lapsFor(track.length),
    lapKey: `mejor-vuelta.${id}`, raceKey: raceKeyOf(code), code, seed: code,
  };
}

/** Las últimas que se han pedido: cada una ocupa cerca de un megabyte, así que no se guardan todas. */
const KEEP = 14;
const recent = new Map<string, CourseSpec>();

/** La pista de un código. Se construye la primera vez, en una décima de segundo. */
export function generatedCourse(code: string): CourseSpec {
  const course = recent.get(code) ?? courseOf(generate(code));
  recent.delete(code);
  recent.set(code, course);
  for (const old of recent.keys()) {
    if (recent.size <= KEEP) break;
    recent.delete(old);
  }
  return course;
}

export const idOf = (code: string): string => PREFIX + code;
/** Con qué se guardan las marcas de carrera de una pista generada, sin tener que construirla. */
export const raceKeyOf = (code: string): string => `mejor-carrera.${idOf(code)}`;
/** El código que lleva un identificador de pista, si es de las generadas. */
export function codeOf(id: string): string | null {
  const code = id.toLowerCase().startsWith(PREFIX) ? cleanCode(id.slice(PREFIX.length)) : '';
  return isCode(code) ? code : null;
}
