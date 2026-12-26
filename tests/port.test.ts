import { describe, expect, it } from 'vitest';
import { COURSES } from '../src/game/courses';
import { SHIP_CONTACT } from '../src/physics/constants';
import { computeStats } from '../src/physics/machine';
import { Vehicle } from '../src/physics/vehicle';
import { SHIPS } from '../src/race/roster';
import { Autopilot } from '../src/track/autopilot';
import { buildCircuit } from '../src/track/circuitBuilder';
import { placeLandmarks } from '../src/track/landmarks';
import { PORT_CIRCUIT } from '../src/track/portCircuit';
import { createFrame } from '../src/track/track';

const track = buildCircuit(PORT_CIRCUIT), f = createFrame(), g = createFrame(), [{ lip, end }] = track.zones.jumps;
/** Donde empieza y donde acaba de girar la gran curva. */
const bend = { from: track.fromPlan(0.734), to: track.fromPlan(0.813) };

/** Sigue los turbos de la rampa, vuela con el morro en `pitch` y se para al empezar la gran curva. */
function jump(ship: (typeof SHIPS)[number], pitch: number): { readonly lipKmh: number; readonly landing: number; readonly entry: number; readonly status: string } {
  const v = new Vehicle(track, computeStats(ship, ship.engine)), pilot = new Autopilot(track);
  v.reset(track.fromPlan(0.41));
  v.vel.copy(v.basis.forward).scale(780 / 21.6);
  let lipKmh = 0, landing = 0, flew = false;
  for (let i = 0; i < 2000 && v.s < bend.from && v.status === 'racing'; i++) {
    const next = track.zones.boostPads.find((z) => z.start + z.length > v.s && z.start < v.s + 1200);
    const input = pilot.drive(v, next && v.s < lip ? next.lateral : 0);
    if (v.airborne && v.s > lip - 100) input.pitch = pitch;
    v.step(input);
    if (!lipKmh && v.s > lip) lipKmh = v.kmh;
    if (v.height > 30) flew = true;
    else if (flew && !landing && v.height < 16) landing = v.s;
  }
  return { lipKmh, landing, entry: v.kmh, status: v.status };
}

/** ¿Pasa la gran curva por el centro a esa velocidad sin perder agarre ni tocar el muro? */
function holds(ship: (typeof SHIPS)[number], kmh: number): boolean {
  const v = new Vehicle(track, computeStats(ship, ship.engine)), pilot = new Autopilot(track);
  v.reset(track.fromPlan(0.69));
  v.vel.copy(v.basis.forward).scale(kmh / 21.6);
  let slid = 0;
  for (let i = 0; i < 900 && v.s < track.fromPlan(0.84); i++) {
    const input = pilot.drive(v, 0);
    input.strafeLeft = input.strafeRight = false;
    v.step(input);
    v.energy = 100;
    if (v.wallHit) return false;
    v.vel.scale(kmh / 21.6 / v.vel.length());
    if (v.s > bend.from && v.s < bend.to && !v.gripping) slid++;
  }
  return slid <= 3;
}

