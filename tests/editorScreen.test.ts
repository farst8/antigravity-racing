// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { addOwn, findOwn, ownCourses, plainOval, sketchFrom } from '../src/game/ownCourses';
import { generatedCourse } from '../src/game/generatedCourses';
import { findCode } from '../src/generator/traits';
import { EditorScreen } from '../src/hud/editorScreen';
import type { MenuRow } from '../src/hud/menu';
import { Menu } from '../src/hud/menu';
import type { Action, Controller } from '../src/input/inputManager';
import type { Random } from '../src/generator/courseCode';
import { pick } from '../src/generator/courseCode';
import { seededRandom } from '../src/math/random';

/** Un lienzo que se deja dibujar sin que haya nada detrás: lo que se prueba es que no falle al hacerlo. */
const brush = new Proxy({}, { get: (_, key) => (key === 'measureText' ? () => ({ width: 60 }) : () => undefined), set: () => true });
Object.assign(HTMLCanvasElement.prototype, { getContext: () => brush, setPointerCapture: () => undefined });
Object.defineProperties(HTMLElement.prototype, { clientWidth: { value: 900 }, clientHeight: { value: 500 } });

/** Un mando que hace lo que se le dice. */
const hand = { pressed: new Set<string>(), look: { x: 0, y: 0 }, anyPressed: false, wasPressed(action: Action) { return this.pressed.has(action); }, isDown: () => false };
const pad = hand as unknown as Controller;

interface Bout { readonly screen: EditorScreen; readonly press: (...actions: string[]) => void; readonly root: HTMLElement; tried: number; ship: number; picked: number }
let bout: Bout, seconds = 0;
beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  const quiet = (): void => undefined, screen = new EditorScreen(document.body, { tryOut: () => { bout.tried++; }, back: quiet, sound: quiet, ship: { name: () => `Ship ${bout.ship}`, step: (d) => { bout.ship += d; }, pick: () => { bout.picked++; } } });
  bout = {
    screen, tried: 0, ship: 1, picked: 0, root: document.body.querySelector<HTMLElement>('.editor')!,
    press: (...actions) => {
      hand.pressed = new Set(actions);
      screen.step(pad);
      hand.pressed.clear();
      screen.draw(seconds += 1 / 60);
    },
  };
});

const shown = (): HTMLElement => [...bout.root.querySelectorAll<HTMLElement>('.menu')].find((menu) => !menu.hidden)!;
const focused = (): string => shown().querySelector('.focused .label')?.firstChild?.textContent ?? '';
/** Pasa por todas las filas de todas las herramientas, cambiando cada valor. */
function visitEverything(): void {
  for (let tool = 0; tool < 6; tool++) {
    for (let row = 1; row < shown().children.length; row++) {
      bout.press('menuDown');
      bout.press('menuRight');
      bout.press('menuLeft');
    }
    while (focused() !== 'Editing') bout.press('menuUp');
    bout.press('menuRight');
  }
}

/** Aprieta y arrastra cosas al azar. @returns lo último que se hizo, para saber qué lo rompe */
function fumble(random: Random, moves: number): void {
  const trail: string[] = [], [plan, strip] = bout.root.querySelectorAll<HTMLCanvasElement>('.plan, .strip');
  const ACTIONS = ['menuDown', 'menuDown', 'menuUp', 'menuRight', 'menuRight', 'menuLeft', 'menuLeft', 'accept', 'next', 'previous', 'undo', 'redo', 'remove', 'view'] as const;
  try {
    for (let i = 0; i < moves; i++) {
      const luck = random();
      if (luck < 0.8) {
        const action = pick(random, ACTIONS);
        // Escribir un nombre se queda esperando al teclado.
        if (action === 'accept' && ['Done', 'Name'].includes(focused())) continue;
        trail.push(`${focused()}: ${action}`);
        bout.press(action);
      } else if (luck < 0.9) {
        const angle = random() * Math.PI * 2;
        trail.push(`${focused()}: palanca`);
        hand.look = { x: Math.cos(angle), y: Math.sin(angle) };
        for (let k = 0; k < 12; k++) bout.press();
        hand.look = { x: 0, y: 0 };
      } else {
        const canvas = random() < 0.6 ? plan : strip, at = (): PointerEventInit => ({ clientX: random() * 900, clientY: random() * 500, button: 0, pointerId: 1 });
        trail.push(`${focused()}: ratón`);
        canvas.dispatchEvent(new PointerEvent('pointerdown', at()));
        for (let k = 0; k < 4; k++) {
          canvas.dispatchEvent(new PointerEvent('pointermove', at()));
          bout.press(...(random() < 0.2 ? [pick(random, ['next', 'remove', 'undo', 'menuRight'])] : []));
        }
        canvas.dispatchEvent(new PointerEvent('pointerup', at()));
        if (random() < 0.3) canvas.dispatchEvent(new MouseEvent('dblclick', at()));
      }
    }
  } catch (error) { throw new Error(`Tras ${trail.slice(-8).join(' · ')}`, { cause: error }); }
}

