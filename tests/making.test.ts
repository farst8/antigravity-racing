// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GeneratorLog } from '../src/game/generatorLog';
import type { Plan } from '../src/game/modes';
import { TRY_ALONE, TRY_RACE } from '../src/game/modes';
import { addOwn, plainOval } from '../src/game/ownCourses';
import type { Settings } from '../src/game/settings';
import { loadSettings } from '../src/game/settings';
import { GeneratorScreen } from '../src/hud/generatorScreen';
import { OwnScreen } from '../src/hud/ownScreen';
import type { Editing, ScreenActions } from '../src/hud/screens';
import { Screens } from '../src/hud/screens';
import type { Action, Controller } from '../src/input/inputManager';
import { DIFFICULTIES } from '../src/race/difficulty';

/** Un lienzo que se deja dibujar sin que haya nada detrás. */
const brush = new Proxy({}, { get: (_, key) => (key === 'measureText' ? () => ({ width: 60 }) : () => undefined), set: () => true });
Object.assign(HTMLCanvasElement.prototype, { getContext: () => brush });

const hand = { pressed: '', look: { x: 0, y: 0 }, anyPressed: false, wasPressed(action: Action) { return this.pressed === action; }, isDown: () => false };
const pad = hand as unknown as Controller, quiet = (): void => undefined;
const labels = (root: ParentNode): string[] => [...root.querySelectorAll<HTMLElement>('.row')].filter((row) => !row.hidden).map((row) => row.querySelector('.label')!.firstChild!.textContent!);
const rowOf = (root: ParentNode, label: string): HTMLElement | undefined => [...root.querySelectorAll<HTMLElement>('.row')].find((row) => !row.hidden && row.querySelector('.label')!.firstChild!.textContent === label);

let settings: Settings;
beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  settings = loadSettings(8);
});

describe('probar la pista que se está haciendo', () => {
  const PLAIN: Plan = { mode: 'race', players: 1 };
  function own(plan: Plan): { plans: Plan[]; press: (action: string) => void; rivals: () => string } {
    const plans: Plan[] = [], id = addOwn(plainOval('Óvalo'), null)!;
    const screen = new OwnScreen(document.body, settings, { race: quiet, planned: (next) => plans.push(next), edit: quiet, generate: quiet, back: quiet, help: quiet, changed: quiet, sound: quiet });
    screen.open(plan, id);
    return { plans, press: (action) => { hand.pressed = action; screen.step(pad); hand.pressed = ''; }, rivals: () => rowOf(document.body, 'Rivals')?.querySelector('.value')?.textContent ?? '' };
  }

  it('desde Course Editor es a solas, y con rivales solo si se piden', () => {
    const { press, rivals, plans } = own(TRY_ALONE);
    expect(rivals()).toBe('None');
    press('menuDown');
    press('menuDown');
    const seen = DIFFICULTIES.map(() => { press('menuRight'); return rivals(); });
    expect(seen).toEqual(DIFFICULTIES.map(({ name }) => name));
    expect(plans.every((plan) => plan === TRY_RACE)).toBe(true);
    press('menuRight');
    expect([rivals(), plans.at(-1)]).toEqual(['None', TRY_ALONE]);
    press('menuLeft');
    expect([rivals(), settings.difficulty]).toEqual([DIFFICULTIES.at(-1)!.name, DIFFICULTIES.length - 1]);
  });

  it('en una carrera suelta los rivales son los de siempre, y en contrarreloj no los hay', () => {
    const { press, rivals } = own(PLAIN), seen = new Set<string>();
    press('menuDown');
    press('menuDown');
    for (let i = 0; i < 8; i++) { press('menuRight'); seen.add(rivals()); }
    expect([...seen].sort()).toEqual(DIFFICULTIES.map(({ name }) => name).sort());
    document.body.replaceChildren();
    own({ mode: 'trial', players: 1 });
    expect(rowOf(document.body, 'Rivals')).toBeUndefined();
  });

  it('el generador, abierto desde Course Editor, hace lo mismo', () => {
    const planned = vi.fn(), screen = new GeneratorScreen(document.body, new GeneratorLog(), settings, { race: quiet, planned, edit: quiet, back: quiet, help: quiet, changed: quiet, sound: quiet });
    screen.open(TRY_ALONE);
    const row = rowOf(document.body, 'Rivals')!;
    expect(row.querySelector('.value')!.textContent).toBe('None');
    row.querySelectorAll<HTMLElement>('button')[1].click();
    expect(row.querySelector('.value')!.textContent).toBe(DIFFICULTIES[0].name);
    expect(planned).toHaveBeenLastCalledWith(TRY_RACE);
  });

  it('desde la pausa y los resultados se puede volver al editor y cambiar de nave', () => {
    const edit = vi.fn(), actions = {
      edit, fullscreen: { offered: () => false, installable: () => false }, pack: { offered: false, contents: () => '', news: () => '', choose: quiet, forget: quiet }, sound: quiet,
    } as unknown as ScreenActions;
    const screens = new Screens(document.body, settings, actions), pause = document.querySelector('.screen.pause')!, results = document.querySelector('.screen.results')!;
    const offered = (plan: Plan, editing: Editing): [string[], string[]] => {
      screens.setPlan(plan, null, editing);
      return [labels(pause), labels(results)];
    };
    for (const plan of [TRY_ALONE, TRY_RACE]) for (const list of offered(plan, 'back')) {
      expect(list[0]).toBe('Back to the editor');
      expect(list).toEqual(expect.arrayContaining(['Change ship', 'Set up your ship', 'Change course', 'Main menu']));
    }
    for (const list of offered(PLAIN, 'open')) expect([list[0] === 'Edit this course', list.includes('Edit this course')]).toEqual([false, true]);
    for (const list of offered(PLAIN, null)) expect(list.some((label) => /edit/i.test(label))).toBe(false);
    // En la vuelta de prueba de una pista se puede probar con otra nave; en la de una nave, no.
    const [course] = offered({ mode: 'practice', players: 1, from: 300, making: true }, 'back'), [ship] = offered({ mode: 'practice', players: 1, from: 0 }, 'back');
    expect([course[0], course.includes('Change ship'), course.includes('Change course')]).toEqual(['Back to the editor', true, false]);
    expect([ship[0], ship.includes('Change ship'), ship.includes('Set up your ship')]).toEqual(['Back to the editor', false, false]);
    screens.setPlan(TRY_ALONE, null, 'back');
    screens.show('pause');
    hand.pressed = 'accept';
    screens.handle(pad);
    expect(edit).toHaveBeenCalledOnce();
  });
});