describe('Catapult Bay', () => {
  it('se corre al revés que las agujas del reloj', () => {
    let turned = 0;
    for (let s = 0; s < track.length; s += 50) {
      track.sample(s, f); track.sample(track.wrap(s + 50), g);
      turned += Math.asin(Math.max(-1, Math.min(1, g.basis.forward.x * f.basis.forward.z - g.basis.forward.z * f.basis.forward.x)));
    }
    expect(turned).toBeCloseTo(Math.PI * 2, 1);
  });

  it('solo tiene peralte la gran curva', () => {
    let steepest = 0;
    for (let s = 0; s < track.length; s += 50) {
      const tilt = Math.abs(track.sample(s, f).basis.left.y);
      if (s < track.fromPlan(0.7) || s > track.fromPlan(0.845)) expect(tilt).toBeLessThan(1e-5);
      steepest = Math.max(steepest, tilt);
    }
    expect(steepest).toBeCloseTo(Math.sin(0.5), 2);
  });

  it('la primera sección es estrecha y va cuesta abajo, y fuera de la rampa no se pasa de diez grados', () => {
    let top = -Infinity, foot = 0;
    for (let s = 0; s < track.length; s += 50) {
      const { pos, basis, halfWidth } = track.sample(s, f), slope = Math.abs(Math.asin(basis.forward.y)) * 180 / Math.PI;
      if (s < track.fromPlan(0.42)) expect(halfWidth).toBeLessThanOrEqual(210);
      if (s < lip - 8300 || s > end + 300) expect(slope).toBeLessThan(10);
      if (s < 100) top = Math.max(top, pos.y);
      if (s < track.fromPlan(0.38)) foot = pos.y;
    }
    expect(top - foot).toBeGreaterThan(1000);
  });

  it('la chicane gira más de 75 grados a cada lado en curvas que no se pasan rectas', () => {
    const heading = (at: number): number => { const { forward } = track.sample(at, f).basis; return Math.atan2(forward.z, forward.x); };
    let left = 0, right = 0;
    for (let s = 0; s < track.fromPlan(0.12); s += 25) {
      let turn = heading(s + 25) - heading(s);
      turn -= Math.PI * 2 * Math.round(turn / (Math.PI * 2));
      if (turn > 0) right += turn; else left -= turn;
    }
    expect(Math.min(left, right) * 180 / Math.PI).toBeGreaterThan(75);
  });

  it('la rampa pasa de 28 grados y en ella caben tres naves tocándose, no cuatro; se cae en lo más ancho y se recarga por los dos lados', () => {
    const half = (at: number): number => track.sample(at, f).halfWidth;
    let steepest = 0;
    for (let s = track.fromPlan(0.43); s < lip; s += 50) steepest = Math.max(steepest, Math.asin(track.sample(s, f).basis.forward.y));
    expect(steepest * 180 / Math.PI).toBeGreaterThan(28);
    // El centro de una nave llega hasta el borde: tres a la vez piden dos separaciones de lado a lado.
    for (const at of [track.fromPlan(0.47), track.fromPlan(0.5), lip]) {
      expect(2 * half(at)).toBeGreaterThan(2 * SHIP_CONTACT);
      expect(2 * half(at)).toBeLessThan(3 * SHIP_CONTACT);
    }
    expect(half(end)).toBeGreaterThan(700);
    const pads = track.zones.boostPads.filter(({ start }) => start > track.fromPlan(0.41) && start < lip);
    expect(pads.length).toBe(16);
    expect(track.zones.pits.map(({ lateral }) => Math.sign(lateral)).sort()).toEqual([-1, 1]);
  });

  it.each([-1, -0.2, 0, 1])('con todos los turbos, todas las naves salen a unos 1100 km/h y caen en la explanada antes de la curva (morro %s)', (pitch) => {
    for (const ship of Object.values(SHIPS)) {
      const { lipKmh, landing, status } = jump(ship, pitch);
      expect(status, ship.name).toBe('racing');
      expect(lipKmh, ship.name).toBeGreaterThan(1080);
      expect(landing, ship.name).toBeGreaterThan(lip);
      expect(landing, ship.name).toBeLessThan(bend.from);
      // Con el morro clavado, o entrando en pérdida, se cae en la bajada, que ya se está abriendo; planeando, en lo más ancho.
      expect(track.sample(landing, f).halfWidth, ship.name).toBeGreaterThan(pitch === 0 ? 700 : 400);
    }
  }, 60000);

  it('la gran curva se pasa por el centro a 1225 km/h con cualquier nave, y a 1350 ya se derrapa', () => {
    for (const ship of Object.values(SHIPS).filter((_, i) => i % 5 === 0)) {
      expect(holds(ship, 1225), ship.name).toBe(true);
      expect(holds(ship, 1350), ship.name).toBe(false);
    }
  }, 30000);

  it('nada cruza la pista en la carrera al filo, el vuelo ni la llegada', () => {
    for (const { s } of placeLandmarks(track)) expect(s < lip - 8000 || s > lip + 7500, String(s)).toBe(true);
  });

  it('está en la lista de pistas', () => expect(COURSES.find(({ id }) => id === 'puerto')?.circuit).toBe(PORT_CIRCUIT));
});
