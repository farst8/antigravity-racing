// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Settings } from '../src/game/settings';
import { loadSettings } from '../src/game/settings';
import { Hangar } from '../src/hud/hangar';
import type { Paints } from '../src/hud/shipCard';
import { YardScreen, readShared, writeShared } from '../src/hud/yardScreen';
import { Hands } from '../src/input/hands';
import type { Action, Controller, InputManager } from '../src/input/inputManager';
import type { Showroom } from '../src/rendering/showroom';
import { writeDesign } from '../src/shipyard/blueprint';
import { MODELS } from '../src/shipyard/drafts';
import { addShip, dropShip, ownShips, planOf } from '../src/shipyard/fleet';

// Un lienzo que se deja dibujar sin que haya nada detrás; tiene que estar antes de cargar nada, que las texturas se pintan al cargarse.
vi.hoisted(() => {
  const made: Record<string, () => unknown> = { measureText: () => ({ width: 60 }), createLinearGradient: () => ({ addColorStop: () => undefined }), createRadialGradient: () => ({ addColorStop: () => undefined }) };
  const brush = new Proxy({}, {
    get: (_, key) => made[String(key)] ?? (key === 'getImageData' || key === 'createImageData' ? (...at: number[]) => ({ data: new Uint8ClampedArray(4 * at.at(-1)! * at.at(-2)!) }) : () => undefined), set: () => true,
  });
  Object.assign(HTMLCanvasElement.prototype, { getContext: () => brush });
});

const quiet = (): void => undefined;
/** Un mando que hace lo que se le dice. */
const hand = { pressed: '', look: { x: 0, y: 0 }, wasPressed(action: Action) { return this.pressed === action; }, isDown: () => false };
const showroom = new Proxy({ canvas: document.createElement('canvas'), portrait: () => document.createElement('canvas') }, { get: (target, key) => target[key as keyof typeof target] ?? (() => null) }) as unknown as Showroom;
const paints = { names: ['Factory', 'Night'], of: () => ({ hull: 0, hullLight: 0, accent: 0 }) } as unknown as Paints;

let settings: Settings;
beforeEach(() => {
  ownShips().forEach(dropShip);
  localStorage.clear();
  document.body.replaceChildren();
  settings = loadSettings(8);
});

function build() {
  const actions = { leave: vi.fn<(ship: number | null) => void>(), tryOut: vi.fn<(ship: number) => void>(), engine: vi.fn<(ship: number) => void>(), dropped: vi.fn<(ship: number) => void>(), help: quiet, sound: quiet };
  const yard = new YardScreen(document.body, showroom, settings, paints, actions), root = document.querySelector<HTMLElement>('.yard')!;
  const press = (...names: string[]): void => { for (const name of names) { hand.pressed = name; yard.step(hand as unknown as Controller); hand.pressed = ''; } };
  const texts = (query: string): string[] => [...root.querySelectorAll(query)].map((each) => each.textContent ?? '');
  const click = (text: string): void => { [...root.querySelectorAll('button')].find((button) => button.textContent?.includes(text))?.click(); };
  return { yard, root, actions, press, texts, click, page: () => root.dataset.page };
}
const key = (name: string): void => { window.dispatchEvent(new KeyboardEvent('keydown', { key: name })); };

