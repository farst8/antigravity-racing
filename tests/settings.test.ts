import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHANNELS, DEFAULT_VOLUMES, nudge, readVolumes, volumeGain } from '../src/audio/volumes';
import { KNOCKS, KNOCK_OFF, loadSettings, saveSettings } from '../src/game/settings';
import { SHIPS } from '../src/race/roster';
import { MODELS } from '../src/shipyard/drafts';
import { addShip, dropShip } from '../src/shipyard/fleet';

beforeEach(() => {
  const store = new Map<string, string>();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } } });
});

describe('volúmenes', () => {
  it('se recuerdan entre sesiones, cada uno por su lado', () => {
    const settings = loadSettings(3);
    expect(settings.volumes).toEqual(DEFAULT_VOLUMES);
    settings.volumes.music = 0.3;
    settings.volumes.engine = 0;
    saveSettings(settings);
    expect(loadSettings(3).volumes).toEqual({ ...DEFAULT_VOLUMES, music: 0.3, engine: 0 });
  });

  it('aguantan una elección guardada antes de que existieran y datos que no se entienden', () => {
    localStorage.setItem('eleccion', JSON.stringify({ ship: 10 }));
    expect(loadSettings(3)).toMatchObject({ pilots: [{ ship: 10 }, { ship: 1 }], volumes: DEFAULT_VOLUMES });
    expect(readVolumes({ general: 'alto', music: 7, voices: null })).toEqual({ ...DEFAULT_VOLUMES, music: 1 });
  });

  it('de fábrica no tocan la mezcla, a cero callan y van por puntos enteros', () => {
    for (const channel of CHANNELS) {
      expect(volumeGain(DEFAULT_VOLUMES, channel)).toBe(1);
      expect(volumeGain({ ...DEFAULT_VOLUMES, [channel]: 0 }, channel)).toBe(0);
    }
    let level = 1;
    for (let i = 0; i < 12; i++) level = nudge(level, -1);
    expect(level).toBe(0);
    for (let i = 0; i < 7; i++) level = nudge(level, 1);
    expect(level).toBe(0.7);
  });
});

describe('jugadores', () => {
  it('cada uno recuerda su nave, su pintura y su cámara', () => {
    const settings = loadSettings(9);
    Object.assign(settings.pilots[0], { ship: 12, livery: 2 });
    Object.assign(settings.pilots[1], { ship: 7, view: 2 });
    settings.pilots[1].engines[7] = 0.1;
    saveSettings(settings);
    const [one, two] = loadSettings(9).pilots;
    expect(one).toMatchObject({ ship: 12, livery: 2, view: 0 });
    expect(two).toMatchObject({ ship: 7, livery: 0, view: 2 });
    expect(two.engines[7]).toBe(0.1);
    expect(one.engines[7]).not.toBe(0.1);
  });

  it('la nave propia que llevaba, con su motor, también; y si ya no está, vuelve a una de serie', () => {
    const settings = loadSettings(9), ship = addShip(MODELS[0])!;
    settings.pilots[0].ship = ship;
    settings.pilots[0].engines[ship] = 0.8;
    saveSettings(settings);
    expect(loadSettings(9).pilots[0].ship).toBe(ship);
    expect(loadSettings(9).pilots[0].engines[ship]).toBe(0.8);
    dropShip(ship);
    expect(SHIPS[loadSettings(9).pilots[0].ship]).toBeDefined();
  });
});

describe('mandos del teléfono', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('el gas va solo y el golpecito da el turbo, menos donde hay que pedir permiso; lo elegido se recuerda', () => {
    expect(loadSettings(3)).toMatchObject({ throttle: 0, knock: 1 });
    vi.stubGlobal('DeviceMotionEvent', { requestPermission: () => undefined });
    vi.stubGlobal('navigator', { vibrate: () => true });
    expect(loadSettings(3).knock).toBe(1);
    vi.stubGlobal('navigator', {});
    expect(loadSettings(3).knock).toBe(KNOCK_OFF);
    const settings = loadSettings(3);
    settings.throttle = 1;
    settings.knock = 2;
    saveSettings(settings);
    expect(loadSettings(3)).toMatchObject({ throttle: 1, knock: 2 });
    localStorage.setItem('eleccion', JSON.stringify({ knock: KNOCKS.length }));
    expect(loadSettings(3).knock).toBe(KNOCK_OFF);
  });
});
