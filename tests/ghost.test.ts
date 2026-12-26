import { beforeEach, describe, expect, it } from 'vitest';
import { findCourse, trackOf } from '../src/game/courses';
import { Ghost, GhostRecorder, GhostStore, createGhostPose } from '../src/game/ghost';
import { formatGap } from '../src/game/records';
import { Vec3 } from '../src/math/vec3';
import { computeStats } from '../src/physics/machine';
import { DIFFICULTIES } from '../src/race/difficulty';
import { Race } from '../src/race/race';
import { SHIPS } from '../src/race/roster';
import { MODELS } from '../src/shipyard/drafts';
import { addShip, dropShip, isShip, shipAt } from '../src/shipyard/fleet';
import { Autopilot } from '../src/track/autopilot';

const LOOK = { ship: 10, livery: 1 };
const known = (): boolean => true;
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } };
  Object.assign(globalThis, { localStorage: storage, sessionStorage: storage, location: { search: '' } });
});

/** Contrarreloj con el piloto automático; guarda además por dónde pasó en cada paso. */
function run(course: string, limit = Infinity) {
  const track = trackOf(findCourse(course)), race = new Race(track, [computeStats(SHIPS[0], SHIPS[0].engine)], DIFFICULTIES[1], { rivals: 0 });
  const [ship] = race.ships, [racer] = race.racers, pilot = new Autopilot(track), recorder = new GhostRecorder();
  const path: Array<{ readonly pos: Vec3; readonly distance: number }> = [];
  while (racer.finishSteps === 0 && racer.retiredAt === 0 && race.clock < limit) {
    if (race.started) {
      recorder.note(race.clock, ship, racer.distance);
      path[race.clock] = { pos: new Vec3().copy(ship.pos), distance: racer.distance };
    }
    race.step([pilot.drive(ship)]);
  }
  return { racer, path, recorder, ghost: recorder.finish(racer.finishSteps || race.clock, racer.lapSteps, LOOK) };
}

describe('fantasma del contrarreloj', () => {
  it('repite la carrera: pasa por los mismos sitios a la misma hora, también tras guardarse', () => {
    for (const course of ['metro', 'ocho']) {
      const { racer, path, ghost } = run(course), pose = createGhostPose(), delta = new Vec3();
      expect(racer.finishSteps).toBeGreaterThan(0);
      const saved = Ghost.decode(ghost?.encode() ?? null, known);
      expect(saved).toMatchObject({ steps: racer.finishSteps, laps: racer.lapSteps, look: LOOK });
      if (!saved) return;
      let worst = 0;
      path.forEach(({ pos }, clock) => { worst = Math.max(worst, delta.subVectors(saved.at(clock, pose).pos, pos).length()); });
      // Solo un golpe contra el muro, que cambia la marcha de un paso para otro, se nota algo entre dos muestras.
      expect(worst).toBeLessThan(6);
      // Correr igual que él es ir siempre a cero, y quien llega dos segundos después lleva dos segundos de más.
      for (let clock = 300; clock < path.length; clock += 97) expect(Math.abs(saved.timeAt(path[clock].distance) - clock)).toBeLessThan(1);
      expect(saved.gapAfter([racer.lapSteps[0] + 120])).toBe(120);
      expect(saved.gapAfter(racer.lapSteps)).toBe(0);
      expect(saved.encode().length).toBeLessThan(200_000);
    }
  });

  it('entre dos muestras avanza sin tirones, y pasada la meta sigue recto', () => {
    const { ghost, racer } = run('metro'), pose = createGhostPose(), before = new Vec3(), delta = new Vec3();
    if (!ghost) throw new Error('Sin fantasma');
    const stride = (clock: number): number => {
      before.copy(ghost.at(clock, pose).pos);
      return delta.subVectors(ghost.at(clock + 0.5, pose).pos, before).length();
    };
    let previous = stride(1200);
    for (let clock = 1200.5; clock < racer.finishSteps + 40; clock += 0.5) {
      const now = stride(clock);
      expect(Math.abs(now - previous)).toBeLessThan(2.5);
      previous = now;
    }
    expect(previous).toBeGreaterThan(5);
  });

  it('se queda con el mejor de cada pista y aguanta datos que no se entienden', () => {
    const { recorder } = run('metro', 400), ghosts = new GhostStore('g', known), offer = (steps: number): void => ghosts.offer(recorder.finish(steps, [], LOOK));
    expect(ghosts.best).toBeNull();
    offer(400);
    offer(450);
    expect(ghosts.best?.steps).toBe(400);
    offer(390);
    expect(new GhostStore('g', known).best?.steps).toBe(390);
    expect(new GhostStore('g', () => false).best).toBeNull();
    for (const text of ['', 'hola', '{}', '{"format":1,"steps":9,"laps":[],"ship":0,"livery":0,"data":"AAAA"}', '{"format":7}']) {
      store.set('g', text);
      expect(new GhostStore('g', known).best).toBeNull();
    }
    Object.assign(globalThis, { localStorage: { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } } });
    const session = new GhostStore('g', known);
    session.offer(recorder.finish(400, [], LOOK));
    expect(session.best?.steps).toBe(400);
  });

  it('no persigue al de una pista que ya no es la misma', () => {
    for (const course of ['metro', 'ocho']) {
      const { ghost } = run(course), { length } = trackOf(findCourse(course)), ghosts = new GhostStore(course, known);
      ghosts.offer(ghost);
      expect(ghosts.on(length)).toBe(ghost);
      for (const other of [0.5, 0.99, 1.01, 2]) expect(ghost?.ranOn(length * other)).toBe(false);
      expect(ghosts.on(length * 1.05)).toBeNull();
      // Olvidado aquel, se guarda el siguiente aunque sea más lento.
      const slower = new Ghost((ghost?.steps ?? 0) + 60, ghost?.laps ?? [], LOOK, new Uint8Array(58));
      ghosts.offer(slower);
      expect(ghosts.best).toBe(slower);
    }
  });

  it('con una nave propia guarda también su plano, y así se ve aunque la nave ya no esté', () => {
    const { recorder } = run('metro', 400), ship = addShip(MODELS[1])!, ghost = recorder.finish(400, [], { ship, livery: 0 })!, saved = ghost.encode();
    const there = (look: { readonly ship: number }): boolean => isShip(look.ship);
    dropShip(ship);
    // En la misma sesión, igual: el fantasma no lleva la nave de ahora, sino la que corrió.
    expect(shipAt(ghost.look.ship).name).toBe(MODELS[1].name);
    const back = Ghost.decode(saved, there)!;
    expect([isShip(ship), back.look.ship >= 200, shipAt(back.look.ship).name]).toEqual([false, true, MODELS[1].name]);
    expect(Ghost.decode(back.encode(), there)?.look).toEqual(back.look);
    expect(Ghost.decode(saved.replace(/"code":"...."?/, '"code":"AAAA'), there)).toBeNull();
  });

  it('no graba una carrera que no ha visto entera', () => {
    const { path, recorder } = run('metro', 30), ship = { pos: path[0].pos } as never;
    recorder.note(60, ship, 0);
    expect(recorder.finish(60, [], LOOK)).toBeNull();
    recorder.reset();
    expect(recorder.finish(60, [], LOOK)).toBeNull();
  });

  it('dice la diferencia con su signo', () => {
    expect([formatGap(-25), formatGap(90), formatGap(0), formatGap(-0.2)]).toEqual(['−0.42', '+1.50', '+0.00', '+0.00']);
  });
});