describe('la pantalla del editor', () => {
  it('se abre por un óvalo llano, sin nada más antes, y deja pasar por todo', () => {
    // Justo lo que se quedaba congelado: el óvalo no tiene alturas ni piezas, y los menús preguntaban por ellas.
    const id = addOwn(plainOval('Óvalo'), null)!;
    expect(bout.screen.open(id)).toBe(true);
    visitEverything();
    expect(focused()).toBe('Editing');
  });

  it('se cambia de herramienta aunque haya más de unas cosas que de otras', () => {
    // El otro bloqueo: con cogido el punto de altura 15, el menú de las curvas preguntaba por la curva 15.
    const id = addOwn(sketchFrom(generatedCourse(findCode({ hills: 'steep' }, seededRandom(4)))), null)!, { corners, heights } = findOwn(id)!.sketch;
    expect(heights.length).toBeGreaterThan(corners.length);
    bout.screen.open(id);
    for (let i = 0; i < heights.length; i++) {
      bout.press('menuRight');
      bout.press('menuLeft');
      bout.press('next');
    }
    visitEverything();
  });

  it.each(Array.from({ length: 10 }, (_, i) => i + 1))('aguanta mucho rato de cambios al azar, tanda %i', (seed) => {
    const random = seededRandom(seed * 31), sketch = seed % 3 === 0 ? plainOval('Óvalo') : sketchFrom(generatedCourse(findCode({}, random)));
    bout.screen.open(addOwn(sketch, null)!);
    fumble(random, 300);
    bout.screen.close();
    // Y lo que queda guardado se puede volver a abrir.
    for (const { id } of ownCourses()) expect(bout.screen.open(id)).toBe(true);
  }, 60000);
});

describe('la nave con la que se prueba', () => {
  it('se cambia sin salir del editor, o se va a elegirla y se vuelve a lo mismo', () => {
    bout.screen.open(addOwn(plainOval('Óvalo'), null)!);
    bout.press('next');
    const held = shown().children[1].textContent;
    while (focused() !== 'Ship') bout.press('menuDown');
    bout.press('menuRight');
    expect([bout.ship, shown().querySelector('.focused .value')?.textContent]).toEqual([2, 'Ship 2']);
    bout.press('accept');
    expect(bout.picked).toBe(1);
    bout.screen.close();
    bout.screen.reopen();
    expect([bout.root.hidden, focused(), shown().children[1].textContent]).toEqual([false, 'Ship', held]);
  });
});

describe('un menú', () => {
  it('no deja elegida una fila que se esconde', () => {
    let hidden = false;
    const done: string[] = [], row = (label: string, more: Partial<MenuRow> = {}): MenuRow => ({ label, accept: () => done.push(label), ...more });
    const menu = new Menu([row('uno'), row('dos', { hidden: () => hidden }), row('tres')], () => undefined), press = (...actions: string[]): void => { hand.pressed = new Set(actions); menu.handle(pad); };
    press('menuDown');
    expect(menu.focus).toBe(1);
    hidden = true;
    menu.refresh();
    expect(menu.focus).toBe(0);
    press('menuDown');
    press('accept');
    expect(done).toEqual(['tres']);
  });

  it('con todas las filas escondidas, no se queda buscando', () => {
    const menu = new Menu([{ label: 'uno', hidden: () => true }, { label: 'dos', hidden: () => true }], () => undefined);
    hand.pressed = new Set(['menuDown']);
    menu.handle(pad);
    expect(menu.focus).toBe(0);
  });
});
