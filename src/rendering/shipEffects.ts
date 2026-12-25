import { Vec3, clamp, lerp } from '../math/vec3';
import * as C from '../physics/constants';
import type { Vehicle } from '../physics/vehicle';
import type { GroundKind } from '../track/track';
import { Overcharge } from './overcharge';
import type { Particles } from './particles';
import type { EnergyArc, EngineBar, Nozzle, RotorGlow, ShipDesign } from './ships/shipBuilder';
import { SHIP_SCALE } from './shipModel';
import type { ShipView } from './shipView';
import type { SpriteBatch, Tint } from './spriteBatch';
import { SPRITE, tint } from './spriteBatch';

/** Luz de motor: azul blanquecina la del jugador, cálida la de los rivales, para distinguirse de un vistazo. */
export const ION_COLD = tint(0x5fa4ff);
export const ION_WARM = tint(0xff7a4d);
const PIT = tint(0xff5fb4);
const STRIKE = tint(0xff3b30);
const SWIRL = tint(0xffb81c);
/** Destello al encender el motor en la parrilla (racer.c, shadowBase 0, 205, 255), y lo que tarda en apagarse, en pasos. */
const WAKE = tint(0x00cdff);
const WAKE_STEPS = 100;
/** Pasos que tarda en abrirse el aro de aire. */
const WAKE_RING_STEPS = 34;
const TRAIL_STEPS = 26;
/** Estelas: solo las dos primeras toberas del diseño. */
const TRAILS = 2;
/** Distancia a la que las naves lejanas dejan de emitir partículas. */
const DETAIL_DISTANCE = 1500;
/** Más lejos, de los motores solo queda el resplandor: lo demás no llega a un píxel. */
const FULL_DRAW_DISTANCE = 1700;
/** A partir de aquí la estela se traza con un tramo de cada tres. */
const FINE_TRAIL_DISTANCE = 450;
/** Polvo: a partir de qué velocidad se levanta, en km/h, y con cuál llega a su máximo. */
const DUST_FROM = 160;
const DUST_FULL = 950;
/** Velocidad a la que el hielo y el barro saltan con toda su fuerza, en km/h. */
const SPRAY_FULL = 700;
/** Pasos de vuelo a partir de los que la caída levanta una corona de polvo. */
const DUST_FLIGHT = 14;
/** Radio total de toberas, en la escala de la nave, para el que está ajustado el brillo; con más, cada una alumbra menos. */
const REFERENCE_RADIUS = 13;

/**
 * Largo de la llama por cada unidad por paso de velocidad. En el original la punta queda a 0,9 veces la velocidad de la nave
 * (racer.c, racer->speed * 0.9f), dé gas o no: por eso se sabe a cuánto se va con solo mirarla. Aquí algo más, porque nuestra
 * cámara se retira al correr y la encogería: unas 53 a 1000 km/h.
 */
const FLAME_PER_SPEED = 1.15;
/** Lo que asoma con la nave parada, en radios de tobera. */
const FLAME_IDLE = 1.1;
/** Media anchura mínima, en la escala de la nave: con menos, una tobera pequeña daría una aguja que no se ve. */
const FLAME_WIDTH = 3.4;

/** El fuego de una nave: el color que tenga elegido o, si no, el que le toca. */
const fireOf = ({ flame }: ShipDesign, ion: Tint): Tint => (flame === undefined ? ion : tint(flame));

const neonOf = ({ under }: ShipDesign): Tint | null => (under === undefined ? null : tint(under));

const mix = (a: Tint, b: Tint, t: number): Tint => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const haloOf = ({ bar, nozzles }: ShipDesign): Pick<EngineBar, 'y' | 'z' | 'halfWidth'> => {
  if (bar) return bar;
  const mean = (pick: (n: Nozzle) => number): number => nozzles.reduce((sum, n) => sum + pick(n), 0) / nozzles.length;
  return { y: mean((n) => n.y), z: mean((n) => n.z), halfWidth: Math.max(...nozzles.map((n) => Math.abs(n.x) * 0.6 + n.radius)) };
};

const LAUNCH_SPARKS = 42;

/** Motores iónicos, estelas, turbo, recarga, derrape y ataques de una nave. */
export class ShipEffects {
  private power = 0;
  private prevPower = 0;
  /** 0 empuje normal, 1 turbo: la luz toma su color y se alarga. */
  private heat = 0;
  /** Largo de la llama, sin contar lo que asoma en parado. */
  private flame = 0;
  private prevFlame = 0;
  /** Pasos que quedan del destello de encendido. */
  private waking = 0;
  private wasAwake = true;
  private charge = 0;
  private strike = 0;
  readonly overcharge = new Overcharge();
  private wasAirborne = false;
  private wasLaunching = false;
  private fallSpeed = 0;
  private flight = 0;
  private tick = 0;
  private flicker = 1;
  private readonly trails = Array.from({ length: TRAILS }, () => Array.from({ length: TRAIL_STEPS }, () => new Vec3()));
  private trailLength = 0;
  private readonly at = new Vec3();
  private readonly to = new Vec3();
  private readonly back = new Vec3();
  private readonly a = new Vec3();
  private readonly b = new Vec3();
  private readonly ground = new Vec3();
  private readonly wide = new Vec3();
  private readonly tall = new Vec3();
  private readonly wake = new Vec3();

  /** Blanco del núcleo de las luces: baja con el turbo para que mande su color. */
  private get core(): number { return lerp(1, 0.45, this.heat); }

