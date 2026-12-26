import type * as THREE from 'three';
import { designOfShip, planOf } from '../shipyard/fleet';
import type { Paint } from './palette';
import { LIVERIES } from './palette';
import { AGUIJON } from './ships/aguijon';
import { AJOLOTE } from './ships/ajolote';
import { ALCOTAN } from './ships/alcotan';
import { ARMADILLO } from './ships/armadillo';
import { ARMINO } from './ships/armino';
import { BARRACUDA } from './ships/barracuda';
import { BOGAVANTE } from './ships/bogavante';
import { BUNKER } from './ships/bunker';
import { CAMALEON } from './ships/camaleon';
import { CARDENAL } from './ships/cardenal';
import { CAREY } from './ships/carey';
import { CHACAL } from './ships/chacal';
import { CIERVO } from './ships/ciervo';
import { CORALILLO } from './ships/coralillo';
import { CUERVO } from './ships/cuervo';
import { CUANTICA } from './ships/cuantica';
import { DESFASE } from './ships/desfase';
import { ERMITANO } from './ships/ermitano';
import { ESCARABAJO } from './ships/escarabajo';
import { GALLO } from './ships/gallo';
import { GARZA } from './ships/garza';
import { GEMINIS } from './ships/geminis';
import { GUACAMAYA } from './ships/guacamaya';
import { HAMSTER } from './ships/hamster';
import { HIPOPOTAMO } from './ships/hipopotamo';
import { IBICE } from './ships/ibice';
import { LECHUZA } from './ships/lechuza';
import { MANTA } from './ships/manta';
import { MANTIS } from './ships/mantis';
import { MARLIN } from './ships/marlin';
import { MARSOPA } from './ships/marsopa';
import { MARTILLO } from './ships/martillo';
import { MARTIN_PESCADOR } from './ships/martinpescador';
import { MASTIN } from './ships/mastin';
import { NARVAL } from './ships/narval';
import { NOCTULA } from './ships/noctula';
import { OCELOTE } from './ships/ocelote';
import { PANTERA } from './ships/pantera';
import { PESCADORA } from './ships/pescadora';
import { PEZ_GLOBO } from './ships/pezglobo';
import { PRISMA } from './ships/prisma';
import { ROTOR } from './ships/rotor';
import { SALAMANDRA } from './ships/salamandra';
import type { ShipDesign } from './ships/shipBuilder';
import { TEJON } from './ships/tejon';
import { TINTORERA } from './ships/tintorera';
import { TORMENTA } from './ships/tormenta';
import { VERBENA } from './ships/verbena';
import { VIBORA } from './ships/vibora';
import { ZAPATERO } from './ships/zapatero';
import { ZORRO } from './ships/zorro';
import { designFrom } from './shipyard/assembly';

/**
 * Las naves se modelaron de unas 66 unidades de largo y 52 de ancho; las del original miden unas 37 de ancho. Aquí se
 * quedan en 43: lo bastante pequeñas para que la pista se vea ancha y la velocidad se note, sin perder su detalle. Con las
 * físicas del original encogen hasta la medida de allí (physics/rules.ts, shipSize).
 */
export const SHIP_SCALE = 0.82;

const resize = <T extends object>(part: T, scale: number): T =>
  Object.fromEntries(Object.entries(part).map(([key, value]) => [key, (value as number) * scale])) as T;

const toScale = (d: ShipDesign, scale: number): ShipDesign => ({
  nozzles: d.nozzles.map((n) => resize(n, scale)),
  bar: d.bar && resize(d.bar, scale),
  arc: d.arc && resize(d.arc, scale),
  flame: d.flame,
  under: d.under,
  paint: d.paint,
  build: (livery) => d.build(livery).scale(scale, scale, scale),
});

/** Por su número, el de SHIPS (race/roster.ts). */
const DESIGNS: Readonly<Record<number, ShipDesign>> = {
  0: ALCOTAN, 1: MASTIN, 5: MANTA, 7: AGUIJON, 9: MARLIN, 10: CAREY, 11: ARMINO, 12: GARZA,
  13: IBICE, 14: MANTIS, 15: GEMINIS, 16: ARMADILLO, 17: BOGAVANTE, 18: VERBENA, 19: BUNKER, 20: NOCTULA,
  21: GUACAMAYA, 22: TINTORERA, 23: MARSOPA, 24: ESCARABAJO, 25: SALAMANDRA, 26: LECHUZA, 27: OCELOTE, 28: CORALILLO,
  29: HIPOPOTAMO, 30: CARDENAL, 31: AJOLOTE, 32: BARRACUDA, 33: TEJON, 34: CIERVO, 35: MARTILLO, 36: CAMALEON,
  37: PESCADORA, 38: NARVAL, 39: ZORRO, 40: CHACAL, 41: PANTERA, 42: HAMSTER, 43: VIBORA, 44: GALLO,
  45: ZAPATERO, 46: MARTIN_PESCADOR, 47: PEZ_GLOBO, 48: ERMITANO, 49: CUERVO, 50: TORMENTA, 51: CUANTICA, 52: ROTOR,
  53: DESFASE, 54: PRISMA,
};

/**
 * Aspecto de una nave: diseño, pintura y, si no es el nuestro, tamaño en proporción a él. La pintura 0 es la de fábrica y las demás, las
 * de LIVERIES.
 */
export interface ShipLook { readonly ship: number; readonly livery: number; readonly size?: number }

const geometries = new Map<string, THREE.BufferGeometry>();

/** Las naves del astillero que se han montado: cambian a cada pieza que se prueba, y se olvidan las que llevan más tiempo sin verse. */
const built = new Map<string, ShipDesign>();
const MOST_BUILT = 48;

/** Con qué se distingue una nave de otra: las del astillero, por cómo son y no por su número, que puede pasar a ser de otra. */
export const keyOf = (ship: number): string => {
  const own = designOfShip(ship);
  return own ? `${own.code}/${own.name}` : String(ship);
};

function sourceOf(ship: number): ShipDesign {
  const plan = planOf(ship);
  if (!plan) return DESIGNS[ship];
  const key = keyOf(ship), design = built.get(key) ?? designFrom(plan);
  built.delete(key);
  built.set(key, design);
  for (const old of built.keys()) {
    if (built.size <= MOST_BUILT) break;
    built.delete(old);
    for (const [name, geometry] of geometries) {
      if (!name.startsWith(`${old}.`)) continue;
      // Si aún se está viendo en algún sitio, la tarjeta gráfica la vuelve a cargar sola.
      geometry.dispose();
      geometries.delete(name);
    }
  }
  return design;
}

/** De las unidades en que se modeló una nave a las de la pista. */
export const scaleOf = ({ size = 1 }: ShipLook): number => SHIP_SCALE * size;
export const designOf = (look: ShipLook): ShipDesign => toScale(sourceOf(look.ship), scaleOf(look));
export const LIVERY_NAMES: readonly string[] = ['Factory', ...LIVERIES.map((l) => l.name)];
export const liveryOf = ({ ship, livery }: ShipLook): Paint => (livery === 0 ? sourceOf(ship).paint : LIVERIES[livery - 1]);

/** Malla de una nave pintada; se construye una vez y se comparte entre las que coinciden. */
export function shipGeometry(look: ShipLook): THREE.BufferGeometry {
  const key = `${keyOf(look.ship)}.${look.livery}.${look.size ?? 1}`;
  let geometry = geometries.get(key);
  if (!geometry) {
    geometry = designOf(look).build(liveryOf(look));
    geometries.set(key, geometry);
  }
  return geometry;
}
