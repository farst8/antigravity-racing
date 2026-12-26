import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { Vec3 } from '../../math/vec3';
import type { Living } from '../cityLife';
import { HAZE } from '../monuments/monument';
import { glowTexture } from '../textures';

type Spot = readonly [x: number, z: number];

/** Río: por dónde va, su altura, lo que mide a cada lado del centro y lo deprisa que corre. */
export interface River { readonly path: readonly Spot[]; readonly y: number; readonly half: number }
/** Cascada: el borde por el que cae, visto de frente de izquierda a derecha, y sus alturas. */
export interface Fall {
  readonly lip: readonly Spot[];
  readonly top: number;
  readonly bottom: number;
  /** Lo que sale despedida hacia delante, si no cae pegada a la roca. */
  readonly lean?: number;
  /** Donde la cruza la pista, el agua es solo un velo. */
  readonly veil?: { readonly at: Spot; readonly half: number };
}
/** Agua que baja por una rampa: sus dos orillas, de arriba abajo. */
export type Rapid = ReadonlyArray<readonly [left: Vec3, right: Vec3]>;
/** Colores del agua: honda, clara y espuma. */
export interface WaterTone { readonly deep: number; readonly light: number; readonly foam: number }

const STEP = 170;
/** Filas de la cortina, de arriba abajo; lo que asoma por delante del borde y lo que se separa aún más al caer. */
const ROWS = 7;
const OVER = 170;
const LEAN = 120;

const NOISE = `
float chance( vec2 p ) { return fract( sin( dot( mod( p, 977.0 ), vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
float drift( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( chance( i ), chance( i + vec2( 1.0, 0.0 ) ), f.x ), mix( chance( i + vec2( 0.0, 1.0 ) ), chance( i + 1.0 ), f.x ), f.y );
}`;

const VERTEX = `
attribute float thin;
varying vec2 vUv;
varying float vThin;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vThin = thin;
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const HEAD = `
uniform float time;
uniform vec3 deep;
uniform vec3 light;
uniform vec3 foam;
varying vec2 vUv;
varying float vThin;
#include <fog_pars_fragment>
${NOISE}`;

/** Reparte puntos cada pocas unidades por una línea quebrada, con sus curvas suavizadas. */
function along(path: readonly Spot[]): Array<{ readonly x: number; readonly z: number; readonly at: number; readonly nx: number; readonly nz: number }> {
  const curve = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), length = curve.getLength(), n = Math.max(2, Math.ceil(length / STEP)), p = new THREE.Vector3(), t = new THREE.Vector3();
  return Array.from({ length: n + 1 }, (_, i) => {
    curve.getPointAt(i / n, p);
    curve.getTangentAt(i / n, t);
    return { x: p.x, z: p.z, at: (i / n) * length, nx: -t.z, nz: t.x };
  });
}

function sheet(rows: ReadonlyArray<ReadonlyArray<{ readonly p: Vec3; readonly uv: Spot; readonly thin: number }>>): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry(), wide = rows[0].length, index: number[] = [];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat().flatMap(({ p }) => [p.x, p.y, p.z]), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(rows.flat().flatMap(({ uv }) => [...uv]), 2));
  geometry.setAttribute('thin', new THREE.Float32BufferAttribute(rows.flat().map(({ thin }) => thin), 1));
  for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < wide - 1; k++) { const a = j * wide + k; index.push(a, a + wide, a + wide + 1, a, a + wide + 1, a + 1); }
  geometry.setIndex(index);
  return geometry;
}

const smooth = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/**
 * Agua que corre: ríos que siguen un cauce y cascadas que caen de un borde, con la bruma que levantan al llegar abajo.
 * Es solo dibujo: las naves la cruzan sin notarla.
 * @param steam de dónde sale vapor sin que caiga agua
 */
export function createWater(rivers: readonly River[], falls: readonly Fall[], tone: WaterTone, rapids: readonly Rapid[] = [], steam: readonly Vec3[] = []): Living {
  const group = new THREE.Group(), time = { value: 0 }, color = (hex: number): { value: THREE.Color } => ({ value: new THREE.Color(hex) });
  const uniforms = { deep: color(tone.deep), light: color(tone.light), foam: color(tone.foam) }, base = { fog: true, defines: { HAZE }, side: THREE.DoubleSide, vertexShader: VERTEX };
  const own = (): Record<string, THREE.IUniform> => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms, time });

  const stream = new THREE.ShaderMaterial({
    ...base, uniforms: own(),
    fragmentShader: `${HEAD}