  /** Luz de neón de la panza, si la lleva. */
  private neon: Tint | null;

  /** Resplandor que resume los motores de lejos. */
  private halo: Pick<EngineBar, 'y' | 'z' | 'halfWidth'>;

  /** Escala de la nave: todo lo que desprende crece y encoge con ella. */
  private size = SHIP_SCALE;

  /** @param dusty la pista tiene arena: al pasar se levanta polvo */
  constructor(private design: ShipDesign, private ion: Tint, private readonly dusty: boolean) {
    this.ion = fireOf(design, ion);
    this.neon = neonOf(design);
    this.halo = haloOf(design);
  }

  setDesign(design: ShipDesign, ion: Tint, size: number): void {
    this.design = design;
    this.ion = fireOf(design, ion);
    this.neon = neonOf(design);
    this.size = this.overcharge.size = size;
    this.halo = haloOf(design);
    this.reset();
  }

  reset(): void {
    this.flame = this.prevFlame = 0;
    this.power = this.prevPower = this.heat = this.charge = this.strike = this.trailLength = 0;
    this.wasAirborne = this.wasLaunching = false;
    this.waking = 0;
    this.overcharge.reset();
  }

  /** Una llamada por paso. @param distance hasta la cámara más cercana; @param own la lleva un jugador: con todo el detalle */
  step(v: Vehicle, particles: Particles, distance: number, own: boolean): void {
    this.tick++;
    this.prevPower = this.power;
    this.prevFlame = this.flame;
    this.flicker = 0.86 + Math.random() * 0.28;
    if (!v.present) {
      this.reset();
      return;
    }
    this.waking = v.awake && !this.wasAwake ? WAKE_STEPS : Math.max(0, this.waking - 1);
    this.wasAwake = v.awake;
    this.flame = v.speed * FLAME_PER_SPEED;
    const target = v.boosting ? 1.9 : v.thrust > 0 ? 0.55 + 0.45 * Math.min(1, v.thrust / 0.5) : 0.3;
    this.power += (target - this.power) * (target > this.power ? 0.35 : 0.14);
    this.heat += ((v.boosting ? 1 : 0) - this.heat) * (v.boosting ? 0.4 : 0.08);
    // El resplandor, toda la zona; las chispas que se absorben, solo mientras entra energía.
    this.charge += ((v.onPit ? 1 : 0) - this.charge) * 0.18;
    this.strike = v.attack !== 'none' ? 1 : Math.max(0, this.strike - 0.09);
    this.recordTrails(v);
    this.overcharge.step(v);

    if (distance < DETAIL_DISTANCE) {
      if (this.waking === WAKE_STEPS) this.liftOff(v, particles, own);
      if (this.overcharge.ignited) this.ignite(v, particles);
      if (v.boosting) this.boostStream(v, particles);
      if (v.recharging) this.absorb(v, particles);
      this.slide(v, particles);
      this.land(v, particles);
      if (v.launching && !this.wasLaunching) this.launch(v, particles);
      // De los rivales basta una bocanada de cada dos.
      if (this.dusty && (own || this.tick % 2 === 0)) this.raiseDust(v, particles);
      if (v.ground && (own || this.tick % 2 === 0)) this.spray(v, v.ground, particles);
      if (v.attack === 'spin') this.swirlSparks(v, particles);
      if (v.status === 'spinningOut') this.burn(v, particles, 1);
      else if (v.energy < v.stats.maxEnergy * 0.2 && this.tick % 4 === 0) this.burn(v, particles, 0.45);
    }
    this.wasAirborne = v.airborne;
    this.wasLaunching = v.launching;
    this.flight = v.airborne ? this.flight + 1 : 0;
    this.fallSpeed = -v.vel.dot(v.surface.basis.up);
  }

