// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { SPARES } from '../src/game/championship';
import { findCourse, trackOf } from '../src/game/courses';
import type { Cup, CupKind } from '../src/game/cups';
import { CUPS, cupKinds, kindOf, labelOf, newCup, previewCup } from '../src/game/cups';
import { idOf } from '../src/game/generatedCourses';
import type { Pilot, Settings } from '../src/game/settings';
import { loadSettings } from '../src/game/settings';
import { keepEngines, recallEngines } from '../src/game/tunes';
import { CupSelect } from '../src/hud/cupSelect';
import { Hangar } from '../src/hud/hangar';
import type { Paints } from '../src/hud/shipCard';
import { Hands } from '../src/input/hands';
import type { Action, Controller, InputManager } from '../src/input/inputManager';
import { seededRandom } from '../src/math/random';
import { FLEET } from '../src/race/roster';
import type { Showroom } from '../src/rendering/showroom';

/** Un lienzo que se deja dibujar sin que haya nada detrás. */
const brush = new Proxy({}, { get: (_, key) => (key === 'measureText' ? () => ({ width: 60 }) : key === 'createLinearGradient' ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true });
Object.assign(HTMLCanvasElement.prototype, { getContext: () => brush });

const quiet = (): void => undefined;
/** Un mando que hace lo que se le dice. */
const hand = { pressed: '', look: { x: 0, y: 0 }, wasPressed(action: Action) { return this.pressed === action; }, isDown: () => false };
const pad = hand as unknown as Controller;

let settings: Settings;
beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  settings = loadSettings(8);
});

describe('motor de cada nave en cada pista', () => {
  const pilot = (ship: number, engine: number): Pilot => ({ ship, livery: 0, view: 0, engines: Array.from({ length: Math.max(...FLEET) + 1 }, (_, i) => (i === ship ? engine : 0.5)) });

  it('cada pista recuerda el suyo, por nave y por jugador', () => {
    const one = pilot(3, 0.2), two = pilot(3, 0.9);
    keepEngines('ocho', [one, two]);
    one.engines[3] = 1;
    keepEngines('cinta', [one]);
    one.ship = 4;
    one.engines[4] = 0;
    keepEngines('ocho', [one]);

    recallEngines('ocho', [one, two]);
    expect([one.engines[3], one.engines[4], two.engines[3]]).toEqual([1, 0, 0.9]);
    one.ship = 3;
    two.engines[3] = 0.5;
    recallEngines('ocho', [one, two]);
    expect([one.engines[3], two.engines[3]]).toEqual([0.2, 0.9]);
    recallEngines('cinta', [one, two]);
    expect([one.engines[3], two.engines[3]]).toEqual([1, 0.9]);
  });

  it('en una pista nueva sigue el último que se usó', () => {
    const one = pilot(0, 0.7);
    recallEngines('nueva', [one]);
    expect(one.engines[0]).toBe(0.7);
  });

  it('olvida las que llevan más tiempo sin correrse', () => {
    keepEngines('primera', [pilot(0, 0.1)]);
    keepEngines('segunda', [pilot(0, 0.2)]);
    for (let i = 0; i < 148; i++) keepEngines(`x-${i}`, [pilot(0, 0.3)]);
    keepEngines('primera', [pilot(0, 0.4)]);
    keepEngines('x-última', [pilot(0, 0.3)]);
    const first = pilot(0, 0.5), second = pilot(0, 0.5);
    recallEngines('primera', [first]);
    recallEngines('segunda', [second]);
    expect([first.engines[0], second.engines[0]]).toEqual([0.4, 0.5]);
    expect(Object.keys(JSON.parse(localStorage.getItem('motores')!) as object)).toHaveLength(150);
  });

  it('no se cree lo que esté mal guardado', () => {
    for (const saved of ['', '{', '[]', '7', 'null', '{"ocho":3}', '{"ocho":[4]}', '{"ocho":[null]}', '{"ocho":[{"0":"mucho"}]}', '{"ocho":[{"0":null}]}']) {
      localStorage.setItem('motores', saved);
      const one = pilot(0, 0.6);
      recallEngines('ocho', [one]);
      expect(one.engines[0]).toBe(0.6);
      keepEngines('ocho', [one]);
      one.engines[0] = 0;
      recallEngines('ocho', [one]);
      expect(one.engines[0]).toBe(0.6);
    }
    localStorage.setItem('motores', '{"ocho":[{"0":40}]}');
    const one = pilot(0, 0.6);
    recallEngines('ocho', [one]);
    expect(one.engines[0]).toBe(1);
  });
});

