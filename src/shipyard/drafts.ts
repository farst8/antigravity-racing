import type { Blueprint, Traits } from './blueprint';
import { GRADES, NO_NUMBER, RATED, countOf, isSound } from './blueprint';

/** De dónde sale una nave nueva: de un modelo ya montado, o del azar. */

const MIDDLE = {
  length: 2, width: 2, height: 2, noseSize: 2, seat: 2, span: 2, wingPlace: 2, wingTilt: 2, finSize: 2, engineSize: 2, extras: 0, finish: 0, emblem: 0, flame: 0, ballast: 2,
} as const satisfies Partial<Traits>;

const extras = (...list: readonly number[]): number => list.reduce((sum, i) => sum | (1 << i), 0);
type Model = Blueprint & { readonly about: string };

/** Los modelos de partida: cada uno enseña una manera distinta de combinar las piezas. */
export const MODELS: readonly Model[] = [
  {
    ...MIDDLE, name: 'Falconet', about: 'A classic fighter, and good at everything', hull: 0, nose: 0, cockpit: 1, wings: 1, fins: 2, engines: 1, extras: extras(0, 1), wingPlace: 1,
    pattern: 4, paint: 10, second: 19, trim: 2, glass: 0, number: 7, body: 3, boost: 2, grip: 3,
  },
  {
    ...MIDDLE, name: 'Anvil', about: 'Armour, weight and a rocket', hull: 3, nose: 3, cockpit: 5, wings: 8, fins: 7, engines: 6, extras: extras(5, 7), span: 1,
    pattern: 5, paint: 22, second: 4, trim: 3, glass: 2, number: 44, body: 4, boost: 3, grip: 1,
  },
  {
    ...MIDDLE, name: 'Mayfly', about: 'As light as they come, and quick to turn', hull: 0, nose: 0, cockpit: 3, wings: 2, fins: 3, engines: 0, length: 1, height: 1, span: 1, ballast: 0,
    pattern: 2, paint: 5, second: 23, trim: 19, glass: 5, number: 88, body: 1, boost: 2, grip: 4,
  },
  {
    ...MIDDLE, name: 'Catamaran', about: 'Two hulls and a spark between them', hull: 5, nose: 0, cockpit: 0, wings: 3, fins: 2, engines: 1, extras: extras(8), span: 1,
    pattern: 1, paint: 19, second: 12, trim: 9, glass: 6, number: 21, body: 1, boost: 3, grip: 2,
  },
  {
    ...MIDDLE, name: 'Stingray', about: 'Flat, broad and glued to the track', hull: 6, nose: 2, cockpit: 2, wings: 7, fins: 5, engines: 4, height: 1, extras: extras(9),
    pattern: 9, paint: 8, second: 11, trim: 4, glass: 1, number: 12, body: 2, boost: 2, grip: 4,
  },
  {
    ...MIDDLE, name: 'Hot Rod', about: 'All engine, and flames to match', hull: 9, nose: 7, cockpit: 3, wings: 0, fins: 8, engines: 8, width: 3, extras: extras(4, 5),
    pattern: 6, paint: 23, second: 2, trim: 3, glass: 7, number: 66, body: 2, boost: 4, grip: 1,
  },
  {
    ...MIDDLE, name: 'Crosswind', about: 'Four wings and four jets', hull: 7, nose: 8, cockpit: 0, wings: 6, fins: 0, engines: 3, extras: extras(3),
    pattern: 2, paint: 20, second: 0, trim: 0, glass: 2, number: 5, body: 2, boost: 3, grip: 2,
  },
  {
    ...MIDDLE, name: 'Mammoth', about: 'The biggest thing on the grid', hull: 8, nose: 6, cockpit: 4, wings: 11, fins: 7, engines: 5, length: 3, extras: extras(2, 7, 9),
    pattern: 11, paint: 16, second: 18, trim: 0, glass: 3, number: 30, body: 4, boost: 1, grip: 2,
  },
  // Aviones de combate de los ochenta, en versión de carreras.
  {
    ...MIDDLE, name: 'Bandit', about: 'A twin-engine jet fighter, off the carrier and onto the track', hull: 17, nose: 17, cockpit: 10, wings: 17, fins: 13, engines: 14, extras: extras(13), seat: 3,
    pattern: 0, paint: 20, second: 11, trim: 3, glass: 7, finish: 0, emblem: 1, number: 18, body: 2, boost: 3, grip: 2,
  },
  {
    ...MIDDLE, name: 'Whisper', about: 'A flying wing. You will not hear it coming', hull: 18, nose: 19, cockpit: 12, wings: 18, fins: 0, engines: 15, seat: 3, span: 4,
    pattern: 0, paint: 21, second: 22, trim: 9, glass: 3, finish: 1, emblem: 0, flame: 2, number: 2, body: 3, boost: 2, grip: 3,
  },
  {
    ...MIDDLE, name: 'Blackout', about: 'All flat faces and no echo at all', hull: 16, nose: 18, cockpit: 11, wings: 19, fins: 14, engines: 16, seat: 3,
    pattern: 0, paint: 22, second: 0, trim: 19, glass: 3, finish: 1, emblem: 0, flame: 6, number: 17, body: 1, boost: 3, grip: 3,
  },
];

