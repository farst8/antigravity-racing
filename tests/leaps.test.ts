import { describe, expect, it } from 'vitest';
import { neutralInput } from '../src/input/driveInput';
import * as C from '../src/physics/constants';
import { BALANCED, computeStats } from '../src/physics/machine';
import { Vehicle } from '../src/physics/vehicle';
import { DIFFICULTIES } from '../src/race/difficulty';
import { Race } from '../src/race/race';
import { Autopilot } from '../src/track/autopilot';
import { buildCircuit } from '../src/track/circuitBuilder';
import { LEAP_CIRCUIT } from '../src/track/leapCircuit';
import { LeapPilot } from '../src/track/leapPilot';
import type { LeapPad } from '../src/track/track';
import { createFrame } from '../src/track/track';

const track = buildCircuit(LEAP_CIRCUIT);
const stats = computeStats(BALANCED, 0.5);
const shortcuts = track.zones.leaps.filter((l) => l.landing);
const APPROACH = 3600;
/** Velocidad buena para cada atajo. */
const GOOD = [930, 930, 720];
/** Hacia ese lado no hay más que vacío en los dos primeros. El último es corto y perdona la mala puntería, no el exceso. */
const VOID = -1000;

/** Llega a una banda a cierta velocidad y la usa. @param aside cuánto se desvía de la puntería correcta */
function leap(pad: LeapPad, kmh: number, aside = 0): { readonly v: Vehicle; readonly steps: number; readonly peak: number } {
  const v = new Vehicle(track, stats), pilot = new Autopilot(track), leaper = new LeapPilot(track), { landing } = pad;
  v.reset(track.wrap(pad.start - 300), LeapPilot.lane(pad));
  v.vel.copy(v.basis.forward).scale(kmh / C.KMH_PER_UNIT);
  let steps = 0, peak = 0, flown = false;
  for (; steps < 600 && v.present && !(flown && !v.leaping && v.status === 'racing'); steps++) {
    const input = pilot.drive(v, LeapPilot.lane(pad), Infinity, true);
    if (landing) leaper.steer(v, pad, { s: landing.s, lateral: landing.lateral + (v.leaping ? aside : 0) }, input);
    v.step(input);
    flown ||= v.leaping;
    if (v.leaping) peak = Math.max(peak, v.pos.y);
  }
  expect(flown).toBe(true);
  return { v, steps, peak: peak - track.sample(pad.start, createFrame()).pos.y };
}

/** Una vuelta lanzada, sin rivales, saltando o rodeando todas las bandas que se pueden rodear. */
function lap(jumping: boolean): { readonly steps: number; readonly laps: number; readonly status: string } {
  const race = new Race(track, [stats], DIFFICULTIES[0], { rivals: 0, laps: 3 }), [v] = race.ships, pilot = new Autopilot(track), leaper = new LeapPilot(track);
  while (!race.started) race.step([neutralInput()]);
  let pad: LeapPad | null = null, laps = 0;
  for (let i = 0; i < 60 * 170 && v.present && race.racers[0].finishSteps === 0; i++) {
    if (!v.leaping) pad = jumping ? track.leapAhead(v.s, APPROACH) : null;
    const landing = pad?.landing ?? null, input = pilot.drive(v, pad && landing ? LeapPilot.lane(pad) : 0, Infinity, landing !== null);
    if (pad && landing) leaper.steer(v, pad, landing, input);
    race.step([input]);
    for (const e of race.events) if (e.type === 'lap') laps++;
  }
  return { steps: race.racers[0].lapSteps[1] ?? 0, laps, status: v.status };
}

describe('bandas de salto', () => {
  it('lanzan la nave más alto cuanto más rápido llega, y el asfalto la recoge', () => {
    const wide = track.zones.leaps.filter((l) => !l.landing);
    expect(wide.length).toBe(2);
    const slow = leap(wide[0], 600), fast = leap(wide[0], 1000);
    for (const { v } of [slow, fast]) expect(v.status).toBe('racing');
    expect(slow.peak).toBeGreaterThan(150);
    expect(fast.peak).toBeGreaterThan(slow.peak * 1.6);
  });

  it('aterrizar en otro tramo no es caerse: se sigue desde allí', () => {
    for (const [i, pad] of shortcuts.entries()) {
      const { v } = leap(pad, GOOD[i]), landing = pad.landing?.s ?? 0, off = Math.abs(v.s - landing);
      expect(v.status).toBe('racing');
      expect(Math.min(off, track.length - off)).toBeLessThan(900);
      expect(Math.abs(v.surface.lateral)).toBeLessThanOrEqual(v.surface.halfWidth);
    }
  });

  it('una caída justo por fuera del muro cuenta como aterrizaje', () => {
    const [pad] = shortcuts, landing = pad.landing!, f = track.sample(landing.s, createFrame());
    for (const side of [1, -1]) for (const [beyond, status] of [[45, 'racing'], [140, 'lost']] as const) {
      const v = new Vehicle(track, stats);
      v.reset(landing.s, side * (f.halfWidth + beyond));
      v.pos.addScaled(f.basis.up, 200);
      v.vel.copy(f.basis.forward).scale(15);
      track.locate(v.pos, landing.s, v.surface);
      v.leaping = true;
      for (let i = 0; i < 400 && v.present && (v.leaping || v.status !== 'racing'); i++) v.step(neutralInput());
      expect(v.status).toBe(status);
    }
  });

  it('llegar lento o apuntar mal es caer al vacío', () => {
    for (const [i, pad] of shortcuts.slice(0, 2).entries()) {
      expect(leap(pad, GOOD[i], VOID).v.status).toBe('lost');
      expect(leap(pad, 640).v.status).toBe('lost');
    }
  });

  it('el último atajo es corto: con el boost puesto se pasa de largo', () => {
    expect(leap(shortcuts[2], 1150).v.status).toBe('lost');
  });

  it('quien se sale volando revienta contra el primer edificio', () => {
    const v = new Vehicle(track, stats), [pad] = shortcuts;
    v.reset(track.wrap(pad.start - 300), pad.lateral);
    v.vel.copy(v.basis.forward).scale(45);
    let checked = 0;
    v.obstructed = () => ++checked > 5;
    for (let i = 0; i < 400 && v.present; i++) v.step({ ...neutralInput(), accelerate: true });
    expect(v.status).toBe('lost');
    expect(v.pos.y).toBeGreaterThan(track.ground + 500);
  });

  it('atajar gana entre uno y cuatro segundos por vuelta, y las vueltas se cuentan igual', () => {
    const jumped = lap(true), driven = lap(false);
    for (const { laps, status } of [jumped, driven]) { expect(status).toBe('racing'); expect(laps).toBe(3); }
    expect(driven.steps - jumped.steps).toBeGreaterThan(60);
    expect(driven.steps - jumped.steps).toBeLessThan(240);
  });
});