void main() {
  // vUv.x va de orilla a orilla, de -1 a 1; vUv.y, río abajo, en unidades.
  float side = abs( vUv.x ), pace = time * ( 620.0 - 260.0 * side );
  float swirl = drift( vec2( vUv.x * 5.0, ( vUv.y - pace * 0.55 ) / 420.0 ) );
  float ripple = drift( vec2( vUv.x * 17.0 + swirl * 1.6, ( vUv.y - pace ) / 210.0 ) ), thread = drift( vec2( vUv.x * 46.0 + swirl * 3.0, ( vUv.y - pace * 1.15 ) / 330.0 ) );
  vec3 color = mix( deep, light, 0.16 + 0.5 * ripple * swirl );
  float white = smoothstep( 0.6, 0.86, thread * 0.6 + ripple * 0.5 ) * 0.5 ;
  // Al llegar al borde se vuelve espuma.
  white = max( white, vThin * ( 0.5 + 0.5 * thread ) );
  gl_FragColor = vec4( mix( color, foam, clamp( white, 0.0, 0.92 ) ), 1.0 );
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
  for (const { path, y, half } of rivers) {
    const points = along(path), length = points[points.length - 1].at;
    const rows = points.map(({ x, z, at, nx, nz }) => [-1, -0.5, 0, 0.5, 1].map((k) => ({ p: new Vec3(x + nx * half * k, y, z + nz * half * k), uv: [k, at] as const, thin: smooth(1 - (length - at) / 420) })));
    group.add(new THREE.Mesh(sheet(rows), stream));
  }

  for (const rapid of rapids) {
    let far = 0;
    const rows = rapid.map(([left, right], i) => {
      if (i > 0) far += new Vec3().subVectors(left, rapid[i - 1][0]).length();
      // Cuesta abajo va casi toda blanca.
      const steep = i > 0 ? Math.abs(left.y - rapid[i - 1][0].y) / Math.max(1, new Vec3().subVectors(left, rapid[i - 1][0]).length()) : 0;
      return [0, 0.25, 0.5, 0.75, 1].map((k) => ({ p: new Vec3().lerpVectors(left, right, k), uv: [k * 2 - 1, far] as const, thin: Math.min(0.85, steep * 1.5) }));
    });
    group.add(new THREE.Mesh(sheet(rows), stream));
  }

  const curtain = new THREE.ShaderMaterial({
    ...base, uniforms: own(), transparent: true, depthWrite: false, forceSinglePass: true,
    fragmentShader: `${HEAD}
void main() {
  // vUv: a lo ancho y hacia abajo, en unidades. El agua se acelera al caer: los hilos se estiran.
  float down = vUv.y, fallen = sqrt( max( 0.0, down ) + 40.0 ) * 30.0 - time * 760.0;
  float broad = drift( vec2( vUv.x / 210.0, fallen / 620.0 ) ), strand = drift( vec2( vUv.x / 38.0 + broad * 1.4, fallen / 300.0 ) ), fine = drift( vec2( vUv.x / 11.0, fallen / 210.0 ) );
  float body = 0.42 * broad + 0.38 * strand + 0.2 * fine;
  vec3 color = mix( mix( light, deep, 0.35 ), foam, smoothstep( 0.24, 0.72, body ) );
  // El velo se ve entero de lejos y se abre al llegar: nunca tapa la pista.
  float open = smoothstep( 260.0, 1900.0, vFogDepth );
  float alpha = mix( smoothstep( 0.06, 0.44, body ) * 0.93, smoothstep( 0.6 - 0.32 * open, 0.8 - 0.2 * open, body ) * ( 0.3 + 0.42 * open ), vThin );
  gl_FragColor = vec4( color * ( 0.7 + 0.45 * body ), alpha );
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
  const random = seededRandom(812), puffs: Array<{ readonly x: number; readonly y: number; readonly z: number; readonly size: number; readonly phase: number }> = [];
  for (const { lip, top, bottom, veil, lean = LEAN } of falls) {
    const points = along(lip), tall = top - bottom;
    const rows = Array.from({ length: ROWS + 1 }, (_, j) => {
      // La primera fila aún corre por encima del llano; la segunda ya se dobla.
      const t = Math.max(0, j - 1) / (ROWS - 1), down = j === 0 ? -8 : 14 + (tall - 14) * t ** 1.3, out = j === 0 ? -160 : OVER + lean * Math.sqrt(t);
      return points.map(({ x, z, at, nx, nz }) => ({ p: new Vec3(x + nx * out, top - down, z + nz * out), uv: [at, down] as const, thin: veil ? smooth(1.6 - Math.hypot(x - veil.at[0], z - veil.at[1]) / veil.half) : 0 }));
    });
    const mesh = new THREE.Mesh(sheet(rows), curtain);
    mesh.renderOrder = 2;
    group.add(mesh);
    for (let i = 0; i < points.length; i++) {
      const { x, z, nx, nz } = points[i], far = OVER + lean + random() * 330;
      // Donde pasa la pista no se levanta bruma: hay que ver por dónde se va.
      if (veil && Math.hypot(x - veil.at[0], z - veil.at[1]) < veil.half * 1.9) continue;
      puffs.push({ x: x + nx * far, y: bottom + 30 + random() * 130, z: z + nz * far, size: 330 + random() * 420, phase: random() });
    }
  }

  for (const { x, y, z } of steam) puffs.push({ x, y, z, size: 380 + random() * 380, phase: random() });

  if (puffs.length > 0) {
    // Bruma: manchas blandas de cara a la cámara que suben, crecen y se deshacen.
    const quad = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1);
    quad.setAttribute('position', plane.getAttribute('position'));
    quad.setAttribute('uv', plane.getAttribute('uv'));
    quad.setIndex(plane.getIndex());
    quad.setAttribute('spot', new THREE.InstancedBufferAttribute(Float32Array.from(puffs.flatMap(({ x, y, z, size }) => [x, y, z, size])), 4));
    quad.setAttribute('phase', new THREE.InstancedBufferAttribute(Float32Array.from(puffs.map(({ phase }) => phase)), 1));
    quad.instanceCount = puffs.length;
    const mist = new THREE.Mesh(quad, new THREE.ShaderMaterial({
      fog: true, defines: { HAZE }, uniforms: { ...own(), map: { value: glowTexture() } }, transparent: true, depthWrite: false,
      vertexShader: `
attribute vec4 spot;
attribute float phase;
uniform float time;
varying vec2 vUv;
varying float vFade;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  float age = fract( time * 0.11 + phase );
  vFade = sin( age * 3.1416 );
  vec4 mvPosition = viewMatrix * vec4( spot.xyz + vec3( 0.0, age * 330.0, 0.0 ), 1.0 );
  float turn = phase * 6.28 + age * 1.4, c = cos( turn ), s = sin( turn );
  mvPosition.xy += mat2( c, s, -s, c ) * position.xy * spot.w * ( 0.7 + 1.1 * age );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
      fragmentShader: `
uniform sampler2D map;
uniform vec3 foam;
varying vec2 vUv;
varying float vFade;
#include <fog_pars_fragment>
void main() {
  gl_FragColor = vec4( foam, texture2D( map, vUv ).a * vFade * 0.34 );
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    }));
    mist.frustumCulled = false;
    mist.renderOrder = 3;
    group.add(mist);
  }
  return { group, animate: (seconds) => { time.value = seconds % 3600; } };
}