  /** @param distance desde la cámara */
  draw(batch: SpriteBatch, view: ShipView, v: Vehicle, distance: number, t: number): void {
    if (!v.present) return;
    if (this.waking > 0 && distance < FULL_DRAW_DISTANCE) this.drawWake(batch, view, v, t);
    // Los motores crecen con la nave según se eleva (racer.c, el tamaño de los resplandores por la altura).
    const { lit: rise } = v;
    if (rise === 0) return;
    const power = lerp(this.prevPower, this.power, t) * this.flicker * rise;
    const color = mix(this.ion, this.overcharge.tone.glow, this.heat);
    if (distance > FULL_DRAW_DISTANCE) {
      const { y, z, halfWidth } = this.halo;
      view.toWorld(0, y, z + 0.6, this.at);
      batch.billboard(SPRITE.glow, this.at, halfWidth * (1.3 + 3.2 * this.heat) * rise, color, Math.min(1, 0.5 + 0.4 * power), 0.7);
      return;
    }
    const { forward, up, left } = view.basis;
    this.back.copy(forward).scale(-1);

    this.drawTrails(batch, view, color, distance > FINE_TRAIL_DISTANCE ? 3 : 1, t);
    this.drawGround(batch, view, v, color, power);
    const { bar, rotors, arc } = this.design, flame = lerp(this.prevFlame, this.flame, t) * (1 + 0.2 * (this.flicker - 1));
    if (bar) this.drawEngineBar(bar, batch, view, color, power, flame, rise);
    if (rotors) this.drawRotors(rotors, batch, view, color, power);
    if (arc && rise > 0.5) this.drawArc(arc, batch, view, color, power);
    // Las luces se suman: sin este reparto, una nave de toberas grandes quema la imagen y se tapa a sí misma.
    const { nozzles } = this.design, lit = Math.min(1, power);
    const share = Math.min(1, (REFERENCE_RADIUS * this.size) / nozzles.reduce((sum, n) => sum + n.radius, 0));
    for (const n of nozzles) {
      view.toWorld(n.x, n.y, n.z - 1, this.at);
      view.toWorld(n.x, n.y, n.z + 30, this.to);
      this.back.subVectors(this.to, this.at).normalize();
      // Llama, disco incandescente en la boca y resplandor alrededor.
      const radius = n.radius * rise, reach = radius * FLAME_IDLE + flame;
      if (n.wide) {
        this.drawSlit(n, n.wide * rise, reach, batch, view, color, lit);
        continue;
      }
      const wide = Math.max(FLAME_WIDTH * this.size * rise, radius * 1.25);
      this.to.copy(this.at).addScaled(this.back, reach);
      batch.strip(SPRITE.flame, this.at, this.to, wide, color, (0.62 + 0.3 * lit) * lerp(1, 0.85, this.heat), this.core);
      // Un velo más ancho y algo más corto, que le quita el filo de recorte.
      this.to.copy(this.at).addScaled(this.back, reach * 0.86);
      batch.strip(SPRITE.ion, this.at, this.to, wide * 2, color, 0.24 + 0.16 * lit, 0.1);
      batch.billboard(SPRITE.glow, this.at, radius * (1.8 + 0.4 * lit), color, 0.5 + 0.4 * lit, this.core);
      batch.billboard(SPRITE.glow, this.at, radius * (3.4 + 1.6 * lit), color, (0.22 + 0.1 * lit) * share, 0.1);
    }

    this.overcharge.draw(batch, view, v, this.design, distance, share);
    if (this.charge > 0.02) this.drawCharge(batch, view, v);
    if (this.strike > 0) {
      if (v.attack === 'spin' || Math.abs(v.spinAngle) > 0) this.drawSwirl(batch, view, v);
      else this.drawSlash(batch, v, up, left, forward, view.pos);
    }
  }

  /**
   * Halo de popa: una banda de luz continua de lado a lado, la estela ancha que desprende y un
   * destello horizontal. Es lo que más se ve de la nave desde la cámara de persecución.
   */
  private drawEngineBar({ y, z, halfWidth, halfHeight }: EngineBar, batch: SpriteBatch, view: ShipView, color: Tint, power: number, flame: number, rise: number): void {
    const { heat } = this, lit = Math.min(1, 0.35 + 0.65 * power) * rise;
    view.toWorld(0, y, z + 0.6, this.at);
    view.toWorld(halfWidth, y, z + 0.6, this.a);
    view.toWorld(0, y + halfHeight, z + 0.6, this.b);
    this.a.addScaled(this.at, -1);
    this.b.addScaled(this.at, -1);
    // Estela: sale de la banda con todo su ancho y se pierde hacia atrás.
    view.toWorld(0, y, z + 30, this.to);
    this.back.subVectors(this.to, this.at).normalize();
    const reach = 10 * this.size * rise + flame;
    this.to.copy(this.at).addScaled(this.back, reach);
    this.ground.copy(this.back).scale(reach / 2);
    this.to.copy(this.at).addScaled(this.back, reach / 2);
    batch.quad(SPRITE.ion, this.to, this.wide.copy(this.a).scale(1.75), this.ground, color, lit * (0.34 + 0.06 * heat), 0.3);
    // La banda: el sprite tiene el núcleo en el 62 % central de su ancho.
    batch.quad(SPRITE.bar, this.at, this.wide.copy(this.a).scale(1.5), this.tall.copy(this.b).scale(5.2 + 1.5 * heat), color, lit * lerp(1, 0.85, heat), this.core);
    batch.billboard(SPRITE.glow, this.at, halfWidth * (2.1 + 0.6 * lit + 0.45 * heat), color, 0.14 + 0.08 * lit, 0);
    batch.horizontal(SPRITE.streak, this.at, halfWidth * (3 + 1.6 * power + 2.8 * heat), halfWidth * (0.9 + 0.3 * heat), color, lit * (0.4 + 0.25 * heat), this.core);
  }

  /** Encendido: el aire que la levanta sale por debajo en corona y arrastra el polvo de la pista. */
  private liftOff(v: Vehicle, particles: Particles, own: boolean): void {
    const { left, forward, up } = v.surface.basis, count = own ? 26 : 10;
    this.floorAt(v);
    for (let i = 0; i < count; i++) {
      const angle = ((i + Math.random()) / count) * Math.PI * 2, speed = 1.6 + Math.random() * 1.6, puff = i % 2 === 0;
      this.a.copy(left).scale(Math.cos(angle) * speed).addScaled(forward, Math.sin(angle) * speed * 1.3).addScaled(up, puff ? 0.12 : 0.5 + Math.random() * 1.1);
      this.at.copy(this.ground).addScaled(this.a, 9 * this.size).addScaled(up, 1.5);
      particles.emit(this.at, this.a, v.vel, puff
        ? { kind: SPRITE.smoke, ramp: 'frost', span: 26 + Math.random() * 16, size: 5 * this.size, grow: 22 * this.size, alpha: 0.26, drag: 0.93, opaque: 0.5, heat: 0, roll: (Math.random() - 0.5) * 0.06 }
        : { ramp: 'drift', span: 14 + Math.random() * 12, size: 1, streak: 1.8, drag: 0.94, gravity: 0.08 }, { up, at: this.ground });
    }
  }