const FIRST = ['Neon', 'Iron', 'Night', 'Solar', 'Rogue', 'Turbo', 'Ghost', 'Storm', 'Comet', 'Velvet', 'Copper', 'Atomic', 'Silent', 'Wild', 'Lunar', 'Rusty'] as const;
const LAST = ['Fang', 'Arrow', 'Moth', 'Whale', 'Lynx', 'Raider', 'Kite', 'Hornet', 'Queen', 'Shrike', 'Mule', 'Otter', 'Blade', 'Crow', 'Wasp', 'Star'] as const;

/** Un nombre cualquiera. */
export const randomName = (random: () => number = Math.random): string => [FIRST, LAST].map((list) => list[Math.floor(random() * list.length)]).join(' ');

/** Una nave cualquiera, con las piezas al azar y todos los puntos gastados con cabeza. */
export function randomPlan(random: () => number = Math.random): Blueprint {
  const upTo = (count: number): number => Math.floor(random() * count), chance = (odds: number): boolean => random() < odds;
  // Las medidas se quedan cerca de la normal: cinco extremos a la vez no hacen una nave bonita.
  const size = (): number => (chance(0.5) ? 2 : 1 + upTo(3));
  const paint = upTo(countOf('paint'));
  let second = upTo(countOf('second')), trim = upTo(countOf('trim'));
  while (second === paint) second = upTo(countOf('second'));
  while (trim === paint || trim === second) trim = upTo(countOf('trim'));
  let extra = 0;
  for (let i = 0; 2 ** i < countOf('extras'); i++) if (chance(0.13)) extra |= 1 << i;
  const plan: Blueprint = {
    name: randomName(random),
    hull: upTo(countOf('hull')), length: size(), width: size(), height: size(), nose: upTo(countOf('nose')), noseSize: size(), cockpit: upTo(countOf('cockpit')), seat: 1 + upTo(3),
    wings: chance(0.12) ? 0 : upTo(countOf('wings')), span: size(), wingPlace: 1 + upTo(3), wingTilt: 1 + upTo(3), fins: upTo(countOf('fins')), finSize: size(), engines: upTo(countOf('engines')), engineSize: size(),
    finish: chance(0.4) ? 0 : upTo(countOf('finish')), emblem: chance(0.4) ? 0 : upTo(countOf('emblem')), flame: chance(0.4) ? 0 : upTo(countOf('flame')),
    extras: extra, pattern: upTo(countOf('pattern')), paint, second, trim, glass: upTo(countOf('glass')), number: chance(0.1) ? NO_NUMBER : upTo(NO_NUMBER), body: 0, boost: 0, grip: 0, ballast: 1 + upTo(4),
  };
  // Sube letras al azar mientras quede alguna que quepa.
  let grades: Pick<Traits, 'body' | 'boost' | 'grip'> = plan;
  for (;;) {
    const better = RATED.map((trait) => ({ body: grades.body, boost: grades.boost, grip: grades.grip, [trait]: grades[trait] + 1 })).filter((next) => Math.max(next.body, next.boost, next.grip) < GRADES.length && isSound({ ...plan, ...next }));
    if (better.length === 0) return { ...plan, ...grades };
    grades = better[upTo(better.length)];
  }
}
