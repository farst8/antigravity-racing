import { afterEach, describe, expect, it, vi } from 'vitest';
import { IDLE_LIMIT, KeepAwake } from '../src/game/keepAwake';

/** Permiso falso: cuenta peticiones y deja soltarlo desde fuera, como hace el navegador al ocultar la página. */
function fakeBrowser() {
  const state = { asked: 0, held: 0, refuse: false, drop: (): void => undefined };
  const request = async (): Promise<unknown> => {
    state.asked++;
    if (state.refuse) throw new DOMException('no', 'NotAllowedError');
    let onRelease = (): void => undefined;
    state.held++;
    const release = async (): Promise<void> => { state.held--; onRelease(); };
    state.drop = () => void release();
    return { release, addEventListener: (_: string, listener: () => void) => { onRelease = listener; } };
  };
  vi.stubGlobal('navigator', { wakeLock: { request } });
  return state;
}
const settle = (): Promise<void> => new Promise((done) => { setTimeout(done, 0); });

describe('pantalla encendida mientras se juega', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pide el permiso una vez y lo suelta tras cinco minutos sin tocar nada', async () => {
    const browser = fakeBrowser(), awake = new KeepAwake();
    for (let t = 0; t < 10; t++) { awake.update(t * 16, 0); await settle(); }
    expect(browser).toMatchObject({ asked: 1, held: 1 });
    awake.update(IDLE_LIMIT - 1, 0);
    expect(browser.held).toBe(1);
    awake.update(IDLE_LIMIT, 0);
    expect(browser.held).toBe(0);
    awake.update(IDLE_LIMIT + 50, IDLE_LIMIT + 40);
    await settle();
    expect(browser).toMatchObject({ asked: 2, held: 1 });
  });

  it('lo vuelve a pedir si el navegador lo retira al ocultar la página', async () => {
    const browser = fakeBrowser(), awake = new KeepAwake();
    awake.update(0, 0);
    await settle();
    browser.drop();
    expect(browser.held).toBe(0);
    awake.update(1000, 900);
    await settle();
    expect(browser).toMatchObject({ asked: 2, held: 1 });
  });

  it('si se lo niegan no insiste en cada fotograma', async () => {
    const browser = fakeBrowser(), awake = new KeepAwake();
    browser.refuse = true;
    for (let t = 0; t < 60; t++) { awake.update(t * 16, 0); await settle(); }
    expect(browser.asked).toBe(1);
    browser.refuse = false;
    awake.update(16_000, 15_900);
    await settle();
    expect(browser).toMatchObject({ asked: 2, held: 1 });
  });

  it('sin la API no falla', async () => {
    vi.stubGlobal('navigator', {});
    const awake = new KeepAwake();
    awake.update(0, 0);
    await settle();
    awake.update(20_000, 0);
    await settle();
  });
});
