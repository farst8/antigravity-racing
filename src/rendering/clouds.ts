import * as THREE from 'three';
import { seededRandom } from '../math/random';
import type { Theme } from './palette';
import { MOON } from './sky';

const SIZE = 512;
/** Relieve de las nubes en unidades: cúmulos grandes y bultos menores, con el tamaño de su dibujo. */
const BIG = 850;
const BIG_TILE = 13500;
const SMALL = 300;
const SMALL_TILE = 4300;
/** Hilachas que se ven pasar de cerca: solo dibujo, sin relieve. */
const FINE_TILE = 1250;
/** Rejilla: celdas a lo largo de cada eje. */
const CELLS_X = 250;
const CELLS_Z = 190;
/** Relámpagos que puede haber a la vez, y segundos entre dos del mismo sitio. */
const STORMS = 3;
const STORM_PERIOD = [7.3, 10.9, 14.7];

/** Distancia al punto más cercano de una nube de puntos que se repite sin costuras, de 0 a 1. */
function cells(count: number, random: () => number): Float32Array {
  const spots = Array.from({ length: count * count }, (_, i) => [((i % count) + random()) / count, (Math.floor(i / count) + random()) / count] as const);
  const out = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE, row = Math.floor(v * count);
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE, column = Math.floor(u * count);
      let best = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const c = column + i, r = row + j, spot = spots[((r + count) % count) * count + ((c + count) % count)];
        const dx = spot[0] + Math.floor(c / count) - u, dy = spot[1] + Math.floor(r / count) - v;
        best = Math.min(best, dx * dx + dy * dy);
      }
      out[y * SIZE + x] = Math.min(1, Math.sqrt(best) * count);
    }
  }
  return out;
}

