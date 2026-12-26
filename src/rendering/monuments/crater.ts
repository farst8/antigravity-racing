import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import type { Monument, MonumentPlan } from './monument';
import { HAZE, livingSkin } from './monument';

/** Centro de la espiral, donde menos cerca pasa la pista; radio del lago, y el cono: falda, boca y altura. */
const PLACE = { x: 300, z: -2100 } as const;
const LAKE = 3100;
const CONE = { foot: 1560, mouth: 480, top: 4400 } as const;
const PLUME = { wide: 9000, tall: 12500 } as const;

/** Roca negra con coladas que bajan de la boca; la lava se enfría por el camino. */
const SLOPE = `
  float turn = atan( vPlace.z, vPlace.x ), fall = 1.0 - vUv.y;
  float wander = 0.55 * drift( vec2( turn * 2.2 + 20.0, fall * 3.5 ) ) + 0.2 * drift( vec2( turn * 7.0 + 60.0, fall * 9.0 ) );
  float lane = abs( fract( ( turn + wander ) * 1.1141 ) - 0.5 ), wide = 0.03 + 0.045 * drift( vec2( floor( ( turn + wander ) * 1.1141 ) * 7.3, 1.0 ) ) + 0.045 * fall;
  float flow = 1.0 - smoothstep( wide * 0.6, wide, lane );
  float crust = drift( vec2( turn * 34.0, fall * 26.0 - time * 0.55 ) ) * 0.6 + drift( vec2( turn * 90.0, fall * 70.0 - time * 1.1 ) ) * 0.4;
  float heat = flow * ( 1.15 - 0.55 * fall ) * smoothstep( 0.3, 0.75, crust + 0.12 );
  float rough = 0.6 + 0.8 * drift( vec2( turn * 26.0, fall * 34.0 ) );
  vec3 rock = vec3( 0.026, 0.016, 0.016 ) * rough * ( 0.5 + 0.9 * max( 0.0, dot( normalize( vSide ), normalize( vec3( 0.97, 0.3, 0.22 ) ) ) ) );
  float rim = smoothstep( 0.9, 1.0, vUv.y ), lit = flow * 0.3 + 0.22 * ( 1.0 - smoothstep( wide, wide * 2.6, lane ) );
  color = rock + vec3( 0.42, 0.07, 0.01 ) * lit * 0.5 + mix( vec3( 0.8, 0.07, 0.005 ), vec3( 1.5, 0.5, 0.05 ), heat ) * heat + vec3( 1.2, 0.32, 0.04 ) * rim * ( 0.4 + 0.6 * crust );`;
const MOUTH = `
  float swirl = drift( vPlace.xz / 140.0 + time * vec2( 0.3, 0.17 ) ) * 0.6 + drift( vPlace.zx / 55.0 - time * vec2( 0.4, 0.3 ) ) * 0.4;
  color = mix( vec3( 1.3, 0.24, 0.02 ), vec3( 2.0, 1.2, 0.36 ), smoothstep( 0.35, 0.7, swirl ) );`;

/** Columna de ceniza, encendida por debajo. Mira siempre a la cámara, girando solo sobre su eje. */
function createPlume(time: { value: number }): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time },
    vertexShader: `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,
    fragmentShader: `
