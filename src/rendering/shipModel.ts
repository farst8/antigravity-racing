import type * as THREE from 'three';
import { designOfShip, planOf } from '../shipyard/fleet';
import type { Paint } from './palette';
import { LIVERIES } from './palette';
import { ABEJORRO } from './ships/abejorro';
import { AGUIJON } from './ships/aguijon';
import { AJOLOTE } from './ships/ajolote';
import { ALCOTAN } from './ships/alcotan';
import { ARMADILLO } from './ships/armadillo';
import { ARMINO } from './ships/armino';
import { BARRACUDA } from './ships/barracuda';
import { BISONTE } from './ships/bisonte';
import { BOGAVANTE } from './ships/bogavante';
import { BUNKER } from './ships/bunker';
import { CAMALEON } from './ships/camaleon';
import { CARDENAL } from './ships/cardenal';
import { CAREY } from './ships/carey';
import { CHACAL } from './ships/chacal';
import { CIERVO } from './ships/ciervo';
import { CORALILLO } from './ships/coralillo';
import { CUERVO } from './ships/cuervo';
import { ERMITANO } from './ships/ermitano';
import { ESCARABAJO } from './ships/escarabajo';
import { GALGO } from './ships/galgo';
import { GALLO } from './ships/gallo';
import { GARZA } from './ships/garza';
import { GEMINIS } from './ships/geminis';
import { GUACAMAYA } from './ships/guacamaya';
import { HAMSTER } from './ships/hamster';
import { HIPOPOTAMO } from './ships/hipopotamo';
import { IBICE } from './ships/ibice';
import { LECHUZA } from './ships/lechuza';
import { LIBELULA } from './ships/libelula';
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
import { SALAMANDRA } from './ships/salamandra';
import type { ShipDesign } from './ships/shipBuilder';
import { TEJON } from './ships/tejon';
import { TINTORERA } from './ships/tintorera';
import { VENCEJO } from './ships/vencejo';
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

const resize = <T extends object>(part: T, scale: number, keep = ''): T =>
  Object.fromEntries(Object.entries(part).map(([key, value]) => [key, key === keep ? value : (value as number) * scale])) as T;

const toScale = (d: ShipDesign, scale: number): ShipDesign => ({
  nozzles: d.nozzles.map((n) => resize(n, scale)),
  bar: d.bar && resize(d.bar, scale),
  rotors: d.rotors && resize(d.rotors, scale, 'tilt'),
  arc: d.arc && resize(d.arc, scale),
  flame: d.flame,
  under: d.under,
  paint: d.paint,
  build: (livery) => d.build(livery).scale(scale, scale, scale),
});

/** Mismo orden que SHIPS en race/roster.ts. */
const DESIGNS: readonly ShipDesign[] = [
  ALCOTAN, MASTIN, LIBELULA, VENCEJO, GALGO, MANTA, BISONTE, AGUIJON, ABEJORRO,
  MARLIN, CAREY, ARMINO, GARZA, IBICE,
  MANTIS, GEMINIS, ARMADILLO, BOGAVANTE, VERBENA, BUNKER, NOCTULA, GUACAMAYA,
  TINTORERA, MARSOPA, ESCARABAJO, SALAMANDRA, LECHUZA, OCELOTE, CORALILLO, HIPOPOTAMO,
  CARDENAL, AJOLOTE, BARRACUDA, TEJON,
  CIERVO, MARTILLO, CAMALEON, PESCADORA,
  NARVAL, ZORRO, CHACAL, PANTERA, HAMSTER, VIBORA, GALLO,
  ZAPATERO, MARTIN_PESCADOR, PEZ_GLOBO, ERMITANO, CUERVO,
];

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

/** Las piezas del astillero se modelaron más pequeñas que las naves de serie: con esto abultan lo mismo, en el hangar y en carrera. */
const YARD_SCALE = 1.18;
/** De las unidades en que se modeló una nave a las de la pista. */
export const scaleOf = ({ ship, size = 1 }: ShipLook): number => SHIP_SCALE * size * (planOf(ship) ? YARD_SCALE : 1);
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
