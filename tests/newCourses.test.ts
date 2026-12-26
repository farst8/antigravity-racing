import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COURSES, findCourse } from '../src/game/courses';
import { CUPS, findCup, newCup } from '../src/game/cups';
import { Vec3 } from '../src/math/vec3';
import { computeStats } from '../src/physics/machine';
import { ORIGINAL_RULES, OWN_RULES } from '../src/physics/rules';
import { Vehicle } from '../src/physics/vehicle';
import { DIFFICULTIES } from '../src/race/difficulty';
import { Race } from '../src/race/race';
import { SHIPS } from '../src/race/roster';
import { raiseCanyon } from '../src/rendering/canyonTerrain';
import { TrackClearance, lineOf } from '../src/rendering/clearance';
import { MONUMENTS } from '../src/rendering/monuments';
import { Autopilot } from '../src/track/autopilot';
import { buildCircuit } from '../src/track/circuitBuilder';
import { CornerLimits } from '../src/track/cornerLimits';
import type { Track } from '../src/track/track';
import { EYE_SPAN, HELIX } from '../src/track/helixCircuit';
import { createFrame, laneOf } from '../src/track/track';

const NEW = ['placa', 'duna', 'puente', 'helice', 'caldera'] as const;
type Id = (typeof NEW)[number];
const specs = new Map(NEW.map((id) => [id, COURSES.find((c) => c.id === id)!])), tracks = new Map(NEW.map((id) => [id, buildCircuit(specs.get(id)!.circuit)]));
const trackOf = (id: Id): Track => tracks.get(id)!, f = createFrame(), stats = computeStats(SHIPS[0], 0.5);
const along = <T>(track: Track, see: (s: number) => T, step = 50): T[] => Array.from({ length: Math.floor(track.length / step) }, (_, i) => see(i * step));

describe('los dos primeros campeonatos', () => {
  it('son doce pistas distintas, seis en cada uno, y ninguna sale del generador', () => {
    const [titan, spade] = CUPS, all = [...titan.courses, ...spade.courses];
    expect([titan.courses.length, spade.courses.length, new Set(all).size]).toEqual([6, 6, 12]);
    for (const id of all) expect(COURSES.some((c) => c.id === id)).toBe(true);
    for (const id of NEW) expect(all).toContain(id);
  });
  it("Titan's Hand ya no está en ninguno, pero se puede correr suelta", () => {
    for (const { courses } of CUPS) expect(courses).not.toContain('mano');
    expect(findCourse('mano')?.name).toBe("Titan's Hand");
  });
  it('una copa a medias con las pistas de antes no se puede seguir, y una de las de ahora sí', () => {
    expect(findCup('titan', ['marea', 'ocho', 'cinta', 'canon', 'abismo', 'mano'])).toBeNull();
    for (const kind of ['titan', 'spade'] as const) { const cup = newCup(kind, Math.random); expect(findCup(cup.id, [...cup.courses])).toEqual(cup); }
  });
  it('dentro de cada campeonato no hay dos pistas seguidas con el mismo aspecto', () => {
    for (const { courses } of CUPS) courses.slice(1).forEach((id, i) => expect(findCourse(id)?.theme).not.toBe(findCourse(courses[i])?.theme));
  });
});

