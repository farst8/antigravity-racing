import { describe, expect, it } from 'vitest';
import { ChaseCamera, VIEW_NAMES } from '../src/camera/chaseCamera';
import { neutralInput } from '../src/input/driveInput';
import { Vec3 } from '../src/math/vec3';
import { HOVER_HEIGHT, KMH_PER_UNIT } from '../src/physics/constants';
import { BALANCED, computeStats } from '../src/physics/machine';
import { Vehicle } from '../src/physics/vehicle';
import { Autopilot } from '../src/track/autopilot';
import { buildCircuit } from '../src/track/circuitBuilder';
import { EIGHT_CIRCUIT } from '../src/track/eightCircuit';
import { METRO_CIRCUIT } from '../src/track/metroCircuit';
import { RIBBON_CIRCUIT } from '../src/track/ribbonCircuit';
import { TEST_CIRCUIT } from '../src/track/testCircuit';
import { Track, createFrame } from '../src/track/track';

/** Anillo enorme y muy ancho: a efectos prácticos, un plano. */
function flatTrack(): Track {
  const R = 4_000_000;
  return new Track(Array.from({ length: 400 }, (_, i) => {
    const a = (i / 400) * Math.PI * 2;
    return { pos: new Vec3(Math.cos(a) * R, 0, Math.sin(a) * R), halfWidth: 100_000, bank: 0, bend: 0 };
  }));
}
const plane = flatTrack();
const vehicle = (engine = 0.5): Vehicle => new Vehicle(plane, computeStats(BALANCED, engine));
const drive = { ...neutralInput(), accelerate: true };

/** Lanza la nave recta a una velocidad dada, ya estabilizada en altura. */
function launch(kmh: number, engine = 0.5): Vehicle {
  const v = vehicle(engine);
  for (let i = 0; i < 60; i++) v.step(neutralInput());
  v.vel.copy(v.basis.forward).scale(kmh / KMH_PER_UNIT);
  v.step(drive);
  return v;
}
const headingAfter = (v: Vehicle, steps: number, input: typeof drive): number => {
  let total = 0;
  for (let i = 0; i < steps; i++) {
    const before = new Vec3().copy(v.basis.forward);
    v.step(input);
    total += Math.acos(Math.min(1, before.dot(v.basis.forward)));
  }
  return (total * 180) / Math.PI;
};

describe('cifras de referencia de la Fase 0', () => {
  it.each([[0, 724], [0.5, 802], [1, 933]])('punta con motor %f: %i km/h', (engine, expected) => {
    const v = vehicle(engine);
    for (let i = 0; i < 3600; i++) v.step(drive);
    expect(Math.abs(v.kmh / expected - 1)).toBeLessThan(0.02);
  });

  it('gira 98 °/s con agarre y 180 °/s con L/R', () => {
    expect(headingAfter(launch(700), 60, { ...drive, steer: 1 })).toBeCloseTo(98, -0.5);
    expect(headingAfter(launch(700), 60, { ...drive, steer: 1, strafeRight: true })).toBeCloseTo(180, -0.5);
  });

  it.each(['golpes', 'giros', 'L/R'] as const)('abusar de los %s nunca hace correr más que ir recto', (what) => {
    for (const engine of [0, 0.5, 1]) {
      const speeds = [false, true].map((abuse) => {
        const v = vehicle(engine);
        let top = 0;
        for (let i = 0; i < 2400; i++) {
          const input = { ...drive }, beat = i % 22, left = Math.floor(i / 22) % 2 === 0;
          if (abuse && what === 'golpes') input[left ? 'strafeLeftPressed' : 'strafeRightPressed'] = beat === 0 || beat === 4;
          if (abuse && what === 'giros') input.spinPressed = true;
          if (abuse && what === 'L/R') input[left ? 'strafeLeft' : 'strafeRight'] = true;
          v.step(input);
          top = Math.max(top, v.kmh);
        }
        return top;
      });
      expect(speeds[1]).toBeLessThanOrEqual(speeds[0]);
    }
  });

  it('pierde el agarre girando a tope por encima de unos 955 km/h', () => {
    const slides = (kmh: number): boolean => {
      const v = launch(kmh);
      v.step({ ...drive, steer: 1 });
      return !v.gripping;
    };
    expect(slides(930)).toBe(false);
    expect(slides(985)).toBe(true);
  });

  it('un boost completo sube de 802 a unos 970 km/h', () => {
    const v = launch(802);
    v.boostUnlocked = true;
    v.step({ ...drive, boostPressed: true });
    for (let i = 0; i < 99; i++) v.step(drive);
    expect(v.kmh).toBeGreaterThan(950);
    expect(v.kmh).toBeLessThan(990);
  });
});

