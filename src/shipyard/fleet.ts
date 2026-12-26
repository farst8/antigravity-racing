import type { ShipClass } from '../race/roster';
import { SHIPS } from '../race/roster';
import type { Blueprint } from './blueprint';
import { classOf, cleanShipName, readDesign, writeDesign } from './blueprint';

/**
 * Todas las naves que hay, cada una con su número: las de serie llevan el suyo en SHIPS, y detrás van las hechas en el astillero. Quien
 * tenga el número de una nave no necesita saber de cuáles es.
 *
 * Las propias ocupan huecos numerados, y conservan el suyo mientras existan: así vale guardado en los ajustes. Las de fuera, del otro
 * equipo o de un fantasma, se numeran según llegan y duran lo que la sesión.
 */
const OWN_FIRST = 100;
/** Naves propias que se guardan, como mucho. */
export const MOST_OWN_SHIPS = 24;
/** Las que solo se enseñan: la que se ve en grande antes de quedársela, y la que posa para una miniatura. */
export const DRAFT = 99;
export const SAMPLE = 98;
const GUEST_FIRST = 200;
/** Hasta dónde llegan los números que se guardan. */
export const SHIP_NUMBERS = OWN_FIRST + MOST_OWN_SHIPS;

const KEY = 'nave-propia.';

interface Berth { readonly plan: Blueprint; readonly code: string; readonly ship: ShipClass }
const berth = (plan: Blueprint): Berth => ({ plan, code: writeDesign(plan), ship: classOf(plan) });

const berths = new Map<number, Berth>();
let loaded = false;

/** Lee las guardadas la primera vez que hace falta. */
function all(): Map<number, Berth> {
  if (loaded) return berths;
  loaded = true;
  try {
    for (let i = 0; i < MOST_OWN_SHIPS; i++) {
      const plan = parse(localStorage.getItem(KEY + i));
      if (plan) berths.set(OWN_FIRST + i, berth(plan));
    }
  } catch { /* Sin almacenamiento, las naves duran lo que la sesión. */ }
  return berths;
}

function parse(text: string | null): Blueprint | null {
  if (!text) return null;
  try {
    const { code, name } = JSON.parse(text) as { code?: unknown; name?: unknown };
    return typeof code === 'string' && typeof name === 'string' ? planFrom(code, name) : null;
  } catch { return null; }
}

/** La nave de un código, con su nombre. @returns nada si el código no es de ninguna */
export function planFrom(code: string, name: string): Blueprint | null {
  const traits = readDesign(code);
  return traits && { ...traits, name: cleanShipName(name).trim() || 'Unnamed' };
}

/** ¿Hay una nave con ese número? */
export const isShip = (ship: number): boolean => SHIPS[ship] !== undefined || all().has(ship);
/** ¿Es de serie o de las propias que se guardan? */
export const isKept = (ship: number): boolean => SHIPS[ship] !== undefined || (ship >= OWN_FIRST && ship < SHIP_NUMBERS && all().has(ship));
/** Características de una nave. */
export function shipAt(ship: number): ShipClass {
  const found = SHIPS[ship] ?? all().get(ship)?.ship;
  if (!found) throw new Error(`There is no ship ${ship}`);
  return found;
}
/** El plano de una nave hecha en el astillero, propia o de fuera; nada si es de serie. */
export const planOf = (ship: number): Blueprint | null => all().get(ship)?.plan ?? null;
/** Lo que hace falta para volver a hacerla en otro sitio. */
export function designOfShip(ship: number): { readonly code: string; readonly name: string } | null {
  const own = all().get(ship);
  return own ? { code: own.code, name: own.plan.name } : null;
}

/** Los números de las naves propias, por orden. */
export const ownShips = (): readonly number[] => [...all().keys()].filter((ship) => ship >= OWN_FIRST && ship < SHIP_NUMBERS).sort((a, b) => a - b);

/** @returns el número de la nave nueva, o nada si ya no caben más */
export function addShip(plan: Blueprint): number | null {
  for (let ship = OWN_FIRST; ship < SHIP_NUMBERS; ship++) {
    if (all().has(ship)) continue;
    keepShip(ship, plan);
    return ship;
  }
  return null;
}

/** Guarda una nave propia, nueva o cambiada. @returns falso si el navegador no la ha podido guardar: queda para lo que dure la sesión */
export function keepShip(ship: number, plan: Blueprint): boolean {
  const own = berth(plan);
  all().set(ship, own);
  try {
    localStorage.setItem(KEY + (ship - OWN_FIRST), JSON.stringify({ code: own.code, name: plan.name }));
    return true;
  } catch { return false; }
}

export function dropShip(ship: number): void {
  all().delete(ship);
  try { localStorage.removeItem(KEY + (ship - OWN_FIRST)); } catch { /* Tampoco se había guardado. */ }
}

/** Pone una nave en uno de los sitios de las que solo se enseñan. */
export function pose(plan: Blueprint, place: typeof DRAFT | typeof SAMPLE): void { all().set(place, berth(plan)); }

/** Da número a una nave que viene de fuera: siempre el mismo a la misma. @returns nada si el código no vale */
export function admitShip(code: string, name: string): number | null {
  const plan = planFrom(code, name);
  if (!plan) return null;
  // Se compara con el código de ahora: el que llega puede ser de una versión anterior.
  const visitor = berth(plan);
  let ship = GUEST_FIRST;
  for (; all().has(ship); ship++) {
    const guest = all().get(ship);
    if (guest?.code === visitor.code && guest.plan.name === plan.name) return ship;
  }
  all().set(ship, visitor);
  return ship;
}

/** El número de una nave tal como es ahora: aunque luego se cambie o se borre, con él sigue estando. Las de serie no cambian y conservan el suyo. */
export function frozen(ship: number): number {
  const own = designOfShip(ship);
  return (own && admitShip(own.code, own.name)) ?? ship;
}

/** Un nombre que no lleve ya otra de las propias. */
export function freshName(wanted: string): string {
  const taken = new Set(ownShips().map((ship) => shipAt(ship).name));
  if (!taken.has(wanted)) return wanted;
  const base = wanted.replace(/ \d{1,2}$/, '').slice(0, 11).trim();
  let n = 2;
  while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}
