import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { COURSES, findCourse, trackOf } from '../src/game/courses';
import { CUPS, findCup, newCup } from '../src/game/cups';
import { Vec3 } from '../src/math/vec3';
import { computeStats } from '../src/physics/machine';
import { ORIGINAL_RULES, OWN_RULES } from '../src/physics/rules';
import { Vehicle } from '../src/physics/vehicle';
import { DIFFICULTIES } from '../src/race/difficulty';
import { Race } from '../src/race/race';
import { SHIPS } from '../src/race/roster';
import type { Effects } from '../src/rendering/effects';
import { createJungle } from '../src/rendering/jungle/jungle';
import type { JungleLand } from '../src/rendering/jungle/land';
import { Wayside } from '../src/rendering/jungle/wayside';
import { MONUMENTS } from '../src/rendering/monuments';
import { Autopilot } from '../src/track/autopilot';
import { CANOPY_CIRCUIT, CANOPY_DOUBLES } from '../src/track/canopyCircuit';
import type { Corner } from '../src/track/circuitBuilder';
import { CornerLimits } from '../src/track/cornerLimits';
import { DAM, DAM_WALL } from '../src/track/flumeCircuit';
import { HOLLOW_LOG, HOLLOW_ROOFS } from '../src/track/hollowCircuit';
import { placeLandmarks } from '../src/track/landmarks';
import { planLength } from '../src/track/mounds';
import type { Track, TrackFrame } from '../src/track/track';
import { createFrame } from '../src/track/track';

// Aquí no hay lienzos: los dibujos de las superficies dan igual, lo que se mira es dónde queda cada cosa.
vi.mock('../src/rendering/canvas', async (original) => ({ ...(await original<object>()), draw: () => new THREE.Texture() }));

const IDS = ['copas', 'catarata', 'templo', 'tronco', 'torrente', 'arbol'] as const;
type Id = (typeof IDS)[number];
const track = (id: Id): Track => trackOf(findCourse(id)), f = createFrame(), stats = computeStats(SHIPS[0], 0.5);
const along = <T>(road: Track, see: (at: TrackFrame, s: number) => T, step = 50): T[] => Array.from({ length: Math.floor(road.length / step) }, (_, i) => see(road.sample(i * step, f), i * step));

describe('Jade Cup', () => {
  it('lleva las seis de la selva, y ninguna está en otra copa', () => {
    const jade = CUPS.find(({ id }) => id === 'jade')!;
    expect([...jade.courses].sort()).toEqual([...IDS].sort());
    expect(new Set(CUPS.flatMap(({ courses }) => courses)).size).toBe(CUPS.length * 6);
    expect(findCup('jade', [...newCup('jade', Math.random).courses])).toEqual(jade);
    for (const id of IDS) { expect(COURSES.some((c) => c.id === id)).toBe(true); expect(findCourse(id).theme.place).toBe('jungle'); }
  });
});