describe('pista de pruebas', () => {
  const track = buildCircuit(TEST_CIRCUIT);

  it('la curva más cerrada respeta el radio previsto (1150) con un 15 % de margen por el peralte', () => {
    const frame = createFrame();
    let max = 0;
    for (let s = 0; s < track.length; s += 25) max = Math.max(max, Math.abs(track.sample(s, frame).curvature));
    expect(1 / max).toBeGreaterThan(1150 * 0.85);
  });

  it('el piloto automático da tres vueltas sin quedarse parado', () => {
    const v = new Vehicle(track, computeStats(BALANCED, 0.5));
    const pilot = new Autopilot(track);
    let distance = 0, last = v.s, minSpeed = Infinity, steps = 0;
    while (distance < 3 * track.length && steps < 60 * 180) {
      v.step(pilot.drive(v));
      let d = v.s - last;
      if (d < -track.length / 2) d += track.length;
      if (d > track.length / 2) d -= track.length;
      distance += d; last = v.s; steps++;
      if (steps > 180) minSpeed = Math.min(minSpeed, v.kmh);
      expect(Number.isFinite(v.pos.x + v.pos.y + v.pos.z)).toBe(true);
    }
    expect(distance).toBeGreaterThanOrEqual(3 * track.length);
    expect(minSpeed).toBeGreaterThan(500);
  });

  it('el muro devuelve el 70 % de la velocidad lateral', () => {
    const v = new Vehicle(track, computeStats(BALANCED, 0.5));
    v.pos.addScaled(v.surface.basis.left, 255);
    v.vel.copy(v.surface.basis.forward).scale(30).addScaled(v.surface.basis.left, 10);
    v.step({ ...drive, strafeLeft: true });
    expect(v.wallHit).toBeGreaterThan(5);
    expect(v.vel.dot(v.surface.basis.left) / v.wallHit).toBeCloseTo(-0.7, 1);
  });
});

describe('cámara', () => {
  it('abre el FOV con la velocidad y sin saltos', () => {
    const v = vehicle(1);
    v.boostUnlocked = true;
    const camera = new ChaseCamera();
    camera.reset(v);
    expect(camera.pose.fov).toBeCloseTo(85, 1);
    let previous = camera.pose.fov, jump = 0;
    for (let i = 0; i < 1800; i++) {
      v.step({ ...drive, boostPressed: i === 1200 });
      camera.step(v);
      jump = Math.max(jump, Math.abs(camera.pose.fov - previous));
      previous = camera.pose.fov;
    }
    expect(jump).toBeLessThan(1.5);
    expect(previous).toBeGreaterThan(108);
  });

  it('se aleja de la nave al ganar velocidad y un poco más con el boost', () => {
    const v = vehicle();
    v.boostUnlocked = true;
    const camera = new ChaseCamera();
    camera.reset(v);
    // Tamaño aparente de la nave: distancia corregida por el campo de visión.
    const size = (): number => 1 / (new Vec3().subVectors(camera.pose.eye, v.pos).length() * Math.tan((camera.pose.fov * Math.PI) / 360));
    const run = (steps: number, boostPressed = false): number => {
      for (let i = 0; i < steps; i++) {
        v.step({ ...drive, boostPressed: boostPressed && i === 0 });
        camera.step(v);
      }
      return size();
    };
    const still = size(), fast = run(1500), boosted = run(60, true);
    expect(fast / still).toBeLessThan(0.87);
    expect(boosted / fast).toBeLessThan(0.92);
  });

  it('la vista media queda entre la cercana y la normal, en distancia y en altura', () => {
    const v = launch(900), offset = new Vec3();
    const view = (name: string): { away: number; above: number } => {
      const camera = new ChaseCamera();
      camera.view = VIEW_NAMES.indexOf(name);
      camera.reset(v);
      const away = offset.subVectors(camera.pose.eye, v.pos).length();
      return { away, above: offset.dot(v.basis.up) / away };
    };
    const near = view('Close'), middle = view('Medium'), normal = view('Normal');
    expect(middle.away).toBeGreaterThan(near.away * 1.1);
    expect(middle.away).toBeLessThan(normal.away * 0.9);
    expect(middle.above).toBeGreaterThan(near.above + 0.05);
    expect(middle.above).toBeLessThan(normal.above - 0.05);
  });

  it('mira desde dentro en la vista de cabina, y desde fuera si la nave revienta', () => {
    const v = launch(900), camera = new ChaseCamera(), ahead = new Vec3();
    camera.view = VIEW_NAMES.indexOf('Cockpit');
    camera.reset(v);
    for (let i = 0; i < 120; i++) { v.step(drive); camera.step(v); }
    expect(camera.pose.cockpit).toBe(true);
    expect(ahead.subVectors(camera.pose.eye, v.pos).length()).toBeLessThan(15);
    expect(ahead.subVectors(camera.pose.target, camera.pose.eye).normalize().dot(v.basis.forward)).toBeGreaterThan(0.99);
    v.damage(1e6);
    v.step(drive);
    camera.step(v);
    expect(camera.pose.cockpit).toBe(false);
    expect(ahead.subVectors(camera.pose.eye, v.pos).length()).toBeGreaterThan(80);
  });
});

