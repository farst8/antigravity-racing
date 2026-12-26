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
import { BELLY, DECK, FLANK, LIFT, SLOPE, at, cell, hullDark, metal } from './frame';
import type { HullForm } from './hulls';

/** Los dibujos que recorren la popa y la proa. Los nombres y el orden, en el catálogo (PATTERNS). */

export type Skin = ReadonlyArray<readonly Vec3[]>;
const [TWO_TONE, STRIPE, TWIN, FLASH, CHEVRONS, FLAMES, TIGER, LIGHTNING, CHECKERS, CAMO, PATCHWORK, PINSTRIPES, BANDS, TILES, CIRCUIT, STARS, HARLEQUIN, DAZZLE, SPLINTER] = Array.from({ length: 19 }, (_, i) => i + 1);

/** Las tiras de arriba, las que se ven desde la cámara: la cubierta y, si el costado es alto, también el faldón. */
const topsOf = ({ side }: HullForm): readonly number[] => (side === SLOPE ? [DECK] : [DECK, SLOPE]);

/** Color de base de cada plancha. @param from filas que lleva ya la nave por delante, para que la proa y la popa no se repitan */
export function baseColour(pattern: number, hues: Hues, { side }: HullForm, seed: number): (row: number, strip: number) => number {
  const { hull, lit, deep, low, second, secondDeep, trim } = hues;
  const plain = (_: number, strip: number): number => (strip === DECK ? lit : strip === SLOPE ? hull : strip === FLANK ? (side === FLANK ? shade(hull, 0.84) : deep) : strip === BELLY ? hullDark : low);
  if (pattern === TWO_TONE) return (row, strip) => (strip < side ? plain(row, strip) : strip === side ? second : strip < BELLY ? secondDeep : hullDark);
  if (pattern !== PATCHWORK) return plain;
  const random = seededRandom(seed), cloth = Array.from({ length: 60 }, () => { const n = random(); return n < 0.34 ? hull : n < 0.6 ? second : n < 0.76 ? metal : n < 0.9 ? deep : trim; });
  return (row, strip) => (strip === BELLY ? hullDark : cloth[(row * 7 + strip) % cloth.length]);
}

/** Uve de galón: cruza la plancha retrasándose. */
function chevron(b: ShipBuilder, panel: Panel, u: number, wide: number, skew: number, color: number): void {
  const on = (step: number, back: number): Vec3 => at(panel, u + back + (skew * step) / 3, step / 3, LIFT.pattern);
  for (let i = 0; i < 3; i++) b.both(on(i, 0), on(i, wide), on(i + 1, wide), on(i + 1, 0), color);
}

const band = (b: ShipBuilder, skin: Skin, strip: number, from: number, to: number, color: number, first = 0, last = skin.length - 1): void => {
  for (let i = first; i < last; i++) patch(b, cell(skin, i, strip), [0, from, 1, to], color, LIFT.pattern);
};