describe('el astillero', () => {
  it('la primera vez se empieza por un modelo, y ya se puede cambiar cada parte', () => {
    const { yard, page, press, texts } = build();
    yard.open(false);
    expect([page(), texts('.choice span')]).toEqual(['fresh', [...MODELS.map(({ name }) => name), 'Surprise me']]);
    press('menuRight', 'accept');
    const [ship] = ownShips();
    expect([page(), planOf(ship)?.name]).toEqual(['bench', MODELS[1].name]);
    press('menuRight');
    expect(planOf(ship)?.hull).toBe(MODELS[1].hull + 1);
    // Bajo la rejilla, el largo: es una fila corta y no da la vuelta.
    press('menuDown', 'menuDown', ...Array.from({ length: 9 }, () => 'menuRight'));
    expect(planOf(ship)?.length).toBe(4);
    press('undo', 'undo');
    expect(planOf(ship)?.length).toBe(2);
    press('redo');
    expect(planOf(ship)?.length).toBe(3);
    // Todo queda guardado al momento.
    expect(JSON.parse(localStorage.getItem('nave-propia.0') ?? '{}')).toMatchObject({ code: writeDesign(planOf(ship)!) });
  });

  it('no deja pasarse de puntos, y dice cuántos faltan', () => {
    const { yard, press, texts } = build(), ship = addShip({ ...MODELS[0], body: 0, boost: 4, grip: 0 })!;
    yard.open(true, ship);
    press('previous');
    expect(texts('.tabs .lit')).toEqual(['Performance']);
    press('menuDown', 'menuDown', ...Array.from({ length: 6 }, () => 'menuRight'));
    expect(planOf(ship)?.grip).toBe(2);
    expect(texts('.said')[0]).toMatch(/Not enough points: that takes \d more/);
    expect(texts('.measure b').at(-1)).toBe('10 of 13');
  });

  it('cada sección enseña lo suyo y todas se pueden recorrer sin tropezar', () => {
    const { yard, press, texts } = build(), ship = addShip(MODELS[3])!, seen = new Set<string>();
    yard.open(true, ship);
    for (let i = 0; i < 10; i++) {
      seen.add(texts('.tabs .lit')[0]);
      press('menuDown', 'menuRight', 'menuDown', 'menuDown', 'menuLeft', 'menuUp', 'menuUp', 'menuUp', 'next');
    }
    expect(seen.size).toBe(10);
    expect(texts('.tabs .lit')).toEqual(['Hull']);
  });

  it('el nombre se escribe con el teclado, o letra a letra con el mando', () => {
    const { yard, press } = build(), ship = addShip(MODELS[0])!;
    yard.open(true, ship);
    press('previous', 'previous');
    const rename = (): void => { while (!document.querySelector('.pick.action.focused .label')?.textContent?.startsWith('Name')) press('menuDown'); press('accept'); };
    rename();
    for (let i = 0; i < 14; i++) key('Backspace');
    for (const letter of 'Rayo <7') key(letter);
    key('Enter');
    expect(planOf(ship)?.name).toBe('Rayo 7');
    rename();
    press('menuLeft', 'menuLeft', 'menuUp', 'menuRight', 'accept');
    expect(planOf(ship)?.name).toBe('Rayp a'.replace(' a', 'a'));
  });

  it('una nave se comparte con su código, y borrarla pregunta antes', async () => {
    const { yard, page, press, click, texts, actions } = build(), ship = addShip(MODELS[2])!, text = writeShared(writeDesign(MODELS[2]), 'Mayfly');
    let copied = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (line: string) => { copied = line; return Promise.resolve(); } } });
    yard.open(false);
    press('accept');
    expect(page()).toBe('ship');
    click('Copy its code');
    await Promise.resolve();
    expect(copied).toBe(text);
    click('Delete');
    expect(page()).toBe('sure');
    press('accept');
    expect([page(), ownShips()]).toEqual(['ship', [ship]]);
    click('Delete');
    press('menuDown', 'accept');
    expect([page(), ownShips(), actions.dropped.mock.calls]).toEqual(['fleet', [], [[ship]]]);
    // Y con el código vuelve entera, con su nombre.
    click('Enter a code');
    const paste = Object.assign(new Event('paste'), { clipboardData: { getData: () => `[20:31] Ana: ${copied} ¡pruébala!` } });
    window.dispatchEvent(paste);
    expect([page(), planOf(ownShips()[0])?.name]).toEqual(['ship', 'Mayfly']);
    expect(writeDesign(planOf(ownShips()[0])!)).toBe(writeDesign(MODELS[2]));
    expect(texts('.said')).toEqual(['']);
  });

  it('un código mal copiado se dice, y no se sale de ahí', () => {
    const { yard, page, click, texts } = build(), code = writeDesign(MODELS[0]);
    addShip(MODELS[1]);
    yard.open(false);
    click('Enter a code');
    for (const letter of `${code.slice(0, -1)}${code.endsWith('A') ? 'B' : 'A'}`) key(letter);
    expect([page(), texts('.said')[0]]).toEqual(['code', 'That code is not right: one of its letters is different']);
    key('Escape');
    expect([page(), ownShips()]).toEqual(['fleet', [100]]);
  });

  it('entiende el texto de quien la manda', () => {
    const code = writeDesign(MODELS[0]);
    expect(readShared(writeShared(code, 'Falconet'))).toEqual({ name: 'Falconet', code });
    expect(readShared(code)).toEqual({ name: '', code });
    expect(readShared(`Ana: Falconet: ${code}`)).toEqual({ name: 'Falconet', code });
  });
});

describe('naves propias al elegir nave', () => {
  function pick(players: number) {
    const build = vi.fn<(ship: number | null) => void>(), chosen = vi.fn();
    const hangar = new Hangar(document.body, showroom, settings, paints, new Hands(), { chosen, ready: quiet, leave: quiet, back: quiet, build, help: quiet, changed: quiet, sound: quiet });
    hangar.choose(players);
    const press = (...names: string[]): void => { for (const name of names) { hand.pressed = name; hangar.step({ all: hand, controllers: [hand] } as unknown as InputManager); hand.pressed = ''; } };
    return { hangar, build, chosen, press, names: () => [...document.querySelectorAll('.cell')].map((cell) => cell.textContent) };
  }

  it('salen detrás de las de serie, se eligen como cualquiera y se pueden cambiar', () => {
    const ship = addShip(MODELS[1])!;
    settings.pilots[0].ship = ship;
    const { press, names, chosen, build } = pick(1);
    expect(names().slice(-2)).toEqual([MODELS[1].name, '+New ship']);
    press('tryOut');
    expect(build.mock.calls).toEqual([[ship]]);
    // Más a la derecha, la casilla de hacer otra, que no se puede llevar a correr.
    press('menuRight', 'accept');
    expect([build.mock.calls, chosen.mock.calls.length]).toEqual([[[ship], [null]], 0]);
    press('menuLeft', 'accept');
    expect([chosen.mock.calls.length, settings.pilots[0].ship]).toEqual([1, ship]);
  });
});
