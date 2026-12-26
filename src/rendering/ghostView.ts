import * as THREE from 'three';
import type { Ghost } from '../game/ghost';
import { createGhostPose } from '../game/ghost';
import type { Vec3 } from '../math/vec3';
import { clamp } from '../math/vec3';
import type { RaceView } from '../race/race';
import { shipGeometry } from './shipModel';
import { LIGHT_BLENDING } from './wetRoad';

/** Violeta, como en el mapa (hud/minimap.ts), pero más vivo: al sumarse varias caras aclara. */
const GHOST_COLOR = 0x8c5cff;
/** Encima de la nave del jugador, o pegado a la cámara, estorbaría: se desvanece entre estas distancias. */
const SHIP_FADE = [24, 130] as const;
const EYE_FADE = [40, 150] as const;
/** Pasos que tarda en apagarse tras cruzar la meta. */
const LEAVING = 50;
/** Se ladea según lo que va a girar en estos pasos. */
const LOOK_AHEAD = 8;
const LEAN = 2.4;
const MAX_LEAN = 0.5;

/** Holograma de la nave: borde encendido, interior tenue y líneas que lo recorren. No toca la pista ni proyecta sombra. */
export class GhostView {
  readonly mesh: THREE.Mesh;
  private ghost: Ghost | null = null;
  /** Tamaño de las naves en esta carrera, respecto al de siempre. */
  size = 1;
  private readonly now = createGhostPose();
  private readonly later = createGhostPose();
  private readonly level = { value: 0 };
  private readonly boost = { value: 0 };
  private readonly time = { value: 0 };
  private readonly matrix = new THREE.Matrix4();
  private readonly tilt = new THREE.Quaternion();
  private readonly x = new THREE.Vector3();
  private readonly y = new THREE.Vector3();
  private readonly z = new THREE.Vector3();

  constructor() {
    const { level, boost, time } = this, color = { value: new THREE.Color().setHex(GHOST_COLOR, THREE.LinearSRGBColorSpace) };
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: { color, level, boost, time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...LIGHT_BLENDING,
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
uniform float boost;
uniform float time;
varying vec3 vSpot;
varying vec3 vEye;
void main() {
  vec3 normal = normalize( cross( dFdx( vEye ), dFdy( vEye ) ) );
  float rim = pow( max( 0.0, 1.0 - abs( dot( normal, normalize( vEye ) ) ) ), 1.6 );
  float scan = 0.72 + 0.28 * sin( vSpot.z * 1.5 + time * 14.0 );
  float sweep = pow( max( 0.0, 0.5 + 0.5 * sin( vSpot.z * 0.06 - time * 5.0 ) ), 12.0 );
  // De lejos cada píxel abarca varias caras: el borde pierde sentido y sumarlo quemaría el dibujo.
  rim *= 1.0 - smoothstep( 300.0, 1400.0, length( vEye ) );
  float light = ( 0.16 + 0.5 * rim ) * scan + 0.35 * sweep + 0.25 * boost;
  gl_FragColor = vec4( mix( color, vec3( 1.0 ), 0.3 * rim ) * light, level );
}`,
    }));
    this.mesh.frustumCulled = this.mesh.visible = false;
  }

  /** Pone un fantasma en la pista, o lo quita. */
  set shown(ghost: Ghost | null) {
    this.ghost = ghost;
    this.mesh.visible = false;
    if (ghost) this.mesh.geometry = shipGeometry({ ...ghost.look, size: this.size });
  }

  /** @param t fracción entre el paso anterior (0) y el actual (1); @param own la nave del jugador, ya colocada; @param eye la cámara */
  draw(race: RaceView, t: number, own: Vec3, eye: Vec3, seconds: number): void {
    const { ghost, mesh, now, later, x, y, z } = this, clock = Math.max(0, race.clock - 1 + t);
    const leaving = ghost ? clamp((clock - ghost.steps) / LEAVING, 0, 1) : 1;
    mesh.visible = race.started && leaving < 1;
    if (!ghost || !mesh.visible) return;
    ghost.at(clock, now);
    ghost.at(clock + LOOK_AHEAD, later);
    const { pos, basis: { forward, up, left } } = now;
    this.level.value = 0.85 * (1 - leaving) * fade(pos, own, SHIP_FADE) * fade(pos, eye, EYE_FADE);
    this.boost.value += ((now.boosting ? 1 : 0) - this.boost.value) * 0.15;
    this.time.value = seconds % 600;
    mesh.position.set(pos.x, pos.y, pos.z);
    this.matrix.makeBasis(x.set(-left.x, -left.y, -left.z), y.set(up.x, up.y, up.z), z.set(-forward.x, -forward.y, -forward.z));
    mesh.quaternion.setFromRotationMatrix(this.matrix)
      .multiply(this.tilt.setFromAxisAngle(z.set(0, 0, 1), clamp(later.basis.forward.dot(left) * LEAN, -MAX_LEAN, MAX_LEAN)));
  }
}

const fade = (a: Vec3, b: Vec3, [near, far]: readonly [number, number]): number =>
  clamp((Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - near) / (far - near), 0, 1);