  /** Luz bajo la panza al encenderse, que se apaga despacio, y un aro que se abre a ras de suelo. */
  private drawWake(batch: SpriteBatch, view: ShipView, v: Vehicle, t: number): void {
    const { left, forward } = view.basis, spent = WAKE_STEPS - this.waking + t, fade = Math.max(0, 1 - spent / WAKE_STEPS) ** 2;
    this.ground.copy(view.pos).addScaled(v.surface.basis.up, 1.5 - Math.max(0, v.height));
    batch.quad(SPRITE.glow, this.ground, this.a.copy(left).scale(58 * this.size), this.b.copy(forward).scale(76 * this.size), WAKE, 0.95 * fade, 0.25);
    batch.quad(SPRITE.glow, this.ground, this.a.scale(1.9), this.b.scale(1.8), WAKE, 0.34 * fade, 0);
    const k = spent / WAKE_RING_STEPS;
    if (k >= 1) return;
    const r = lerp(24, 92, 1 - (1 - k) ** 2) * this.size;
    batch.quad(SPRITE.ring, this.ground, this.a.copy(left).scale(r), this.b.copy(forward).scale(r * 1.2), WAKE, 0.8 * (1 - k) ** 1.5, 0.6);
  }

  /** Escape en ranura: lámina de luz ancha y fina. */
  private drawSlit(n: Nozzle, wide: number, reach: number, batch: SpriteBatch, view: ShipView, color: Tint, lit: number): void {
    view.toWorld(n.x + wide, n.y, n.z - 1, this.a);
    this.a.addScaled(this.at, -1);
    this.to.copy(this.at).addScaled(this.back, reach / 2);
    this.b.copy(this.back).scale(reach / 2);
    batch.quad(SPRITE.flame, this.to, this.wide.copy(this.a).scale(1.25), this.b, color, (0.5 + 0.3 * lit) * lerp(1, 0.85, this.heat), 0.9);
    view.toWorld(n.x, n.y + n.radius, n.z - 1, this.b);
    this.b.addScaled(this.at, -1);
    batch.quad(SPRITE.bar, this.at, this.wide.copy(this.a).scale(1.6), this.tall.copy(this.b).scale(4 + 2 * this.heat), color, 0.55 + 0.45 * lit, this.core);
    batch.billboard(SPRITE.glow, this.at, wide * (2.1 + 0.8 * lit), color, 0.16 + 0.08 * lit, 0.1);
  }

  /** Rotores: aro de luz que late y disco tenue de aire ionizado debajo. */
  private drawRotors({ x, y, z, radius, tilt }: RotorGlow, batch: SpriteBatch, view: ShipView, color: Tint, power: number): void {
    const c = Math.cos(tilt), s = Math.sin(tilt), lit = Math.min(1.3, power);
    for (const side of [1, -1]) {
      view.toWorld(side * x, y, z, this.at);
      view.toWorld(side * (x + c), y + s, z, this.a);
      view.toWorld(side * x, y, z + 1, this.b);
      this.a.addScaled(this.at, -1);
      this.b.addScaled(this.at, -1);
      // El anillo del sprite está al 80 % de su radio.
      const ring = radius * (1.25 + 0.03 * Math.sin(this.tick * 0.9));
      batch.quad(SPRITE.ring, this.at, this.wide.copy(this.a).scale(ring), this.tall.copy(this.b).scale(ring), color, 0.35 + 0.5 * lit, 0.9);
      batch.quad(SPRITE.glow, this.at, this.wide.copy(this.a).scale(radius * 1.15), this.tall.copy(this.b).scale(radius * 1.15), color, 0.22 + 0.3 * lit, 0.4);
      // Aspa de luz que gira tan deprisa que se ve a saltos.
      const turn = this.tick * 1.1 * side, u = Math.cos(turn) * radius, w = Math.sin(turn) * radius;
      this.to.copy(this.at).addScaled(this.a, u).addScaled(this.b, w);
      this.ground.copy(this.at).addScaled(this.a, -u).addScaled(this.b, -w);
      batch.strip(SPRITE.beam, this.ground, this.to, 1.6 * this.size, color, 0.3 + 0.3 * lit, 0.8);
    }
  }

  /** Arco eléctrico entre las dos turbinas: cambia de forma en cada paso. */
  private drawArc({ x, y, z }: EnergyArc, batch: SpriteBatch, view: ShipView, color: Tint, power: number): void {
    const segments = 7, lit = Math.min(1.2, 0.5 + 0.5 * power);
    for (const spread of [1.1 * this.size, 2.2 * this.size]) {
      view.toWorld(-x, y, z, this.at);
      for (let i = 1; i <= segments; i++) {
        // Ruido repetible: la misma forma en todos los dibujos de un mismo paso.
        const noise = (k: number): number => { const n = Math.sin(this.tick * 12.9898 + i * 78.233 + k * 37.719 + spread * 11) * 43758.5453; return (n - Math.floor(n)) * 2 - 1; };
        const free = i < segments ? spread : 0, faint = spread > 2 * this.size;
        view.toWorld(lerp(-x, x, i / segments), y + noise(1) * free, z + noise(2) * free, this.to);
        batch.strip(SPRITE.beam, this.at, this.to, (faint ? 0.8 : 1.3) * this.size, color, lit * (faint ? 0.55 : 0.95), 1);
        this.at.copy(this.to);
      }
    }
    for (const side of [1, -1]) {
      view.toWorld(side * x, y, z, this.at);
      batch.billboard(SPRITE.glow, this.at, 4.5 * this.size * this.flicker, color, 0.7 * lit, 1);
    }
    view.toWorld(0, y, z, this.at);
    batch.horizontal(SPRITE.glow, this.at, x * 1.6, 5 * this.size, color, 0.22 * lit, 0.2);
  }

