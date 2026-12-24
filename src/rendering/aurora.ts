import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { alpha, draw } from './canvas';

/** Cortinas: rumbo en que empiezan y acaban, distancia, altura del borde de abajo, alto, brillo y desfase. */
const CURTAINS = [
  { from: -2.5, to: 0.5, radius: 15500, low: 3300, tall: 6400, power: 0.62, phase: 0 },
  { from: 0.1, to: 2.6, radius: 16500, low: 4300, tall: 5600, power: 0.46, phase: 2.1 },
  { from: 2.2, to: 4.3, radius: 14500, low: 3000, tall: 5200, power: 0.42, phase: 4.4 },
  { from: -1.5, to: 1.5, radius: 9000, low: 6900, tall: 4600, power: 0.34, phase: 5.6 },
] as const;
const SEGMENTS = 96;

/** Aurora: cortinas de luz que ondean despacio, verdes por abajo y violetas por arriba. Va con el cielo, así que sigue a la cámara. */
export function createAurora(): THREE.Group {
  const group = new THREE.Group(), time = { value: 0 };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { time },
    vertexShader: `
uniform float time;
attribute vec2 look;
varying vec2 vAt;
varying float vPower;
varying float vFold;
void main() {
  // Pliegues grandes que recorren la cortina y otros menores encima.
  float wave = sin( uv.x * 9.0 + time * 0.11 + look.y ) * 0.62 + sin( uv.x * 23.0 - time * 0.17 + look.y * 2.0 ) * 0.38;
  vec3 place = position;
  place.xz *= 1.0 + 0.11 * wave;
  place.y += 520.0 * sin( uv.x * 6.0 + time * 0.07 + look.y );
  vAt = uv;
  vPower = look.x;
  vFold = wave;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( place, 1.0 );
}`,
    fragmentShader: `
uniform float time;
varying vec2 vAt;
varying float vPower;
varying float vFold;
float hash( float n ) { return fract( sin( n * 12.9898 ) * 43758.5453 ); }
float ray( float x ) { float i = floor( x ), f = fract( x ); return mix( hash( i ), hash( i + 1.0 ), f * f * ( 3.0 - 2.0 * f ) ); }
void main() {
  float rays = 0.45 * ray( vAt.x * 46.0 + time * 0.22 ) + 0.35 * ray( vAt.x * 117.0 - time * 0.31 ) + 0.2 * ray( vAt.x * 17.0 + time * 0.09 );
  float ends = smoothstep( 0.0, 0.16, vAt.x ) * smoothstep( 1.0, 0.84, vAt.x );
  // Los rayos altos son desiguales: cada uno se apaga a su altura.
  float body = smoothstep( 0.0, 0.07, vAt.y ) * pow( max( 0.0, 1.0 - vAt.y / ( 0.55 + 0.45 * rays ) ), 1.5 );
  vec3 color = mix( vec3( 0.16, 1.0, 0.5 ), vec3( 0.08, 0.66, 0.78 ), smoothstep( 0.05, 0.4, vAt.y ) );
  color = mix( color, vec3( 0.5, 0.2, 0.95 ), smoothstep( 0.3, 0.85, vAt.y ) );
  gl_FragColor = vec4( color * body * ends * ( 0.3 + 0.95 * rays * rays + 0.22 * vFold ) * vPower, 1.0 );
  #include <colorspace_fragment>
}`,
  });
  for (const { from, to, radius, low, tall, power, phase } of CURTAINS) {
    const positions: number[] = [], uvs: number[] = [], looks: number[] = [], index: number[] = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i / SEGMENTS, angle = from + (to - from) * u;
      for (const v of [0, 0.5, 1]) {
        // Se inclinan hacia quien mira: de lo contrario parecerían una valla.
        const r = radius * (1 - 0.24 * v);
        positions.push(Math.cos(angle) * r, low + tall * v, Math.sin(angle) * r);
        uvs.push(u, v);
        looks.push(power, phase);
      }
      if (i < SEGMENTS) for (const k of [0, 1]) { const a = i * 3 + k; index.push(a, a + 3, a + 4, a, a + 4, a + 1); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('look', new THREE.Float32BufferAttribute(looks, 2));
    geometry.setIndex(index);
    const curtain = new THREE.Mesh(geometry, material);
    curtain.renderOrder = -8;
    curtain.onBeforeRender = () => { time.value = performance.now() / 1000; };
    group.add(curtain);
  }
  return group;
}

/** Cordillera nevada del horizonte: tres filas de picos que se pierden en la bruma. Se repite a los lados. */
export function rangeTexture(haze: string): THREE.CanvasTexture {
  const W = 2048, H = 512;
  const texture = draw(W, H, (g) => {
    const random = seededRandom(88);
    for (const [fade, count, low, high] of [[0.7, 15, 0.5, 0.95], [0.46, 19, 0.34, 0.68], [0.2, 25, 0.16, 0.42]] as const) {
      for (let i = 0; i < count; i++) {
        const x = ((i + random() * 0.8) / count) * W, tall = H * (low + random() ** 1.5 * (high - low)), wide = tall * (0.7 + random() * 0.6);
        const ridge = (dir: number): Array<[number, number]> => Array.from({ length: 9 }, (_, k) => { const t = (k + 1) / 9; return [dir * wide * t * (0.9 + random() * 0.2), H - tall * (1 - t) ** (0.8 + random() * 0.3)]; });
        const left = ridge(-1), right = ridge(1), crease = Array.from({ length: 6 }, (_, k): [number, number] => [(random() - 0.42) * wide * 0.36 * ((k + 1) / 6 + 0.2), H - tall * (1 - (k + 1) / 6)]);
        for (const wrap of [-W, 0, W]) {
          const shape = (color: string, ...paths: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): void => {
            g.fillStyle = color;
            g.beginPath();
            g.moveTo(x + wrap, H - tall);
            for (const path of paths) for (const [px, py] of path) g.lineTo(x + wrap + px, py);
            g.closePath();
            g.fill();
          };
          // Una cara a la luz de la luna y la otra en sombra, con las canales de nieve.
          shape('#0b1a26', left, [...right].reverse());
          shape('#3d6474', right, [...crease].reverse());
          for (let k = 0; k < 5; k++) {
            const [cx, cy] = crease[k], reach = wide * (0.1 + 0.09 * k);
            g.fillStyle = 'rgba(150,205,214,0.34)';
            g.beginPath(); g.moveTo(x + wrap + cx, cy); g.lineTo(x + wrap + cx - reach * 0.55, cy + tall * 0.17); g.lineTo(x + wrap + cx - reach * 0.12, cy + tall * 0.1); g.fill();
          }
          shape(alpha(haze, fade), left, [...right].reverse());
        }
      }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}
