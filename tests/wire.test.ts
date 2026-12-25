import { describe, expect, it } from 'vitest';
import { findCourse, trackOf } from '../src/game/courses';
import { neutralInput } from '../src/input/driveInput';
import { rollDice, seededRandom } from '../src/math/random';
import type { Link } from '../src/net/link';
import { MOST_AHEAD, NetRace } from '../src/net/netRace';
import { Wire } from '../src/net/wire';
import { computeStats } from '../src/physics/machine';
import { DIFFICULTIES } from '../src/race/difficulty';
import { Race } from '../src/race/race';
import { SHIPS } from '../src/race/roster';
import { Autopilot } from '../src/track/autopilot';

const track = trackOf(findCourse('metro')), STEP = 1000 / 60;

interface Weather { readonly delay: number; readonly jitter: number; readonly loss: number }

/** Dos equipos con su reloj y una red de mentira entre ellos. @param rate a qué velocidad va el reloj de cada uno */
function pair({ delay, jitter, loss }: Weather, { rate = [1, 1], late = 0, seeds = [8, 8] }: { rate?: readonly number[]; late?: number; seeds?: readonly number[] } = {}) {
  const random = seededRandom(21), post: Array<{ readonly at: number; readonly to: number; readonly packet: ArrayBuffer }> = [], news: string[] = [];
  let now = 0, cut = false;
  const links = [0, 1].map((me): Link => ({
    bridged: false, delay: delay * 2, onMessage: () => undefined, onPacket: () => undefined, onClose: () => undefined, send: () => undefined, close: () => undefined,
    sendPacket: (packet) => { if (!cut && random() >= loss) post.push({ at: now + delay + random() * jitter, to: 1 - me, packet }); },
  }));
  const sides = [0, 1].map((me) => {
    const dice = rollDice(seeds[me]), race = new Race(track, [3, 12].map((ship) => computeStats(SHIPS[ship], SHIPS[ship].engine)), DIFFICULTIES[1], { random: dice }), net = new NetRace(race, track, dice, seeds[me], me), pilot = new Autopilot(track);
    net.reset(0);
    const wire = new Wire(net, 7, [{ player: 1 - me, link: links[me] }], { left: (player) => news.push(`${me}: se va ${player}`), split: () => news.push(`${me}: distintas`) }, () => now);
    return { net, wire, pilot, owed: -late * me, stalls: 0, dawdle: 1 };
  });
  return {
    sides, news,
    cut: () => { cut = true; },
    run: (ms: number, each?: () => void): void => {
      for (const end = now + ms; now < end; now += 4) {
        for (let i = 0; i < post.length; i++) if (post[i].at <= now) { const [{ to, packet }] = post.splice(i--, 1); links[to].onPacket(new DataView(packet)); }
        sides.forEach((side, me) => {
          side.owed += 4 * rate[me] * side.wire.tempo;
          side.dawdle = Math.min(side.dawdle, side.wire.tempo);
          if (side.owed < STEP) return;
          side.owed -= STEP;
          side.net.rewind();
          if (!side.net.step(side.pilot.drive(side.net.ships[0]) ?? neutralInput())) side.stalls++;
          side.wire.flush();
        });
        each?.();
      }
    },
  };
}

describe('la red durante la carrera', () => {
  it('con retraso, variaciones y paquetes perdidos, los dos equipos llevan la misma carrera sin pararse', () => {
    const { sides: [a, b], news, run } = pair({ delay: 60, jitter: 30, loss: 0.08 });
    let most = 0;
    run(30_000, () => { most = Math.max(most, a.net.guessed, b.net.guessed); });
    expect(news).toEqual([]);
    expect(a.net.settledSteps).toBeGreaterThan(1700);
    for (let step = 60; step <= Math.min(a.net.settledSteps, b.net.settledSteps); step += 60) expect(a.net.sumAt(step)).toBe(b.net.sumAt(step));
    expect(a.stalls + b.stalls).toBeLessThan(5);
    expect(most).toBeLessThanOrEqual(MOST_AHEAD);
    // El retraso normal no hace que nadie vaya más despacio.
    expect(Math.min(a.net.steps, b.net.steps)).toBeGreaterThan(1780);
  }, 40_000);

  it('quien empieza tarde, o tiene el reloj más lento, no se queda atrás', () => {
    const { sides: [a, b], run } = pair({ delay: 40, jitter: 10, loss: 0.02 }, { rate: [1, 0.985], late: 120 });
    run(20_000);
    expect(Math.abs(a.net.steps - b.net.steps)).toBeLessThan(5);
    expect(a.dawdle).toBeLessThan(1);
    expect(a.dawdle).toBeGreaterThanOrEqual(0.94);
  }, 40_000);

  it('si el otro deja de contestar, primero se le espera y luego se sigue sin él', () => {
    const { sides: [a, b], news, cut, run } = pair({ delay: 30, jitter: 0, loss: 0 });
    run(5000);
    cut();
    run(1500);
    expect(a.net.stuck).toBe(true);
    expect([a.wire.awaited, b.wire.awaited]).toEqual([1, 0]);
    const { steps } = a.net;
    run(9000);
    expect(news).toEqual(['0: se va 1', '1: se va 0']);
    expect(a.net.steps).toBeGreaterThan(steps + 60);
    expect(a.wire.awaited).toBe(-1);
    expect(a.wire.tempo).toBe(1);
  }, 40_000);

  it('se da cuenta de que las dos carreras no son la misma', () => {
    const { news, run } = pair({ delay: 20, jitter: 0, loss: 0 }, { seeds: [8, 9] });
    run(4000);
    expect([...news].sort()).toEqual(['0: distintas', '1: distintas']);
  }, 40_000);
});
