import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Motion } from '../src/input/knock';
import { KNOCK_LIMITS, KnockDetector, MotionSensor } from '../src/input/knock';

/** Una medida cada tantos ms, que es lo que suelta un teléfono. */
const BEAT = 1000 / 60;
/** Pulso de la mano: sale igual en cada pasada. */
function tremor(seed: number): () => number {
  let state = seed;
  return () => { state = (state * 16807) % 2147483647; return (state / 2147483647 - 0.5) * 2; };
}

/** Pasa por el detector los segundos que se pidan y dice cuándo ha contado cada golpe. */
function listen(seconds: number, moving: (t: number) => Partial<Record<'x' | 'y' | 'z' | 'turn', number>>, { limit = KNOCK_LIMITS[1], also = () => undefined as void }: { limit?: number; also?: (knock: KnockDetector, at: number) => void } = {}): number[] {
  const knock = new KnockDetector(), shake = tremor(7), heard: number[] = [];
  knock.limit = limit;
  for (let i = 0; i * BEAT < seconds * 1000; i++) {
    const at = i * BEAT, { x = 0, y = 0, z = 0, turn = 0 } = moving(at / 1000);
    also(knock, at);
    // En la mano y tumbado: el peso se reparte entre dos ejes, y el pulso añade unas décimas.
    const motion: Motion = { push: [x + 6.9 + shake() * 0.2, y + shake() * 0.2, z + 6.9 + shake() * 0.25], spin: [turn + shake() * 3, shake() * 3, shake() * 3] };
    knock.feed(motion, at);
    if (knock.take(at)) heard.push(at / 1000);
  }
  return heard;
}

/** La sacudida de un dedo: un pico y dos rebotes, cada vez menores. */
const tap = (t: number, when: number, force: number): number => {
  const beat = Math.round((t - when) * 60);
  return beat === 0 ? force : beat === 1 ? -0.45 * force : beat === 2 ? 0.15 * force : 0;
};

describe('golpecito en el teléfono', () => {
  it('cuenta uno por cada golpe, en cualquier cara, y enseguida', () => {
    for (const axis of ['x', 'y', 'z'] as const) {
      const heard = listen(4, (t) => ({ [axis]: tap(t, 1, 4) + tap(t, 2.5, 5), turn: tap(t, 1, 30) }));
      expect(heard).toHaveLength(2);
      expect(heard[0]).toBeGreaterThanOrEqual(1);
      expect(heard[0]).toBeLessThan(1.09);
    }
  });

  it('dirigir, inclinar el teléfono, levantarse o ir en un coche no son golpes', () => {
    const still = (): object => ({}), tilt = (t: number): object => ({ x: 6 * Math.sin(t * 5), y: 6 * Math.cos(t * 5), turn: 280 * Math.cos(t * 5) });
    const stand = (t: number): object => ({ z: 7 * Math.exp(-(((t - 2) / 0.2) ** 2)) }), road = (t: number): object => ({ z: 1.1 * Math.sin(t * 62) + 0.7 * Math.sin(t * 93) });
    for (const moving of [still, tilt, stand, road]) for (const limit of KNOCK_LIMITS) expect(listen(8, moving, { limit })).toEqual([]);
  });

  it('agitarlo sin parar no gasta el turbo una y otra vez', () => {
    expect(listen(6, (t) => ({ x: 14 * Math.sin(t * 28), turn: 200 * Math.sin(t * 28) })).length).toBeLessThanOrEqual(1);
  });

  it('cuanto más firme se pide, más hay que dar', () => {
    const soft = (t: number): object => ({ z: tap(t, 1, 1.4) }), firm = (t: number): object => ({ z: tap(t, 1, 6) }), counts = (moving: (t: number) => object): number[] => KNOCK_LIMITS.map((limit) => listen(2, moving, { limit }).length);
    expect(counts(soft)).toEqual([1, 0, 0]);
    expect(counts(firm)).toEqual([1, 1, 1]);
    expect(listen(2, firm, { limit: Infinity })).toEqual([]);
  });

  it('un dedo que se apoya en un mando o se levanta no cuenta, avise antes o después que la sacudida', () => {
    for (const delay of [-0.05, -0.02, 0, 0.02, 0.035]) {
      let told = false;
      const also = (knock: KnockDetector, at: number): void => {
        if (told || at / 1000 < 1 + delay) return;
        told = true;
        knock.touched(at);
      };
      expect(listen(2, (t) => ({ z: tap(t, 1, 5) }), { also })).toEqual([]);
    }
  });

  it('la vibración del propio teléfono no cuenta, y después vuelve a escuchar', () => {
    let told = false;
    const also = (knock: KnockDetector, at: number): void => {
      if (told || at < 990) return;
      told = true;
      knock.buzzing(90, at);
    };
    const heard = listen(3, (t) => ({ z: (t > 1 && t < 1.1 ? 6 * Math.sin(t * 900) : 0) + tap(t, 2, 5) }), { also });
    expect(heard).toHaveLength(1);
    expect(heard[0]).toBeGreaterThan(1.99);
  });

  it('un parón en las medidas no se toma por un golpe', () => {
    const knock = new KnockDetector();
    knock.limit = KNOCK_LIMITS[0];
    for (let i = 0; i < 30; i++) knock.feed({ push: [0, 0, 9.8], spin: [0, 0, 0] }, i * BEAT);
    for (let i = 0; i < 30; i++) knock.feed({ push: [9.8, 0, 0], spin: [0, 0, 0] }, 2000 + i * BEAT);
    expect(knock.take(5000)).toBe(false);
  });
});

describe('sensor de movimiento', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('solo se enciende si se usa, y sabe cuándo el navegador no da datos', () => {
    vi.useFakeTimers();
    const target = new EventTarget(), sensor = new MotionSensor(target as Window, new KnockDetector());
    const send = (push: object): void => { target.dispatchEvent(Object.assign(new Event('devicemotion'), { accelerationIncludingGravity: push, acceleration: null, rotationRate: null })); };
    send({ x: 0, y: 0, z: 9.8 });
    expect(sensor.state).toBe('off');
    sensor.use(true);
    expect(sensor.state).toBe('waiting');
    // Brave avisa sin números.
    send({ x: null, y: null, z: null });
    vi.advanceTimersByTime(2000);
    expect(sensor.state).toBe('missing');
    send({ x: 0, y: 0, z: 9.8 });
    expect(sensor.state).toBe('ready');
    sensor.use(false);
    expect(sensor.state).toBe('off');
  });

  it('donde hay que pedirlo, lo pide con el primer toque y una sola vez', async () => {
    for (const [answer, state] of [['granted', 'waiting'], ['denied', 'denied']] as const) {
      const requestPermission = vi.fn(async () => answer), target = new EventTarget();
      vi.stubGlobal('DeviceMotionEvent', { requestPermission });
      const sensor = new MotionSensor(target as Window, new KnockDetector()), touch = (): void => { target.dispatchEvent(new Event('click')); };
      touch();
      expect(requestPermission).not.toHaveBeenCalled();
      sensor.use(true);
      expect(sensor.state).toBe('asking');
      touch();
      await Promise.resolve(); await Promise.resolve();
      touch();
      expect(requestPermission).toHaveBeenCalledTimes(1);
      expect(sensor.state).toBe(state);
    }
  });
});