/** Nubes vistas desde arriba: altura en rojo, pendiente en verde y azul, y manchas sueltas en el canal alfa. */
function cloudRelief(): THREE.DataTexture {
  const random = seededRandom(417), octaves = [[4, 0.5], [9, 0.28], [21, 0.15], [47, 0.07]] as const;
  const height = new Float32Array(SIZE * SIZE), patches = cells(5, random);
  for (const [count, weight] of octaves) {
    const layer = cells(count, random);
    // Coliflor: cada celda es una cúpula, y las pequeñas crecen sobre las grandes.
    for (let i = 0; i < height.length; i++) height[i] += weight * Math.sqrt(Math.max(0, 1 - layer[i] ** 2));
  }
  const data = new Uint8Array(SIZE * SIZE * 4), at = (x: number, y: number): number => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  const pack = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i++) {
    data.set([pack(height[i]), pack(0.5 + (at(x + 1, y) - at(x - 1, y)) * 4), pack(0.5 + (at(x, y + 1) - at(x, y - 1)) * 4), pack(1 - patches[i])], i * 4);
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Mar de nubes con relieve de verdad: la luna le da por arriba, la ciudad lo tiñe por debajo y a veces lo enciende un relámpago. */
export class CloudSea {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  private readonly time = { value: 0 };
  private readonly storms = Array.from({ length: STORMS }, () => new THREE.Vector4());

  constructor(theme: Theme, private readonly level: number, private readonly center: THREE.Vector2, private readonly width: number, private readonly depth: number) {
    const color = (hex: number): { value: THREE.Color } => ({ value: new THREE.Color(hex) });
    const material = new THREE.ShaderMaterial({
      fog: true,
      defines: { HAZE: '0.8' },
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), relief: { value: cloudRelief() }, time: this.time,
        shade: color(theme.ground), crest: color(theme.groundLine), horizon: color(theme.skyHorizon), moon: { value: MOON }, storms: { value: this.storms },
      },
      vertexShader: `
uniform sampler2D relief;
uniform float time;
varying vec3 vPlace;
varying float vLift;
#include <fog_pars_vertex>
void main() {
  vPlace = position;
  vec2 drift = time * vec2( 22.0, 9.0 );
  float big = textureLod( relief, ( position.xz + drift ) / ${BIG_TILE.toFixed(1)}, 2.0 ).r;
  float small = textureLod( relief, ( position.zx - drift * 1.6 ) / ${SMALL_TILE.toFixed(1)}, 3.0 ).r;
  vLift = big * 0.76 + small * 0.24;
  vPlace.y += ( big - 0.72 ) * ${BIG.toFixed(1)} + ( small - 0.7 ) * ${SMALL.toFixed(1)};
  vec4 mvPosition = viewMatrix * vec4( vPlace, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
      fragmentShader: `
uniform sampler2D relief;
uniform float time;
uniform vec3 shade;
uniform vec3 crest;
uniform vec3 horizon;
uniform vec3 moon;
uniform vec4 storms[ ${STORMS} ];
varying vec3 vPlace;
varying float vLift;
#include <fog_pars_fragment>
void main() {
  vec2 drift = time * vec2( 22.0, 9.0 );
  vec4 big = texture2D( relief, ( vPlace.xz + drift ) / ${BIG_TILE.toFixed(1)} );
  vec4 small = texture2D( relief, ( vPlace.zx - drift * 1.6 ) / ${SMALL_TILE.toFixed(1)} );
  vec4 fine = texture2D( relief, ( vPlace.xz + drift * 2.2 ) / ${FINE_TILE.toFixed(1)}, 0.6 );
  vec2 slope = ( big.gb - 0.5 ) * 1.7 + ( small.bg - 0.5 ) * 0.95 + ( fine.gb - 0.5 ) * 0.42;
  vec3 up = normalize( vec3( - slope.x, 0.5, - slope.y ) );
  float height = big.r * 0.52 + small.r * 0.32 + fine.r * 0.16;
  // La luz se cuela en la nube: el lado en sombra nunca es negro, y los bordes contra la luna se encienden.
  float lit = clamp( dot( up, normalize( moon + vec3( 0.0, 0.25, 0.0 ) ) ) * 0.62 + 0.38, 0.0, 1.0 );
  float puffy = smoothstep( 0.5, 0.9, height );
  vec3 color = mix( shade, crest * 1.25, lit * lit * ( 0.02 + 0.98 * puffy * puffy ) );
  // Resplandor de la ciudad en los claros entre cúmulos.
  float gap = pow( 1.0 - smoothstep( 0.34, 0.86, height ), 1.25 ), town = smoothstep( 0.25, 0.7, texture2D( relief, vPlace.zx / 41000.0 ).a );
  vec3 below = mix( vec3( 0.5, 0.09, 0.3 ), vec3( 0.95, 0.4, 0.1 ), smoothstep( 0.3, 0.7, texture2D( relief, vPlace.xz / 27000.0 ).a ) );
  color += below * ( gap * ( 0.3 + 1.5 * town ) + 0.3 * town * town * ( 1.0 - 0.7 * height ) );
  for ( int i = 0; i < ${STORMS}; i ++ ) {
    vec2 away = ( vPlace.xz - storms[ i ].xy ) / storms[ i ].w;
    color += vec3( 0.5, 0.56, 1.0 ) * storms[ i ].z * exp( - dot( away, away ) ) * ( 0.25 + 0.9 * height * height );
  }
  gl_FragColor = vec4( color, 1.0 );
  #include <fog_fragment>
  // A lo lejos se funde con el horizonte, sin que se vea dónde acaba.
  gl_FragColor.rgb = mix( gl_FragColor.rgb, horizon, smoothstep( 9000.0, 27000.0, distance( vPlace, cameraPosition ) ) );
  #include <colorspace_fragment>
}`,
    });
    const geometry = new THREE.PlaneGeometry(width, depth, CELLS_X, CELLS_Z).rotateX(-Math.PI / 2).translate(center.x, level, center.y);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }

  /** Altura media de las nubes. */
  get top(): number { return this.level; }

  animate(seconds: number): void {
    this.time.value = seconds;
    this.storms.forEach((storm, i) => {
      const period = STORM_PERIOD[i], turn = Math.floor(seconds / period), t = seconds - turn * period;
      const chance = (k: number): number => { const v = Math.sin((turn + 1) * 12.9898 * (i + 1) + k * 78.233) * 43758.5453; return v - Math.floor(v); };
      // Dos latidos suaves: ilumina la nube por dentro, sin fogonazo.
      const beat = (at: number): number => (t < at ? 0 : Math.min(1, (t - at) / 0.12) * Math.exp(-Math.max(0, t - at - 0.12) * 3.4));
      storm.set(this.center.x + (chance(1) - 0.5) * this.width * 0.8, this.center.y + (chance(2) - 0.5) * this.depth * 0.8, 0.5 * beat(0.4) + 0.34 * beat(0.4 + 0.35 + chance(3) * 0.4), 1500 + chance(4) * 1900);
    });
  }
}