describe('pista urbana', () => {
  const track = buildCircuit(METRO_CIRCUIT);
  const frame = createFrame();
  const tube = 0.512 * track.length;

  it('mide entre 65 000 y 85 000 unidades', () => {
    expect(track.length).toBeGreaterThan(65_000);
    expect(track.length).toBeLessThan(85_000);
  });

  it('localiza cualquier punto de la sección, también en el tubo', () => {
    const v = new Vehicle(track, computeStats(BALANCED, 0.5));
    const p = new Vec3();
    for (let s = 0; s < track.length; s += 310) {
      track.sample(s, frame);
      for (const u of [-0.9, -0.4, 0, 0.5, 0.9]) {
        Track.sectionPoint(frame, u * frame.halfWidth, 10, p);
        track.locate(p, s + 40, v.surface);
        expect(Math.abs(v.surface.lateral - u * frame.halfWidth)).toBeLessThan(2);
        expect(Math.abs(v.surface.height - 10)).toBeLessThan(1);
      }
    }
  });

  it('se puede dar la vuelta completa al tubo sin caerse', () => {
    const v = new Vehicle(track, computeStats(BALANCED, 0.5));
    v.reset(tube);
    v.vel.copy(v.basis.forward).scale(30).addScaled(v.basis.left, 18);
    let top = 1, highest = 0;
    for (let i = 0; i < 200; i++) {
      v.step({ ...drive, strafeLeft: true });
      top = Math.min(top, v.gravityUp.y);
      highest = Math.max(highest, v.height);
    }
    expect(top).toBeLessThan(-0.9);
    expect(highest).toBeLessThan(40);
  });

  it.each([0, 0.5, 1])('el piloto automático completa dos vueltas con motor %f', (engine) => {
    const v = new Vehicle(track, computeStats(BALANCED, engine));
    const pilot = new Autopilot(track);
    let distance = 0, last = v.s, steps = 0;
    while (distance < 2 * track.length && steps++ < 60 * 120) {
      v.step(pilot.drive(v));
      let d = v.s - last;
      if (d < -track.length / 2) d += track.length;
      expect(Math.abs(d)).toBeLessThan(200);
      distance += d; last = v.s;
    }
    expect(distance).toBeGreaterThanOrEqual(2 * track.length);
  });

  it('los paneles impulsan gratis, la recarga llena y el boost gasta un 15 %', () => {
    const v = new Vehicle(track, computeStats(BALANCED, 0.5));
    const place = (s: number, lateral: number): void => {
      v.reset(s);
      v.pos.addScaled(v.surface.basis.left, lateral);
    };
    const pad = track.zones.boostPads[0], pit = track.zones.pits[0];
    place(pad.start + 50, pad.lateral);
    v.step(drive);
    expect(v.padTimer).toBeGreaterThan(90);
    expect(v.energy).toBe(178);
    place(pit.start + 200, pit.lateral);
    v.energy = 50;
    v.step(neutralInput());
    expect(v.energy).toBeCloseTo(50 + 178 * 0.008, 3);
    v.reset(0);
    v.boostUnlocked = true;
    v.step({ ...drive, boostPressed: true });
    for (let i = 0; i < 120; i++) v.step(drive);
    expect(v.energy).toBeCloseTo(178 * 0.85, 1);
  });
});

