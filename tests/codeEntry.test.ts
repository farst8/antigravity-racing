// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { codeFrom, isCode } from '../src/generator/courseCode';
import { USUAL, withExtras } from '../src/generator/traits';
import { CodeEntry } from '../src/hud/codeEntry';
import type { Buttons } from '../src/input/inputManager';

const SHORT = codeFrom(987654321), LONG = withExtras(SHORT, { ...USUAL, bands: 'lots', pits: 4 });
const heard: string[] = [];
let entry: CodeEntry;
beforeEach(() => {
  document.body.replaceChildren();
  heard.length = 0;
  entry = new CodeEntry({ done: (code) => heard.push(code), cancel: () => heard.push('no'), wrong: () => heard.push('mal'), sound: () => undefined });
  document.body.append(entry.element);
  entry.show(SHORT);
});
const type = (...keys: string[]): void => { for (const key of keys) window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true })); };
const press = (action: string): void => entry.step({ wasPressed: (one: string) => one === action } as unknown as Buttons);
const shown = (): string => [...entry.element.children].filter((slot) => !(slot as HTMLElement).hidden).map((slot) => slot.textContent).join('');

describe('escribir el código de una pista', () => {
  it('uno de ocho letras se da por bueno con Intro, y uno de diez en cuanto está entero', () => {
    entry.open();
    type(...SHORT.toLowerCase());
    expect(heard).toEqual([]);
    type('Enter');
    expect(heard).toEqual([SHORT]);
    entry.open();
    type(...LONG);
    expect(heard).toEqual([SHORT, LONG]);
    expect(entry.editing).toBe(false);
  });

  it('avisa si las dos últimas no dicen nada, y deja corregirlas', () => {
    const bad = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ23456789'].map((letter) => LONG.slice(0, 9) + letter).find((code) => !isCode(code))!;
    entry.open();
    type(...bad);
    expect([heard, entry.editing]).toEqual([['mal'], true]);
    type(LONG[9]);
    expect(heard).toEqual(['mal', LONG]);
  });

  it('las casillas de más solo se ven al escribir, y con el mando se pueden dejar en blanco', () => {
    expect(shown()).toBe(SHORT);
    entry.open();
    expect(shown()).toBe(`${SHORT}··`);
    press('menuLeft');
    press('menuUp');
    expect(shown()).toBe(`${SHORT}·A`);
    press('accept');
    expect(heard).toEqual(['mal']);
    press('menuDown');
    press('accept');
    expect(heard).toEqual(['mal', SHORT]);
    entry.show(LONG);
    expect(shown()).toBe(LONG);
  });
});
