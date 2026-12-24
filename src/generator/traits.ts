import type { Random } from './courseCode';
import { codeFrom, codeSpace, numberOf, pick } from './courseCode';

/**
 * Lo que se puede pedir de una pista, con sus valores posibles. El orden y el número de valores forman parte de los códigos: si
 * cambian, cada código pasa a ser otra pista.
 */
export const TRAITS = {
  /** Dónde se corre. */
  place: ['city', 'district', 'ocean', 'abyss', 'canyon', 'glacier', 'clouds'],
  /**
   * Dibujo en planta. ring: una vuelta irregular · oval: pocas curvas, enormes · straights: dos rectas larguísimas con una horquilla en
   * cada punta · blocks: solo ángulos rectos, como las manzanas de una ciudad · hairpins: filas de ida y vuelta · spikes: una estrella de
   * puntas · slalom: eses encadenadas · knot: se cruza consigo misma a varias alturas.
   */
  shape: ['ring', 'oval', 'straights', 'blocks', 'hairpins', 'spikes', 'slalom', 'knot'],
  /** Cuánto mide la vuelta. */
  size: ['sprint', 'short', 'medium', 'long', 'marathon'],
  width: ['narrow', 'normal', 'wide', 'huge'],
  /** Lo deprisa que se corre: curvas abiertas y muchos turbos, o curvas cerradas. */
  speed: ['twisty', 'balanced', 'fast'],
  hills: ['flat', 'gentle', 'steep', 'extreme'],
  /** Peralte de las curvas. */
  banks: ['none', 'gentle', 'steep'],
  jumps: [0, 1, 2, 3, 5, 8],
  loops: [0, 1, 2, 3],
  /** Tramos que no son carretera: dentro de un tubo, por fuera de un cilindro, en medio tubo o, con «many», varios de todo. */
  section: ['none', 'tube', 'cylinder', 'half pipe', 'many'],
  /** Tramos sin muros. Con «all», todo lo que se puede dejar sin ellos. */
  drops: ['none', 'some', 'lots', 'all'],
  ice: ['none', 'some', 'lots'],
  mud: ['none', 'some', 'lots'],
} as const;
export type TraitKey = keyof typeof TRAITS;
export type Traits = { readonly [K in TraitKey]: (typeof TRAITS)[K][number] };
/** Lo que se le pide a una pista nueva; lo que falte da igual. */
export type Wish = Partial<Traits>;
export type Place = Traits['place'];
export type Shape = Traits['shape'];
export type Size = Traits['size'];
export type Speed = Traits['speed'];
export type Amount = Traits['drops'];

export const TRAIT_KEYS = Object.keys(TRAITS) as TraitKey[];
export const PLACES = TRAITS.place;

/** Cuántas combinaciones distintas se pueden pedir, y cuántas pistas hay de cada una. */
const COMBINATIONS = TRAIT_KEYS.reduce((n, key) => n * TRAITS[key].length, 1);
const EACH = Math.floor(codeSpace() / COMBINATIONS);

type Odds = { readonly [K in TraitKey]: readonly number[] };
/** Lo probable que es cada valor cuando da igual y el carácter de la pista no dice otra cosa. */
const ODDS: Odds = {
  place: [1, 1, 1, 1, 1, 1, 1], shape: [1, 0, 0, 0, 0, 0, 0, 0], size: [1, 2, 4, 4, 2], width: [1, 5, 4, 1], speed: [1, 1, 1], hills: [1, 4, 4, 0], banks: [1, 4, 4],
  jumps: [8, 6, 4, 2, 0, 0], loops: [6, 3, 1, 0], section: [6, 2, 2, 2, 0], drops: [6, 5, 3, 0], ice: [1, 0, 0], mud: [1, 0, 0],
};

/**
 * Caracteres: cada uno lleva una pista a un extremo. Con todo al azar por su cuenta salían siempre pistas intermedias, con un poco de
 * cada cosa y muy parecidas entre sí. Solo dicen lo que cambian sobre ODDS.
 */
