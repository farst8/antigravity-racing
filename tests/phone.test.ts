import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Rumble } from '../src/input/rumble';
import { TouchInput } from '../src/input/touch';
import { homeOf, placeOf } from '../src/pack/pack';
import { VOICE_FILES } from '../src/audio/localAudio';

describe('mandos de la pantalla', () => {
  it('la palanca no se mueve con un temblor, llega al tope y no confunde girar con subir el morro', () => {
    const touch = new TouchInput();
    touch.lean(0.08, 0.2);
    expect([touch.steer, touch.pitch]).toEqual([0, 0]);
    expect(touch.used).toBe(false);
    touch.lean(1, -0.3);
    expect(touch.steer).toBe(1);
    expect(touch.pitch).toBe(0);
    touch.lean(-1, -1);
    expect([touch.steer, touch.pitch]).toEqual([-1, -1]);
    let last = 0;
    for (let x = 0.2; x <= 1; x += 0.1) {
      touch.lean(x, 0);
      expect(touch.steer).toBeGreaterThan(last);
      last = touch.steer;
    }
  });

  it('un toque muy breve se lee una vez, aunque el dedo ya no esté', () => {
    const touch = new TouchInput();
    touch.press('spin');
    touch.release('spin');
    expect(touch.isDown('spin')).toBe(false);
    expect(touch.isTapped('spin')).toBe(true);
    touch.forgetTaps();
    expect(touch.isTapped('spin')).toBe(false);
  });

  it('levantar todos los dedos lo suelta todo', () => {
    const touch = new TouchInput();
    touch.press('brake');
    touch.lean(1, 1);
    touch.letGo();
    expect([touch.used, touch.steer, touch.pitch, touch.isDown('brake')]).toEqual([false, 0, 0, false]);
  });
});

describe('vibración del teléfono', () => {
  const vibrate = vi.fn();
  beforeEach(() => { vibrate.mockClear(); vi.stubGlobal('navigator', { vibrate }); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('avisa de cuánto va a vibrar, para no tomarse a sí mismo por un golpe', () => {
    const told = vi.fn(), rumble = new Rumble(() => [], () => true, told);
    rumble.hit(1, 0.2, 200);
    rumble.step(1);
    expect(told.mock.calls).toEqual(vibrate.mock.calls);
  });

  it('vibra con los golpes, más cuanto más fuertes, y no con el zumbido', () => {
    const rumble = new Rumble(() => [], () => true);
    for (let i = 0; i < 20; i++) { rumble.hum(0.6, 0.6); rumble.step(1); }
    expect(vibrate).not.toHaveBeenCalled();
    rumble.hit(0.4, 0.2, 200);
    rumble.step(1);
    rumble.hit(1, 0.2, 200);
    rumble.step(1);
    const [[soft], [hard]] = vibrate.mock.calls as number[][];
    expect(vibrate).toHaveBeenCalledTimes(2);
    expect(hard).toBeGreaterThan(soft);
  });

  it('calla si está quitada o si se juega con otra cosa', () => {
    const off = new Rumble(() => [], () => true), pad = new Rumble(() => [], () => false);
    off.hit(1, 1, 200);
    off.step(0);
    pad.hit(1, 1, 200);
    pad.step(1);
    expect(vibrate).not.toHaveBeenCalled();
  });
});

describe('nivel gráfico', () => {
  /** El que decide recuerda dónde quedó la pista anterior: cada prueba empieza con uno recién cargado. */
  async function keeper(handheld: boolean, cores = 8, deviceMemory: number | undefined = 8) {
    vi.resetModules();
    vi.stubGlobal('navigator', { hardwareConcurrency: cores, deviceMemory });
    const { QualityKeeper } = await import('../src/rendering/quality');
    return new QualityKeeper(handheld);
  }
  const run = (quality: { note: (ms: number, work: number) => boolean }, ms: number, seconds: number, work = 5): number => {
    let changes = 0;
    for (let t = 0; t < seconds * 1000; t += ms) if (quality.note(ms, work)) changes++;
    return changes;
  };
  afterEach(() => { vi.unstubAllGlobals(); });

  it('un ordenador queda como siempre: solo baja la resolución, y solo si va muy lento', async () => {
    const quality = await keeper(false);
    expect(quality.now).toEqual({ ratio: 1.5, samples: 4, mirror: true });
    expect(run(quality, 25, 20)).toBe(0);
    expect(quality.ratio(1)).toBe(1);
    expect(run(quality, 40, 1.6)).toBe(1);
    expect(quality.now).toEqual({ ratio: 1.5, samples: 4, mirror: true });
    expect(quality.choose(3)).toBe(false);
  });

  it('un teléfono que llega a 60 no pierde nada, y uno que no llega baja hasta llegar', async () => {
    const good = await keeper(true), start = good.now;
    expect(run(good, 16.7, 30)).toBe(0);
    expect(good.now).toBe(start);
    const poor = await keeper(true);
    let ms = 34;
    for (let i = 0; i < 20; i++) if (run(poor, ms, 2.1) > 0) ms *= 0.72;
    expect(ms).toBeLessThan(19.5);
    expect(poor.now.ratio).toBeLessThan(start.ratio);
    expect(poor.now.ratio).toBeGreaterThan(0.8);
  });

  it('si bajar no sirve de nada, devuelve lo que ha quitado y no insiste', async () => {
    const saving = await keeper(true), start = saving.now;
    run(saving, 33.3, 40);
    expect(saving.now).toBe(start);
    const busy = await keeper(true);
    expect(run(busy, 30, 20, 25)).toBe(0);
  });

  it('empieza más abajo en un teléfono modesto y respeta lo que elija el jugador', async () => {
    const modest = await keeper(true, 4, 2), strong = await keeper(true);
    expect(modest.now.ratio).toBeLessThan(strong.now.ratio);
    expect(strong.choose(1)).toBe(true);
    expect(strong.now.ratio).toBe(2.25);
    expect(run(strong, 40, 20)).toBe(0);
    strong.choose(3);
    expect(strong.now).toEqual({ ratio: 1, samples: 0, mirror: false });
  });
});

describe('archivos sueltos del pack', () => {
  it('cada uno va a su carpeta por su nombre', () => {
    const place = (name: string): string | null => placeOf(homeOf(name, VOICE_FILES));
    expect(place('04. Two.mp3')).toBe('audio/voice/04. two.mp3');
    expect(place('04. Start.mp3')).toBe('audio/music/04. start.mp3');
    expect(place('Inicio menu.jpeg')).toBe('rotulos/inicio menu.jpeg');
    expect(place('notas.txt')).toBeNull();
    expect(homeOf('mio.z64', VOICE_FILES)).toBe('mio.z64');
  });
});
