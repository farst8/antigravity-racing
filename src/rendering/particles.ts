import { Vec3, clamp, lerp } from '../math/vec3';
import type { SpriteBatch, SpriteKind, Tint } from './spriteBatch';
import { SPRITE, tint } from './spriteBatch';

const CAPACITY = 1700;

/** Colores que recorre una partícula al enfriarse, de recién nacida a apagada. */
export const RAMPS = {
  fire: [0xfff2c0, 0xffb347, 0xff6a1f, 0xa82410].map(tint),
  metal: [0xffffff, 0xffe08a, 0xff9a3c, 0xd0421a].map(tint),
  /** Sobrecargas: amarilla la de los paneles, verde la del boost. */
  volt: [0xffffff, 0xfff08a, 0xffc400, 0xc05a00].map(tint),
  matrix: [0xe6ffe0, 0x74ff70, 0x06f61a, 0x007a14].map(tint),
  energy: [0xfff0f8, 0xff9ed2, 0xff4fa8, 0xa03cff].map(tint),
  strike: [0xffffff, 0xff9a7a, 0xff3d3d, 0x8f1030].map(tint),
  drift: [0xe6f6ff, 0x9fd4ff, 0x5b8fd8, 0x33508f].map(tint),
  smoke: [0x4a4a58, 0x34353f, 0x23242c, 0x16171d].map(tint),
  /** Arena del cañón a la luz de los focos y, ya lejos, de la luna. */
  dust: [0xd09468, 0xb07a56, 0x8a5c46, 0x6a4a42].map(tint),
  /** Escarcha y esquirlas que saltan del hielo, y pegotes de barro. */
  frost: [0xf4fdff, 0xcdeef8, 0x9ccfe2, 0x6fa3bd].map(tint),
  mud: [0x8a5e36, 0x6e4826, 0x51341b, 0x382312].map(tint),
  leap: [0xe8fff0, 0x7dffae, 0x1fd66a, 0x0a5a30].map(tint),
} satisfies Record<string, readonly Tint[]>;
export type Ramp = keyof typeof RAMPS;

export interface ParticleLook {
  readonly kind?: SpriteKind;
  readonly ramp: Ramp;
  /** Pasos de vida. */
  readonly span: number;
  /** Semiancho al nacer y al morir. */
  readonly size: number;
  readonly grow?: number;
  readonly alpha?: number;
  /** Pasos de recorrido que abarca la estela de una chispa; 0 la deja redonda. */
  readonly streak?: number;
  /** Fracción de velocidad que conserva en cada paso. */
  readonly drag?: number;
  readonly gravity?: number;
  readonly opaque?: number;
  /** Temperatura al nacer del fuego con volumen (SPRITE.blaze y billow): 1 es blanco y 0, humo. */
  readonly heat?: number;
  /** Giro de la imagen por paso, en radianes. */
  readonly roll?: number;
}

interface Particle {
  readonly pos: Vec3;
  readonly vel: Vec3;
  /** Movimiento del aire que la rodea: la estela se dibuja respecto a él. */
  readonly wind: Vec3;
  readonly normal: Vec3;
  floor: number;
  life: number;
  span: number;
  size: number;
  grow: number;
  alpha: number;
  streak: number;
  drag: number;
  gravity: number;
  opaque: number;
  heat: number;
  roll: number;
  turn: number;
  kind: SpriteKind;
  ramp: readonly Tint[];
}

/** Partículas con vida, gravedad y rebote en el asfalto; número fijo, sin crear objetos al vuelo. */
export class Particles {
  private readonly pool: readonly Particle[] = Array.from({ length: CAPACITY }, () => ({
    pos: new Vec3(), vel: new Vec3(), wind: new Vec3(), normal: new Vec3(0, 1, 0), floor: -Infinity,
    life: 0, span: 1, size: 1, grow: 1, alpha: 1, streak: 0, drag: 1, gravity: 0, opaque: 0, heat: 0, roll: 0, turn: 0,
    kind: SPRITE.glow as SpriteKind, ramp: RAMPS.fire,
  }));
  private next = 0;
  private readonly head = new Vec3();
  private readonly tail = new Vec3();
  private readonly color: [number, number, number] = [0, 0, 0];

