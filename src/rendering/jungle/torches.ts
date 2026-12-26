import * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Living } from '../cityLife';
import { LIGHT_BLENDING } from '../wetRoad';

/** Alto de la llama y ancho de su resplandor, por cada unidad de tamaño. */
const FLAME = { wide: 0.95, tall: 1.5 } as const;
const HALO = 4.6;

/** Antorchas: llamas de cara a la cámara, cada una a su aire, con el resplandor que dejan alrededor. Todas en un solo dibujo. */
export function createTorches(tops: ReadonlyArray<{ readonly at: Vec3; readonly size: number }>, hot = 0xffd27a, warm = 0xff6a1c): Living {
  const group = new THREE.Group(), time = { value: 0 }, geometry = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1);
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.setAttribute('uv', plane.getAttribute('uv'));
  geometry.setIndex(plane.getIndex());
  // Cada una, dos veces: el resplandor y la llama.
  const spots = tops.flatMap(({ at: { x, y, z }, size }) => [x, y, z, -size, x, y, z, size]);
  geometry.setAttribute('spot', new THREE.InstancedBufferAttribute(Float32Array.from(spots), 4));
  geometry.instanceCount = spots.length / 4;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, ...LIGHT_BLENDING, uniforms: { time, hot: { value: new THREE.Color(hot) }, warm: { value: new THREE.Color(warm) } },
    vertexShader: `
attribute vec4 spot;
varying vec2 vUv;
varying float vPhase;
varying float vHalo;
varying float vAway;
void main() {
  vUv = uv;
  vPhase = fract( spot.x * 0.0137 + spot.z * 0.0171 ) * 40.0;
  vHalo = step( spot.w, 0.0 );
  float size = abs( spot.w );
  vec4 at = viewMatrix * vec4( spot.xyz, 1.0 );
  vAway = - at.z;
  at.xy += vHalo > 0.5 ? position.xy * size * ${HALO.toFixed(2)} + vec2( 0.0, size * 0.6 ) : vec2( position.x * size * ${FLAME.wide.toFixed(2)}, ( position.y + 0.46 ) * size * ${FLAME.tall.toFixed(2)} );
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: `
uniform float time;
uniform vec3 hot;
uniform vec3 warm;
varying vec2 vUv;
varying float vPhase;
varying float vHalo;
varying float vAway;
void main() {
  float t = time * 9.0 + vPhase, flicker = 0.86 + 0.14 * sin( t * 1.7 ) * sin( t * 0.63 + 1.0 );
  vec2 p = vUv * 2.0 - 1.0;
  vec3 color;
  if ( vHalo > 0.5 ) {
    float r = max( 0.0, 1.0 - length( p ) );
    color = warm * r * r * 0.5 * flicker;
  } else {
    // Dos lenguas que se cruzan, más finas hacia la punta.
    float h = vUv.y, sway = ( sin( t * 0.8 + h * 3.0 ) * 0.16 + sin( t * 1.9 + h * 6.0 ) * 0.09 ) * h;
    float body = 1.0 - abs( p.x - sway ) / max( 0.02, 0.74 * sqrt( max( 0.0, h * 4.0 ) ) * ( 1.0 - h ) * flicker + 0.02 );
    float fire = clamp( body, 0.0, 1.0 ) * smoothstep( 0.0, 0.08, h );
    color = mix( warm, hot, clamp( fire * 1.6 - h * 0.6, 0.0, 1.0 ) ) * smoothstep( 0.0, 0.35, fire ) * 1.5;
  }
  gl_FragColor = vec4( color * ( 1.0 - smoothstep( 7000.0, 15000.0, vAway ) ), 1.0 );
  #include <colorspace_fragment>
}`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  group.add(mesh);
  return { group, animate: (seconds) => { time.value = seconds % 3600; } };
}
