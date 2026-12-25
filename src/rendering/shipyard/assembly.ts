import type { Blueprint } from '../../shipyard/blueprint';
import { hasExtra } from '../../shipyard/blueprint';
import { COLOURS, GLASSES } from '../../shipyard/catalogue';
import type { Paint } from '../palette';
import { shade } from '../ships/parts';
import type { EnergyArc, Nozzle, RotorGlow, ShipDesign } from '../ships/shipBuilder';
import { ShipBuilder } from '../ships/shipBuilder';
import { buildCockpit } from './cockpits';
import { buildBridgeEngine, buildEngines, buildPods } from './engines';
import { EXTRA_BUILDERS } from './extras';
import { buildFins } from './fins';
import type { Works } from './frame';
import { huesOf } from './frame';
import { HULLS, buildBridge, buildHull, frameOf } from './hulls';
import { buildNose } from './noses';
import { baseColour, paintNumber, paintPattern } from './patterns';
import { buildWings } from './wings';

/** La pintura elegida en el astillero: la de fábrica de esa nave. */
export function paintOf({ paint, second, trim }: Blueprint): Paint {
  const hull = COLOURS[paint].value;
  return { hull, hullDeep: shade(hull, 0.6), hullLight: COLOURS[second].value, accent: COLOURS[trim].value };
}

interface Built { readonly b: ShipBuilder; readonly nozzles: readonly Nozzle[]; readonly rotors?: RotorGlow; readonly arc?: EnergyArc }

/** Monta una nave: el casco primero, que da las medidas, y sobre él lo demás. */
function assemble(plan: Blueprint, livery: Paint): Built {
  const b = new ShipBuilder(), frame = frameOf(plan), hues = huesOf(livery, GLASSES[plan.glass].value), form = HULLS[plan.hull];
  // Con dos cascos, uno se hace aparte y se pone dos veces.
  const body = frame.twin ? new ShipBuilder() : b, works: Works = { b, frame, hues, plan }, own: Works = { ...works, b: body };
  const color = baseColour(plan.pattern, hues, form, plan.paint * 31 + plan.second * 7 + plan.hull);
  const skin = buildHull(body, frame, hues, plan.hull, color), nose = buildNose(own, (row, strip) => color(row + 1, strip));
  paintPattern(body, plan.pattern, hues, form, skin, nose);
  paintNumber(body, plan, hues, form, skin);
  const jets = buildEngines(own), nozzles: Nozzle[] = [];
  if (frame.twin) {
    for (const dx of [-frame.offset, frame.offset]) {
      b.graft(body, dx);
      nozzles.push(...jets.map((jet) => ({ ...jet, x: jet.x + dx })));
    }
    buildBridge(b, frame, hues);
    nozzles.push(...buildBridgeEngine(works));
  } else nozzles.push(...jets);
  nozzles.push(...buildPods(works));
  buildCockpit(works);
  const wings = buildWings(works);
  buildFins(works, wings);
  let arc: EnergyArc | undefined;
  EXTRA_BUILDERS.forEach((build, i) => { if (hasExtra(plan, i)) arc = build(works) ?? arc; });
  return { b, nozzles, rotors: wings.rotors, arc };
}

/** La nave de un plano, como las de serie: sus toberas, su pintura y la manera de hacer su malla con la pintura que se quiera. */
export function designFrom(plan: Blueprint): ShipDesign {
  const paint = paintOf(plan), { nozzles, rotors, arc } = assemble(plan, paint);
  return { nozzles, rotors, arc, paint, build: (livery) => assemble(plan, livery).b.finish() };
}
