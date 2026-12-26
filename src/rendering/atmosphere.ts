import * as THREE from 'three';
import type { Theme } from './palette';
import { lightFrom } from './sky';
import { SUNWARD_POWER } from './tones';

const glsl = (color: number): string => {
  // La niebla se mezcla después de pasar a sRGB, así que los colores van tal cual se ven.
  const c = new THREE.Color().setHex(color, THREE.LinearSRGBColorSpace);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
const float = (v: number): string => v.toFixed(6);

/** Hasta dónde sube la niebla iluminada por las calles, y cuánto espesa con la distancia. */
const SMOG_HEIGHT = 1500;
const SMOG_DENSITY = 0.0003;

/**
 * Niebla con altura para toda la escena: abajo, el resplandor de las calles tiñe la bruma de ámbar o
 * de verde azulado según el barrio; arriba queda la bruma oscura del horizonte. Sustituye la niebla de Three.js
 * y cuesta lo mismo, porque se calcula en cada superficie en vez de dibujar capas transparentes.
 * Un material puede definir HAZE (menos de 1) para que se vea desde más lejos.
 */
export function installAtmosphere(theme: Theme, ground: number): void {
  const { ShaderChunk } = THREE;
  ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogPos;
#endif`;
  ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogPos = transpose( mat3( viewMatrix ) ) * mvPosition.xyz + cameraPosition;
#endif`;
  ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  varying float vFogDepth;
  varying vec3 vFogPos;
#endif`;
  const smog = theme.smog ? `
  float low = clamp( 1.0 - ( vFogPos.y - ${float(ground)} ) / ${float(theme.smogHeight ?? SMOG_HEIGHT)}, 0.0, 1.0 );
  float smog = low * low * ( 1.0 - exp( - fogDistance * ${float(SMOG_DENSITY)} ) );
  float district = 0.5 + 0.5 * sin( vFogPos.x * 0.00043 + 1.2 ) * cos( vFogPos.z * 0.00039 );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( ${glsl(theme.smog.warm)}, ${glsl(theme.smog.cold)}, district ), smog * 0.88 );` : '';
  // Una cara vista tan de canto que no cambia de un píxel al siguiente no tiene normal: sin esta guarda daría un color imposible.
  ShaderChunk.normal_fragment_begin = ShaderChunk.normal_fragment_begin.replace(
    'normalize( cross( fdx, fdy ) )', 'cross( fdx, fdy ) / max( length( cross( fdx, fdy ) ), 1e-18 )');
  // Al atardecer la bruma arde hacia el sol y es violeta en el lado contrario, igual que el cielo que tiene detrás.
  const sun = lightFrom(theme), length = Math.hypot(sun.x, sun.z);
  const air = theme.dusk ? `
  vec2 airward = normalize( vFogPos.xz - cameraPosition.xz + vec2( 0.001 ) );
  vec3 air = mix( ${glsl(theme.haze)}, ${glsl(theme.dusk.glow)}, pow( max( 0.0, 0.5 + 0.5 * dot( airward, vec2( ${float(sun.x / length)}, ${float(sun.z / length)} ) ) ), ${float(SUNWARD_POWER)} ) );` : `
  vec3 air = fogColor;`;
  ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  #ifndef HAZE
    #define HAZE 1.0
  #endif
  // Acotada: en triángulos enormes algún píxel llega sin valor, y al reducir el mapa de reflejos se comía manchas enteras del mar.
  float fogDistance = clamp( vFogDepth, 0.0, 100000.0 ) * HAZE;
${air}
  gl_FragColor.rgb = mix( gl_FragColor.rgb, air, smoothstep( fogNear, fogFar, fogDistance ) );${smog}
  gl_FragColor.rgb = clamp( gl_FragColor.rgb, 0.0, 1000.0 );
#endif`;
}