describe('lo que distingue a cada pista de la selva', () => {
  it('todas tienen más de una zona de energía y ninguna hielo ni barro', () => {
    for (const id of IDS) { const { zones } = track(id); expect(zones.pits.length, id).toBeGreaterThan(1); expect(zones.grounds).toHaveLength(0); }
  });
  it('Canopy Run: quien lleva velocidad pasa de un montículo a la espalda del otro sin tocar los de en medio', () => {
    const road = track('copas'), lap = planLength(CANOPY_CIRCUIT.corners as readonly Corner[]), at = (unit: number): number => road.fromPlan(unit / lap), pilot = new Autopilot(road), v = new Vehicle(road, stats);
    expect(CANOPY_DOUBLES.length).toBeGreaterThanOrEqual(10);
    const landed = new Map<number, number>();
    v.reset(0);
    for (let k = 0, air = false, from = 0, done = 0; k < 6000 && done < road.length * 2; k++) {
      const before = v.s;
      v.step(pilot.drive(v));
      done += road.wrap(v.s - before + road.length / 2) - road.length / 2;
      if (v.height > 25 && !air) { air = true; from = v.s; } else if (air && v.height < 14) {
        air = false;
        const i = CANOPY_DOUBLES.findIndex((d) => Math.abs(from - at(d.at) - 120) < 220);
        // Solo cuenta la segunda vuelta, ya lanzado.
        if (i >= 0 && done > road.length) landed.set(i, v.s);
      }
    }
    CANOPY_DOUBLES.forEach(({ at: lip, gap, back }, i) => {
      expect(landed.get(i), `doble ${i}`).toBeGreaterThan(at(lip + gap) - 60);
      expect(landed.get(i), `doble ${i}`).toBeLessThan(at(lip + gap + back) + 60);
    });
  });
  it('Thunder Falls: dos saltos, la catarata cuesta abajo, y por detrás del agua la rampa que sale arriba', () => {
    const road = track('catarata'), [cave] = road.zones.tunnels, [veil] = MONUMENTS[findCourse('catarata').monument!].veils!, [, second, geyser] = road.zones.jumps;
    expect(Math.abs(road.fromPlan(veil) - cave.start)).toBeLessThan(400);
    const dive = along(road, ({ basis: { forward }, pos: { y } }, s) => ({ s, y, fall: -forward.y })).filter(({ s }) => s > second.end && s < cave.start);
    expect(dive[0].y - Math.min(...dive.map(({ y }) => y))).toBeGreaterThan(2400);
    expect(Math.max(...dive.map(({ fall }) => fall))).toBeGreaterThan(0.85);
    expect(geyser.lip).toBeGreaterThan(cave.start + cave.length);
    expect(road.sample(geyser.end, f).pos.y - road.sample(cave.start, f).pos.y).toBeGreaterThan(2400);
  });
  it('Serpent Temple: se sube por terrazas llanas y se baja de una vez', () => {
    const road = track('templo'), ys = along(road, ({ pos: { y } }) => y), top = ys.indexOf(Math.max(...ys)) / ys.length;
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(2200);
    expect(top).toBeGreaterThan(0.35);
    // Las horquillas, sin peralte.
    expect(Math.max(...along(road, ({ basis: { left } }, s) => (s < road.length * 0.4 ? Math.abs(left.y) : 0)))).toBeLessThan(0.02);
  });
  it('Firefly Hollow: más de media vuelta bajo techo, un tronco hueco y un hueco sin pista detrás', () => {
    const road = track('tronco'), [gap] = road.zones.gaps, [leaves, roots] = HOLLOW_ROOFS;
    expect(leaves.to - leaves.from + roots.to - roots.from).toBeGreaterThan(0.6);
    expect(road.sample(road.fromPlan((HOLLOW_LOG.from + HOLLOW_LOG.to) / 2), f).bend).toBeCloseTo(Math.PI * 2, 2);
    expect(gap.length).toBeGreaterThan(2000);
    // Primero el tronco, luego el salto y, ya con sitio para caer, la segunda galería.
    expect(gap.start).toBeGreaterThan(road.fromPlan(HOLLOW_LOG.to));
    expect(road.fromPlan(roots.from) - gap.start - gap.length).toBeGreaterThan(3500);
  });
  it('Monsoon Flume: por encima de la presa, de canto por su cara y dentro de la tubería', () => {
    const road = track('torrente'), at = (t: number): TrackFrame => road.sample(road.fromPlan(t), f), middle = ([from, to]: readonly [number, number]): number => (from + to) / 2;
    expect(at(middle(DAM.crest)).pos.y).toBeGreaterThan(3900);
    expect(at(DAM.chute[1]).pos.y).toBeLessThan(1300);
    expect(Math.abs(at(middle(DAM.arc)).basis.up.y)).toBeLessThan(0.3);
    // La pared va pegada a la presa: el centro del arco es el del mapa.
    expect(Math.hypot(at(middle(DAM.arc)).pos.x, f.pos.z)).toBeCloseTo(DAM_WALL, -2);
    expect(at(middle(DAM.pipe)).bend).toBeCloseTo(Math.PI * 2, 2);
  });
  it('Worldroot: vuelta y media al árbol y bajada por dentro de la raíz', () => {
    const road = track('arbol');
    let turned = 0, last: number | null = null;
    along(road, ({ pos: { x, z } }, s) => {
      if (s > road.length * 0.36) return;
      const a = Math.atan2(z, x), step = last === null ? 0 : Math.atan2(Math.sin(a - last), Math.cos(a - last));
      turned += step;
      last = a;
    });
    expect(Math.abs(turned)).toBeGreaterThan(Math.PI * 2 * 1.3);
    expect(road.sample(road.length * 0.64, f).bend).toBeCloseTo(Math.PI * 2, 2);
  });
});

describe('se pueden correr', () => {
  it.each(IDS.flatMap((id) => [[id, 'nuestras', OWN_RULES], [id, 'del original', ORIGINAL_RULES]] as const))('%s, dos vueltas con las físicas %s', (id, _, rules) => {
    const road = track(id), v = new Vehicle(road, stats, rules), pilot = new Autopilot(road), limits = new CornerLimits(road);
    v.reset(0);
    let done = 0, last = v.s, k = 0;
    while (done < road.length * 2 && k++ < 9000 && v.status === 'racing') {
      v.step(pilot.drive(v, 0, limits.at(v.s) * 21.6 * 1.05));
      done += ((v.s - last + road.length * 1.5) % road.length) - road.length / 2;
      last = v.s;
    }
    expect([v.status, done >= road.length * 2]).toEqual(['racing', true]);
  });

  it.each(IDS)('%s: en Expert acaban casi todos los rivales', (id) => {
    const road = track(id), race = new Race(road, [stats], DIFFICULTIES[2], { pace: findCourse(id).pace }), pilot = new Autopilot(road);
    for (let k = 0; k < 60 * 200 && !race.racers.slice(1).every((r) => r.finishSteps > 0 || !r.vehicle.present); k++) race.step([pilot.drive(race.ships[0])]);
    expect(race.racers.slice(1).filter((r) => r.finishSteps > 0).length).toBeGreaterThan(24);
  }, 40000);
});

