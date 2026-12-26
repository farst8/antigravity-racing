import * as THREE from 'three';
import { Vec3, clamp, lerp } from '../math/vec3';
import type { BoostKind, Vehicle } from '../physics/vehicle';
import type { Particles, Ramp } from './particles';
import type { ShipDesign } from './ships/shipBuilder';
import { SHIP_SCALE } from './shipModel';
import type { ShipView } from './shipView';
import type { SpriteBatch, Tint } from './spriteBatch';
import { SPRITE, tint } from './spriteBatch';
import { LIGHT_BLENDING } from './wetRoad';

/** Colores de una sobrecarga: resplandor, rayos y chispas. */
export interface Tone { readonly hex: number; readonly glow: Tint; readonly bolt: Tint; readonly ramp: Ramp }

/** Amarillo el turbo que regalan los paneles de la pista; verde el que se paga con la energía de la nave. */
export const TONES: Readonly<Record<BoostKind, Tone>> = {
  pad: { hex: 0xffc400, glow: tint(0xffc400), bolt: tint(0xffe98a), ramp: 'volt' },
  // El resplandor lleva menos azul que el color de referencia: al sumarse varias luces tiraría a cian.
  energy: { hex: 0x00ff41, glow: tint(0x06f61a), bolt: tint(0x8dff8a), ramp: 'matrix' },
};

/** Hasta dónde se dibujan los rayos de una nave, y desde dónde solo la mitad. */
const BOLT_DISTANCE = 900;
const FEW_BOLTS_DISTANCE = 260;
/** Pasos que dura cada rayo antes de saltar a otro sitio. */
const BOLT_LIFE = 3;
/** Altura máxima desde la que aún salta la corriente al asfalto. */
const GROUND_REACH = 60;

/** Número repetible entre 0 y 1: la forma de un rayo no cambia entre dos dibujos del mismo paso. */
const hash = (n: number): number => { const v = Math.sin(n * 12.9898 + 4.1414) * 43758.5453; return v - Math.floor(v); };

/**
 * Sobrecarga de los motores mientras dura un turbo. Como en el original, las bolas de luz de las toberas y su resplandor
 * se hinchan; aquí además la corriente se escapa por el casco, salta al suelo y restalla por detrás.
 */
export class Overcharge {
  tone: Tone = TONES.pad;
  /** 0 sin turbo, 1 a pleno. */
  level = 0;
  /** Golpe del encendido: 1 en el primer paso, y se apaga en una fracción de segundo. */
  private kick = 0;
  /** Acaba de encenderse o ha cambiado de tipo. */
  ignited = false;
  /** Escala de la nave: la corriente crece y encoge con ella. */
  size = SHIP_SCALE;
  private kind: BoostKind | null = null;
  private tick = 0;
  private readonly at = new Vec3();
  private readonly to = new Vec3();
  private readonly from = new Vec3();
  private readonly a = new Vec3();
  private readonly b = new Vec3();

  reset(): void {
    this.level = this.kick = 0;
    this.kind = null;
    this.ignited = false;
  }

  step(v: Vehicle): void {
    this.tick++;
    const kind = v.boostKind;
    this.ignited = kind !== null && kind !== this.kind;
    if (kind) this.tone = TONES[kind];
    this.kind = kind;
    this.kick = this.ignited ? 1 : this.kick * 0.9;
    this.level += ((kind ? 1 : 0) - this.level) * (kind ? 0.45 : 0.09);
  }

  /** Fogonazo, dos ondas y una nube de chispas en el arranque. */
  ignite(v: Vehicle, particles: Particles): void {
    const { size, tone: { ramp } } = this, still = this.a.set(0, 0, 0);
    particles.emit(v.pos, still, v.vel, { kind: SPRITE.ring, ramp, span: 20, size: 14 * size, grow: 215 * size, alpha: 0.8, drag: 1 });
    particles.emit(v.pos, still, v.vel, { kind: SPRITE.ring, ramp, span: 13, size: 6 * size, grow: 120 * size, alpha: 0.6, drag: 1 });
    particles.emit(v.pos, still, v.vel, { kind: SPRITE.flare, ramp, span: 12, size: 180 * size, grow: 55 * size, alpha: 0.36, drag: 1 });
    particles.emit(v.pos, still, v.vel, { kind: SPRITE.glow, ramp, span: 16, size: 95 * size, grow: 100 * size, alpha: 0.18, drag: 1 });
  }