describe('morro en el aire', () => {
  /** Vuelta rápida entera con la palanca fija: pasos en el aire, altura máxima y velocidad media. */
  const lap = (pitch: number): { air: number; height: number; kmh: number } => {
    const track = buildCircuit(METRO_CIRCUIT);
    const v = new Vehicle(track, computeStats(BALANCED, 0.5));
    const pilot = new Autopilot(track);
    let air = 0, height = 0, total = 0, steps = 0;
    for (; steps < 1800; steps++) {
      v.boostUnlocked = true;
      v.energy = v.stats.maxEnergy;
      v.step({ ...pilot.drive(v), pitch, boostPressed: steps % 260 === 0 });
      if (v.airborne) air++;
      height = Math.max(height, v.height);
      total += v.kmh;
    }
    return { air, height, kmh: total / steps };
  };

  it('la palanca hacia delante baja el morro y hacia atrás lo sube', () => {
    const nose = (pitch: number): number => {
      const v = launch(800);
      v.pos.y += 400;
      for (let i = 0; i < 12; i++) v.step({ ...drive, pitch });
      return v.basis.forward.y;
    };
    expect(nose(-1)).toBeLessThan(-0.1);
    expect(nose(1)).toBeGreaterThan(0.1);
  });

  it('con la palanca hacia delante se vuela menos y se corre más', () => {
    const down = lap(-1), neutral = lap(0);
    expect(down.air).toBeLessThan(neutral.air * 0.75);
    expect(down.height).toBeLessThan(neutral.height * 0.5);
    expect(down.kmh).toBeGreaterThan(neutral.kmh);
  });
});

describe('cinta retorcida', () => {
  const track = buildCircuit(RIBBON_CIRCUIT);
  /** Pasa la cresta a velocidad constante, con el morro como se le diga, y dice cómo acaba. */
  const crest = (kmh: number, pitch: number): Vehicle => {
    const v = new Vehicle(track, computeStats(BALANCED, 0.5)), pilot = new Autopilot(track);
    v.reset(track.length * 0.6, 0);
    for (let i = 0; i < 2400 && v.status === 'racing' && v.s < track.length * 0.9; i++) {
      if (!v.airborne) v.vel.addScaled(v.basis.forward, kmh / KMH_PER_UNIT - v.vel.dot(v.basis.forward));
      v.step({ ...pilot.drive(v), pitch });
    }
    return v;
  };

  it('da una vuelta completa: derecha en la salida, boca abajo en la recta de atrás', () => {
    const frame = createFrame();
    expect(track.sample(0, frame).basis.up.y).toBeCloseTo(1, 2);
    expect(track.sample(track.length / 2, frame).basis.up.y).toBeCloseTo(-1, 2);
  });

  it('a menos de 1000 km/h la cresta no exige nada; más deprisa, sin bajar el morro se sale por la tangente', () => {
    expect(crest(980, 0).status).toBe('racing');
    expect(crest(1150, 0).status).not.toBe('racing');
    expect(crest(1150, -1).status).toBe('racing');
    expect(crest(1350, -1).status).toBe('racing');
  });
});

describe('ocho', () => {
  const track = buildCircuit(EIGHT_CIRCUIT);
  /** Recorre de `from` a `to` a velocidad constante. */
  const run = (from: number, to: number, kmh: number, lane = 0): { v: Vehicle; flight: number } => {
    const v = new Vehicle(track, computeStats(BALANCED, 0.5)), pilot = new Autopilot(track);
    let flight = 0;
    v.reset(track.length * from, lane);
    for (let i = 0; i < 4000 && v.status === 'racing' && v.s < track.length * to; i++) {
      if (!v.airborne) v.vel.addScaled(v.basis.forward, kmh / KMH_PER_UNIT - v.vel.dot(v.basis.forward));
      else flight++;
      v.step(pilot.drive(v, lane));
    }
    return { v, flight };
  };
  const { loops: [loop], jumps: [jump] } = track.zones;

  it('el looping se completa despacio y a fondo, y arriba se corre boca abajo', () => {
    const frame = createFrame();
    expect(track.sample(loop.start + loop.length / 2, frame).basis.up.y).toBeLessThan(-0.98);
    for (const kmh of [350, 900, 1400]) {
      const { v } = run(0.68, 0.895, kmh);
      expect(v.status).toBe('racing');
      expect(v.s).toBeGreaterThan(loop.start + loop.length);
      expect(v.surface.basis.up.y).toBeGreaterThan(0.9);
    }
  });

  it('el salto vuelve siempre a la pista, y cuanto más rápido, más lejos', () => {
    let last = 0;
    for (const kmh of [450, 800, 1200]) for (const lane of [0, 200]) {
      const { v, flight } = run(jump.start / track.length - 0.02, 0.985, kmh, lane);
      expect(v.status).toBe('racing');
      expect(flight).toBeGreaterThan(20);
      if (lane === 0) {
        expect(flight * kmh).toBeGreaterThan(last);
        last = flight * kmh;
      }
    }
  });
});