describe('elección de copa', () => {
  it('cada clase tiene su nombre y enseña las pistas que ya se saben', () => {
    const random = seededRandom(5);
    expect(labelOf('titan').name).toBe('Titan Cup');
    expect(labelOf('wild').name).toBe('X Cup');
    expect(previewCup('titan')).toEqual(CUPS[0].courses);
    expect([labelOf('spade').name, labelOf('jade').name, labelOf('own').name]).toEqual(['Spade Cup', 'Jade Cup', 'Maker Cup']);
    expect(previewCup('wild')).toEqual(Array(6).fill(null));
    for (const kind of ['titan', 'spade', 'jade', 'wild', 'own'] as const) expect(kindOf(newCup(kind, random))).toBe(kind);
  });

  it('los códigos que se han usado en una copa siguen dando las mismas pistas', () => {
    // Si esto falla es que ha cambiado el generador, y con él las pistas de todos los códigos.
    const courses = ['IXEEC4WF', 'QYIJSLZV', '7CNWYHLM', 'NB3W8NXV'].map((code) => findCourse(idOf(code)));
    expect(courses.map(({ name }) => name)).toEqual(['Cherry Gate', 'Sundown Switchback', 'Winter Tundra', 'Nimbus Arc']);
    expect(courses.map((course) => Math.round(trackOf(course).length / 1000))).toEqual([77, 105, 97, 107]);
    expect(CUPS.map(({ courses: ids }) => new Set(ids.map((id) => findCourse(id).theme)).size)).toEqual([6, 6, 6]);
  });

  it('se recorre con el mando: copa, rivales, empezar y volver', () => {
    const started: Cup[] = [];
    let left = 0, cartridge = 0, saved = 0;
    const screen = new CupSelect(document.body, settings, { start: (cup) => started.push(cup), cartridge: () => { cartridge++; }, back: () => { left++; }, help: quiet, changed: () => { saved++; }, sound: quiet });
    let seconds = 0;
    const press = (...actions: string[]): void => { for (const action of actions) { hand.pressed = action; screen.step(pad); screen.draw(seconds += 1); } };
    const lit = (): CupKind => cupKinds()[[...document.querySelectorAll('.crests button')].findIndex((crest) => crest.classList.contains('lit'))];
    screen.open(1);
    expect(lit()).toBe('titan');
    expect([...document.querySelectorAll('.course b')].map((name) => name.textContent)).toEqual(CUPS[0].courses.map((id) => findCourse(id).name));

    // Una copa del original sin el cartucho no empieza: antes hay que elegir el archivo.
    press('menuRight', 'menuRight', 'menuRight');
    expect(lit()).toBe('jack');
    press('accept');
    expect([cartridge, started.length]).toEqual([1, 0]);

    press('menuLeft', 'menuLeft', 'menuLeft', 'menuLeft');
    expect(lit()).toBe(cupKinds().at(-1));
    expect(document.querySelectorAll('.course.unknown')).toHaveLength(6);
    press('accept');
    expect(new Set(started[0].courses).size).toBe(6);

    // En la fila de los rivales, izquierda y derecha cambian su nivel y no la copa.
    const kind = lit(), level = settings.difficulty;
    press('menuDown', 'menuRight');
    expect([lit(), settings.difficulty, saved]).toEqual([kind, level + 1, 1]);
    expect(document.querySelectorAll('.spares svg')).toHaveLength(SPARES[level + 1]);
    press('cancel');
    expect(left).toBe(1);
  });
});

describe('ajuste de la nave antes de correr', () => {
  function build(): { hangar: Hangar; press: (...actions: string[]) => void; done: string[] } {
    const done: string[] = [], silent = new Proxy({ canvas: document.createElement('canvas') }, { get: (target, key) => (key === 'canvas' ? target.canvas : () => null) });
    const paints = { names: ['Factory', 'Night'], of: () => ({ hull: 0, hullLight: 0, accent: 0 }) } as unknown as Paints;
    const input = { all: hand } as unknown as InputManager;
    const hangar = new Hangar(document.body, silent as unknown as Showroom, settings, paints, new Hands(), {
      chosen: () => done.push('chosen'), ready: () => done.push('ready'), leave: () => done.push('leave'), back: () => done.push('back'), build: quiet, help: quiet, changed: quiet, sound: quiet,
    });
    return { hangar, done, press: (...actions) => { for (const action of actions) { hand.pressed = action; hangar.step(input); hand.pressed = ''; } } };
  }

  it('la elección no pasa por el ajuste, y el ajuste mueve el motor de esa nave', () => {
    const { hangar, press, done } = build(), [pilot] = settings.pilots;
    hangar.choose(1);
    press('menuRight', 'accept');
    expect([pilot.ship, done]).toEqual([1, ['chosen']]);
    pilot.engines[1] = 0.5;
    hangar.prepare(1, { course: findCourse('ocho'), round: '', facts: [] });
    press('menuRight', 'menuRight');
    expect(pilot.engines[1]).toBeCloseTo(0.7);
    press('accept');
    hangar.prepare(1, { course: findCourse('cinta'), round: '', facts: [] });
    press('cancel');
    expect(done).toEqual(['chosen', 'ready', 'back']);
  });
});