  /** Motas de carga que se desprenden del casco y se quedan flotando un instante. */
  shed(v: Vehicle, particles: Particles): void {
    const { size } = this, { left, up, forward } = v.basis;
    for (let i = 0; i < 2; i++) {
      this.at.copy(v.pos).addScaled(left, (Math.random() - 0.5) * 46 * size).addScaled(up, Math.random() * 14 * size).addScaled(forward, (Math.random() * 50 - 36) * size);
      this.a.copy(left).scale((Math.random() - 0.5) * 6).addScaled(up, 0.6 + Math.random() * 3).addScaled(forward, -3 - Math.random() * 5);
      particles.emit(this.at, this.a, v.vel, { kind: SPRITE.glow, ramp: this.tone.ramp, span: 9 + Math.random() * 9, size: (2.4 + Math.random() * 2.6) * size, alpha: 0.9, drag: 0.94 });
    }
  }

  /** @param distance desde la cámara; @param light parte de la luz que toca a cada tobera cuando hay muchas */
  draw(batch: SpriteBatch, view: ShipView, v: Vehicle, design: ShipDesign, distance: number, light: number): void {
    const { level, kick, tone, size } = this;
    if (level < 0.02) return;
    const beat = 0.86 + 0.28 * hash(this.tick), swell = level * (1 + 0.6 * kick) * beat;
    let z = 0, y = 0;
    for (const n of design.nozzles) { z += n.z; y += n.y; }
    z /= design.nozzles.length; y /= design.nozzles.length;

    // Resplandor general, detrás de todo.
    view.toWorld(0, y, z + 6 * size, this.at);
    batch.billboard(SPRITE.glow, this.at, 96 * size * swell, tone.glow, 0.22 * level + 0.06 * kick, 0);
    batch.billboard(SPRITE.glow, this.at, 47 * size * swell, tone.glow, 0.31 * level, 0.2);
    batch.billboard(SPRITE.flare, this.at, (74 + 62 * kick) * size * swell, tone.glow, 0.25 * level + 0.09 * kick, 0.5, 0, Math.PI / 4 + 0.12 * Math.sin(this.tick * 0.7));

    // Bola de plasma en cada tobera, con el corazón blanco.
    for (const [i, n] of design.nozzles.entries()) {
      const pulse = 0.85 + 0.3 * hash(this.tick * 1.7 + i * 9), r = (n.wide ?? n.radius) * (n.wide ? 1.5 : 3.6) + 5 * size;
      view.toWorld(n.x, n.y, n.z + r * 0.35, this.at);
      batch.billboard(SPRITE.glow, this.at, r * 1.25 * swell * pulse, tone.glow, 0.42 * level * lerp(1, light, 0.6), 0.2);
      batch.billboard(SPRITE.glow, this.at, r * 0.7 * swell * pulse, tone.bolt, 0.62 * level * lerp(1, light, 0.5), 0.8);
    }

    if (distance > BOLT_DISTANCE) return;
    const few = distance > FEW_BOLTS_DISTANCE, reachX = 25 * size, count = few ? 2 : 4;
    for (let i = 0; i < count; i++) {
      // Por el casco: de una tobera a un punto del ala o del morro, abombado hacia fuera.
      const seed = this.seed(i), n = design.nozzles[Math.floor(hash(seed) * design.nozzles.length)], side = hash(seed + 1) < 0.5 ? -1 : 1;
      this.from.set(n.x, n.y, n.z);
      this.to.set(side * reachX * (0.35 + 0.75 * hash(seed + 2)), y + (2 + 12 * hash(seed + 3)) * size, z - (12 + 44 * hash(seed + 4)) * size);
      this.bolt(batch, view, seed, 7 * size, few ? 4 : 6, 0.75 * level, few);
    }
    for (let i = 0; i < (few ? 1 : 2); i++) {
      // Latigazos que quedan por detrás.
      const seed = this.seed(i + 20), n = design.nozzles[Math.floor(hash(seed) * design.nozzles.length)];
      this.from.set(n.x, n.y, n.z + 4 * size);
      this.to.set(n.x + (hash(seed + 1) - 0.5) * 70 * size, n.y + (hash(seed + 2) - 0.25) * 34 * size, n.z + (45 + 70 * hash(seed + 3)) * size);
      this.bolt(batch, view, seed, 11 * size, few ? 4 : 6, 0.62 * level, few);
    }
    if (v.height > GROUND_REACH || v.height < -1 || v.aloft || v.status === 'falling') return;
    for (let i = 0; i < (few ? 1 : 2); i++) {
      // Descargas al asfalto, con su mancha de luz donde tocan.
      const seed = this.seed(i + 40), side = hash(seed) < 0.5 ? -1 : 1;
      this.from.set(side * reachX * (0.4 + 0.5 * hash(seed + 1)), y, z - 18 * size * hash(seed + 2));
      this.to.set(side * (30 + 46 * hash(seed + 3)) * size, -Math.max(0, v.height) + 1.5, z + (hash(seed + 4) - 0.35) * 70 * size);
      this.bolt(batch, view, seed, 8 * size, few ? 4 : 6, 0.8 * level, few);
      const { left, forward } = v.surface.basis, spot = (15 + 12 * hash(seed + this.tick)) * size;
      batch.quad(SPRITE.glow, this.at, this.a.copy(left).scale(spot), this.b.copy(forward).scale(spot), tone.glow, 0.62 * level, 0.8);
    }
  }