export const CHARACTERS = {
  /** A fondo casi toda la vuelta. */
  speedway: { shape: [0, 5, 3, 0, 0, 0, 0, 0], size: [1, 2, 3, 4, 3], width: [0, 1, 3, 3], speed: [0, 1, 4], hills: [2, 4, 1, 0], banks: [0, 1, 4], jumps: [6, 2, 1, 0, 0, 0], drops: [6, 3, 0, 0] },
  /** Esquinas de noventa grados, sin peralte. */
  streets: { shape: [0, 0, 0, 1, 0, 0, 0, 0], width: [2, 5, 2, 0], speed: [3, 2, 1], hills: [4, 3, 0, 0], banks: [1, 0, 0], jumps: [6, 3, 2, 0, 0, 0], loops: [8, 1, 0, 0] },
  /** Horquillas una detrás de otra. */
  switchbacks: { shape: [0, 0, 0, 0, 1, 0, 0, 0], size: [1, 2, 4, 4, 2], width: [1, 4, 3, 0], speed: [3, 2, 1], hills: [1, 3, 4, 1], jumps: [5, 2, 2, 1, 0, 0], loops: [6, 1, 0, 0] },
  /** Puntas afiladas y rectas entre ellas. */
  thorns: { shape: [0, 0, 0, 0, 0, 1, 0, 0], width: [1, 5, 3, 0], speed: [3, 3, 1], banks: [2, 3, 2] },
  /** Eses a toda velocidad. */
  weave: { shape: [0, 0, 0, 0, 0, 0, 1, 0], width: [1, 4, 4, 1], speed: [1, 3, 4], hills: [2, 4, 3, 0], jumps: [6, 3, 1, 0, 0, 0] },
  /** Más tiempo en el aire que en el suelo. */
  leaps: { shape: [3, 1, 3, 2, 1, 0, 0, 0], size: [0, 1, 4, 4, 2], width: [0, 2, 4, 3], speed: [0, 2, 4], hills: [2, 4, 3, 0], jumps: [0, 0, 0, 1, 4, 4], loops: [1, 0, 0, 0], drops: [3, 3, 2, 0], section: [1, 0, 0, 0, 0] },
  /** Montaña rusa. */
  coaster: { shape: [4, 2, 0, 0, 1, 1, 1, 0], size: [0, 1, 4, 4, 2], width: [0, 4, 4, 1], hills: [0, 0, 0, 1], banks: [0, 1, 4], jumps: [4, 3, 2, 0, 0, 0], loops: [1, 4, 4, 3], section: [4, 1, 1, 1, 0] },
  /** Casi todo por dentro o por fuera de un tubo. */
  pipes: { shape: [4, 4, 2, 0, 0, 0, 1, 0], size: [0, 0, 4, 4, 2], speed: [0, 2, 3], hills: [2, 4, 2, 0], jumps: [5, 2, 0, 0, 0, 0], loops: [5, 2, 1, 0], section: [0, 0, 0, 0, 1], drops: [5, 2, 0, 0] },
  /** Hielo por todas partes. */
  rink: { place: [1, 1, 2, 1, 0, 8, 2], shape: [3, 1, 1, 2, 2, 1, 1, 0], width: [0, 2, 4, 2], hills: [3, 4, 0, 0], jumps: [6, 2, 1, 0, 0, 0], loops: [1, 0, 0, 0], ice: [0, 0, 1] },
  /** Barro, cuestas y sitio para rodearlo. */
  rally: { place: [1, 1, 1, 1, 8, 0, 0], shape: [4, 0, 0, 0, 3, 1, 2, 0], width: [0, 2, 4, 2], hills: [0, 1, 4, 1], jumps: [3, 3, 3, 2, 0, 0], loops: [1, 0, 0, 0], mud: [0, 0, 1] },
  /** Sin muros. */
  ledge: { shape: [3, 2, 1, 2, 1, 1, 1, 0], width: [1, 4, 3, 0], hills: [2, 4, 2, 0], jumps: [6, 2, 1, 0, 0, 0], loops: [6, 1, 0, 0], section: [6, 0, 2, 2, 0], drops: [0, 0, 0, 1] },
  /** Un nudo de pasos elevados. */
  tangle: { shape: [0, 0, 0, 0, 0, 0, 0, 1], size: [0, 1, 4, 4, 2], width: [1, 5, 3, 0], hills: [0, 3, 3, 0], jumps: [8, 2, 0, 0, 0, 0], loops: [6, 2, 0, 0], section: [6, 1, 1, 1, 0] },
  /** Un poco de todo, y todo junto. */
  carnival: { shape: [4, 1, 0, 1, 1, 0, 1, 0], size: [0, 0, 1, 4, 3], width: [0, 4, 4, 1], hills: [0, 2, 4, 1], jumps: [0, 0, 3, 3, 1, 0], loops: [0, 3, 3, 1], section: [0, 1, 1, 1, 3], drops: [0, 3, 2, 0], ice: [1, 3, 0], mud: [1, 3, 0] },
  /** Lo de siempre: una vuelta equilibrada. */
  classic: {},
} as const satisfies Readonly<Record<string, Partial<Odds>>>;
export type Character = keyof typeof CHARACTERS;
export const CHARACTER_NAMES = Object.keys(CHARACTERS) as Character[];

const oddsOf = (character: Character): Odds => ({ ...ODDS, ...(CHARACTERS[character] as Partial<Odds>) });
/** Lo más que un carácter ya visto pierde de probabilidad por estar entre los últimos: así una pista nueva no se parece a la de antes. */
const SEEN = 0.02;

/**
 * El carácter de una pista nueva: cualquiera que admita lo que se pide, y a ser posible ninguno de los últimos que han salido.
 * @param seen los de las últimas pistas
 */