/** Pinta el dibujo sobre la piel del casco y la del morro. */
export function paintPattern(b: ShipBuilder, pattern: number, hues: Hues, form: HullForm, skin: Skin, nose: Skin | null): void {
  const { side } = form, tops = topsOf(form), { second, trim, deep } = hues, last = skin.length - 1, both = nose ? [nose, skin] : [skin], deck = tops[tops.length - 1];
  switch (pattern) {
    case STRIPE:
      for (const part of both) { band(b, part, 0, 0, 0.72, second); band(b, part, 0, 0.8, 0.94, trim); }
      break;
    case TWIN:
      for (const part of both) { band(b, part, 0, 0.3, 0.74, second); band(b, part, deck, 0.3, 0.42, trim); }
      break;
    case FLASH:
      // Por debajo del dorsal, y afilándose hacia la proa.
      band(b, skin, side, 0.74, 0.9, second);
      band(b, skin, side, 0.93, 0.99, trim);
      if (nose) for (let i = 0; i < nose.length - 1; i++) band(b, nose, side, 0.74 + 0.05 * (nose.length - 2 - i), 0.9, second, i, i + 1);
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
      for (let i = 0; i < last; i++) bolt(b, cell(skin, i, side), [0, 0.5], [1, 0.5], 3, 0.36, 0.17, i % 2 ? second : trim);
      if (nose) bolt(b, cell(nose, nose.length - 2, side), [0.1, 0.5], [1, 0.5], 3, 0.3, 0.14, second);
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
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (let k = 0; k < BELLY; k++) {
        patch(b, cell(part, i, k), [0.16, 0, 0.56, 1], second, LIFT.pattern);
        patch(b, cell(part, i, k), [0.68, 0, 0.78, 1], trim, LIFT.pattern);
      }
      break;
    case TILES:
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (const k of new Set([...tops, side, side + 1])) {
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
      for (const part of both) for (let i = part === nose ? 1 : 0; i < part.length - 1; i++) for (const k of new Set([...tops, side, side + 1])) {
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
export function paintEmblem(b: ShipBuilder, plan: Blueprint, form: HullForm, skin: Skin): void {
  if (plan.emblem === 0) return;
  const { side } = form, tops = topsOf(form);
  const middle = Math.floor((skin.length - 1) / 2), room = (p: Panel): number => Math.min(Math.hypot(p[3].x - p[0].x, p[3].y - p[0].y) * 0.41, Math.abs(p[1].z - p[0].z) * 0.41, 3.8);
  const flank = cell(skin, Math.max(0, middle - 1), side), back = cell(skin, Math.min(skin.length - 2, middle + 1), tops[tops.length - 1]);
  stamp(b, plan.emblem, flank, [0.56, 0.5], v(0, 0, -1), room(flank), LIFT.badge);
  stamp(b, plan.emblem, back, [0.5, 0.5], v(1, 0, 0), room(back), LIFT.badge);
}

/** Las cifras van algo levantadas de su chapa: en una plancha alabeada, si no, se hunden por una esquina. */
const TEXT = 0.44;
/** Los dibujos que pasan por donde van los rótulos. */
const CROSSING: ReadonlySet<number> = new Set([CHEVRONS, FLAMES, TIGER, LIGHTNING, CHECKERS, CAMO, PATCHWORK, BANDS, TILES, CIRCUIT, STARS, HARLEQUIN, DAZZLE, SPLINTER]);
const INK = 0x1b1d26, CHALK = 0xf6f4ec;
const lightness = (color: number): number => ((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11;

/** Rotula la nave como las de serie: el dorsal grande en los costados y pequeño en la proa, y detrás el nombre. Va pintado sobre la chapa; si hay un dibujo debajo, sobre un paño liso del color de esa plancha. */
export function paintNumber(b: ShipBuilder, plan: Blueprint, form: HullForm, skin: Skin, nose: Skin, color: (row: number, strip: number) => number): void {
  const { side } = form, middle = Math.floor((skin.length - 1) / 2), busy = CROSSING.has(plan.pattern);
  const tall = (p: Panel): number => Math.min(Math.hypot(p[3].x - p[0].x, p[3].y - p[0].y), Math.hypot(p[2].x - p[1].x, p[2].y - p[1].y)), length = (p: Panel): number => Math.max(0.1, Math.abs(p[1].z - p[0].z));
  const write = (text: string, panel: Panel, most: number, share: number, base: number, sides: readonly number[]): void => {
    const size = Math.min(most, tall(panel) * share, (length(panel) * 0.9) / (text.length * 2.9));
    if (size < 0.3) return;
    if (busy) {
      const half = (text.length * 2.8 * size) / 2 / length(panel) + 0.05, high = Math.min(0.48, (2.7 * size) / tall(panel));
      patch(b, panel, [0.5 - half, 0.5 - high, 0.5 + half, 0.5 + high], base, LIFT.line + 0.04);
    }
    mark(b, text, panel, [0.5, 0.5], v(0, 0, -1), size, lightness(base) > 120 ? INK : CHALK, sides, TEXT);
  };
  if (plan.number !== NO_NUMBER) {
    write(String(plan.number), cell(skin, middle, side), 2.3, 0.2, color(middle, side), [1, -1]);
    const last = nose.length - 2;
    write(String(plan.number), cell(nose, last - 1, SLOPE), 1.3, 0.2, color(last, SLOPE), [1, -1]);
  }
  const letters = plan.name.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 11);
  if (letters.length > 0) write(letters, cell(skin, middle + 1, side), 1.2, 0.14, color(middle + 1, side), [1, -1]);
}
