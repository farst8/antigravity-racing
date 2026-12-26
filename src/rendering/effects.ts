import * as THREE from 'three';
import { Vec3, clamp } from '../math/vec3';
import type { Spot } from './nearest';
import { nearest } from './nearest';
import type { Vehicle } from '../physics/vehicle';
import type { Theme } from './palette';
import { PALETTE } from './palette';
import type { ParticleLook, Ramp } from './particles';
import { Particles } from './particles';
import { ION_COLD, ION_WARM, ShipEffects } from './shipEffects';
import type { ShipLook } from './shipModel';
import { designOf, liveryOf, scaleOf } from './shipModel';
import type { ShipView } from './shipView';
import type { SpriteKind, Tint } from './spriteBatch';
import { SPRITE, SpriteBatch, tint } from './spriteBatch';

const DEBRIS = 110;
const SHOCKS = 8;
/** Hasta dónde deja una onda en el asfalto el encendido de un turbo. */
const SHOCK_DISTANCE = 900;
const SHOCK_HEIGHT = 60;
const WHITE = tint(0xffffff);
const UPWARD = new Vec3(0, 1, 0);

interface Debris { readonly pos: Vec3; readonly vel: Vec3; readonly axis: THREE.Vector3; angle: number; spin: number; size: number; life: number; span: number; floor: number; color: number }
interface Shock { readonly pos: Vec3; readonly wind: Vec3; readonly a: Vec3; readonly b: Vec3; life: number; span: number; size: number; kind: SpriteKind; color: Tint }
/** Superficie sobre la que ocurre algo: su vertical y un punto de ella. */
interface Ground { readonly up: Vec3; readonly at: Vec3 }