uniform float time;
varying vec2 vUv;
float chance( vec2 p ) { return fract( sin( dot( mod( p, 977.0 ), vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
float drift( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( chance( i ), chance( i + vec2( 1.0, 0.0 ) ), f.x ), mix( chance( i + vec2( 0.0, 1.0 ) ), chance( i + 1.0 ), f.x ), f.y );
}
float billow( vec2 p ) { return drift( p ) * 0.44 + drift( p * 2.13 + 11.0 ) * 0.27 + drift( p * 4.7 + 31.0 ) * 0.17 + drift( p * 10.3 + 53.0 ) * 0.12; }
void main() {
  float h = vUv.y, x = ( vUv.x - 0.5 ) * 2.0;
  // Sube derecha y el viento la tumba.
  x -= 0.42 * h * h;
  float width = 0.085 + 0.42 * pow( max( 0.0, h ), 0.75 );
  vec2 p = vec2( x * 7.5, h * 13.0 - time * 0.2 );
  // Los borbotones se deforman unos a otros: si no, se notan los cuadros del ruido.
  p += 0.7 * vec2( drift( p * 1.7 + 5.0 ), drift( p.yx * 1.7 + 17.0 ) ) - 0.35;
  float body = billow( p );
  float side = abs( x ) / width, cover = ( 1.0 - smoothstep( 0.45, 1.05, side + 0.75 * ( 0.5 - body ) ) ) * ( 1.0 - smoothstep( 0.62, 1.0, h ) );
  float bulge = billow( p + vec2( 0.13, 0.2 ) );
  float lit = clamp( 0.5 + ( body - bulge ) * 3.6, 0.0, 1.0 ), hot = exp( - h * 10.0 );
  vec3 color = mix( vec3( 0.006, 0.004, 0.005 ), vec3( 0.042, 0.022, 0.023 ), lit ) + vec3( 0.95, 0.13, 0.01 ) * hot * lit * lit + vec3( 0.075, 0.009, 0.002 ) * exp( - h * 2.4 ) * lit;
  gl_FragColor = vec4( color, cover * 0.94 );
  #include <colorspace_fragment>
}`,
  });
  const plume = new THREE.Mesh(new THREE.PlaneGeometry(PLUME.wide, PLUME.tall).translate(0, PLUME.tall / 2, 0), material);
  plume.renderOrder = -5;
  plume.frustumCulled = false;
  return plume;
}

/** El volcán alrededor del cual baja la espiral de Ember Caldera: un cono negro en un lago de lava, echando humo. */
export const CRATER: MonumentPlan = {
  pools: [{ ...PLACE, radius: LAKE }],
  raise(_, ground): Monument {
    const group = new THREE.Group(), time = { value: 0 }, { x, z } = PLACE, bumps = valueNoise(62), { foot, mouth, top } = CONE;
    const rows = 18, profile = Array.from({ length: rows + 1 }, (_, i) => { const t = i / rows; return [mouth + (foot - mouth) * (1 - t) ** 1.7, -70 + (top + 70) * t] as const; });
    const cone = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 72), place = cone.getAttribute('position');
    for (let i = 0; i < place.count; i++) {
      const px = place.getX(i), py = place.getY(i), pz = place.getZ(i), r = Math.hypot(px, pz), ax = px / r, az = pz / r, t = (py + 70) / (top + 70);
      // Barrancos, y un borde mellado.
      const push = 1 + 0.16 * (bumps(ax * 3 + 9, az * 3 + 9) - 0.5) * 2 + 0.1 * (bumps(ax * 9 + 20, az * 9 + 20 + t * 2) - 0.5) * 2;
      place.setXYZ(i, px * push, py + (t > 0.93 ? 190 * (bumps(ax * 4 + 31, az * 4 + 31) - 0.5) : 0), pz * push);
    }
    cone.computeVertexNormals();
    const body = new THREE.Mesh(cone, livingSkin(time, SLOPE, THREE.DoubleSide)), lid = new THREE.Mesh(new THREE.CircleGeometry(mouth * 1.12, 40).rotateX(-Math.PI / 2), livingSkin(time, MOUTH)), plume = createPlume(time);
    body.position.set(x, ground, z);
    lid.position.set(x, ground + top - 190, z);
    plume.position.set(x, ground + top - 160, z);
    (plume.material as THREE.ShaderMaterial).defines = { HAZE };
    group.add(body, lid, plume);
    return {
      group,
      animate(seconds, camera) {
        time.value = seconds % 900;
        plume.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z);
      },
    };
  },
};