/** Dice si un punto está donde corren las naves: sobre el asfalto, siguiendo su forma, hasta bastante por encima de ellas. */
function roadSpace(road: Track): (p: Vec3) => boolean {
  const CELL = 500, STEP = 50, ROOM = 200, UNDER = 165, cells = new Map<string, number[]>(), frames: TrackFrame[] = [], spot = new Vehicle(road, stats).surface;
  for (let i = 0; i * STEP < road.length; i++) {
    const { pos, halfWidth } = frames[i] = road.sample(i * STEP, createFrame()), r = halfWidth + 100, to = (v: number): number => Math.floor(v / CELL);
    for (let x = to(pos.x - r); x <= to(pos.x + r); x++) for (let z = to(pos.z - r); z <= to(pos.z + r); z++) { const key = `${x},${z}`; cells.get(key)?.push(i) ?? cells.set(key, [i]); }
  }
  return (p) => (cells.get(`${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`) ?? []).some((i) => {
    const { pos, halfWidth, basis: { forward } } = frames[i], dx = p.x - pos.x, dy = p.y - pos.y, dz = p.z - pos.z;
    if (dx * dx + dy * dy + dz * dz > (halfWidth + 60) ** 2 + 300 * 300 || Math.abs(dx * forward.x + dy * forward.y + dz * forward.z) > 30) return false;
    const { s, lateral, halfWidth: half, height, bend } = road.locate(p, i * STEP, spot);
    // Dentro de un tubo, hasta su centro; por debajo de un cilindro, lo que ocupan la nave y la cámara. El agua que cae al lado pasa rozando el canto de la losa, por debajo.
    return Math.abs(road.wrap(s - i * STEP + 200) - 200) < 100 && Math.abs(lateral) < half - 4 && height > 4 && height < (bend > 5 ? half / Math.PI : bend < -5 ? UNDER : ROOM);
  });
}

describe('la selva y sus monumentos', () => {
  it.each(IDS)('%s: ni el terreno ni lo construido se meten en el hueco por el que corren las naves', (id) => {
    const road = track(id), blocks = roadSpace(road), plan = MONUMENTS[findCourse(id).monument!], jungle = createJungle(road, placeLandmarks(road, false), road.ground, plan.land!), monument = plan.raise(road, road.ground, jungle.heightAt);
    const p = new Vec3(), [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    let seen = 0;
    const inside: string[] = [];
    for (const { group } of [jungle, monument]) {
      group.updateMatrixWorld(true);
      group.traverse((o) => {
        // Las plantas se siembran por especies, a miles, y ya se apartan solas; lo transparente es luz o agua.
        if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || (o.material as THREE.Material).transparent) return;
        const geometry = o.geometry as THREE.BufferGeometry, place = geometry.getAttribute('position') as THREE.BufferAttribute, index = geometry.index, corner = (v: THREE.Vector3, i: number): THREE.Vector3 => v.fromBufferAttribute(place, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld);
        for (let i = 0; i < (index ? index.count : place.count); i += 3) {
          corner(a, i); corner(b, i + 1); corner(c, i + 2);
          const n = Math.min(10, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 110)));
          for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) {
            const u = j / n, v = k / n, w = 1 - u - v;
            seen++;
            if (blocks(p.set(a.x * u + b.x * v + c.x * w, a.y * u + b.y * v + c.y * w, a.z * u + b.z * v + c.z * w))) inside.push(`${Math.round(p.x)}, ${Math.round(p.y)}, ${Math.round(p.z)}`);
          }
        }
      });
    }
    expect(seen).toBeGreaterThan(50000);
    expect(inside.slice(0, 5)).toEqual([]);
  }, 60000);

  it('las hojas y la cascada solo se ven: a las naves no les cambian nada', () => {
    const road = track('catarata'), plan = MONUMENTS[findCourse('catarata').monument!], land: JungleLand = { ...plan.land!, litter: { ...plan.land!.litter, spans: [[0.58, 0.64]] } }, wayside = new Wayside(road, land, plan.veils!);
    const calls = { douse: 0, drip: 0 }, effects = { douse: () => { calls.douse++; }, drip: () => { calls.drip++; } } as unknown as Effects;
    const run = (look: boolean): string => {
      const v = new Vehicle(road, stats), pilot = new Autopilot(road);
      v.reset(road.zones.tunnels[0].start - 900);
      for (let k = 0; k < 240; k++) { v.step(pilot.drive(v, 0)); if (look) wayside.step([v], [v.pos], effects); }
      return JSON.stringify([v.pos, v.vel, v.energy, v.s]);
    };
    expect(run(true)).toBe(run(false));
    expect([calls.douse, calls.drip > 30]).toEqual([1, true]);
  });
});