/** Reúne todos los efectos: los continuos de cada nave y los puntuales de choques y explosiones. */
export class Effects {
  readonly group = new THREE.Group();
  private readonly batch = new SpriteBatch();
  private readonly particles = new Particles();
  private readonly ships: readonly ShipEffects[];
  private readonly debrisMesh = new THREE.InstancedMesh(
    new THREE.TetrahedronGeometry(1), new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide }), DEBRIS);
  private readonly debris: readonly Debris[];
  private readonly shocks: readonly Shock[];
  /** Cuántas de las primeras naves llevan los jugadores. */
  private players = 1;
  private nextDebris = 0;
  private nextShock = 0;
  private readonly still = new Vec3();
  private readonly a = new Vec3();
  private readonly at = new Vec3();
  private readonly offset = new Vec3();
  private readonly matrix = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly position = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly color = new THREE.Color();

  /** @param dust quién levanta polvo, si la pista lo tiene */
  constructor(private readonly looks: readonly ShipLook[], dust: Theme['dust']) {
    this.ships = looks.map((look, i) => new ShipEffects(designOf(look), i === 0 ? ION_COLD : ION_WARM, dust === 'everyone' || (dust === 'rivals' && i > 0)));
    this.debris = Array.from({ length: DEBRIS }, (_, i) => {
      this.debrisMesh.setColorAt(i, this.color.set(PALETTE.metal));
      return { pos: new Vec3(), vel: new Vec3(), axis: new THREE.Vector3(1, 0, 0), angle: 0, spin: 0, size: 1, life: 0, span: 1, floor: 0, color: PALETTE.metal };
    });
    this.shocks = Array.from({ length: SHOCKS }, () => ({
      pos: new Vec3(), wind: new Vec3(), a: new Vec3(), b: new Vec3(), life: 0, span: 1, size: 1, kind: SPRITE.ring as SpriteKind, color: WHITE,
    }));
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.count = 0;
    this.group.add(this.debrisMesh, this.batch.mesh);
  }

  /** Tras cambiar el aspecto de una nave en `looks`. */
  refresh(ship: number): void { this.ships[ship].setDesign(designOf(this.looks[ship]), ship < this.players ? ION_COLD : ION_WARM, scaleOf(this.looks[ship])); }

  /** Las naves de los jugadores se distinguen por el color de sus motores. */
  setPlayers(count: number): void {
    this.players = count;
    this.ships.forEach((_, i) => this.refresh(i));
  }

  clear(): void {
    this.particles.clear();
    for (const d of this.debris) d.life = 0;
    for (const s of this.shocks) s.life = 0;
    for (const s of this.ships) s.reset();
  }

  /** Roce o choque contra la barrera: las chispas salen del costado que toca. */
  wall(v: Vehicle): void {
    const { up, left } = v.surface.basis, strength = clamp(v.wallHit / 11, 0.08, 1);
    this.at.copy(v.pos).addScaled(left, v.wallSide * 21).addScaled(up, -2);
    this.offset.copy(v.pos).addScaled(up, -Math.max(0, v.height));
    const count = Math.round(4 + 40 * strength);
    for (let i = 0; i < count; i++) {
      this.a.copy(left).scale(-v.wallSide * (1 + Math.random() * 11 * strength))
        .addScaled(up, Math.random() * (2 + 8 * strength)).addScaled(v.basis.forward, -Math.random() * (7 + 9 * strength));
      this.particles.emit(this.at, this.a, v.vel, { ramp: 'metal', span: 12 + Math.random() * 20, size: 0.9 + Math.random() * 0.9, streak: 2.1, gravity: 0.38, drag: 0.97 }, { up, at: this.offset });
    }
    this.particles.emit(this.at, this.still, v.vel, { kind: SPRITE.glow, ramp: 'metal', span: 6, size: 26 + 70 * strength, grow: 12, alpha: 0.5 + 0.4 * strength, drag: 1 });
    if (strength > 0.35) this.particles.emit(this.at, this.still, v.vel, { kind: SPRITE.flare, ramp: 'metal', span: 8, size: 60 + 90 * strength, grow: 20, drag: 1 });
  }

  /** Contacto entre naves; si es un ataque, es rojo, más grande y suelta piezas. */
  contact(pos: Vec3, vel: Vec3, strength: number, attack: boolean): void {
    const ramp: Ramp = attack ? 'strike' : 'metal', force = attack ? Math.max(0.6, strength) : strength;
    this.burst(pos, vel, Math.round(12 + 44 * force), 5 + 11 * force, ramp, 1.1 + force * 0.8);
    this.particles.emit(pos, this.still, vel, { kind: SPRITE.flare, ramp, span: 10, size: 70 + 130 * force, grow: 24, drag: 1 });
    this.particles.emit(pos, this.still, vel, { kind: SPRITE.glow, ramp, span: 9, size: 50 + 80 * force, grow: 20, alpha: 0.8, drag: 1 });
    if (!attack) return;
    this.particles.emit(pos, this.still, vel, { kind: SPRITE.ring, ramp, span: 15, size: 14, grow: 120, alpha: 0.9, drag: 1 });
    this.burst(pos, vel, 14, 7, 'metal', 1.2);
    for (let i = 0; i < 5; i++) this.shard(pos, vel, 7, PALETTE.metal, 1.5 + Math.random() * 2, 40);
  }

  /** Reventón de una parte de la nave antes de la explosión final: cada uno mayor que el anterior. */
  blast(pos: Vec3, vel: Vec3, ship: number, stage: number): void {
    const { hull, hullLight } = liveryOf(this.looks[ship]), size = 0.55 + 0.45 * stage;
    this.scatter(this.at, 16).addScaled(pos, 1);
    const at = this.at;
    this.particles.emit(at, this.still, vel, { kind: SPRITE.flare, ramp: 'fire', span: 8, size: 170 * size, grow: 40, drag: 1 });
    this.fireball(at, vel, Math.round(7 + 5 * stage), 20 * size, 5 * size, 26);
    this.burst(at, vel, Math.round(26 * size), 13, 'metal', 1.4);
    for (let i = 0; i < 5; i++) this.shard(at, vel, 10, i % 2 ? hull : hullLight, 2 + Math.random() * 3, 60);
  }

  /**
   * Explosión final por capas: fogonazo que ilumina la pista, bola de fuego que se enfría hasta hacerse humo, onda
   * a ras de suelo, chispas que rebotan, tizones que dejan rastro y chapa pintada.
   * @param scale tamaño: una lejana ha de ser mayor para verse; @param ground asfalto que hay debajo, si lo hay
   */
  explode(pos: Vec3, vel: Vec3, ship: number, scale = 1, ground?: Ground): void {
    const { hull, hullLight, accent } = liveryOf(this.looks[ship]);
    const paint = [hull, hullLight, accent, PALETTE.metalDark];
    this.offset.copy(vel).scale(0.55);
    const wind = this.offset;
    if (ground) {
      this.glare(ground, wind, 270 * scale, 24, SPRITE.glow, tint(0xff9a3c));
      this.glare(ground, wind, 430 * scale, 22, SPRITE.ring, tint(PALETTE.flame));
    } else {
      this.particles.emit(pos, this.still, wind, { kind: SPRITE.ring, ramp: 'fire', span: 22, size: 30 * scale, grow: 420 * scale, alpha: 0.7, drag: 1 });
    }
    this.particles.emit(pos, this.still, wind, { kind: SPRITE.flare, ramp: 'fire', span: 7, size: 210 * scale, grow: 60 * scale, alpha: 0.85, drag: 1 });
    this.particles.emit(pos, this.still, wind, { kind: SPRITE.glow, ramp: 'fire', span: 28, size: 100 * scale, grow: 210 * scale, alpha: 0.3, drag: 1 });
    // Primero la columna de humo, que queda detrás; después la bola de fuego.
    for (let i = 0; i < 16; i++) {
      this.scatter(this.a, 3.8 * scale);
      this.a.y = Math.abs(this.a.y) + 0.8 * scale;
      this.puff(pos, this.a, wind, { span: 90 + Math.random() * 100, size: 26 * scale, grow: (80 + Math.random() * 60) * scale, heat: 0.5, drag: 0.955, gravity: -0.03 });
    }
    this.fireball(pos, wind, 22, 34 * scale, 12.5 * scale, 44);
    // Lenguas que salen disparadas y arrastran su propio fuego.
    for (let j = 0; j < 7; j++) {
      this.scatter(this.at, 1);
      this.at.y = Math.abs(this.at.y) * 0.9 + 0.1;
      for (let i = 0; i < 5; i++) {
        this.a.copy(this.at).scale((9 + i * 4.2) * scale);
        this.puff(pos, this.a, wind, { span: 30 + i * 4, size: (9 - i) * scale, grow: (25 - i * 3) * scale, heat: 1, drag: 0.905, gravity: 0.1 });
      }
    }
    this.burst(pos, wind, 110, 23 * scale, 'fire', 1.9 * scale, ground);
    for (let i = 0; i < 40; i++) this.shard(pos, wind, 14 * scale, paint[i % paint.length], (1.6 + Math.random() * 5) * Math.sqrt(scale), 110);
  }

  /** Columna de agua donde cae una nave, con la onda que deja en la superficie. */
  splash(pos: Vec3): void {
    const water = { up: UPWARD, at: pos };
    this.glare(water, this.still, 900, 70, SPRITE.ring, tint(0x8fd6ea));
    this.glare(water, this.still, 520, 46, SPRITE.ring, tint(0xd8f4ff));
    for (let i = 0; i < 84; i++) {
      // Un chorro alto en el centro y una corona que se abre alrededor.
      const jet = i < 44, angle = Math.random() * Math.PI * 2, out = jet ? Math.random() * 4 : 7 + Math.random() * 9, rise = jet ? 16 + Math.random() * 26 : 9 + Math.random() * 13;
      this.offset.set(Math.cos(angle) * out, rise, Math.sin(angle) * out);
      this.particles.emit(pos, this.offset, this.still, {
        kind: SPRITE.glow, ramp: 'drift', span: 60 + Math.random() * 45, size: jet ? 60 : 34, grow: jet ? 210 : 110, alpha: 0.46, drag: 0.982, gravity: 0.5,
      });
    }
    this.burst(pos, this.still, 60, 30, 'drift', 2.4);
  }

  /** Una nave atraviesa una cascada: el agua revienta a su alrededor y sale despedida con ella. */
  douse(v: Vehicle): void {
    const { up, left, forward } = v.basis;
    for (let i = 0; i < 26; i++) {
      const angle = Math.random() * Math.PI * 2, out = 1.5 + Math.random() * 7;
      this.offset.copy(left).scale(Math.cos(angle) * out).addScaled(up, Math.abs(Math.sin(angle)) * out + 1);
      this.at.copy(v.pos).addScaled(this.offset, 3).addScaled(forward, 10 - Math.random() * 50);
      this.a.copy(v.vel).scale(0.12 + Math.random() * 0.55);
      if (i % 3 === 0) this.particles.emit(this.at, this.offset, this.a, { kind: SPRITE.glow, ramp: 'drift', span: 20 + Math.random() * 20, size: 9, grow: 34 + Math.random() * 30, alpha: 0.11, drag: 0.93, gravity: 0.1 });
      else this.particles.emit(this.at, this.offset, this.a, { kind: SPRITE.glow, ramp: 'drift', span: 26 + Math.random() * 26, size: 1.8 + Math.random() * 1.9, grow: 0.8, alpha: 0.85, drag: 0.98, gravity: 0.42 }, { up: v.surface.basis.up, at: v.surface.pos });
    }
  }

  /** Lo que sigue chorreando después. @param left lo mojada que va aún, de 1 a 0 */
  drip(v: Vehicle, left: number): void {
    if (Math.random() > left * 1.3) return;
    const { up, left: aside, forward } = v.basis;
    this.at.copy(v.pos).addScaled(aside, (Math.random() - 0.5) * 34).addScaled(forward, -14 - Math.random() * 10).addScaled(up, 2);
    this.offset.copy(aside).scale((Math.random() - 0.5) * 2.4).addScaled(up, 0.6 + Math.random() * 1.6);
    this.a.copy(v.vel).scale(0.55 + Math.random() * 0.3);
    this.particles.emit(this.at, this.offset, this.a, { kind: SPRITE.glow, ramp: 'drift', span: 16 + Math.random() * 16, size: 2 + Math.random() * 1.8, grow: 0.8, alpha: 0.85, drag: 0.98, gravity: 0.34 }, { up: v.surface.basis.up, at: v.surface.pos });
    if (Math.random() < left * 0.6) this.particles.emit(this.at, this.offset, this.a, { kind: SPRITE.glow, ramp: 'drift', span: 22, size: 7, grow: 34, alpha: 0.13 * left, drag: 0.95 });
  }

  /** Restos en llamas o humeando. @param size tamaño del trozo; @param fire fuego que le queda, de 0 a 1; @param tick reparte las bocanadas en el tiempo */
  smolder(pos: Vec3, up: Vec3, wind: Vec3, size: number, fire: number, tick: number): void {
    for (let n = fire > 0.5 ? 3 : fire > 0.2 || (fire > 0 && tick % 2 === 0) ? 1 : 0; n > 0; n--) {
      // Llamas sueltas por todo el trozo, que suben y se consumen enseguida.
      this.scatter(this.a, size * (0.2 + 0.5 * Math.random())).addScaled(pos, 1);
      this.at.copy(up).scale(0.7 + 1.1 * Math.random());
      this.puff(this.a, this.at, wind, { span: 10 + Math.random() * 14, size: size * 0.26, grow: size * (0.2 + 0.36 * fire * Math.random()), alpha: 0.74, heat: 0.75 + 0.35 * Math.random(), drag: 0.985, gravity: -0.02 });
    }
    if (fire > 0 && tick % 8 === 0) this.particles.emit(pos, this.still, wind, { kind: SPRITE.glow, ramp: 'fire', span: 12, size: size * 2.4, grow: size * 2, alpha: 0.26 * fire, drag: 1 });
    if (tick % (fire > 0.3 ? 4 : 7) === 0) {
      this.scatter(this.a, size * 0.25).addScaled(pos, 1).addScaled(up, size * 0.4);
      this.at.copy(up).scale(1.1 + Math.random() * 0.6);
      this.puff(this.a, this.at, wind, { span: 90 + Math.random() * 70, size: size * 0.6, grow: size * (2.4 + 1.4 * Math.random()), heat: 0.18 * fire, alpha: 0.7, drag: 0.985 });
    }
    if (fire > 0 && Math.random() < 0.12) this.burst(pos, wind, 5, 4, 'metal', 0.9);
  }

  /** Chapa arrastrada por el asfalto o contra un muro. @param along velocidad a lo largo de la pista */
  scrape(pos: Vec3, up: Vec3, forward: Vec3, along: number, force: number): void {
    this.at.copy(pos).addScaled(up, -3);
    this.a.copy(forward).scale(along * 0.55);
    this.offset.copy(this.a);
    this.burst(this.at, this.offset, Math.round(3 + 24 * force), 4 + 7 * force, 'metal', 1.1, { up, at: this.at });
    if (force > 0.5) this.particles.emit(this.at, this.still, this.offset, { kind: SPRITE.glow, ramp: 'metal', span: 6, size: 40 * force, grow: 14, alpha: 0.6, drag: 1 });
  }

  /** @param eyes desde dónde se mira: lejos de todas las cámaras se ahorra detalle */
  step(vehicles: readonly Vehicle[], eyes: readonly Spot[]): void {
    vehicles.forEach((v, i) => {
      const ship = this.ships[i], distance = nearest(v.pos, eyes);
      ship.step(v, this.particles, distance, i < this.players);
      if (ship.overcharge.ignited && distance < SHOCK_DISTANCE && v.height < SHOCK_HEIGHT) {
        this.offset.copy(v.pos).addScaled(v.surface.basis.up, -Math.max(0, v.height));
        this.glare({ up: v.surface.basis.up, at: this.offset }, v.vel, 265, 22, SPRITE.ring, ship.overcharge.tone.glow);
      }
    });
    this.particles.step();
    for (const d of this.debris) {
      if (d.life <= 0) continue;
      d.life--;
      d.vel.y -= 0.5;
      d.vel.scale(0.988);
      d.pos.addScaled(d.vel, 1);
      d.angle += d.spin;
      if (d.pos.y < d.floor && d.vel.y < 0) {
        d.pos.y = d.floor;
        d.vel.y *= -0.45;
        d.spin *= 0.7;
      }
      // Los trozos grandes dejan brasas en el aire.
      if (d.size > 4 && d.life % 3 === 0) {
        this.puff(d.pos, this.still, this.still, { span: 26, size: d.size * 0.8, grow: d.size * 2, heat: 0.85 * d.life / d.span, alpha: 0.8 });
      }
    }
    for (const s of this.shocks) {
      if (s.life <= 0) continue;
      s.life--;
      s.pos.addScaled(s.wind, 1);
    }
  }

  draw(camera: THREE.Camera, vehicles: readonly Vehicle[], views: readonly ShipView[], t: number): void {
    this.batch.begin(camera);
    for (const s of this.shocks) {
      if (s.life <= 0) continue;
      const age = clamp(1 - (s.life + 1 - t) / s.span, 0, 1), r = s.size * (s.kind === SPRITE.ring ? 1 - (1 - age) ** 2.2 : 1);
      this.at.copy(s.pos).addScaled(s.wind, t - 1);
      this.batch.quad(s.kind, this.at, this.a.copy(s.a).scale(r), this.offset.copy(s.b).scale(r), s.color, (1 - age) ** (s.kind === SPRITE.ring ? 1 : 1.6) * 0.9);
    }
    const eye = camera.position;
    vehicles.forEach((v, i) => {
      const { pos, group } = views[i];
      if (!group.visible) return;
      this.ships[i].draw(this.batch, views[i], v, Math.hypot(pos.x - eye.x, pos.y - eye.y, pos.z - eye.z), t);
    });
    this.particles.draw(this.batch, t);
    this.batch.end();

    let count = 0;
    for (const d of this.debris) {
      if (d.life <= 0) continue;
      this.position.set(d.pos.x, d.pos.y, d.pos.z).addScaledVector(this.scale.set(d.vel.x, d.vel.y, d.vel.z), t - 1);
      this.quaternion.setFromAxisAngle(d.axis, d.angle);
      const size = d.size * Math.min(1, (d.life / d.span) * 4);
      this.debrisMesh.setMatrixAt(count, this.matrix.compose(this.position, this.quaternion, this.scale.set(size, size * 0.45, size * 1.3)));
      this.debrisMesh.setColorAt(count, this.color.set(d.color));
      count++;
    }
    this.debrisMesh.count = count;
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
  }

  /** Bocanada de fuego o humo con volumen. */
  private puff(pos: Vec3, vel: Vec3, wind: Vec3, look: Omit<ParticleLook, 'kind' | 'ramp' | 'opaque'>): void {
    this.particles.emit(pos, vel, wind, { kind: Math.random() < 0.5 ? SPRITE.blaze : SPRITE.billow, ramp: 'smoke', opaque: 0.96, roll: (Math.random() - 0.5) * 0.05, ...look });
  }

  /** Bola de fuego: bocanadas que salen hacia fuera, frenan enseguida y se enfrían. */
  private fireball(pos: Vec3, wind: Vec3, count: number, size: number, speed: number, span: number): void {
    for (let i = 0; i < count; i++) {
      this.scatter(this.a, speed);
      this.puff(pos, this.a, wind, { span: span * (0.6 + Math.random() * 0.9), size: size * 0.4, grow: size * (0.9 + Math.random() * 0.9), heat: 1.05, drag: 0.87, gravity: -0.035 });
    }
  }

  /** Dirección aleatoria en la esfera, algo más hacia arriba. */
  private scatter(out: Vec3, speed: number): Vec3 {
    const angle = Math.random() * Math.PI * 2, y = Math.random() * 1.5 - 0.45, r = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    return out.set(Math.cos(angle) * r, y, Math.sin(angle) * r).scale(speed * (0.35 + Math.random() * 0.65));
  }

  private burst(pos: Vec3, wind: Vec3, count: number, speed: number, ramp: Ramp, size: number, ground?: Ground): void {
    for (let i = 0; i < count; i++) {
      this.scatter(this.a, speed);
      this.particles.emit(pos, this.a, wind, { ramp, span: 14 + Math.random() * 22, size: size * (0.6 + Math.random() * 0.7), streak: 2.1, gravity: 0.22, drag: 0.95 }, ground);
    }
  }

  private shard(pos: Vec3, wind: Vec3, speed: number, color: number, size: number, span: number): void {
    const d = this.debris[this.nextDebris];
    this.nextDebris = (this.nextDebris + 1) % DEBRIS;
    this.scatter(d.vel, speed).addScaled(wind, 1);
    d.pos.copy(pos);
    d.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    d.angle = Math.random() * 6;
    d.spin = (Math.random() - 0.5) * 0.9;
    d.size = size;
    d.life = d.span = Math.round(span * (0.6 + Math.random() * 0.4));
    d.floor = pos.y - 12;
    d.color = color;
  }

  /** Luz u onda pegada al asfalto, con su mismo peralte. */
  private glare({ up, at }: Ground, wind: Vec3, size: number, span: number, kind: SpriteKind, color: Tint): void {
    const s = this.shocks[this.nextShock];
    this.nextShock = (this.nextShock + 1) % SHOCKS;
    s.pos.copy(at).addScaled(up, kind === SPRITE.glow ? 14 : 7);
    s.wind.copy(wind);
    this.a.set(Math.abs(up.x) > 0.8 ? 0 : 1, Math.abs(up.x) > 0.8 ? 1 : 0, 0);
    s.b.crossVectors(this.a, up).normalize();
    s.a.crossVectors(up, s.b);
    s.kind = kind;
    s.size = size;
    s.color = color;
    s.life = s.span = span;
  }
}
