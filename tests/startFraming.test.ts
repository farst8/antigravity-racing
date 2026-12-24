import { describe, expect, it } from 'vitest';
import { ChaseCamera, VIEW_NAMES } from '../src/camera/chaseCamera';
import { lensOf } from '../src/camera/lens';
import { findCourse, trackOf } from '../src/game/courses';
import { Vec3 } from '../src/math/vec3';
import { computeStats } from '../src/physics/machine';
import { Vehicle } from '../src/physics/vehicle';
import { SHIPS } from '../src/race/roster';
import type { Place } from '../src/rendering/startFraming';
import { DEEP, SIZE, TALL, WIDE, frameStart } from '../src/rendering/startFraming';

const SCREENS = [['entera', 16 / 9], ['partida a los lados', 8 / 9], ['partida arriba y abajo', 32 / 9], ['entera en 16:10', 1.6], ['entera ultrapanorámica', 21 / 9]] as const;
const VIEWS = VIEW_NAMES.map((name, view) => [name, view] as const);

describe('pantalla de la salida', () => {
  describe.each(SCREENS)('con la pantalla %s', (_, aspect) => {
    it.each(VIEWS)('se ve entera desde la cámara %s, sin tocar el suelo', (name, view) => {
      const track = trackOf(findCourse('metro')), ship = new Vehicle(track, computeStats(SHIPS[0], 0.5)), chase = new ChaseCamera();
      ship.reset(4000, 60);
      chase.view = view;
      chase.reset(ship);
      for (let i = 0; i < 60; i++) chase.step(ship);
      const { basis } = ship.surface, { forward, left, up } = basis, { pose } = chase, lens = lensOf(pose.fov, aspect, pose);
      const ground = new Vec3().copy(ship.pos).addScaled(up, -ship.height), place = frameStart(pose, lens, ground, basis, { ahead: 0, above: 0, size: 0 } as Place);
      expect(place.size).toBeGreaterThan(0.12);
      expect(place.size).toBeLessThanOrEqual(SIZE);
      expect(place.above - DEEP * place.size).toBeGreaterThan(5);
      expect(place.ahead).toBeGreaterThan(40);

      // Las esquinas de la caja que la contiene, en la imagen: de -1 a 1.
      const ahead = new Vec3().subVectors(pose.target, pose.eye).normalize(), side = new Vec3().crossVectors(pose.up, ahead).normalize(), top = new Vec3().crossVectors(ahead, side);
      const corners = [-1, 1].flatMap((sx) => [-DEEP, TALL].map((y) => {
        const p = new Vec3().copy(ground).addScaled(forward, place.ahead).addScaled(up, place.above + y * place.size).addScaled(left, sx * WIDE * place.size), d = new Vec3().subVectors(p, pose.eye), depth = d.dot(ahead);
        return { x: d.dot(side) / (depth * lens.tanX), y: d.dot(top) / (depth * lens.tanY) - lens.shift };
      }));
      expect(Math.max(...corners.map(({ x }) => Math.abs(x)))).toBeLessThan(0.97);
      expect(Math.max(...corners.map(({ y }) => y))).toBeLessThan(0.98);
      expect(Math.min(...corners.map(({ y }) => y))).toBeGreaterThan(-1);
      // Y centrada delante de quien la mira.
      expect(Math.abs(corners[0].x + corners[2].x), name).toBeLessThan(0.1);
    });
  });
});
