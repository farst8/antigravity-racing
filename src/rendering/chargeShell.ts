import * as THREE from 'three';
import { clamp } from '../math/vec3';
import { PALETTE } from './palette';
import { LIGHT_BLENDING } from './wetRoad';

/** Lo que sobresale la envoltura de la nave: a los lados, arriba y a lo largo. */
const MARGIN = [1.22, 1.75, 1.16] as const;
/** Pasos en que se enciende y se apaga, como parte de lo que falta en cada uno. */
const RISE = 0.16;
const FALL = 0.1;
/** Al llenarse la barra, la envoltura da un fogonazo y se hincha: lo que crece y lo que tarda en irse. */
const BURST_GROWTH = 0.22;
const BURST_FADE = 0.93;
const SPHERE = new THREE.SphereGeometry(1, 32, 20);

const VERTEX = `
varying vec3 vSpot;
varying vec3 vNormalEye;
varying vec3 vEye;
void main() {
  vSpot = position;
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  vNormalEye = normalMatrix * position;
  vEye = mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
}`;

/** Dos cintas de energía que se enroscan de popa a proa, anillos que suben con la barra y el borde encendido. */
const FRAGMENT = `
uniform vec3 color;
uniform float level;
uniform float fill;
uniform float burst;
uniform float time;
varying vec3 vSpot;
varying vec3 vNormalEye;
varying vec3 vEye;
float band( float x, float width ) { return smoothstep( width, 0.0, abs( fract( x ) - 0.5 ) ); }
void main() {
  float rim = pow( max( 0.0, 1.0 - abs( dot( normalize( vNormalEye ), normalize( vEye ) ) ) ), 2.4 );
  float turn = atan( vSpot.x, vSpot.y ) / 6.2831853, along = vSpot.z;
  // Las puntas del huevo se cierran: ahí las cintas se juntarían en un borrón.
  float taper = smoothstep( 1.0, 0.72, abs( along ) );
  float coil = band( turn * 2.0 + along * 1.15 + time * 1.5, 0.13 ) + 0.55 * band( -turn * 3.0 + along * 0.8 + time * 0.95, 0.07 );
  float height = vSpot.y * 0.5 + 0.5, brim = fill * 1.08 - 0.04;
  // Por debajo de lo que hay cargado, lleno; en el nivel, una línea que hierve.
  float loaded = smoothstep( 0.05, -0.05, height - brim );
  float surface = smoothstep( 0.05, 0.0, abs( height - brim + 0.012 * sin( turn * 44.0 + time * 9.0 ) ) );
  float light = 0.62 * rim + taper * coil * ( 0.62 + 0.6 * loaded ) + 0.1 * loaded + 0.7 * surface * taper;
  light += burst * ( 0.9 * rim + 0.2 );
  float white = clamp( 0.55 * coil * taper + 0.8 * surface + 0.5 * burst - 0.35, 0.0, 0.85 );
  gl_FragColor = vec4( mix( color, vec3( 1.0 ), white ) * light, level );
}`;

/**
 * Envoltura de la nave mientras está en una zona de recarga, le quepa más energía o no: un capullo de luz que la rodea entera, y que
 * enseña con su nivel cuánto lleva cargado. Al llenarse da un fogonazo, y se sabe que ya está.
 */
export class ChargeShell {
  readonly mesh: THREE.Mesh;
  private readonly size = new THREE.Vector3();
  private readonly uniforms = { color: { value: new THREE.Color() }, level: { value: 0 }, fill: { value: 0 }, burst: { value: 0 }, time: { value: 0 } };
  private level = 0;
  private burst = 0;
  private fill = 0;
  private full = true;

  constructor() {
    this.uniforms.color.value.setHex(PALETTE.pit, THREE.LinearSRGBColorSpace);
    this.mesh = new THREE.Mesh(SPHERE, new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...LIGHT_BLENDING,
    }));
    this.mesh.visible = false;
  }

  /** La ajusta a una nave. */
  fit(ship: THREE.BufferGeometry): void {
    if (!ship.boundingBox) ship.computeBoundingBox();
    const box = ship.boundingBox as THREE.Box3;
    box.getSize(this.size).multiplyScalar(0.5);
    box.getCenter(this.mesh.position);
    this.size.set(this.size.x * MARGIN[0], this.size.y * MARGIN[1], this.size.z * MARGIN[2]);
  }

  /** Un paso. @param inside está en la zona; @param energy la que lleva, de 0 a 1 */
  step(inside: boolean, energy: number): void {
    const full = energy >= 1;
    if (inside && full && !this.full) this.burst = 1;
    this.full = full;
    this.level += ((inside ? 1 : 0) - this.level) * (inside ? RISE : FALL);
    this.burst = this.burst < 0.03 ? 0 : this.burst * BURST_FADE;
    this.fill += (clamp(energy, 0, 1) - this.fill) * 0.3;
  }

  /** Cuánto se ve, de 0 a 1. */
  get strength(): number { return this.level; }

  /** @param near si se ve desde lo bastante cerca; @param seconds reloj de la animación */
  draw(near: boolean, seconds: number): void {
    const { mesh, uniforms, level, burst } = this;
    mesh.visible = near && level > 0.02;
    if (!mesh.visible) return;
    mesh.scale.copy(this.size).multiplyScalar(1 + BURST_GROWTH * Math.sin(burst * Math.PI));
    uniforms.level.value = 0.8 * level;
    uniforms.burst.value = burst;
    uniforms.fill.value = this.fill;
    uniforms.time.value = seconds % 600;
  }
}
