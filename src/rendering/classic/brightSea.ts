import * as THREE from 'three';
import { CHOP, SWELL, waveTexture } from '../sea';
import type { ClassicGround } from './ground';
import type { ClassicSky } from './look';

/** Mar abierto de día: azul hondo bajo la nave, cielo reflejado a ras, crestas con espuma y el camino del sol. */
export function createBrightSea(level: number, { ramp, sun, sunColor, glow, night }: ClassicSky, center: THREE.Vector2, size: number): ClassicGround {
  const group = new THREE.Group(), time = { value: 0 }, seen = (hex: number): THREE.Color => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);
  const material = new THREE.ShaderMaterial({
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), waves: { value: waveTexture() }, time,
      deep: { value: seen(night ? 0x06305c : 0x07406e) }, shallow: { value: seen(night ? 0x126a92 : 0x1484ae) }, low: { value: seen(ramp[1]) }, high: { value: seen(ramp[4]) }, glow: { value: seen(glow) }, sunColor: { value: seen(sunColor) }, sun: { value: new THREE.Vector3(...sun).normalize() },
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
uniform vec3 shallow;
uniform vec3 low;
uniform vec3 high;
uniform vec3 glow;
uniform vec3 sunColor;
uniform vec3 sun;
varying vec3 vPlace;
#include <fog_pars_fragment>
${SWELL}
void main() {
  vec3 look = normalize( vPlace - cameraPosition ), sea = swellAt( vPlace.xz );
  float far = length( vPlace - cameraPosition ), calm = exp( - far * 0.00012 );
  vec3 normal = normalize( vec3( - sea.x, 1.0 / ${CHOP.toFixed(2)} * ( 0.55 + 0.5 * ( 1.0 - calm ) ), - sea.y ) );
  float facing = max( 0.0, dot( - look, normal ) );
  vec3 mirror = reflect( look, normal );
  // Por dónde pasa la luz del agua: más clara en las crestas y donde la ola mira al sol.
  float lit = max( 0.0, dot( normalize( sun ), normal ) );
  vec3 water = mix( deep, shallow, clamp( 0.24 + sea.z * 0.5 + ( lit - 0.5 ) * 0.5, 0.0, 1.0 ) );
  vec3 sky = mix( low, high, smoothstep( 0.02, 0.55, abs( mirror.y ) ) );
  vec3 color = mix( water, sky, clamp( waterShine( facing ) * 0.72, 0.0, 0.8 ) );
  // Destellos del sol.
  vec3 froth = texture2D( waves, vPlace.xz / 260.0 - time * vec2( 0.012, 0.009 ) ).rgb;
  float spark = pow( max( 0.0, dot( mirror, sun ) ), 90.0 ) * ( 0.5 + 1.6 * froth.r );
  color += sunColor * spark * 0.8 + glow * pow( max( 0.0, dot( mirror, sun ) ), 10.0 ) * 0.14;
  // Espuma en hilos sobre las crestas.
  float thread = 1.0 - smoothstep( 0.0, 0.1, abs( froth.b - 0.5 + 0.2 * ( froth.r - 0.5 ) ) );
  color = mix( color, vec3( 0.86, 0.94, 0.98 ), thread * smoothstep( 0.24, 0.6, sea.z ) * 0.7 * exp( - far * 0.00022 ) );
  gl_FragColor = vec4( color, 1.0 );
  #include <fog_fragment>
}`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 24, 24).rotateX(-Math.PI / 2).translate(center.x, level, center.y), material);
  mesh.matrixAutoUpdate = false;
  group.add(mesh);
  return { group, mesh, height: () => level, animate: (seconds) => { time.value = seconds; } };
}
