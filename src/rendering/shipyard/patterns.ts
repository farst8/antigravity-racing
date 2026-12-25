import type { Vec3 } from '../../math/vec3';
import { seededRandom } from '../../math/random';
import type { Blueprint } from '../../shipyard/blueprint';
import { NO_NUMBER } from '../../shipyard/blueprint';
import { blotches, bolt, fang } from '../ships/decals';
import type { Panel } from '../ships/parts';
import { checks, mark, patch, shade, tongue } from '../ships/parts';
import type { ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import { starOn, stamp } from './emblems';
import { disc, lit, shards } from './fittings';
import type { Hues } from './frame';
import { LIFT, at, cell, hullDark, metal } from './frame';
import type { HullForm } from './hulls';

/** Los dibujos que recorren el casco y el morro. Los nombres y el orden, en el catálogo (PATTERNS). */

export type Skin = ReadonlyArray<readonly Vec3[]>;
const [TWO_TONE, STRIPE, TWIN, FLASH, CHEVRONS, FLAMES, TIGER, LIGHTNING, CHECKERS, CAMO, PATCHWORK, PINSTRIPES, BANDS, TILES, CIRCUIT, STARS, HARLEQUIN, DAZZLE, SPLINTER] = Array.from({ length: 19 }, (_, i) => i + 1);

/** Color de base de cada plancha. @param from filas que lleva ya la nave por delante, para que el morro y el casco no se repitan */
export function baseColour(pattern: number, hues: Hues, { side }: HullForm, seed: number): (row: number, strip: number) => number {
  const { hull, lit, deep, low, second, secondDeep, trim } = hues;
  const plain = (row: number, strip: number): number => (strip === 0 ? lit : strip < 3 && strip !== side ? (row % 2 ? hull : lit) : strip === side ? hull : strip === 3 ? deep : strip === 4 ? low : hullDark);
  if (pattern === TWO_TONE) return (row, strip) => (strip < side ? plain(row, strip) : strip === side ? second : strip < 5 ? secondDeep : hullDark);
  if (pattern !== PATCHWORK) return plain;
  const random = seededRandom(seed), cloth = Array.from({ length: 60 }, () => { const n = random(); return n < 0.34 ? hull : n < 0.6 ? second : n < 0.76 ? metal : n < 0.9 ? deep : trim; });
  return (row, strip) => (strip > 4 ? hullDark : cloth[(row * 7 + strip) % cloth.length]);
}

/** Uve de galón: cruza la plancha retrasándose. */
function chevron(b: ShipBuilder, panel: Panel, u: number, wide: number, skew: number, color: number): void {
  b.both(at(panel, u, 0, LIFT.pattern), at(panel, u + wide, 0, LIFT.pattern), at(panel, u + wide + skew, 1, LIFT.pattern), at(panel, u + skew, 1, LIFT.pattern), color);
}

const band = (b: ShipBuilder, skin: Skin, strip: number, from: number, to: number, color: number, first = 0, last = skin.length - 1): void => {
  for (let i = first; i < last; i++) patch(b, cell(skin, i, strip), [0, from, 1, to], color, LIFT.pattern);
};

/** Pinta el dibujo sobre la piel del casco y la del morro. */
export function paintPattern(b: ShipBuilder, pattern: number, hues: Hues, form: HullForm, skin: Skin, nose: Skin | null): void {
  const { side, tops } = form, { second, trim, deep } = hues, last = skin.length - 1, both = nose ? [nose, skin] : [skin], deck = tops[tops.length > 1 ? 1 : 0];
  switch (pattern) {
    case STRIPE:
      for (const part of both) { band(b, part, 0, 0, 0.72, second); band(b, part, 0, 0.8, 0.94, trim); }
      break;
    case TWIN:
      for (const part of both) { band(b, part, 0, 0.3, 0.74, second); band(b, part, deck, 0.3, 0.42, trim); }
      break;
    case FLASH:
      band(b, skin, side, 0.36, 0.7, second);
      band(b, skin, side, 0.74, 0.84, trim);
      if (nose) for (let i = 0; i < nose.length - 1; i++) band(b, nose, side, 0.36 + 0.1 * (nose.length - 2 - i), 0.7, second, i, i + 1);
      break;
    case CHEVRONS:
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (const k of tops) chevron(b, cell(part, i, k), 0.1 + 0.12 * tops.indexOf(k), 0.32, 0.12, i % 2 ? trim : second);
      break;
    case FLAMES:
      // Las lenguas nacen en la proa y se van afilando hacia atrás.
      for (const k of [...tops, side]) {
        if (nose) for (let i = Math.max(1, nose.length - 2); i < nose.length - 1; i++) patch(b, cell(nose, i, k), [0, 0, 1, 1], trim, LIFT.pattern);
        for (const [n, [w, long, color]] of ([[0.2, 0.9, trim], [0.72, 1, second], [0.46, 0.55, trim]] as const).entries()) {
          tongue(b, cell(skin, 0, k), [0, w], [long, w + 0.08], 0.44, color, LIFT.pattern + n * 0.03);
          tongue(b, cell(skin, 1, k), [0, w + 0.06], [long * 0.8, w], 0.34, n === 1 ? trim : second, LIFT.pattern + n * 0.03);
        }
        tongue(b, cell(skin, 2, k), [0, 0.5], [0.8, 0.4], 0.3, second, LIFT.pattern);
      }
      break;
    case TIGER:
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (const k of new Set([...tops, side])) {
        fang(b, cell(part, i, k), [0.24, 1], [0.34, 0.12], 0.2, second, LIFT.pattern);
        fang(b, cell(part, i, k), [0.72, 0], [0.64, 0.86], 0.2, second, LIFT.pattern);
      }
      break;
    case LIGHTNING:
      for (let i = 0; i < last; i++) bolt(b, cell(skin, i, side), [0, 0.5], [1, 0.5], 2, 0.36, 0.17, i % 2 ? second : trim);
      if (nose) bolt(b, cell(nose, nose.length - 2, side), [0.1, 0.5], [1, 0.5], 2, 0.3, 0.14, second);
      break;
    case CHECKERS:
      for (const k of new Set([deck, side])) for (let i = last - 2; i < last; i++) checks(b, cell(skin, i, k), [0, 0, 1, 1], 4, 3, second, LIFT.pattern);
      if (nose) band(b, nose, 0, 0, 1, trim, nose.length - 2);
      break;
    case CAMO:
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (const k of new Set([...tops, side])) blotches(b, cell(part, i, k), 4, 11 + i * 7 + k, 2.6, [second, deep, trim]);
      break;
    case PINSTRIPES:
      for (const part of both) {
        for (const [k, w] of [[side, 0.16], [side, 0.8], [0, 0.72], [deck, 0.5]] as const) { band(b, part, k, w, w + 0.07, second); band(b, part, k, w + 0.12, w + 0.15, trim); }
      }
      // Filigrana en la proa: tres lágrimas a cada lado.
      for (const k of new Set([side, deck])) for (const [w, bend] of [[0.32, 0.12], [0.5, 0.5], [0.68, 0.88]] as const) tongue(b, cell(skin, 1, k), [0.1, w], [0.9, bend], 0.09, trim, LIFT.pattern + 0.03);
      break;
    case BANDS:
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (let k = 0; k < 5; k++) {
        patch(b, cell(part, i, k), [0.16, 0, 0.56, 1], second, LIFT.pattern);
        patch(b, cell(part, i, k), [0.68, 0, 0.78, 1], trim, LIFT.pattern);
      }
      break;
    case TILES:
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (const k of new Set([...tops, side, Math.min(4, side + 1)])) {
        checks(b, cell(part, i, k), [0.02, 0.03, 0.98, 0.97], 5, 3, (i + k) % 3 === 0 ? second : shade(hues.hull, 0.78), LIFT.pattern);
        patch(b, cell(part, i, k), [0.02 + 0.192 * (i % 5), 0.34, 0.212 + 0.192 * (i % 5), 0.66], (i + k) % 2 ? trim : deep, LIFT.pattern + 0.05);
      }
      break;
    case CIRCUIT:
      // Pistas encendidas que doblan en ángulo recto y acaban en un punto de soldadura.
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (const k of new Set([...tops, side])) {
        const panel = cell(part, i, k), [low, high] = (i + k) % 2 ? [0.26, 0.7] : [0.7, 0.26], turn = 0.3 + 0.1 * ((i * 3 + k) % 4);
        lit(b, panel, [0, low - 0.035, turn, low + 0.035], second, LIFT.pattern);
        lit(b, panel, [turn - 0.025, Math.min(low, high) - 0.035, turn + 0.025, Math.max(low, high) + 0.035], second, LIFT.pattern);
        lit(b, panel, [turn, high - 0.035, 1, high + 0.035], second, LIFT.pattern);
        lit(b, panel, [0.1, 0.47, turn - 0.1, 0.52], trim, LIFT.pattern);
        disc(b, panel, [turn - 0.1, 0.495], 0.55, trim, LIFT.pattern + 0.05, b.light, 6);
      }
      break;
    case STARS:
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (const k of new Set([...tops, side])) {
        const panel = cell(part, i, k), long = Math.abs(panel[1].z - panel[0].z), wide = Math.hypot(panel[3].x - panel[0].x, panel[3].y - panel[0].y), size = Math.min(1.9, long * 0.2, wide * 0.34);
        if (size > 0.3) for (const [u, w, color] of [[0.26, 0.34, second], [0.74, 0.68, trim]] as const) starOn(b, panel, [u, w], size * (color === trim ? 0.75 : 1), color, LIFT.pattern);
      }
      break;
    case HARLEQUIN:
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (const k of new Set([...tops, side])) {
        const panel = cell(part, i, k);
        for (let n = 0; n < 3; n++) { const u = (n + 0.5) / 3; b.both(at(panel, u - 1 / 6, 0.5, LIFT.pattern), at(panel, u, 0, LIFT.pattern), at(panel, u + 1 / 6, 0.5, LIFT.pattern), at(panel, u, 1, LIFT.pattern), (n + i + k) % 2 ? second : trim); }
      }
      break;
    case DAZZLE:
      // Camuflaje de barco: no esconde, marea.
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (const k of new Set([...tops, side, Math.min(4, side + 1)])) {
        const skew = [0.42, -0.36, 0.2, -0.5][(i * 2 + k) % 4], thick = [0.13, 0.2, 0.1][(i + k) % 3];
        for (let n = 0; n < 3; n++) { const u = 0.12 + n * 0.32 - Math.min(0, skew) * 0.4; chevron(b, cell(part, i, k), Math.max(0, Math.min(0.98 - thick, u)), thick, Math.max(-u, Math.min(1 - u - thick, skew)), n === 1 ? trim : second); }
      }
      break;
    case SPLINTER:
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (const k of new Set([...tops, side])) shards(b, cell(part, i, k), i * 3 + k, second, deep);
      break;
    default: break;
  }
}

/** El emblema, en los costados por delante del dorsal, y otro mayor en el lomo. */
export function paintEmblem(b: ShipBuilder, plan: Blueprint, { side, tops }: HullForm, skin: Skin): void {
  if (plan.emblem === 0) return;
  const middle = Math.floor((skin.length - 1) / 2), room = (p: Panel): number => Math.min(Math.hypot(p[3].x - p[0].x, p[3].y - p[0].y) * 0.41, Math.abs(p[1].z - p[0].z) * 0.41, 3.8);
  const flank = cell(skin, Math.max(0, middle - 1), side), back = cell(skin, Math.min(skin.length - 2, middle + 1), tops[tops.length > 1 ? 1 : 0]);
  stamp(b, plan.emblem, flank, [0.56, 0.5], v(0, 0, -1), room(flank), LIFT.badge);
  stamp(b, plan.emblem, back, [0.5, 0.5], v(1, 0, 0), room(back), LIFT.badge);
}

/** Las cifras van algo levantadas de su chapa: en una plancha alabeada, si no, se hunden por una esquina. */
const TEXT = 0.44;
/** Dorsal en los costados y en la cubierta, y el nombre de la nave si cabe. */
export function paintNumber(b: ShipBuilder, plan: Blueprint, hues: Hues, form: HullForm, skin: Skin): void {
  const { side } = form, middle = Math.floor((skin.length - 1) / 2), panel = cell(skin, middle, side), tall = (p: Panel): number => Math.min(Math.hypot(p[3].x - p[0].x, p[3].y - p[0].y), Math.hypot(p[2].x - p[1].x, p[2].y - p[1].y));
  // Sobre su propia chapa, para que se lea encima de cualquier dibujo.
  const plate = (p: Panel, u: number, letters: number, size: number, color: number): void => {
    const long = Math.max(0.1, Math.abs(p[1].z - p[0].z)), half = (letters * 2.8 * size) / 2 / long + 0.03, high = Math.min(0.48, (2.5 * size) / tall(p));
    patch(b, p, [u - half, 0.5 - high, u + half, 0.5 + high], color, LIFT.line + 0.04);
  };
  if (plan.number !== NO_NUMBER) {
    const text = String(plan.number), size = Math.min(1.5, tall(panel) * 0.17);
    plate(panel, 0.5, text.length, size, hues.trim);
    mark(b, text, panel, [0.5, 0.5], v(0, 0, -1), size, hullDark, [1, -1], TEXT);
  }
  const letters = plan.name.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 11), rear = cell(skin, middle + 1, side), long = Math.abs(rear[1].z - rear[0].z);
  const size = Math.min(0.85, tall(rear) * 0.12, (long * 0.86) / Math.max(1, letters.length * 2.9));
  if (letters.length > 0 && size > 0.24) {
    plate(rear, 0.5, letters.length, size, hues.deep);
    mark(b, letters, rear, [0.5, 0.5], v(0, 0, -1), size, 0xf6f2e6, [1, -1], TEXT);
  }
}
