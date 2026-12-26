import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import type { Living } from '../cityLife';
import { HAZE } from '../monuments/monument';
import type { JungleLand } from './land';
import type { Terrain } from './terrain';

/** Radio de las vueltas que dan, lo que se apartan de la pista y lo que vuelan por encima de ella. */
const CIRCLE = [900, 2300] as const;
const ASIDE = [700, 3200] as const;
const ABOVE = [420, 1500] as const;
/** Lo que recorren por segundo, y su envergadura. */
const PACE = 420;
const SPAN = 74;

/** Pájaro de seis caras con el pico hacia X: cada ala se dobla por la mitad. Y es cuánto participa cada punto en el aleteo. */
const SHAPE = {
  position: [0.42, 0, 0, -0.3, 0, 0.05, -0.3, 0, -0.05, -0.55, 0, 0.13, -0.55, 0, -0.13, 0.14, 0, 0.5, -0.16, 0, 0.5, -0.24, 0, 1, 0.14, 0, -0.5, -0.16, 0, -0.5, -0.24, 0, -1],
  index: [0, 2, 1, 1, 2, 3, 2, 4, 3, 0, 1, 5, 1, 6, 5, 5, 6, 7, 0, 8, 2, 2, 8, 9, 8, 10, 9],
} as const;

/** Bandadas en cuña que dan vueltas sobre la selva. */
export function createBirds({ passages }: Terrain, { birds: { flocks, color }, seed }: JungleLand): Living | null {
  if (flocks === 0) return null;
  const random = seededRandom(seed + 500), between = ([a, b]: readonly [number, number]): number => a + (b - a) * random(), rings: number[] = [], places: number[] = [];
  for (let n = 0; n < flocks; n++) {
    const p = passages[Math.floor(((n + random() * 0.8) / flocks) * passages.length)], side = random() < 0.5 ? -1 : 1, out = p.reach + between(ASIDE);
    const x = p.x + p.leftX * side * out, z = p.z + p.leftZ * side * out, y = p.y + between(ABOVE), radius = between(CIRCLE), way = random() < 0.5 ? -1 : 1, start = random() * Math.PI * 2, birds = 7 + Math.floor(random() * 8);
    for (let k = 0; k < birds; k++) {
      // En cuña: cada uno detrás y a un lado del anterior.
      const row = Math.ceil(k / 2), wing = k % 2 ? 1 : -1;
      rings.push(x, y + (random() - 0.5) * 40 - row * 6, z, radius + wing * row * 88 + (random() - 0.5) * 30);
      places.push(start - (way * (row * 74 + random() * 26)) / radius, way * (PACE / radius), random(), 0.8 + 0.5 * random());
    }
  }
  const geometry = new THREE.InstancedBufferGeometry(), time = { value: 0 };
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...SHAPE.position], 3));
  geometry.setIndex([...SHAPE.index]);
  geometry.setAttribute('ring', new THREE.InstancedBufferAttribute(Float32Array.from(rings), 4));
  geometry.setAttribute('place', new THREE.InstancedBufferAttribute(Float32Array.from(places), 4));
  geometry.instanceCount = rings.length / 4;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    fog: true, side: THREE.DoubleSide, defines: { HAZE }, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time, tone: { value: new THREE.Color(color) } },
    vertexShader: `
attribute vec4 ring;
attribute vec4 place;
uniform float time;
varying float vLift;
#include <fog_pars_vertex>
void main() {
  float a = place.x + time * place.y, way = sign( place.y ), wing = abs( position.z );
  // Aletean un rato y planean otro.
  float beat = time * ( 7.0 + 2.0 * place.z ) + place.z * 40.0, effort = 0.3 + 0.7 * smoothstep( -0.2, 0.5, sin( time * 0.45 + ring.x + place.z ) );
  float flap = sin( beat - wing * 1.1 ) * effort;
  vec3 local = position * ${(SPAN / 2).toFixed(1)} * place.w;
  local.y += wing * ( flap * 0.75 + 0.16 ) * ${(SPAN / 2).toFixed(1)};
  vec3 forward = way * vec3( - sin( a ), 0.0, cos( a ) ), aside = vec3( cos( a ), 0.0, sin( a ) );
  vec3 center = ring.xyz + aside * ring.w + vec3( 0.0, 70.0 * sin( time * 0.21 + ring.x ) + 6.0 * flap, 0.0 );
  vLift = flap * wing;
  // Se inclinan hacia dentro de la curva.
  vec4 mvPosition = viewMatrix * vec4( center + forward * local.x + aside * local.z + vec3( 0.0, local.y + local.z * 0.22, 0.0 ), 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `
uniform vec3 tone;
varying float vLift;
#include <fog_pars_fragment>
void main() {
  gl_FragColor = vec4( tone * ( 0.85 + 0.35 * vLift ), 1.0 );
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  }));
  mesh.frustumCulled = false;
  const group = new THREE.Group();
  group.add(mesh);
  return { group, animate: (seconds) => { time.value = seconds % 3600; } };
}