describe('lo que distingue a cada pista nueva', () => {
  it('todas tienen más de una zona de energía, y ninguna hielo ni barro', () => {
    for (const id of NEW) { const { zones } = trackOf(id); expect(zones.pits.length).toBeGreaterThan(1); expect(zones.grounds).toHaveLength(0); }
  });
  it('Dark Mainframe: doce ángulos rectos y ni una inclinación', () => {
    const track = trackOf('placa');
    expect(specs.get('placa')!.circuit.corners).toHaveLength(12);
    expect(Math.max(...along(track, (s) => Math.abs(track.sample(s, f).basis.left.y)))).toBeLessThan(0.01);
    // En las rectas se va siempre hacia uno de los cuatro puntos cardinales.
    for (const off of along(track, (s) => { const { curvature, basis: { forward } } = track.sample(s, f); return Math.abs(curvature) > 1e-6 ? 0 : Math.min(Math.abs(forward.x), Math.abs(forward.z)); })) expect(off).toBeLessThan(0.02);
  });
  it('Hourglass Dunes: la calzada llega a ser siete veces más ancha que en los cuellos', () => {
    const track = trackOf('duna'), widths = along(track, (s) => track.sample(s, f).halfWidth);
    expect(Math.max(...widths) / Math.min(...widths)).toBeGreaterThan(7);
  });
  it('Twin Helix: la ida se corre por dentro y de canto, boca arriba y boca abajo, y no hay por dónde caerse', () => {
    const track = trackOf('helice'), out = along(track, (s) => s).filter((s) => s < track.length * 0.45), ups = out.map((s) => track.sample(s, f).basis.up.y);
    expect(Math.max(...out.map((s) => track.sample(s, f).bend))).toBeGreaterThan(1.2);
    expect([Math.max(...ups) > 0.95, Math.min(...ups) < -0.95]).toEqual([true, true]);
    expect(track.zones.open).toHaveLength(0);
  });
  it('Twin Helix: la vuelta pasa derecha por el hueco de la ida, sin retorcerse, y nada la roza', () => {
    const track = trackOf('helice'), eye = along(track, (s) => s).filter((s) => { const { pos } = track.sample(s, f); return s > track.length * 0.6 && pos.x > EYE_SPAN[0] && pos.x < HELIX.length * 0.62; });
    expect(eye.length * 50).toBeGreaterThan(8000);
    const next = createFrame(), off = new Vec3();
    for (const s of eye) {
      const { pos, basis: { up, left }, halfWidth } = track.sample(s, f);
      expect(up.y).toBeGreaterThan(0.95);
      expect(Math.hypot(pos.y - HELIX.height, pos.z)).toBeLessThan(260);
      for (const d of along(track, (q) => q).filter((q) => q < track.length * 0.45)) {
        track.sample(d, next);
        if (Math.abs(next.pos.x - pos.x) > 700) continue;
        // De borde a borde, el punto más cercano de la otra calzada queda por encima de una nave y de la cámara, o fuera de los muros.
        for (const side of [-1, 0, 1]) {
          off.subVectors(next.pos, pos).addScaled(next.basis.left, side * next.halfWidth);
          expect(Math.abs(off.dot(left)) > halfWidth + 60 || Math.abs(off.dot(up)) > 330, `a ${Math.round(pos.x)}`).toBe(true);
        }
      }
    }
  });
  it('en todas las pistas, la energía, los turbos, el hielo y el barro quedan dentro de la calzada', () => {
    for (const { id, circuit } of COURSES) {
      const track = buildCircuit(circuit), { pits, boostPads, grounds } = track.zones;
      for (const zone of [...pits, ...boostPads, ...grounds]) for (let d = 0; d <= zone.length; d += zone.length / 12) {
        const { lateral, halfWidth } = laneOf(zone, d);
        // Veinte unidades quedan bajo el pie del muro.
        expect(Math.abs(lateral) + halfWidth - track.sample(zone.start + d, f).halfWidth, `${id} en ${(zone.start / track.length).toFixed(3)}`).toBeLessThan(20);
      }
    }
  });
  it('Hourglass Dunes: la roca se aparta también donde la calzada es más ancha', () => {
    const track = trackOf('duna'), black = new THREE.Color(0), { heightAt } = raiseCanyon(lineOf(track), track.ground, [], [], { toSun: new THREE.Vector3(0, 1, 0), sun: black, sky: black, bounce: black }, MONUMENTS.hourglass.pools);
    for (const s of along(track, (d) => d, 100)) for (const side of [-1, -0.5, 0, 0.5, 1]) {
      const { pos, halfWidth, basis: { left } } = track.sample(s, f), p = new Vec3().copy(pos).addScaled(left, side * (halfWidth + 40));
      expect(heightAt(p.x, p.z) - p.y, `${side} en ${(s / track.length).toFixed(3)}`).toBeLessThan(-30);
    }
  });
  it('Ember Caldera: baja en canal, sale por un túnel que pasa bajo la propia espiral y vuelve a subir', () => {
    const track = trackOf('caldera'), [tunnel] = track.zones.tunnels, ys = along(track, (s) => track.sample(s, f).pos.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(3000);
    expect(track.sample(track.length * 0.25, f).bend).toBeGreaterThan(1.2);
    const above = along(track, (s) => ({ s, ...track.sample(s, f).pos }));
    const under = along(track, (s) => s).filter((s) => track.wrap(s - tunnel.start) < tunnel.length).some((s) => {
      const { x, y, z } = track.sample(s, f).pos;
      return above.some((p) => Math.hypot(p.x - x, p.z - z) < 200 && p.y - y > 800);
    });
    expect(under).toBe(true);
  });
  it('Broken Causeway: cinco huecos de verdad, que se pasan con la palanca quieta desde 550 km/h', () => {
    const track = trackOf('puente'), pilot = new Autopilot(track);
    expect(track.zones.gaps).toHaveLength(5);
    for (const { start, length } of track.zones.gaps) {
      const v = new Vehicle(track, stats);
      v.reset(track.wrap(start - 1500));
      for (let i = 0; i < 900 && v.status === 'racing' && track.wrap(v.s - start - length) > 1200 && track.wrap(v.s - start - length) < track.length; i++) {
        v.step(pilot.drive(v, 0));
        // La velocidad se fija hasta el filo; en el aire, lo que haga la nave.
        if (!track.isGap(v.s) && !v.airborne) v.vel.scale(550 / 21.6 / v.vel.length());
      }
      expect(v.status).toBe('racing');
      expect(track.isGap(v.s)).toBe(false);
    }
  });
});

describe('se pueden correr', () => {
  it.each(NEW.flatMap((id) => [[id, 'nuestras', OWN_RULES], [id, 'del original', ORIGINAL_RULES]] as const))('%s, dos vueltas con las físicas %s', (id, _, rules) => {
    const track = trackOf(id), v = new Vehicle(track, stats, rules), pilot = new Autopilot(track), limits = new CornerLimits(track);
    v.reset(0);
    let done = 0, last = v.s, k = 0;
    while (done < track.length * 2 && k++ < 9000 && v.status === 'racing') {
      v.step(pilot.drive(v, 0, limits.at(v.s) * 21.6 * 1.05));
      done += ((v.s - last + track.length * 1.5) % track.length) - track.length / 2;
      last = v.s;
    }
    expect([v.status, done >= track.length * 2]).toEqual(['racing', true]);
  });

  it.each(NEW)('%s: en Expert acaban casi todos los rivales', (id) => {
    const track = trackOf(id), race = new Race(track, [stats], DIFFICULTIES[2], { pace: specs.get(id)!.pace }), pilot = new Autopilot(track);
    for (let k = 0; k < 60 * 200 && !race.racers.slice(1).every((r) => r.finishSteps > 0 || !r.vehicle.present); k++) race.step([pilot.drive(race.ships[0])]);
    expect(race.racers.slice(1).filter((r) => r.finishSteps > 0).length).toBeGreaterThan(21);
  }, 40000);
});

/** ¿Está de verdad entre los muros, sobre el asfalto o en el aire por el que se pasa? Más justo que TrackClearance, que deja un margen. */
function onRoad(track: Track, p: Vec3): boolean {
  const d = new Vec3(), lip = (s: number): number => track.sample(s, f).pos.y;
  return along(track, (s) => {
    // En un hueco se vuela por encima de la línea que une los dos filos.
    const gap = track.zones.gaps.find(({ start, length }) => track.wrap(s - start) < length), t = gap ? track.wrap(s - gap.start) / gap.length : 0;
    const line = gap ? lip(gap.start - 1) * (1 - t) + lip(gap.start + gap.length + 1) * t : 0, { pos, halfWidth, basis } = track.sample(s, f);
    d.subVectors(p, pos);
    const up = gap ? p.y - line - 60 : d.dot(basis.up);
    return Math.abs(d.dot(basis.forward)) < 25 && up > -40 && up < 260 && Math.abs(d.dot(basis.left)) < halfWidth + 45;
  }).some(Boolean);
}

describe('los monumentos', () => {
  it.each(NEW)('%s: nada se mete en el hueco por el que corren las naves', (id) => {
    const track = trackOf(id), clearance = new TrackClearance(track), { group } = MONUMENTS[specs.get(id)!.monument!].raise(track, track.ground, () => track.ground), p = new Vec3(), v = new THREE.Vector3();
    let seen = 0, inside = 0;
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      const { geometry, material } = o as THREE.Mesh;
      // Los halos y las balizas son luz, no cuerpos.
      if (!(o instanceof THREE.Mesh) || (material as THREE.Material).transparent) return;
      const flat = geometry.index ? geometry.toNonIndexed() : geometry, place = flat.getAttribute('position');
      for (let i = 0; i < place.count; i += 3) {
        const corner = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(place as THREE.BufferAttribute, i + k).applyMatrix4(o.matrixWorld));
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) for (const t of [0, 0.25, 0.5, 0.75]) {
          v.lerpVectors(corner[a], corner[b], t);
          seen++;
          if (clearance.blocks(p.set(v.x, v.y, v.z)) && onRoad(track, p)) inside++;
        }
      }
    });
    expect(seen).toBeGreaterThan(1000);
    expect(inside).toBe(0);
  });
});
