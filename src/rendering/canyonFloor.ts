import * as THREE from 'three';
import type { Theme } from './palette';
import { waveTexture } from './sea';
import { lightFrom } from './sky';

/** Costra negra que se agrieta y se vuelve a cerrar, con la lava viva debajo; más encendida en el centro de cada corriente. */
const LAVA = `
  vec2 p = vPlace.xz;
  vec3 a = texture2D( relief, p / 5200.0 + time * vec2( 0.0022, 0.0013 ) ).rgb, b = texture2D( relief, vec2( p.y, -p.x ) / 1700.0 + ( a.xy - 0.5 ) * 0.09 + time * vec2( -0.0032, 0.0026 ) ).rgb;
  vec3 c = texture2D( relief, p / 520.0 + ( b.xy - 0.5 ) * 0.06 ).rgb;
  float crack = 1.0 - smoothstep( 0.0, 0.1, abs( b.b - 0.5 + 0.16 * ( c.b - 0.5 ) ) ), vein = 1.0 - smoothstep( 0.0, 0.07, abs( c.b - 0.5 + 0.3 * ( a.b - 0.5 ) ) );
  float hot = smoothstep( 0.44, 0.72, a.b + 0.26 * ( b.b - 0.5 ) ), beat = 0.86 + 0.14 * sin( time * 0.7 + a.b * 9.0 );
  float heat = clamp( crack * 0.85 + vein * 0.3 + hot * ( 0.55 + 0.5 * c.b ), 0.0, 1.25 ) * beat;
  color = deep * ( 0.7 + 1.1 * c.b ) + mix( ember * vec3( 0.5, 0.16, 0.1 ), mix( ember, vec3( 1.5, 0.92, 0.24 ), smoothstep( 0.65, 1.2, heat ) ), smoothstep( 0.1, 0.7, heat ) ) * smoothstep( 0.05, 0.75, heat ) * 1.25;`;
/** Arena peinada por el viento: rizos cortos sobre dunas largas, con la cara que mira al sol encendida. */
const SAND = `
  vec2 p = vPlace.xz;
  vec3 a = texture2D( relief, p / 6400.0 ).rgb - 0.5, b = texture2D( relief, vec2( p.y, -p.x ) / 2100.0 + a.xy * 0.05 ).rgb - 0.5, c = texture2D( relief, vec2( p.x * 0.35, p.y ) / 330.0 + b.xy * 0.08 ).rgb - 0.5;
  float far = length( vPlace - cameraPosition ), near = exp( - far * 0.0003 );
  vec2 slope = a.xy * 1.3 + vec2( -b.y, b.x ) * 0.9 + c.xy * 0.8 * near;
  float lit = clamp( 0.52 - dot( slope, normalize( light.xz ) ), 0.0, 1.0 );
  color = mix( deep, ember, lit * lit ) * ( 0.9 + 0.5 * b.z );`;

/** Lo que corre por el fondo de un cañón sin agua: un río de lava, o uno de arena. */
export class CanyonFloor {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  private readonly time = { value: 0 };

  constructor(theme: Theme, kind: 'lava' | 'sand', level: number, center: THREE.Vector2, size: number) {
    const color = (hex: number): { value: THREE.Color } => ({ value: new THREE.Color(hex) });
    const material = new THREE.ShaderMaterial({
      fog: true, defines: { HAZE: kind === 'lava' ? '0.3' : '0.75' },
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: this.time, relief: { value: waveTexture() }, deep: color(theme.ground), ember: color(theme.groundLine), light: { value: lightFrom(theme) } },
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
uniform sampler2D relief;
uniform float time;
uniform vec3 deep;
uniform vec3 ember;
uniform vec3 light;
varying vec3 vPlace;
#include <fog_pars_fragment>
void main() {
  vec3 color;
  ${kind === 'lava' ? LAVA : SAND}
  gl_FragColor = vec4( color, 1.0 );
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 24, 24).rotateX(-Math.PI / 2).translate(center.x, level, center.y), material);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }

  animate(seconds: number): void { this.time.value = seconds % 1800; }
}