  clear(): void { for (const p of this.pool) p.life = 0; }

  /** @param wind velocidad de arrastre (la de la nave); la partícula se mueve además con `vel` */
  emit(pos: Vec3, vel: Vec3, wind: Vec3, look: ParticleLook, floor?: { readonly up: Vec3; readonly at: Vec3 }): void {
    const p = this.pool[this.next];
    this.next = (this.next + 1) % CAPACITY;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.wind.copy(wind);
    p.life = p.span = Math.max(2, Math.round(look.span));
    p.size = look.size;
    p.grow = look.grow ?? look.size * 0.3;
    p.alpha = look.alpha ?? 1;
    p.streak = look.streak ?? 0;
    p.drag = look.drag ?? 0.95;
    p.gravity = look.gravity ?? 0;
    p.opaque = look.opaque ?? 0;
    p.heat = look.heat ?? 0;
    p.roll = look.roll ?? 0;
    p.kind = look.kind ?? (p.streak > 0 ? SPRITE.spark : SPRITE.glow);
    p.ramp = RAMPS[look.ramp];
    p.turn = Math.random() * Math.PI * 2;
    p.floor = -Infinity;
    if (floor) {
      p.normal.copy(floor.up);
      p.floor = floor.at.dot(floor.up) + 1;
    }
  }

  step(): void {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life--;
      p.vel.scale(p.drag);
      p.vel.addScaled(p.normal, -p.gravity);
      p.wind.scale(0.985);
      p.turn += p.roll;
      p.pos.addScaled(p.vel, 1).addScaled(p.wind, 1);
      const depth = p.floor - p.pos.dot(p.normal);
      if (depth > 0) {
        p.pos.addScaled(p.normal, depth);
        const into = p.vel.dot(p.normal);
        if (into < 0) p.vel.addScaled(p.normal, -1.5 * into).scale(0.8);
      }
    }
  }

  draw(batch: SpriteBatch, t: number): void {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      const age = clamp(1 - (p.life + 1 - t) / p.span, 0, 1);
      const at = age * (p.ramp.length - 1), k = Math.min(p.ramp.length - 2, Math.floor(at));
      for (let c = 0; c < 3; c++) this.color[c] = lerp(p.ramp[k][c], p.ramp[k + 1][c], at - k);
      if (p.kind === SPRITE.blaze || p.kind === SPRITE.billow) {
        // Se infla deprisa y luego despacio; el fuego se enfría antes de que el humo se deshaga.
        const swell = 1 - (1 - age) ** 2.4, left = Math.min(1, 0.45 + age * 7) * (1 - age ** 1.7);
        this.head.copy(p.pos).addScaled(p.vel, t - 1).addScaled(p.wind, t - 1);
        batch.billboard(p.kind, this.head, lerp(p.size, p.grow, swell), this.color, p.alpha * left, p.heat * (1 - age) ** 1.9, p.opaque, p.turn + p.roll * (t - 1));
        continue;
      }
      const size = lerp(p.size, p.grow, age);
      // El humo asoma cuando el fuego ya se abre; si naciera de golpe taparía el destello.
      const alpha = p.alpha * Math.min(1, (1 - age) * 1.8) * (p.ramp === RAMPS.smoke ? Math.min(1, age * 5) : 1);
      this.head.copy(p.pos).addScaled(p.vel, t - 1).addScaled(p.wind, t - 1);
      if (p.streak > 0) {
        this.tail.copy(this.head).addScaled(p.vel, -p.streak);
        batch.strip(p.kind, this.tail, this.head, size, this.color, alpha, 1 - age);
      } else {
        batch.billboard(p.kind, this.head, size, this.color, alpha, 1 - age, p.opaque, p.turn);
      }
    }
  }
}