export function drawCharacter(wish: Wish, random: Random, seen: readonly Character[] = []): Character {
  const weights = CHARACTER_NAMES.map((name) => {
    const odds = oddsOf(name);
    let weight = 1;
    for (const key of TRAIT_KEYS) {
      const { [key]: wanted } = wish, at = (TRAITS[key] as readonly unknown[]).indexOf(wanted);
      if (at >= 0 && odds[key][at] === 0) weight = 0;
    }
    return seen.includes(name) ? weight * SEEN : weight;
  });
  // Nadie da para tanto: la pista normal, con lo que se ha pedido.
  return weights.some((weight) => weight > 0) ? CHARACTER_NAMES[draw(random, weights)] : 'classic';
}

/** Un índice al azar, según esos pesos. */
function draw(random: Random, weights: readonly number[]): number {
  let left = random() * weights.reduce((sum, w) => sum + w, 0);
  const i = weights.findIndex((w) => (left -= w) < 0);
  return i < 0 ? 0 : i;
}

/** Los parámetros van dentro del propio código: se saben sin construir nada. */
export function traitsOf(code: string): Traits {
  let rest = numberOf(code);
  const out: Record<string, unknown> = {};
  for (const key of TRAIT_KEYS) {
    const values = TRAITS[key];
    out[key] = values[rest % values.length];
    rest = Math.floor(rest / values.length);
  }
  return out as Traits;
}

/** El código de una pista con esos parámetros. @param seed cuál de todas las que los cumplen */
export function codeOfTraits(traits: Traits, seed: number): string {
  let number = 0, weight = 1;
  for (const key of TRAIT_KEYS) {
    const values: readonly unknown[] = TRAITS[key];
    number += values.indexOf(traits[key]) * weight;
    weight *= values.length;
  }
  return codeFrom(number + (seed % EACH) * COMBINATIONS);
}

/** Lo que cabe en una vuelta corta, salvo que se pida más. */
const FEW: Partial<Readonly<Record<Size, { readonly jumps: Traits['jumps']; readonly loops: Traits['loops'] }>>> = { sprint: { jumps: 1, loops: 0 }, short: { jumps: 3, loops: 1 } };

/** Una pista al azar que cumpla lo pedido. */
export function findCode(wish: Wish, random: Random, character = drawCharacter(wish, random)): string {
  const out: Record<string, unknown> = {}, odds = oddsOf(character);
  for (const key of TRAIT_KEYS) out[key] = wish[key] ?? TRAITS[key][draw(random, odds[key])];
  const traits = out as { -readonly [K in TraitKey]: Traits[K] }, few = FEW[traits.size];
  if (few) {
    if (wish.jumps === undefined && traits.jumps > few.jumps) traits.jumps = few.jumps;
    if (wish.loops === undefined && traits.loops > few.loops) traits.loops = few.loops;
  }
  return codeOfTraits(traits, Math.floor(random() * EACH));
}

/** En una serie de pistas, una es de las cortas y otra, la última, de las largas. */
const SHORTEST: ReadonlyArray<Size> = ['sprint', 'short'], LONGEST: ReadonlyArray<Size> = ['long', 'marathon'];

/** Una serie de pistas que no se parezcan: cada una de un carácter y en un sitio distintos, con una corta y una larga para acabar. */
export function findSeries(count: number, random: Random): string[] {
  const seen: Character[] = [], took: Place[] = [];
  const sized = (character: Character, sizes: readonly Size[]): Size | undefined => { const odds = oddsOf(character).size, able = sizes.filter((size) => odds[TRAITS.size.indexOf(size)] > 0); return able.length ? pick(random, able) : undefined; };
  const wishes = Array.from({ length: count }, (): { readonly character: Character; size?: Size } => {
    const left = CHARACTER_NAMES.filter((name) => !seen.includes(name)), character = pick(random, left.length ? left : CHARACTER_NAMES);
    seen.push(character);
    return { character };
  });
  // Todos los caracteres admiten una vuelta larga; una corta, no.
  const last = wishes[count - 1], short = wishes.slice(0, -1).filter(({ character }) => sized(character, SHORTEST));
  last.size = sized(last.character, LONGEST);
  if (short.length) { const one = pick(random, short); one.size = sized(one.character, SHORTEST); }
  // Eligen sitio antes los que más atados están a uno.
  const codes: string[] = [], fussy = ({ character }: { readonly character: Character }): number => Math.max(...oddsOf(character).place);
  for (const wish of [...wishes].sort((a, b) => fussy(b) - fussy(a))) {
    const { character, size } = wish, weights = oddsOf(character).place.map((weight, i) => (took.includes(PLACES[i]) ? 0 : weight));
    const place = weights.some((weight) => weight > 0) ? PLACES[draw(random, weights)] : pick(random, PLACES);
    took.push(place);
    codes[wishes.indexOf(wish)] = findCode(size ? { place, size } : { place }, random, character);
  }
  return codes;
}

/** ¿Es la pista de ese código como se pide? */
export function fits(code: string, wish: Wish): boolean {
  const traits = traitsOf(code);
  return TRAIT_KEYS.every((key) => wish[key] === undefined || wish[key] === traits[key]);
}
