import { describe, expect, it } from 'vitest';
import { Haptics } from '../src/game/haptics';
import { Rumble } from '../src/input/rumble';
import { neutralInput } from '../src/input/driveInput';
import { Vehicle } from '../src/physics/vehicle';
import { COURSES } from '../src/game/courses';
import { BALANCED, computeStats } from '../src/physics/machine';
import { buildCircuit } from '../src/track/circuitBuilder';

const track = buildCircuit(COURSES[0].circuit), stats = computeStats(BALANCED, 0.5);

interface Order { duration: number; strongMagnitude: number; weakMagnitude: number }

/** Mando que apunta lo que se le pide. */
function fakePad(): { pad: Gamepad; orders: Order[]; stops: () => number } {
  const orders: Order[] = [];
  let stops = 0;
  const vibrationActuator = {
    playEffect: (_: string, order: Order) => { orders.push(order); return Promise.resolve('complete'); },
    reset: () => { stops++; return Promise.resolve('complete'); },
  };
  return { pad: { vibrationActuator } as unknown as Gamepad, orders, stops: () => stops };
}

describe('vibración', () => {
  it('manda el golpe en el acto, lo apaga poco a poco y calla al acabar', () => {
    const { pad, orders, stops } = fakePad(), rumble = new Rumble(() => [pad]);
    rumble.hit(0.8, 0.4, 300);
    rumble.step(1);
    expect(orders).toHaveLength(1);
    expect(orders[0].strongMagnitude).toBeGreaterThan(0.75);
    for (let i = 0; i < 40; i++) rumble.step(1);
    const strong = orders.map((o) => o.strongMagnitude);
    expect(strong).toEqual([...strong].sort((a, b) => b - a));
    expect(orders.length).toBeLessThanOrEqual(4);
    expect(stops()).toBe(1);
  });

  it('sostiene el zumbido sin huecos y sin saturar al mando de órdenes', () => {
    const { pad, orders, stops } = fakePad(), rumble = new Rumble(() => [pad]);
    for (let i = 0; i < 60; i++) {
      rumble.hum(0.2, 0.3);
      rumble.step(1);
    }
    expect(orders.length).toBeGreaterThanOrEqual(9);
    expect(orders.length).toBeLessThanOrEqual(12);
    // Cada orden llega antes de que se agote la anterior.
    expect(orders[0].duration).toBeGreaterThan((60 / orders.length) * (1000 / 60));
    expect(stops()).toBe(0);
    rumble.step(1);
    expect(stops()).toBe(1);
  });

  it('obedece a las opciones y a la pausa, y no falla si el mando no vibra', () => {
    const { pad, orders, stops } = fakePad(), rumble = new Rumble(() => [pad]);
    rumble.hit(1, 1, 500);
    rumble.step(0);
    expect(orders).toHaveLength(0);
    rumble.step(0.5);
    expect(orders[0].strongMagnitude).toBeLessThan(0.6);
    rumble.still();
    expect(stops()).toBe(1);
    rumble.step(1);
    expect(orders).toHaveLength(1);
    const mute = new Rumble(() => [{} as Gamepad]);
    mute.hit(1, 1, 100);
    expect(() => mute.step(1)).not.toThrow();
  });
});

describe('lo que se nota de la nave', () => {
  /** Fuerza que se pide en cada paso con una nave en marcha. */
  const ride = (prepare: (v: Vehicle, step: number) => void, steps: number): { strong: number; weak: number }[] => {
    const v = new Vehicle(track, stats), haptics = new Haptics(), input = neutralInput();
    v.reset(2000, 0);
    input.accelerate = true;
    const felt: { strong: number; weak: number }[] = [];
    for (let i = 0; i < steps; i++) {
      const now = { strong: 0, weak: 0 }, note = (strong: number, weak: number): void => {
        now.strong = Math.max(now.strong, strong);
        now.weak = Math.max(now.weak, weak);
      };
      const before = v.energy;
      v.step(input);
      prepare(v, i);
      haptics.step(v, before, { hit: note, hum: note } as unknown as Rumble);
      felt.push(now);
    }
    return felt;
  };

  it('el turbo arranca fuerte y se va apagando', () => {
    const felt = ride((v, i) => { if (i === 100) v.padTimer = 90; }, 180), at = (i: number): number => felt[i].strong + felt[i].weak;
    expect(at(99)).toBeLessThan(0.1);
    expect(at(100)).toBeGreaterThan(1);
    expect(at(110)).toBeGreaterThan(at(150));
  });

  it('volver al suelo es un golpe, más fuerte cuanto más alto se cae', () => {
    const land = (lift: number): number => {
      const felt = ride((v, i) => { if (i === 100) v.vel.addScaled(v.surface.basis.up, lift); }, 260);
      return Math.max(...felt.slice(110).map((f) => f.strong));
    };
    expect(land(0)).toBeLessThan(0.1);
    expect(land(16)).toBeGreaterThan(0.4);
    expect(land(25)).toBeGreaterThan(land(16));
  });
});
