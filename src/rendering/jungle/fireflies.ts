import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import type { Living } from '../cityLife';
import { LIGHT_BLENDING } from '../wetRoad';
import type { JungleLand } from './land';
import type { Terrain } from './terrain';

/** Entre qué distancias del borde de la pista vuelan, y a qué altura del suelo. */
const NEAR = 60;
const FAR = 950;
const HIGH = 360;
/** Tamaño de cada una, en unidades, y a qué distancia ya no se ven. */
const SIZE = 21;
const GONE = 5200;

/** Luciérnagas entre los árboles: van y vienen sin rumbo y se encienden y apagan, cada una a su ritmo. */
export function createFireflies(terrain: Terrain, { fireflies: { count, colors }, seed }: JungleLand, level: number): Living | null {
  if (count === 0) return null;
  const random = seededRandom(seed + 300), { passages } = terrain, positions: number[] = [], tints: number[] = [], phases: number[] = [], tone = new THREE.Color();
  for (let tries = 0; phases.length < count && tries < count * 12; tries++) {
    const p = passages[Math.floor(random() * passages.length)], side = random() < 0.5 ? -1 : 1, out = p.reach + NEAR + (FAR - NEAR) * random() ** 2, along = (random() - 0.5) * 340;
    const x = p.x + p.leftX * side * out + p.leftZ * along, z = p.z + p.leftZ * side * out - p.leftX * along;
    if (p.buried || terrain.roomAt(x, z) < NEAR) continue;
    const floor = Math.max(level, terrain.heightAt(x, z));
    // En los barrancos no se quedan en el fondo, donde nadie las vería.
    positions.push(x, Math.max(floor + 40, Math.min(floor + 4 * HIGH, p.y - 160)) + HIGH * random(), z);
    tone.set(colors[Math.floor(random() * colors.length)]).toArray(tints, tints.length);
    phases.push(random());
  }
  return fireflySwarm(positions, tints, phases, 1);
}

/**
 * Enjambre de puntos de luz.
 * @param positions dónde está cada una, de tres en tres; @param tints sus colores, igual; @param phases a qué ritmo se enciende; @param roam cuánto se aparta de su sitio
 */
export function fireflySwarm(positions: readonly number[], tints: readonly number[], phases: readonly number[], roam: number): Living {
  const geometry = new THREE.BufferGeometry(), time = { value: 0 }, screen = { value: 1 };
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(tints, 3));
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 1));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, ...LIGHT_BLENDING, uniforms: { time, screen },
    vertexShader: `
attribute vec3 tint;
attribute float phase;
uniform float time;
uniform float screen;
varying vec3 vTint;
void main() {
  float t = time * ( 0.35 + 0.4 * phase ) + phase * 60.0;
  vec3 place = position + ${roam.toFixed(2)} * vec3( sin( t * 1.3 ) * 46.0 + sin( t * 3.1 ) * 13.0, sin( t * 1.9 ) * 26.0, cos( t * 1.1 ) * 46.0 + cos( t * 2.7 ) * 13.0 );
  vec4 mvPosition = modelViewMatrix * vec4( place, 1.0 );
  float away = max( 1.0, - mvPosition.z ), blink = smoothstep( 0.05, 0.5, 0.5 + 0.5 * sin( t * 4.0 ) );
  // De lejos no bajan de un píxel y medio: se apagan en vez de parpadear.
  float size = ${SIZE.toFixed(1)} * screen / away, shown = min( 1.0, size / 1.5 );
  vTint = tint * blink * shown * shown * ( 1.0 - smoothstep( ${(GONE * 0.4).toFixed(1)}, ${GONE.toFixed(1)}, away ) );
  gl_PointSize = clamp( size, 1.5, 46.0 );
  gl_Position = projectionMatrix * mvPosition;
}`,
    fragmentShader: `
varying vec3 vTint;
void main() {
  float r = length( gl_PointCoord - 0.5 ) * 2.0, halo = max( 0.0, 1.0 - r );
  gl_FragColor = vec4( vTint * ( halo * halo * 0.55 + smoothstep( 0.4, 0.12, r ) ), 1.0 );
  #include <colorspace_fragment>
}`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 3;
  const group = new THREE.Group(), viewport = new THREE.Vector4();
  points.onBeforeRender = (renderer, _, camera) => {
    // Alto de la imagen por unidad a una de distancia: así miden lo mismo a pantalla entera, partida o en un teléfono.
    renderer.getCurrentViewport(viewport);
    screen.value = viewport.w * camera.projectionMatrix.elements[5] * 0.5;
  };
  group.add(points);
  return { group, animate: (seconds) => { time.value = seconds % 3600; } };
}
