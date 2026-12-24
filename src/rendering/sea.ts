import * as THREE from 'three';
import { seededRandom } from '../math/random';
import type { Theme } from './palette';
import { lightFrom } from './sky';

const SIZE = 512;
/** Olas que se suman en el dibujo: con números de onda enteros, se repite sin costuras. */
const WAVES = 44;

/**
 * Relieve del oleaje: pendiente en rojo y verde, altura en azul. Cada ola es sen(a + b), que se descompone en
 * productos de senos por columna y por fila para no calcular un seno por píxel.
 */
export function waveTexture(): THREE.DataTexture {
  const random = seededRandom(733), height = new Float32Array(SIZE * SIZE), sx = new Float32Array(SIZE * SIZE), sy = new Float32Array(SIZE * SIZE);
  const row = (k: number, phase: number, f: (v: number) => number): Float32Array => Float32Array.from({ length: SIZE }, (_, i) => f((i / SIZE) * k * Math.PI * 2 + phase));
  for (let w = 0; w < WAVES; w++) {
    // El viento manda: casi todas las olas corren en un abanico de unos 100 grados.
    const angle = 0.6 + (random() - 0.5) * 1.8, length = 2 + 30 * random() ** 1.6, kx = Math.round(Math.cos(angle) * length), ky = Math.round(Math.sin(angle) * length);
    const k = Math.hypot(kx, ky);
    if (k < 1) continue;
    const phase = random() * Math.PI * 2, steep = 1 / Math.sqrt(k + 3), amplitude = steep / k;
    const sinX = row(kx, phase, Math.sin), cosX = row(kx, phase, Math.cos), sinY = row(ky, 0, Math.sin), cosY = row(ky, 0, Math.cos);
    for (let y = 0, i = 0; y < SIZE; y++) {
      const s = sinY[y], c = cosY[y];
      for (let x = 0; x < SIZE; x++, i++) {
        const slope = cosX[x] * c - sinX[x] * s;
        height[i] += (sinX[x] * c + cosX[x] * s) * amplitude;
        sx[i] += slope * steep * (kx / k);
        sy[i] += slope * steep * (ky / k);
      }
    }
  }
  const spread = (a: Float32Array): number => Math.sqrt(a.reduce((sum, v) => sum + v * v, 0) / a.length);
  const tilt = 2.6 * Math.max(spread(sx), spread(sy)), rise = 2.6 * spread(height), data = new Uint8Array(SIZE * SIZE * 4);
  const pack = (v: number): number => Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255)));
  for (let i = 0; i < SIZE * SIZE; i++) data.set([pack(sx[i] / tilt), pack(sy[i] / tilt), pack(height[i] / rise), 255], i * 4);
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Lo que comparten el mar y su reflejo: el dibujo de las olas y la hora. */
export interface Swell { readonly waves: { value: THREE.Texture }; readonly time: { value: number } }

/** Pendiente del agua (x, z) y altura de la cresta en un punto: mar de fondo, oleaje y rizo, cada uno a su paso. */
export const SWELL = `
uniform sampler2D waves;
uniform float time;
vec3 swellAt( vec2 p ) {
  vec3 a = texture2D( waves, p / 6100.0 + time * vec2( 0.0052, 0.0041 ) ).rgb;
  vec3 b = texture2D( waves, vec2( p.y, -p.x ) / 2300.0 + time * vec2( -0.0083, 0.0122 ) ).rgb;
  vec3 c = texture2D( waves, p / 610.0 + time * vec2( 0.031, 0.022 ) ).rgb;
  a = a * 2.0 - 1.0; b = b * 2.0 - 1.0; c = c * 2.0 - 1.0;
  return vec3( a.xy * 0.42 + vec2( -b.y, b.x ) * 0.36 + c.xy * 0.34, a.z * 0.5 + b.z * 0.36 + c.z * 0.14 );
}
/** Reflejo del agua: casi nada de frente y casi todo a ras. El oleaje evita que el horizonte sea un espejo. */
float waterShine( float facing ) { return 0.1 + 0.95 * pow( 1.0 - clamp( facing + 0.05, 0.0, 1.0 ), 2.6 ); }`;

/** Inclinación de las olas: cuánto rompen los reflejos. */
export const CHOP = 0.2;

/** Mar de noche: agua oscura, crestas con algo de espuma y el rielar de la luna. Los reflejos se suman después (wetRoad.ts). */
export class Sea {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly swell: Swell = { waves: { value: waveTexture() }, time: { value: 0 } };

  constructor(theme: Theme, level: number, center: THREE.Vector2, size: number) {
    const color = (hex: number): { value: THREE.Color } => ({ value: new THREE.Color(hex) });
    const material = new THREE.ShaderMaterial({
      fog: true,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.swell,
        deep: color(theme.ground), crest: color(theme.groundLine), moonlight: color(theme.sun), moon: { value: lightFrom(theme) },
      },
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
varying vec3 vPlace;
#include <fog_pars_fragment>
${SWELL}
void main() {
  vec3 look = normalize( vPlace - cameraPosition ), sea = swellAt( vPlace.xz );
  float far = length( vPlace - cameraPosition );
  // La luna da en la cara de cada ola que la mira, y el agua se aclara en las crestas, por donde pasa la luz.
  float lit = max( 0.0, dot( sea.xy, normalize( -moon.xz ) ) );
  vec3 color = deep + crest * ( 0.05 * smoothstep( -0.5, 0.9, sea.z ) + 0.42 * lit * lit + 0.13 * lit );
  // Espuma: hilos finos que se rompen sobre las crestas.
  vec3 froth = texture2D( waves, vPlace.xz / 260.0 - time * vec2( 0.012, 0.009 ) ).rgb;
  float thread = 1.0 - smoothstep( 0.0, 0.085, abs( froth.b - 0.5 + 0.2 * ( froth.r - 0.5 ) ) );
  float foam = thread * smoothstep( 0.3, 0.62, sea.z );
  color += mix( crest, moonlight, 0.35 ) * foam * 0.34 * exp( - far * 0.0004 );
  // Rielar: un camino de luz hacia la luna, hecho de destellos en las olas que la miran.
  float path = max( 0.0, dot( normalize( look.xz ), normalize( moon.xz ) ) );
  float spark = smoothstep( 0.18, 0.85, lit + 0.5 * ( froth.r - 0.5 ) );
  color += moonlight * ( pow( path, 140.0 ) * ( 0.05 + 1.5 * spark * spark ) + pow( path, 14.0 ) * 0.16 * spark ) * smoothstep( 0.0, 0.06, - look.y );
  gl_FragColor = vec4( color, 1.0 );
  #include <colorspace_fragment>
  #include <fog_fragment>
  // La opacidad cero marca lo que después recibe reflejos.
  gl_FragColor.a = 0.0;
}`,
    });
    const geometry = new THREE.PlaneGeometry(size, size, 24, 24).rotateX(-Math.PI / 2).translate(center.x, level, center.y);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.matrixAutoUpdate = false;
    this.group.add(this.mesh);
  }

  animate(seconds: number): void { this.swell.time.value = seconds; }
}
