import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { moonTexture } from '../cityTextures';
import { stars } from '../sky';
import { SUNWARD_POWER } from '../tones';
import { glowTexture } from '../textures';
import { createHorizon } from './horizon';
import type { ClassicLook } from './look';
import { CLASSIC_SKIES, RAMP_DEGREES } from './look';

const RADIUS = 20000;
const PUFFS = 512;

/** Los colores van tal como se ven, sin pasar por la luz lineal: igual que la bruma. */
const seen = (hex: number): THREE.Color => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

/** Nubes en una loseta que se repite: bultos grandes en rojo, medianos en verde, menudos en azul y jirones en alfa. */
function puffTexture(): THREE.DataTexture {
  const data = new Uint8Array(PUFFS * PUFFS * 4), layers = [[4, 21], [8, 22], [16, 23], [32, 24], [64, 25]].map(([cells, seed]) => ({ cells, noise: valueNoise(seed) }));
  // Ruido de celda entera: se cierra solo cuando las celdas dividen a 64.
  const at = (k: number, u: number, v: number): number => {
    const { cells, noise } = layers[k], x = u * cells, y = v * cells, wrap = (dx: number, dy: number): number => noise(x + dx * cells, y + dy * cells);
    const bx = Math.max(0, (u - 0.75) * 4), by = Math.max(0, (v - 0.75) * 4);
    return (wrap(0, 0) * (1 - bx) + wrap(-1, 0) * bx) * (1 - by) + (wrap(0, -1) * (1 - bx) + wrap(-1, -1) * bx) * by;
  };
  for (let y = 0, i = 0; y < PUFFS; y++) for (let x = 0; x < PUFFS; x++, i += 4) {
    const u = x / PUFFS, v = y / PUFFS, n = layers.map((_, k) => at(k, u, v));
    // Coliflor: el valor absoluto da lóbulos redondos con pliegues.
    const billow = (k: number): number => 1 - Math.abs(n[k] * 2 - 1);
    data[i] = 255 * n[0];
    data[i + 1] = 255 * (billow(1) * 0.6 + billow(2) * 0.4);
    data[i + 2] = 255 * (billow(3) * 0.65 + n[4] * 0.35);
    data[i + 3] = 255 * (n[2] * 0.5 + n[3] * 0.5);
  }
  const texture = new THREE.DataTexture(data, PUFFS, PUFFS);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export interface ClassicVault { readonly group: THREE.Group; animate(seconds: number): void }

/** Bóveda: los colores del cielo de la pista por alturas, el sol, nubes que se mueven y lo que hay en el horizonte. */
export function createClassicSky(look: ClassicLook): ClassicVault {
  const { ramp, sun, sunColor, glow, clouds, night } = CLASSIC_SKIES[look.layout.sky], group = new THREE.Group(), direction = new THREE.Vector3(...sun).normalize(), time = { value: 0 };
  const low = direction.y < 0.2;
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    defines: { ...(clouds ? { CLOUDS: 1 } : {}), ...(night ? { NIGHT: 1 } : {}) },
    uniforms: {
      ramp: { value: ramp.map(seen) }, heights: { value: RAMP_DEGREES.map((d) => Math.sin((d * Math.PI) / 180)) }, glow: { value: seen(glow) }, sun: { value: direction }, sunColor: { value: seen(sunColor) },
      lit: { value: seen(clouds?.lit ?? 0) }, shade: { value: seen(clouds?.shade ?? 0) }, cover: { value: clouds?.cover ?? 0 }, puffs: { value: clouds ? puffTexture() : null }, time, low: { value: low ? 1 : 0 },
    },
    vertexShader: `
varying vec3 vLook;
void main() {
  vLook = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,
    fragmentShader: `
uniform vec3 ramp[ 8 ];
uniform float heights[ 8 ];
uniform vec3 glow;
uniform vec3 sun;
uniform vec3 sunColor;
uniform vec3 lit;
uniform vec3 shade;
uniform float cover;
uniform sampler2D puffs;
uniform float time;
uniform float low;
varying vec3 vLook;
#ifdef CLOUDS
float thick( vec2 p ) {
  // Cada capa va girada respecto a la anterior: así no se adivina la cuadrícula del ruido.
  vec2 q = mat2( 0.8, 0.6, -0.6, 0.8 ) * p, r = mat2( 0.35, 0.94, -0.94, 0.35 ) * p;
  vec4 a = texture2D( puffs, p * 0.11 + time * vec2( 0.0011, 0.0004 ) ), b = texture2D( puffs, q * 0.31 + time * vec2( 0.0026, 0.0011 ) ), c = texture2D( puffs, r * 0.93 + time * vec2( 0.004, 0.0019 ) );
  return a.r * 0.5 + a.g * 0.23 + b.g * 0.16 + b.b * 0.06 + c.g * 0.05 + c.a * 0.03;
}
#endif
void main() {
  vec3 look = normalize( vLook );
  // La bruma del horizonte, la misma que tapa el suelo (atmosphere.ts).
  float sunward = pow( max( 0.0, 0.5 + 0.5 * dot( normalize( look.xz + vec2( 0.0001 ) ), normalize( sun.xz ) ) ), ${SUNWARD_POWER.toFixed(2)} );
  vec3 air = mix( ramp[ 0 ], glow, sunward ), color = air;
  for ( int i = 1; i < 8; i ++ ) color = mix( color, ramp[ i ], smoothstep( heights[ i - 1 ], heights[ i ], look.y ) );
  float facing = max( 0.0, dot( look, sun ) );
  #ifndef NIGHT
  color = mix( color, glow, ( pow( facing, 6.0 ) * 0.3 + pow( facing, 40.0 ) * 0.35 ) );
  float disc = low > 0.5 ? smoothstep( 0.9962, 0.9967, facing ) : smoothstep( 0.9986, 0.9992, facing );
  color = mix( color, sunColor, min( 1.0, disc + pow( facing, 420.0 ) * 0.8 ) );
  #endif
  #ifdef CLOUDS
  if ( look.y > 0.012 ) {
    // Una capa plana vista desde abajo: hacia el horizonte se apelotonan.
    vec2 p = look.xz / ( look.y + 0.11 ) * 2.6;
    float t = thick( p ), edge = 0.72 - cover * 0.42, body = smoothstep( edge, edge + 0.13, t );
    if ( body > 0.0 ) {
      // Se mira cuánta nube hay hacia el sol: donde hay menos, llega la luz.
      float toward = thick( p + normalize( sun.xz ) * 0.34 ), light = clamp( 0.62 + ( t - toward ) * 4.2 - ( t - edge ) * 1.5, 0.0, 1.0 );
      vec3 cloud = mix( shade, lit, light );
      cloud = mix( cloud, sunColor, pow( facing, 12.0 ) * 0.5 * ( 1.0 - body * 0.5 ) );
      float reach = smoothstep( 0.012, 0.16, look.y );
      color = mix( color, mix( color, cloud, 0.35 + 0.65 * reach ), body * ( 0.25 + 0.75 * reach ) * 0.94 );
    }
  }
  #endif
  gl_FragColor = vec4( color, 1.0 );
}`,
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 48, 32), material));
  if (night) {
    group.add(stars());
    // Silence tiene una luna enorme sobre el horizonte; en las demás noches solo hay estrellas.
    if (look.layout.venue === 'silence') {
      const place = new THREE.Vector3(0.1, 0.24, -1).normalize().multiplyScalar(RADIUS * 0.9), flat = { fog: false, depthWrite: false, transparent: true } as const;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x5a6ea8, opacity: 0.55, blending: THREE.AdditiveBlending, ...flat }));
      const moon = new THREE.Mesh(new THREE.CircleGeometry(2300, 64), new THREE.MeshBasicMaterial({ map: moonTexture(), ...flat }));
      halo.scale.setScalar(13000);
      halo.position.copy(place);
      moon.position.copy(place);
      moon.lookAt(0, 0, 0);
      halo.renderOrder = -10;
      moon.renderOrder = -9;
      group.add(halo, moon);
    }
  }
  const horizon = createHorizon(look);
  if (horizon) group.add(horizon);
  group.traverse((o) => { o.frustumCulled = false; });
  return { group, animate: (seconds) => { time.value = seconds; } };
}