  /** Guarda por dónde han pasado las toberas exteriores. */
  private recordTrails(v: Vehicle): void {
    this.design.nozzles.slice(0, TRAILS).forEach(({ x, y, z }, i) => {
      const trail = this.trails[i], last = trail[TRAIL_STEPS - 1];
      for (let k = TRAIL_STEPS - 1; k > 0; k--) trail[k] = trail[k - 1];
      trail[0] = last.copy(v.pos).addScaled(v.basis.left, -x).addScaled(v.basis.up, y).addScaled(v.basis.forward, -z);
    });
    this.trailLength = Math.min(TRAIL_STEPS, this.trailLength + 1);
  }

  private drawTrails(batch: SpriteBatch, view: ShipView, color: Tint, stride: number, t: number): void {
    const reach = Math.min(this.trailLength - 1, Math.round(lerp(9, TRAIL_STEPS - 1, this.heat)));
    const strength = clamp(this.power, 0, 1) * lerp(0.16, 0.34, this.heat);
    this.design.nozzles.slice(0, TRAILS).forEach(({ x, y, z, radius }, i) => {
      view.toWorld(x, y, z, this.at);
      for (let k = stride; k <= reach; k += stride) {
        this.to.copy(this.trails[i][k]);
        const fade = 1 - (k - stride + t) / (reach + 1);
        batch.strip(SPRITE.beam, this.at, this.to, radius * (0.5 + 0.5 * fade) * (1 + 0.6 * this.heat), color, strength * fade * fade, 0.6 * fade);
        this.at.copy(this.to);
      }
    });
  }

  /** Luz de los motores sobre el asfalto. */
  private drawGround(batch: SpriteBatch, view: ShipView, v: Vehicle, color: Tint, power: number): void {
    if (v.status === 'falling' || v.aloft || v.height > 160 || v.height < -1) return;
    const { up } = v.surface.basis;
    const near = 1 / (1 + v.height * 0.03);
    this.ground.copy(view.pos).addScaled(up, 2 - Math.max(0, v.height)).addScaled(view.basis.forward, (-48 - 18 * power) * this.size);
    this.a.copy(view.basis.left).scale((52 + 14 * power) * this.size);
    this.b.copy(view.basis.forward).scale((62 + 34 * power) * this.size);
    batch.quad(SPRITE.glow, this.ground, this.a, this.b, color, near * (0.16 + 0.22 * Math.min(1.2, power)), 0);
    if (this.neon) {
      this.to.copy(view.pos).addScaled(up, 1.6 - Math.max(0, v.height));
      batch.quad(SPRITE.glow, this.to, this.wide.copy(view.basis.left).scale(58 * this.size), this.tall.copy(view.basis.forward).scale(70 * this.size), this.neon, near * v.lit * 0.75, 0.12);
    }
    if (this.heat < 0.03) return;
    // En plena sobrecarga la luz inunda la pista alrededor de la nave.
    this.ground.addScaled(view.basis.forward, 30 * this.size);
    batch.quad(SPRITE.glow, this.ground, this.a.scale(2.2), this.b.scale(1.8), color, near * this.heat * 0.36 * this.flicker, 0);
  }

  private ignite(v: Vehicle, particles: Particles): void {
    const { ramp } = this.overcharge.tone;
    this.overcharge.ignite(v, particles);
    for (let i = 0; i < 46; i++) this.fromNozzle(v, particles, 9, 7, { ramp, span: 14 + Math.random() * 18, size: 2, streak: 2.2, drag: 0.94 });
  }

  private boostStream(v: Vehicle, particles: Particles): void {
    const { ramp } = this.overcharge.tone;
    for (let i = 0; i < 3; i++) this.fromNozzle(v, particles, 8, 2.6, { ramp, span: 10 + Math.random() * 12, size: 1.5, streak: 2, drag: 0.97 });
    this.overcharge.shed(v, particles);
  }

  /** Chispa que sale por una tobera hacia atrás, dispersa. */
  private fromNozzle(v: Vehicle, particles: Particles, speed: number, spread: number, look: Parameters<Particles['emit']>[3]): void {
    const { nozzles } = this.design, n = nozzles[Math.floor(Math.random() * nozzles.length)];
    const { forward, up, left } = v.basis;
    this.at.copy(v.pos).addScaled(left, -n.x).addScaled(up, n.y).addScaled(forward, -n.z - 4);
    this.a.copy(forward).scale(-speed * (0.5 + Math.random()))
      .addScaled(left, (Math.random() - 0.5) * 2 * spread).addScaled(up, (Math.random() - 0.3) * spread);
    particles.emit(this.at, this.a, v.vel, look, { up: v.surface.basis.up, at: this.floorAt(v) });
  }

  private floorAt(v: Vehicle): Vec3 {
    return this.ground.copy(v.pos).addScaled(v.surface.basis.up, -Math.max(0, v.height));
  }