  /** Semilla del rayo `i`: cambia cada pocos pasos, y no todos a la vez. */
  private seed(i: number): number { return Math.floor((this.tick + i * 1.3) / BOLT_LIFE) * 7.13 + i * 31.7; }

  /** Línea quebrada de `from` a `to`, en coordenadas de la nave; deja su final en `at`, ya en el mundo. */
  private bolt(batch: SpriteBatch, view: ShipView, seed: number, spread: number, segments: number, alpha: number, thin: boolean): void {
    const { from, to, a, b, at, tone, size } = this;
    view.toWorld(from.x, from.y, from.z, a);
    for (let i = 1; i <= segments; i++) {
      const t = i / segments, free = Math.sin(t * Math.PI) * spread, wobble = (k: number): number => (hash(seed + i * 3.7 + k * 11.3 + this.tick * 0.61) - 0.5) * 2 * free;
      view.toWorld(lerp(from.x, to.x, t) + wobble(1), lerp(from.y, to.y, t) + wobble(2) * 0.8 + free * 0.4, lerp(from.z, to.z, t) + wobble(3), b);
      if (!thin) batch.strip(SPRITE.beam, a, b, 4.2 * size, tone.glow, alpha * 0.42, 0);
      batch.strip(SPRITE.beam, a, b, (thin ? 1.5 : 1.15) * size * clamp(1.5 - t, 0.6, 1.2), tone.bolt, alpha, 1);
      a.copy(b);
    }
    at.copy(a);
  }
}

const AURA_SCALE = 1.09;

export interface Aura { readonly mesh: THREE.Mesh; /** @param seconds reloj de la animación */ show(tone: Tone, level: number, seconds: number): void }

/** Envoltura eléctrica del casco: borde encendido y venas de corriente que lo recorren. */
export function createAura(geometry: THREE.BufferGeometry): Aura {
  const color = { value: new THREE.Color() }, level = { value: 0 }, time = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { color, level, time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...LIGHT_BLENDING,
    vertexShader: `
varying vec3 vSpot;
varying vec3 vEye;
void main() {
  vSpot = position;
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  vEye = mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
}`,
    fragmentShader: `
uniform vec3 color;
uniform float level;
uniform float time;
varying vec3 vSpot;
varying vec3 vEye;
float vein( vec3 p, float t ) {
  float wave = sin( p.x * 0.31 + sin( p.z * 0.23 + t * 7.0 ) * 1.7 ) + sin( p.z * 0.37 - t * 9.0 + sin( p.y * 0.6 + p.x * 0.27 ) * 1.9 );
  return 1.0 - smoothstep( 0.0, 0.3, abs( wave ) );
}
void main() {
  vec3 normal = normalize( cross( dFdx( vEye ), dFdy( vEye ) ) );
  float rim = pow( max( 0.0, 1.0 - abs( dot( normal, normalize( vEye ) ) ) ), 2.0 );
  float current = vein( vSpot, time ) + 0.7 * vein( vSpot.zxy * 1.7 + 9.0, time * 1.3 );
  float light = 0.12 + 0.75 * rim + 0.8 * current;
  gl_FragColor = vec4( mix( color, vec3( 1.0 ), 0.55 * clamp( current - 0.5, 0.0, 1.0 ) ) * light, level );
}`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.setScalar(AURA_SCALE);
  mesh.visible = false;
  return {
    mesh,
    show(tone, amount, seconds) {
      mesh.visible = amount > 0.02;
      if (!mesh.visible) return;
      color.value.setHex(tone.hex, THREE.LinearSRGBColorSpace);
      level.value = amount;
      time.value = seconds % 600;
    },
  };
}
