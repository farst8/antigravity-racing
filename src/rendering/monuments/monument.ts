import * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Track } from '../../track/track';
import type { Drop } from '../city';
import type { Living } from '../cityLife';
import type { JungleLand } from '../jungle/land';
import { LIGHT_BLENDING } from '../wetRoad';

/** Lo que se ve desde toda la vuelta y hace que una pista no se confunda con otra. */
export interface Monument extends Living {
  /** ¿Está ese punto dentro? Contra lo macizo se estrellan las naves que se caen. */
  contains?(pos: Vec3): boolean;
}

/** Claro redondo en el fondo de un cañón: la roca no se acerca y lo llena lo que corra por el río. */
export interface Pool { readonly x: number; readonly z: number; readonly radius: number }

export interface MonumentPlan {
  /** Donde no puede haber edificios. */
  readonly clear?: readonly Drop[];
  readonly pools?: readonly Pool[];
  /** La selva que lo rodea. */
  readonly land?: JungleLand;
  /** Dónde cruza la pista una cascada, en fracción de la vuelta en planta. */
  readonly veils?: readonly number[];
  /** @param ground altura del suelo o del agua; @param heightAt la del terreno en cada sitio */
  raise(track: Track, ground: number, heightAt: (x: number, z: number) => number): Monument;
}

/** Se ven desde la otra punta de la pista. */
export const HAZE = '0.45';

const VERTEX = `
varying vec2 vUv;
varying vec3 vPlace;
varying vec3 vSide;
varying vec3 vToEye;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vPlace = position;
  vSide = normal;
  vToEye = cameraPosition - ( modelMatrix * vec4( position, 1.0 ) ).xyz;
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const COMMON = `
uniform float time;
varying vec2 vUv;
varying vec3 vPlace;
varying vec3 vSide;
varying vec3 vToEye;
#include <fog_pars_fragment>
float chance( vec2 p ) { return fract( sin( dot( mod( p, 977.0 ), vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
float drift( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( chance( i ), chance( i + vec2( 1.0, 0.0 ) ), f.x ), mix( chance( i + vec2( 0.0, 1.0 ) ), chance( i + 1.0 ), f.x ), f.y );
}`;

/** Superficie maciza pintada por fórmula. `body` da valor a `color`, en luz lineal; puede usar `time`, `vUv`, `vPlace`, `vSide` y `vToEye`. */
export function livingSkin(time: { value: number }, body: string, side: THREE.Side = THREE.FrontSide): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    fog: true, side, defines: { HAZE }, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time }, vertexShader: VERTEX,
    fragmentShader: `${COMMON}
void main() {
  vec3 color = vec3( 0.0 );
  ${body}
  gl_FragColor = vec4( color, 1.0 );
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
}

/** Luz sin cuerpo: se suma a lo que tenga detrás. `body` da valor a `color`. */
export function livingLight(time: { value: number }, body: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, ...LIGHT_BLENDING, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { time }, vertexShader: VERTEX.replace(/#include <fog\w+>/g, ''),
    fragmentShader: `${COMMON.replace('#include <fog_pars_fragment>', '')}
void main() {
  vec3 color = vec3( 0.0 );
  ${body}
  gl_FragColor = vec4( color, 1.0 );
  #include <colorspace_fragment>
}`,
  });
}

/** Cuerpo de revolución con el eje vertical. @param profile radio y altura, de abajo arriba */
export function turned(profile: ReadonlyArray<readonly [number, number]>, sides: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), sides).translate(x, y, z);
}
