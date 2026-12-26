import * as THREE from 'three';
import { Vec3 } from '../math/vec3';
import type { Track, TrackFrame, TrackSpan } from '../track/track';
import { createFrame } from '../track/track';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import type { Theme } from './palette';

/** Radio de la bóveda, y lo que deja libre a cada lado en una pista más ancha de lo normal. */
const RADIUS = 640;
const ASIDE = 95;
const LIFT = 95;
const SHELL = 34;
const SIDES = 40;
const STEP = 110;
const STEEL = 0x232936;
const DARK = 0x10141d;

const radiusAt = (f: TrackFrame): number => Math.max(RADIUS, f.halfWidth + ASIDE);

/** Punto de la bóveda, a `out` unidades por fuera de ella: `i` de 0 a SIDES desde debajo del asfalto hacia la izquierda. */
const vault = (f: TrackFrame, i: number, out: number): Vec3 => {
  const angle = (i / SIDES) * Math.PI * 2, r = radiusAt(f) + out;
  return new Vec3().copy(f.pos).addScaled(f.basis.up, LIFT - Math.cos(angle) * r).addScaled(f.basis.left, Math.sin(angle) * r);
};

/**
 * Bóveda por dentro: azulejos que se encienden al paso de anillos de luz. Los anillos avanzan en el sentido de la
 * carrera casi tan deprisa como las naves, de modo que quien corre los ve acercarse despacio y girar a su alrededor.
 */
const FRAGMENT = `
uniform float time;
uniform float reach;
uniform vec3 hues[ 4 ];
varying vec2 vWall;
#include <fog_pars_fragment>
float chance( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
vec3 hue( float t ) {
  t = fract( t ) * 4.0;
  return t < 1.0 ? mix( hues[ 0 ], hues[ 1 ], t ) : t < 2.0 ? mix( hues[ 1 ], hues[ 2 ], t - 1.0 ) : t < 3.0 ? mix( hues[ 2 ], hues[ 3 ], t - 2.0 ) : mix( hues[ 3 ], hues[ 0 ], t - 3.0 );
}
void main() {
  float around = vWall.x, along = vWall.y, moving = along - time * 2150.0;
  // Azulejos hexagonales: filas alternas desplazadas media pieza.
  vec2 grid = vec2( around * 36.0, along / 118.0 );
  float row = floor( grid.y );
  grid.x += 0.5 * mod( row, 2.0 );
  vec2 cell = vec2( mod( floor( grid.x ), 36.0 ), row ), in_ = fract( grid ) - 0.5;
  float edge = max( abs( in_.x ), max( abs( in_.y ), abs( in_.x ) * 0.6 + abs( in_.y ) * 0.78 ) );
  float soft = fwidth( edge ) + 0.02, tile = 1.0 - smoothstep( 0.43 - soft, 0.43 + soft, edge );
  float detail = 1.0 - smoothstep( 0.12, 0.5, soft );
  // Anillos anchos y suaves, y dos brazos en espiral que los cruzan.
  float ring = pow( max( 0.0, 0.5 + 0.5 * cos( moving * 6.2832 / 1500.0 ) ), 7.0 );
  float arm = pow( max( 0.0, 0.5 + 0.5 * cos( 6.2832 * ( around * 2.0 + moving / 4200.0 ) ) ), 5.0 );
  float spark = chance( cell + floor( time * 1.5 + chance( cell ) ) );
  vec3 tone = hue( along / 9000.0 + time * 0.03 ), other = hue( along / 9000.0 + time * 0.03 + 0.5 );
  float lit = mix( 1.0, tile * ( 0.55 + 0.75 * chance( cell ) ), detail );
  vec3 color = tone * ( 0.05 + 0.95 * ring ) * lit + other * arm * 0.42 * lit;
  color += mix( tone, vec3( 1.0 ), 0.35 ) * step( 0.985, spark ) * tile * detail * 0.7;
  // Costillas oscuras entre módulos y claridad que entra por las bocas.
  float rib = smoothstep( 0.035, 0.05, abs( fract( along / 944.0 ) - 0.5 ) );
  float mouth = exp( - min( along, reach - along ) / 420.0 );
  color = color * mix( 0.12, 1.0, rib ) + vec3( 0.5, 0.6, 0.95 ) * mouth * 0.45;
  gl_FragColor = vec4( color, 1.0 );
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export interface LightTunnel { readonly group: THREE.Group; animate(seconds: number): void }

/** Violeta, rosa, oro y cian, en luz lineal. */
const HUES = [new THREE.Color(0.27, 0.05, 0.62), new THREE.Color(0.86, 0.09, 0.42), new THREE.Color(0.95, 0.42, 0.08), new THREE.Color(0.03, 0.5, 0.72)] as const;

/** @param colors los del tema, si tiene unos propios */
export function createLightTunnels(track: Track, colors?: Theme['tunnel']): LightTunnel {
  const group = new THREE.Group(), time = { value: 0 }, hues = colors?.map((c) => new THREE.Color(c)) ?? HUES;
  for (const span of track.zones.tunnels) group.add(vaultMesh(track, span, time, hues), hull(track, span));
  return { group, animate: (seconds) => { time.value = seconds % 900; } };
}

function vaultMesh(track: Track, { start, length }: TrackSpan, time: { value: number }, hues: readonly THREE.Color[]): THREE.Mesh {
  const steps = Math.round(length / STEP), positions: number[] = [], walls: number[] = [], index: number[] = [], f = createFrame();
  for (let k = 0; k <= steps; k++) {
    track.sample(start + (k * length) / steps, f);
    for (let i = 0; i <= SIDES; i++) {
      const p = vault(f, i, 0);
      positions.push(p.x, p.y, p.z);
      walls.push(i / SIDES, (k * length) / steps);
      if (k === steps || i === SIDES) continue;
      const a = k * (SIDES + 1) + i, b = a + SIDES + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('wall', new THREE.Float32BufferAttribute(walls, 2));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    fog: true, side: THREE.DoubleSide,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time, reach: { value: length }, hues: { value: hues } },
    vertexShader: `
