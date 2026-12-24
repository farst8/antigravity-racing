import * as THREE from 'three';
import { valueNoise } from '../math/noise';
import { seededRandom } from '../math/random';
import { clamp } from '../math/vec3';
import type { Theme } from './palette';
import { lightFrom } from './sky';

const SIZE = 1024;

/** Ruido que casa por los bordes: se mezcla consigo mismo una vuelta más allá. */
const tiled = (noise: (x: number, y: number) => number, u: number, v: number, cells: number): number => {
  const x = u * cells, y = v * cells, mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  return mix(mix(noise(x, y), noise(x - cells, y), u), mix(noise(x, y - cells), noise(x - cells, y - cells), u), v);
};

/** Red de grietas: lo cerca que cae cada punto de la frontera entre dos placas. De 0, en medio de una, a 1, en la grieta. */
function cracks(seed: number, cells: number, width: number): (u: number, v: number) => number {
  const random = seededRandom(seed), seeds = Array.from({ length: cells * cells }, () => [random(), random()] as const);
  return (u, v) => {
    const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y);
    let first = 9, second = 9;
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      const [sx, sy] = seeds[((a + cells) % cells) + ((b + cells) % cells) * cells], d = Math.hypot(a + sx - x, b + sy - y);
      if (d < first) { second = first; first = d; } else if (d < second) second = d;
    }
    return 1 - clamp((second - first) / width, 0, 1);
  };
}

/** Rojo: nieve posada. Verde: grietas. Azul: lo turbio que está el hielo. */
function iceMap(): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4), broad = valueNoise(301), fine = valueNoise(302), wide = cracks(5, 5, 0.03), thin = cracks(6, 17, 0.045);
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i += 4) {
    const u = x / SIZE, v = y / SIZE;
    // Las placas no tienen los bordes rectos.
    const du = u + 0.022 * (tiled(fine, u, v, 24) - 0.5) + 0.05 * (tiled(broad, u, v, 5) - 0.5), dv = v + 0.022 * (tiled(fine, v, u, 24) - 0.5), pu = du - Math.floor(du), pv = dv - Math.floor(dv);
    // La nieve se peina con el viento: más larga que ancha.
    const drift = tiled(broad, u, v, 4) * 0.5 + tiled(broad, (u + v * 2) % 1, v, 13) * 0.3 + tiled(fine, u, v, 37) * 0.2, shard = tiled(broad, v, u, 9);
    data[i] = 255 * clamp(drift, 0, 1);
    data[i + 1] = 255 * clamp(wide(pu, pv) + 0.6 * thin(pu, pv) * (shard > 0.42 ? 1 : 0.25), 0, 1);
    data[i + 2] = 255 * clamp(shard * 0.6 + tiled(fine, u, v, 30) * 0.4, 0, 1);
    data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** `lakeAt` devuelve nieve, grietas y turbidez del hielo; lo comparten el lago y sus reflejos. Dos escalas, para que no se vea la repetición. */
export const LAKE = `
uniform sampler2D ice;
vec3 lakeAt( vec2 at ) {
  vec3 near = texture2D( ice, at / 3900.0 ).rgb, far = texture2D( ice, at.yx / 14300.0 + 0.37 ).rgb;
  float snow = smoothstep( 0.47, 0.6, near.r * 0.5 + far.r * 0.5 );
  return vec3( snow, max( near.g, far.g * 0.8 ) * ( 1.0 - 0.8 * snow ), near.b * 0.6 + far.b * 0.4 );
}`;

/** Lago helado de noche: hielo negro con grietas claras y lenguas de nieve que cogen la luz de la aurora. Los reflejos se suman después (wetRoad.ts). */
export class FrozenLake {
  readonly mesh: THREE.Mesh;
  readonly ice = { value: iceMap() };

  constructor(theme: Theme, level: number, center: THREE.Vector2, size: number, heart: THREE.Vector2) {
    const color = (hex: number): { value: THREE.Color } => ({ value: new THREE.Color(hex) });
    const material = new THREE.ShaderMaterial({
      fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ice: this.ice, deep: color(theme.ground), crest: color(theme.groundLine), moonlight: color(theme.sun), moon: { value: lightFrom(theme) }, heart: { value: heart } },
      vertexShader: `
varying vec3 vPlace;
#include <fog_pars_vertex>
void main() {
  vPlace = position;
  vec4 mvPosition = viewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
      fragmentShader: `
uniform vec3 deep;
uniform vec3 crest;
uniform vec3 moonlight;
uniform vec3 moon;
uniform vec2 heart;
varying vec3 vPlace;
#include <fog_pars_fragment>
${LAKE}
void main() {
  vec3 lake = lakeAt( vPlace.xz ), look = normalize( vPlace - cameraPosition );
  float away = distance( vPlace, cameraPosition );
  // El hielo limpio es casi negro y se aclara donde está lleno de aire; las grietas guardan la luz.
  vec3 color = deep * ( 0.55 + 1.5 * lake.b * lake.b ) + crest * lake.g * ( 0.1 + 0.32 * exp( - away * 0.00022 ) );
  // La aurora baña la nieve a manchas, de verde a violeta.
  float tide = 0.5 + 0.5 * sin( vPlace.x * 0.00031 + 1.7 ) * cos( vPlace.z * 0.00027 );
  vec3 snow = mix( vec3( 0.085, 0.19, 0.2 ), vec3( 0.14, 0.13, 0.27 ), tide ) * ( 0.75 + 0.5 * lake.b );
  color = mix( color, snow, lake.r * 0.9 );
  // El emisor del coloso tiñe lo que tiene alrededor.
  color += crest * 0.12 * exp( - distance( vPlace.xz, heart ) / 5200.0 ) * ( 0.35 + 0.65 * lake.r );
  float path = max( 0.0, dot( normalize( look.xz ), normalize( moon.xz ) ) );
  color += moonlight * pow( path, 26.0 ) * 0.07 * ( 0.3 + lake.r );
  gl_FragColor = vec4( color, 1.0 );
  #include <colorspace_fragment>
  #include <fog_fragment>
  // La opacidad cero marca lo que después recibe reflejos.
  gl_FragColor.a = 0.0;
}`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 24, 24).rotateX(-Math.PI / 2).translate(center.x, level, center.y), material);
    this.mesh.matrixAutoUpdate = false;
  }
}