  /** Recarga: motas que suben del suelo y entran en espiral en la nave. */
  private absorb(v: Vehicle, particles: Particles): void {
    const { up, left, forward } = v.surface.basis;
    this.floorAt(v);
    for (let i = 0; i < 3; i++) {
      const angle = Math.random() * Math.PI * 2, r = (48 + Math.random() * 34) * this.size, life = 16;
      this.at.copy(this.ground).addScaled(left, Math.cos(angle) * r).addScaled(forward, Math.sin(angle) * r).addScaled(up, 1);
      // Llega al casco justo al apagarse, girando un poco a su alrededor.
      this.a.subVectors(v.pos, this.at).scale(1.15 / life)
        .addScaled(left, -Math.sin(angle) * 1.6).addScaled(forward, Math.cos(angle) * 1.6).addScaled(up, 0.6);
      particles.emit(this.at, this.a, v.vel, { ramp: 'energy', span: life, size: 2.3, grow: 1, streak: 3.2, drag: 1 });
    }
    if (this.tick % 9 === 0) {
      this.at.copy(this.ground).addScaled(up, 6);
      particles.emit(this.at, this.a.copy(up).scale(1.4), v.vel, { kind: SPRITE.glow, ramp: 'energy', span: 14, size: 34 * this.size, grow: 8, alpha: 0.4, drag: 1 });
    }
  }

  private drawCharge(batch: SpriteBatch, view: ShipView, v: Vehicle): void {
    const { up } = v.surface.basis, { left, forward } = view.basis;
    this.ground.copy(view.pos).addScaled(up, 2.5 - Math.max(0, v.height));
    // Dos anillos que suben del suelo y se cierran sobre el casco.
    for (let i = 0; i < 2; i++) {
      const k = (this.tick / 26 + i / 2) % 1, r = lerp(74, 34, k) * this.size;
      this.at.copy(this.ground).addScaled(up, k * 30 * this.size);
      batch.quad(SPRITE.ring, this.at, this.a.copy(left).scale(r), this.b.copy(forward).scale(r), PIT, this.charge * Math.sin(k * Math.PI) * 0.95, 0.7);
    }
    batch.quad(SPRITE.glow, this.ground, this.a.copy(left).scale(95 * this.size), this.b.copy(forward).scale(105 * this.size), PIT, this.charge * 0.24, 0);
    batch.billboard(SPRITE.glow, view.pos, 46 * this.size, PIT, this.charge * (0.1 + 0.05 * Math.sin(this.tick * 0.5)), 0);
  }