attribute vec2 wall;
varying vec2 vWall;
#include <fog_pars_vertex>
void main() {
  vWall = wall;
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: FRAGMENT,
  });
  return new THREE.Mesh(geometry, material);
}

/** Casco por fuera, con costillas y luces, y un collar en cada boca. */
function hull(track: Track, { start, length }: TrackSpan): THREE.Mesh {
  const solid = new MeshBuilder(), glow = new MeshBuilder(), a = createFrame(), b = createFrame();
  const steps = Math.round(length / (STEP * 2)), outer = SHELL;
  for (let k = 0; k < steps; k++) {
    track.sample(start + (k * length) / steps, a); track.sample(start + ((k + 1) * length) / steps, b);
    for (let i = 0; i < SIDES; i += 2) {
      solid.quad(vault(b, i, outer), vault(b, i + 2, outer), vault(a, i + 2, outer), vault(a, i, outer), (i / 2 + k) % 3 ? DARK : STEEL);
      if (k % 4 === 0) solid.box((x, y, z) => vault(z ? a : b, i + (x ? 0 : 2), outer + (y ? 40 : 0)), STEEL);
      if (k % 4 === 2 && i % 4 === 0) glow.quad(vault(b, i + 0.3, outer + 3), vault(b, i + 1.7, outer + 3), vault(a, i + 1.7, outer + 3), vault(a, i + 0.3, outer + 3), i % 8 ? 0x5a3aa8 : 0xc98a45);
    }
  }
  for (const [s, dir] of [[start, -1], [start + length, 1]] as const) {
    for (const [out, gap, thick, color] of [[0, -4, 130, 0xb59aff], [90, 40, 120, 0xff5a9a], [180, 90, 110, 0x5fe0f5]] as const) {
      track.sample(s + dir * out, a); track.sample(s + dir * (out + 60), b);
      for (let i = 0; i < SIDES; i++) {
        solid.box((x, y, z) => vault(z ? a : b, i + (x ? 0 : 1), gap + (y ? thick : 0)), i % 2 ? STEEL : DARK);
        // Por la cara que ve quien llega y por la que ve quien sale.
        if (i % 4 === 3) continue;
        const face = b, r0 = gap + thick * 0.3, r1 = gap + thick * 0.52;
        glow.quad(vault(face, i + 0.08, r0), vault(face, i + 0.92, r0), vault(face, i + 0.92, r1), vault(face, i + 0.08, r1), color);
      }
    }
  }
  return new THREE.Mesh(solid.build({ glow }), mixedMaterial({ side: THREE.DoubleSide }));
}
