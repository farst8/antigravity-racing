import { isCode } from '../generator/courseCode';
import type { Character, TraitKey, Traits, Wish } from '../generator/traits';
import { TRAITS, TRAIT_KEYS, adaptCode, drawCharacter, findCode, fits, traitsOf } from '../generator/traits';
import { forgetGhosts } from './ghost';
import { raceKeyOf } from './generatedCourses';

const KEY = 'generador';
/** Pistas corridas que se recuerdan. De las que se olvidan queda la marca, pero no el fantasma, que ocupa bastante más. */
const KEEP = 12;
/** Con qué parámetros se guardó lo pedido: si es otra versión, no se sabe a qué valores se refería. */
const VERSION = 2;
/** Los códigos de la primera versión, de siete letras: ya no son de ninguna pista. */
const OLD_CODE = /^[A-Z0-9]{7}$/;
/** Caracteres de las últimas pistas que se procura no repetir, y veces que se intenta que tampoco se repita el sitio. */
const MEMORY = 6, MOVES = 4;

/** Valores entre los que se elige en cada parámetro; el primero es que da igual. */
export const WISHES = Object.fromEntries(TRAIT_KEYS.map((key) => [key, [undefined, ...TRAITS[key]]])) as unknown as { readonly [K in TraitKey]: ReadonlyArray<Traits[K] | undefined> };

/** Lo que el generador recuerda de una vez para otra: la pista que se estaba mirando, lo pedido y las que se han corrido. */
export class GeneratorLog {
  code: string;
  /** Cuál de los valores de WISHES se pide en cada parámetro. */
  readonly wants = Object.fromEntries(TRAIT_KEYS.map((key) => [key, 0])) as Record<TraitKey, number>;
  /** Códigos corridos, el último delante. */
  raced: readonly string[] = [];
  /** Cómo han sido las últimas que han salido, la última delante. */
  private seen: readonly Character[] = [];

  constructor(private readonly random: () => number = Math.random) {
    let saved: { version?: unknown; code?: unknown; wants?: Partial<Record<TraitKey, unknown>>; raced?: unknown } = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as typeof saved; } catch { /* Dato ilegible: se empieza de cero. */ }
    if (saved.version === VERSION) for (const key of TRAIT_KEYS) {
      const want = saved.wants?.[key];
      if (typeof want === 'number' && Number.isInteger(want) && want > 0 && want < WISHES[key].length) this.wants[key] = want;
    }
    const valid = (code: unknown): code is string => typeof code === 'string' && isCode(code);
    if (Array.isArray(saved.raced)) this.raced = [...new Set((saved.raced as unknown[]).filter(valid))].slice(0, KEEP);
    // Los fantasmas de las que ya no existen solo ocupan sitio.
    if (saved.version !== VERSION && Array.isArray(saved.raced)) for (const old of saved.raced as unknown[]) if (typeof old === 'string' && OLD_CODE.test(old)) forgetGhosts(raceKeyOf(old));
    this.code = valid(saved.code) ? saved.code : findCode(this.wish, random);
  }

  get wish(): Wish { return Object.fromEntries(TRAIT_KEYS.map((key) => [key, WISHES[key][this.wants[key]]])) as Wish; }

  /** ¿Es la que se está mirando como se pide? */
  get fits(): boolean { return fits(this.code, this.wish); }

  /** Cuántos parámetros se han pedido. */
  get asked(): number { return TRAIT_KEYS.filter((key) => this.wants[key] > 0).length; }

  /** Vuelve a dar igual todo. */
  forget(): void { for (const key of TRAIT_KEYS) this.wants[key] = 0; }

  /** Saca una pista nueva que cumpla lo pedido y, si puede ser, que no se parezca a las últimas ni esté en el mismo sitio. */
  draw(): void {
    const last = this.code, { place } = traitsOf(last), character = drawCharacter(this.wish, this.random, this.seen);
    for (let tries = 0; this.code === last || (tries < MOVES && traitsOf(this.code).place === place); tries++) this.code = findCode(this.wish, this.random, character);
    this.seen = [character, ...this.seen].slice(0, MEMORY);
    this.save();
  }

  /** Pone la pista como se pide: si basta con cambiar bandas, turbos o energía, sobre el mismo dibujo; si no, saca otra. */
  adapt(): void {
    const same = adaptCode(this.code, this.wish);
    if (same === null) { this.draw(); return; }
    this.code = same;
    this.save();
  }

  /** Se ha corrido en ella. */
  race(code: string): void {
    const raced = [code, ...this.raced.filter((c) => c !== code)];
    for (const old of raced.slice(KEEP)) forgetGhosts(raceKeyOf(old));
    this.raced = raced.slice(0, KEEP);
    this.save();
  }

  save(): void {
    const { code, wants, raced } = this;
    try { localStorage.setItem(KEY, JSON.stringify({ version: VERSION, code, wants, raced })); } catch { /* Sin almacenamiento, dura la sesión. */ }
  }
}