  /** Derrape: el costado que empuja contra el aire desprende chispas frías. */
  private slide(v: Vehicle, particles: Particles): void {
    const slip = Math.abs(v.localLateral);
    if (v.gripping || v.airborne || v.attack !== 'none' || slip < 5) return;
    const side = Math.sign(v.localLateral), { left, forward, up } = v.basis;
    const count = slip > 11 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      this.at.copy(v.pos).addScaled(left, side * (20 + Math.random() * 10) * this.size).addScaled(forward, (Math.random() * 44 - 30) * this.size).addScaled(up, -8);
      this.a.copy(left).scale(-side * (1 + Math.random() * 3)).addScaled(up, 0.8 + Math.random() * 2.4).addScaled(forward, -5 - Math.random() * 5);
      particles.emit(this.at, this.a, v.vel, { ramp: 'drift', span: 12 + Math.random() * 10, size: 1.1, streak: 2.4, alpha: 0.85, gravity: 0.15 },
        { up: v.surface.basis.up, at: this.floorAt(v) });
    }
  }

  /** Aterrizaje: aro de aire sobre el asfalto y chispas, según la fuerza del golpe. */
  private land(v: Vehicle, particles: Particles): void {
    if (!this.wasAirborne || v.airborne || v.status !== 'racing') return;
    if (this.dusty && this.flight > DUST_FLIGHT) {
      this.floorAt(v);
      this.dustRing(v, particles, clamp(this.fallSpeed / 9, 0.45, 1));
    }
    if (this.fallSpeed < 3) return;
    const force = clamp(this.fallSpeed / 14, 0.2, 1), { up, left, forward } = v.surface.basis;
    this.floorAt(v);
    const count = Math.round(10 + 26 * force);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2, speed = (3 + Math.random() * 6) * (0.6 + force);
      this.a.copy(left).scale(Math.cos(angle) * speed).addScaled(forward, Math.sin(angle) * speed).addScaled(up, Math.random() * 2.5 * force);
      particles.emit(this.ground, this.a, v.vel, { ramp: i % 3 ? 'drift' : 'metal', span: 10 + Math.random() * 12, size: 1.4, streak: 2, drag: 0.9, gravity: 0.25 }, { up, at: this.ground });
    }
  }

  /** Una banda de salto dispara la nave: corona de luz verde que se queda abajo. */
  private launch(v: Vehicle, particles: Particles): void {
    const { left, forward, up } = v.surface.basis;
    this.floorAt(v);
    this.wake.copy(v.vel).scale(0.55);
    for (let i = 0; i < LAUNCH_SPARKS; i++) {
      const angle = ((i + Math.random()) / LAUNCH_SPARKS) * Math.PI * 2, speed = 4 + Math.random() * 7;
      this.a.copy(left).scale(Math.cos(angle) * speed).addScaled(forward, Math.sin(angle) * speed).addScaled(up, 2 + Math.random() * 7);
      this.at.copy(this.ground).addScaled(this.a, 1.5).addScaled(up, 4);
      const puff = i % 3 === 0;
      particles.emit(this.at, this.a, this.wake, puff
        ? { kind: SPRITE.smoke, ramp: 'leap', span: 20 + Math.random() * 10, size: 12, grow: 46, alpha: 0.5, drag: 0.94 }
        : { ramp: 'leap', span: 16 + Math.random() * 14, size: 1.8, streak: 2.2, drag: 0.95, gravity: 0.2 });
    }
  }

  /** Dos penachos de arena que se abren a los costados y quedan atrás: nunca delante de la trazada. Al derrapar, más. */
  private raiseDust(v: Vehicle, particles: Particles): void {
    const pace = clamp((v.kmh - DUST_FROM) / (DUST_FULL - DUST_FROM), 0, 1.2);
    if (v.airborne || v.status !== 'racing' || pace === 0) return;
    const { left, forward, up } = v.surface.basis, slip = clamp(Math.abs(v.localLateral) / 12, 0, 1);
    this.floorAt(v);
    this.wake.copy(v.vel).scale(0.72);
    for (const side of [1, -1]) {
      const out = (0.8 + Math.random() * 1.6) * (1 + 1.2 * slip);
      this.at.copy(this.ground).addScaled(left, side * (20 + Math.random() * 8) * this.size).addScaled(forward, (-22 - Math.random() * 26) * this.size).addScaled(up, 2);
      this.a.copy(left).scale(side * out).addScaled(up, 0.35 + Math.random() * 0.75);
      particles.emit(this.at, this.a, this.wake, {
        kind: Math.random() < 0.6 ? SPRITE.smoke : SPRITE.billow, ramp: 'dust', span: 26 + Math.random() * 16, size: 6, grow: (24 + 28 * pace) * (0.8 + Math.random() * 0.5) * (1 + 0.35 * slip),
        alpha: (0.26 + 0.3 * pace) * (1 + 0.3 * slip), drag: 0.97, opaque: 0.85, heat: 0, roll: (Math.random() - 0.5) * 0.09,
      });
    }
  }

  /** Lo que levanta la nave del suelo especial: escarcha y esquirlas del hielo, salpicaduras y pegotes del barro. */
  private spray(v: Vehicle, ground: GroundKind, particles: Particles): void {
    const pace = clamp(v.kmh / SPRAY_FULL, 0, 1.2);
    if (v.status !== 'racing' || pace < 0.12) return;
    const { left, forward, up } = v.surface.basis, slip = clamp(Math.abs(v.localLateral) / 12, 0, 1), icy = ground === 'ice';
    this.floorAt(v);
    const floor = { up, at: this.ground };
    for (const side of [1, -1]) {
      // Nube baja que se queda atrás. Sobre el hielo crece cuando la nave va cruzada.
      const push = icy ? 0.35 + 0.65 * slip : 1;
      this.wake.copy(v.vel).scale(icy ? 0.78 : 0.82);
      this.at.copy(this.ground).addScaled(left, side * (18 + Math.random() * 10) * this.size).addScaled(forward, (-16 - Math.random() * 28) * this.size).addScaled(up, 2);
      this.a.copy(left).scale(side * (0.9 + Math.random() * 1.8) * (0.6 + push)).addScaled(up, 0.4 + Math.random() * (icy ? 0.6 : 1.3));
      particles.emit(this.at, this.a, this.wake, {
        kind: icy ? SPRITE.smoke : SPRITE.billow, ramp: icy ? 'frost' : 'mud', span: (icy ? 20 : 15) + Math.random() * 12, size: 5,
        grow: (icy ? 26 : 20) * (0.5 + 0.7 * pace) * (0.8 + Math.random() * 0.5) * (0.7 + 0.5 * push),
        alpha: (icy ? 0.22 + 0.3 * push : 0.75) * Math.min(1, pace), drag: 0.96, opaque: icy ? 0.4 : 1, heat: 0, roll: (Math.random() - 0.5) * 0.1,
      });
      // Esquirlas o pegotes, que suben, caen y rebotan una vez.
      if (icy && Math.random() > 0.25 + 0.75 * slip) continue;
      this.wake.copy(v.vel).scale(0.86);
      this.a.copy(left).scale(side * (1.5 + Math.random() * 4)).addScaled(up, 2 + Math.random() * 3.6 * pace).addScaled(forward, -Math.random() * 3);
      particles.emit(this.at, this.a, this.wake, {
        kind: icy ? SPRITE.glow : SPRITE.smoke, ramp: icy ? 'frost' : 'mud', span: 22 + Math.random() * 12, size: icy ? 1 + Math.random() * 1.4 : 2.4 + Math.random() * 3.6,
        grow: icy ? 0.6 : 3, alpha: icy ? 0.9 : 1, drag: 0.985, gravity: 0.3, opaque: icy ? 0.2 : 1,
      }, floor);
    }
  }

  /** Al caer tras un salto la arena sale despedida en corona, a ras de suelo. */
  private dustRing(v: Vehicle, particles: Particles, force: number): void {
    const { left, forward, up } = v.surface.basis, count = Math.round(12 + 12 * force);
    this.wake.copy(v.vel).scale(0.9);
    for (let i = 0; i < count; i++) {
      const angle = ((i + Math.random() * 0.7) / count) * Math.PI * 2, speed = (3.5 + Math.random() * 3) * (0.6 + 0.6 * force);
      this.a.copy(left).scale(Math.cos(angle) * speed).addScaled(forward, Math.sin(angle) * speed).addScaled(up, 0.5 + Math.random() * 1.3 * force);
      this.at.copy(this.ground).addScaled(this.a, 3).addScaled(up, 3);
      particles.emit(this.at, this.a, this.wake, {
        kind: SPRITE.billow, ramp: 'dust', span: 30 + Math.random() * 16, size: 10, grow: (42 + 40 * force) * (0.8 + Math.random() * 0.4),
        alpha: 0.45 + 0.35 * force, drag: 0.94, opaque: 0.85, heat: 0, roll: (Math.random() - 0.5) * 0.08,
      });
    }
  }

  private swirlSparks(v: Vehicle, particles: Particles): void {
    const { left, forward, up } = v.basis;
    for (let i = 0; i < 2; i++) {
      const angle = v.spinAngle + i * Math.PI + Math.random() * 0.6;
      this.at.copy(v.pos).addScaled(left, Math.cos(angle) * 38 * this.size).addScaled(forward, Math.sin(angle) * 38 * this.size);
      this.a.copy(left).scale(-Math.sin(angle) * 6 * v.attackDir).addScaled(forward, Math.cos(angle) * 6 * v.attackDir).addScaled(up, Math.random() * 1.5);
      particles.emit(this.at, this.a, v.vel, { ramp: 'metal', span: 12, size: 1.3, streak: 2 });
    }
  }

  /** Humo y llamas de una nave tocada o a punto de explotar. */
  private burn(v: Vehicle, particles: Particles, force: number): void {
    const { up, forward, left } = v.basis;
    this.at.copy(v.pos).addScaled(forward, (-14 + Math.random() * 10) * this.size).addScaled(left, (Math.random() - 0.5) * 24 * this.size).addScaled(up, 5);
    this.a.copy(up).scale(1 + Math.random() * 1.4).addScaled(forward, -4 - Math.random() * 3);
    particles.emit(this.at, this.a, v.vel, { kind: SPRITE.smoke, ramp: 'smoke', span: 24, size: 9 * this.size, grow: 34 * this.size, alpha: 0.7 * force, opaque: 1, drag: 0.97 });
    if (Math.random() > force) return;
    particles.emit(this.at, this.a, v.vel, { kind: SPRITE.smoke, ramp: 'fire', span: 13, size: 8 * this.size, grow: 16 * this.size, alpha: 0.9, drag: 0.97 });
    this.a.addScaled(left, (Math.random() - 0.5) * 12).addScaled(up, Math.random() * 5);
    particles.emit(this.at, this.a, v.vel, { ramp: 'metal', span: 16, size: 1.1, streak: 2, gravity: 0.3 }, { up: v.surface.basis.up, at: this.floorAt(v) });
  }

  /** Golpe lateral: filo de luz en el costado que ataca y chorro de empuje en el contrario. */
  private drawSlash(batch: SpriteBatch, v: Vehicle, up: Vec3, left: Vec3, forward: Vec3, pos: Vec3): void {
    const { attackDir: dir } = v, k = this.strike;
    this.at.copy(pos).addScaled(left, dir * 16 * this.size).addScaled(up, 3);
    for (const [scale, alpha, heat] of [[1, 0.95, 1], [1.35, 0.4, 0.2]] as const) {
      batch.quad(SPRITE.slash, this.at, this.a.copy(left).scale(dir * 44 * scale * this.size), this.b.copy(forward).scale(58 * scale * this.size), STRIKE, k * alpha, heat);
    }
    batch.billboard(SPRITE.glow, this.at, 58 * this.size, STRIKE, k * 0.4, 0);
    if (v.attack !== 'side') return;
    this.at.copy(pos).addScaled(left, -dir * 20 * this.size);
    this.to.copy(this.at).addScaled(left, -dir * 78 * this.size * this.flicker).addScaled(forward, -22 * this.size);
    batch.strip(SPRITE.plume, this.at, this.to, 11 * this.size, STRIKE, 0.95, 0.9);
  }

  /** Giro: tres medias lunas que rodean la nave, con el rastro de la vuelta. */
  private drawSwirl(batch: SpriteBatch, view: ShipView, v: Vehicle): void {
    const { left, forward, up } = view.basis;
    const speed = clamp(C.SPIN_RATE > 0 ? Math.abs(view.spinSpeed) / C.SPIN_RATE : 1, 0.25, 1);
    this.at.copy(view.pos).addScaled(up, 2);
    for (let i = 0; i < 3; i++) {
      const angle = view.spinAngle * v.attackDir + (i * Math.PI * 2) / 3;
      const c = Math.cos(angle), s = Math.sin(angle) * v.attackDir;
      this.a.set(0, 0, 0).addScaled(left, c).addScaled(forward, s).scale(56 * this.size);
      this.b.set(0, 0, 0).addScaled(left, -s).addScaled(forward, c).scale(56 * this.size);
      batch.quad(SPRITE.slash, this.at, this.a, this.b, i === 0 ? STRIKE : SWIRL, this.strike * speed * 0.85, 0.9);
    }
    batch.quad(SPRITE.ring, this.at, this.a.copy(left).scale(60 * this.size), this.b.copy(forward).scale(60 * this.size), SWIRL, this.strike * 0.45 * speed, 0.5);
  }
}