describe('cilindro', () => {
  const RADIUS = 240, width = Math.PI * RADIUS;
  /** Aro enorme con sección cilíndrica: se corre por fuera, también por debajo. */
  const ring = new Track(Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    return { pos: new Vec3(Math.cos(a) * 20_000, 5000, -Math.sin(a) * 20_000), halfWidth: width, bank: 0, bend: -Math.PI * 2 };
  }));
  const ship = (lateral: number): Vehicle => {
    const v = new Vehicle(ring, computeStats(BALANCED, 0.5)), frame = createFrame();
    ring.sample(1000, frame);
    Track.sectionPoint(frame, lateral, HOVER_HEIGHT, v.pos);
    ring.locate(v.pos, 1000, v.surface);
    v.basis.copy(v.surface.basis);
    v.gravityUp.copy(v.surface.basis.up);
    return v;
  };

  it('mide bien el sitio y la altura en cualquier punto del contorno', () => {
    const frame = createFrame(), p = new Vec3(), v = ship(0);
    ring.sample(3000, frame);
    for (const u of [-0.95, -0.6, -0.25, 0, 0.3, 0.7, 0.95]) {
      Track.sectionPoint(frame, u * width, 30, p);
      expect(new Vec3().copy(p).addScaled(frame.pos, -1).addScaled(frame.basis.up, RADIUS).length()).toBeCloseTo(RADIUS + 30, 3);
      ring.locate(p, 2950, v.surface);
      expect(v.surface.lateral).toBeCloseTo(u * width, 0);
      expect(v.surface.height).toBeCloseTo(30, 0);
    }
  });

  it('se puede correr boca abajo por fuera sin caerse', () => {
    const v = ship(width * 0.98);
    expect(v.surface.basis.up.y).toBeLessThan(-0.9);
    const pilot = new Autopilot(ring);
    for (let i = 0; i < 1200; i++) v.step(pilot.drive(v, width * 0.98));
    expect(v.status).toBe('racing');
    expect(v.airborne).toBe(false);
    expect(v.kmh).toBeGreaterThan(600);
    expect(v.surface.basis.up.y).toBeLessThan(-0.5);
  });

  it('suelta a la nave que se aleja demasiado por debajo', () => {
    const v = ship(width * 0.98);
    v.pos.addScaled(v.surface.basis.up, 260);
    v.step(neutralInput());
    expect(v.status).toBe('falling');
  });
});

describe('aterrizar en el borde', () => {
  const track = buildCircuit(METRO_CIRCUIT), stats = computeStats(BALANCED, 0.5), { start, length } = track.zones.open[0], s = start + length / 2;
  /** Deja caer una nave desde `height`, a `beyond` unidades por fuera del borde de un tramo sin muros. */
  const drop = (beyond: number, height: number, outward = 0): Vehicle => {
    const v = new Vehicle(track, stats), f = track.sample(s, createFrame());
    v.reset(s, f.halfWidth + beyond);
    v.pos.addScaled(f.basis.up, height);
    v.vel.copy(v.basis.forward).scale(20).addScaled(f.basis.left, outward);
    for (let i = 0; i < 45 && v.present; i++) v.step(neutralInput());
    return v;
  };

  it('quien vuelve de un vuelo rozando el borde se queda en la pista, con un golpe', () => {
    for (const beyond of [5, 30, 50]) {
      const v = drop(beyond, 60);
      expect(v.status).toBe('racing');
      expect(Math.abs(v.surface.lateral)).toBeLessThanOrEqual(v.surface.halfWidth + 1);
      expect(v.energy).toBeLessThan(stats.maxEnergy);
    }
    expect(drop(-20, 60, 6).status).toBe('racing');
  });

  it('quien cae más lejos, o se sale rodando, cae al vacío', () => {
    expect(drop(140, 60).status).not.toBe('racing');
    expect(drop(-10, 0, 6).status).not.toBe('racing');
  });

  it('una caída a plomo en mitad de un tramo sin muros no atraviesa el asfalto', () => {
    const v = drop(-150, 200);
    expect(v.status).toBe('racing');
    v.pos.addScaled(v.surface.basis.up, 20);
    v.vel.addScaled(v.surface.basis.up, -70);
    v.step(neutralInput());
    expect(v.status).toBe('racing');
    expect(v.height).toBeGreaterThanOrEqual(0);
  });
});
