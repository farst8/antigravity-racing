import * as THREE from 'three';
import { LAKE } from './frozenLake';
import type { Swell } from './sea';
import { CHOP, SWELL } from './sea';
import { wetTexture } from './textures';

/** Pasos con que se sigue cada rayo por la imagen, y ajustes finos al encontrar algo. */
const STEPS = 28;
/** En el agua, rota por las olas, bastan menos. */
const WATER_STEPS = 18;
const REFINES = 5;
/** Hasta dónde llega el rayo, en unidades. */
const REACH = 15000;
/** Grosor que se supone a lo que se ve, en unidades: la imagen no dice qué hay detrás. */
const DEPTH = 220;
/** Lo que está más cerca que esto es la cabina, que no se refleja en la pista. */
const CLOSE = 48;
/** Cuánto refleja visto de refilón, y qué parte queda mirando de frente. */
const STRENGTH = 1.35;
const FACING = 0.1;

/**
 * Luz que se suma sin tocar la opacidad de la imagen. El asfalto la deja a cero para saber después qué píxeles son
 * suyos, y las luces y sombras que caen sobre él no deben cambiarla.
 */
export const LIGHT_BLENDING = {
  blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
} as const;

/** Lo que el espejo necesita de la imagen que se acaba de dibujar. Lo rellena Stage. */
export interface MirrorSource {
  readonly image: { value: THREE.Texture };
  readonly depth: { value: THREE.Texture };
  readonly viewProjection: { value: THREE.Matrix4 };
  /** Los dos números de la proyección que convierten profundidad en distancia. */
  readonly lens: { value: THREE.Vector2 };
  /** 1 sigue los rayos por la imagen; 0 deja solo el resplandor de la ciudad. */
  readonly follow: { value: number };
  /** Píxel de la pantalla en el que empieza la imagen: no es el primero si la pantalla está partida. */
  readonly corner: { value: THREE.Vector2 };
}

/** Marca con opacidad cero los píxeles del asfalto. */
export function markRoad(material: THREE.MeshLambertMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = 0.0;');
  };
  material.customProgramCacheKey = () => 'road';
}

const VERTEX = `
varying vec3 vPlace;
varying vec3 vUpright;
varying vec2 vTile;
#include <fog_pars_vertex>
void main() {
  vPlace = position;
  vUpright = normal;
  vTile = uv;
  vec4 mvPosition = viewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

/** Lo que distingue a cada superficie: hacia dónde mira en cada punto, cuánto brilla y cuánto estira los reflejos. */
interface Surface {
  readonly head: string;
  /** Define `up`, `shine`, `ray` y `rough` a partir de `look`. */
  readonly body: string;
  /** Qué parte del color encontrado vale, según su opacidad: el asfalto no se refleja a sí mismo. */
  readonly trust: string;
  readonly steps: number;
  /** Retoque final de `light`. */
  readonly finish: string;
}

const ROAD: Surface = {
  head: 'uniform sampler2D wetness;',
  body: `
  vec3 up = normalize( vUpright );
  float wet = texture2D( wetness, vTile ).r;
  float shine = ${STRENGTH.toFixed(2)} * wet * mix( ${FACING.toFixed(2)}, 1.0, pow( max( 0.0, 1.0 - abs( dot( look, up ) ) ), 2.0 ) );
  vec3 ray = reflect( look, up );
  float rough = mix( 0.22, 0.05, smoothstep( 0.35, 0.85, wet ) );`,
  trust: 'color.a',
  steps: STEPS,
  finish: '',
};

const WATER: Surface = {
  head: SWELL,
  body: `
  vec3 sea = swellAt( vPlace.xz );
  // Vistas de refilón, las olas apenas desvían el reflejo hacia los lados pero lo alargan mucho.
  vec3 up = normalize( vec3( -sea.x * ${CHOP.toFixed(2)}, 1.0, -sea.y * ${CHOP.toFixed(2)} ) );
  float shine = waterShine( max( 0.0, dot( -look, up ) ) );
  vec3 ray = reflect( look, normalize( mix( vec3( 0.0, 1.0, 0.0 ), up, 0.55 ) ) );
  ray = normalize( vec3( ray.x, abs( ray.y ) + 0.004, ray.z ) );
  float rough = 0.17;`,
  trust: '1.0',
  steps: WATER_STEPS,
  // Las luces de la imagen están recortadas a blanco: se les devuelve la fuerza con que rielan de noche.
  finish: '\n  light *= 1.0 + 2.6 * smoothstep( 0.08, 0.7, max( light.r, max( light.g, light.b ) ) );',
};

/** Hielo pulido: espejo casi perfecto donde no hay nieve, algo quebrado por las grietas. */
const POLISHED: Surface = {
  head: LAKE,
  body: `
  vec3 lake = lakeAt( vPlace.xz );
  vec3 up = normalize( vec3( ( lake.b - 0.5 ) * 0.05, 1.0, ( lake.g - 0.3 ) * 0.03 ) );
  // Donde hay nieve no hay reflejo, y así tampoco se sigue el rayo.
  float shine = ( 1.0 - lake.r ) * ( 1.0 - 0.5 * lake.g ) * ( 0.14 + 0.86 * pow( 1.0 - clamp( dot( -look, up ), 0.0, 1.0 ), 2.4 ) );
  vec3 ray = reflect( look, up );
  ray = normalize( vec3( ray.x, abs( ray.y ) + 0.004, ray.z ) );
  float rough = 0.05 + 0.1 * lake.b;`,
  trust: '1.0',
  steps: WATER_STEPS,
  finish: '',
};

const fragment = ({ head, body, trust, steps, finish }: Surface): string => `
uniform sampler2D image;
uniform highp sampler2D depth;
uniform mat4 viewProjection;
uniform vec2 lens;
uniform float follow;
uniform ivec2 corner;
uniform samplerCube city;
varying vec3 vPlace;
varying vec3 vUpright;
varying vec2 vTile;
#include <fog_pars_fragment>
${head}

float distanceAt( float z ) { return lens.y / ( z + lens.x ); }
float seenAt( vec2 at ) { return textureLod( depth, at * 0.5 + 0.5, 0.0 ).r * 2.0 - 1.0; }

/* Sigue el rayo sobre la imagen: la profundidad avanza en línea recta igual que los píxeles.
   Devuelve el color, tal como se ve, y cuánto hay que fiarse de él. */
vec4 mirror( vec3 from, vec3 ray, float rough ) {
  vec4 a = viewProjection * vec4( from + ray * 3.0, 1.0 ), b = viewProjection * vec4( from + ray * ${REACH.toFixed(1)}, 1.0 );
  if ( a.w < 4.0 || b.w < 4.0 ) return vec4( 0.0 );
  vec3 p = a.xyz / a.w, way = b.xyz / b.w - p;
  vec2 room = ( sign( way.xy ) - p.xy ) / ( way.xy + vec2( equal( way.xy, vec2( 0.0 ) ) ) * 1e-6 );
  float reach = clamp( min( room.x, room.y ), 0.0, 1.0 );

  float before = 0.0, t = 0.0, last = distanceAt( p.z ), trust = 1.0;
  bool hit = false;
  for ( int i = 1; i <= ${steps}; i ++ ) {
    float k = float( i ) / ${steps.toFixed(1)};
    t = reach * mix( k, k * k, 0.72 );
    vec3 s = p + way * t;
    float here = distanceAt( s.z ), there = distanceAt( seenAt( s.xy ) ), gap = here - there;
    if ( there < ${CLOSE.toFixed(1)} ) gap = -1.0;
    // Choca si pasa por detrás de una superficie a poca distancia; si va muy por detrás, sigue de largo.
    if ( gap > 0.0 && gap < here - last + ${DEPTH.toFixed(1)} ) { hit = true; break; }
    last = here;
    before = t;
  }
  if ( hit ) {
    float near = before, far = t;
    for ( int i = 0; i < ${REFINES}; i ++ ) {
      t = 0.5 * ( near + far );
      vec3 s = p + way * t;
      if ( s.z > seenAt( s.xy ) ) far = t; else near = t;
    }
    t = far;
    // Cuanto más por detrás pasa, menos se ve: los bordes se desvanecen en vez de cortarse.
    vec3 s = p + way * t;
    float there = distanceAt( seenAt( s.xy ) );
    trust = step( ${CLOSE.toFixed(1)}, there ) - smoothstep( ${(DEPTH * 0.15).toFixed(1)}, ${DEPTH.toFixed(1)}, distanceAt( s.z ) - there );
    // Pegado al punto de partida solo hay marcas pintadas, que levantan un dedo del asfalto: no son un reflejo.
    trust = max( 0.0, trust ) * smoothstep( 5.0, 22.0, abs( distanceAt( s.z ) - distanceAt( p.z ) ) );
  } else if ( reach < 1.0 || seenAt( ( p + way ).xy ) < 0.99999 ) {
    // Ni ha chocado ni acaba en el cielo: se ha salido de la imagen.
    return vec4( 0.0 );
  }
  vec2 end = ( p + way * t ).xy, size = vec2( textureSize( image, 0 ) );
  // Un suelo mojado estira los reflejos hacia quien mira: varias muestras a lo largo del rayo.
  vec2 path = ( end - p.xy ) * 0.5 * size;
  float spread = length( path ) * rough;
  vec2 along = ( path / max( 1.0, length( path ) ) ) / size, at = end * 0.5 + 0.5;
  float lod = log2( max( 1.0, spread * 0.3 ) );
  vec4 color = textureLod( image, at, lod ) * 0.34
    + textureLod( image, at + along * spread * 0.45, lod ) * 0.22 + textureLod( image, at - along * spread * 0.45, lod ) * 0.22
    + textureLod( image, at + along * spread, lod ) * 0.11 + textureLod( image, at - along * spread, lod ) * 0.11;
  vec2 rim = smoothstep( vec2( 1.0 ), vec2( 0.78, 0.86 ), abs( end ) );
  return vec4( color.rgb, ${trust} * trust * rim.x * rim.y );
}

void main() {
  ivec2 here = ivec2( gl_FragCoord.xy ) - corner;
  vec4 seen = texelFetch( image, here, 0 );
  float mine = distanceAt( gl_FragCoord.z * 2.0 - 1.0 ), slope = fwidth( mine );
  float front = distanceAt( texelFetch( depth, here, 0 ).r * 2.0 - 1.0 );
  // Opacidad cero: asfalto. Entre cero y uno, un borde que comparte píxel con otra cosa.
  if ( seen.a > 0.99 ) discard;
  if ( mine > front + slope * 2.0 + 2.0 ) {
    // En el filo entre dos tramos la profundidad guardada puede ser la del vecino: vale si algún píxel de al lado la confirma.
    float around = max( max( texelFetch( depth, here + ivec2( 1, 0 ), 0 ).r, texelFetch( depth, here - ivec2( 1, 0 ), 0 ).r ),
      max( texelFetch( depth, here + ivec2( 0, 1 ), 0 ).r, texelFetch( depth, here - ivec2( 0, 1 ), 0 ).r ) );
    if ( mine > distanceAt( around * 2.0 - 1.0 ) + slope * 2.0 + 2.0 ) discard;
  }

  vec3 look = normalize( vPlace - cameraPosition );
${body}
  // Lo que la niebla deja pasar: la diferencia entre ver blanco y ver negro a través de ella.
  gl_FragColor = vec4( 1.0 );
  {
    #include <fog_fragment>
  }
  float clear = gl_FragColor.g;
  gl_FragColor = vec4( 0.0 );
  {
    #include <fog_fragment>
  }
  clear -= gl_FragColor.g;
  // Donde el reflejo cae fuera de la imagen queda un resplandor difuso de la ciudad.
  vec3 light = textureCube( city, ray, 4.5 ).rgb;
  if ( follow > 0.5 && shine * clear > 0.015 ) {
    vec4 found = mirror( vPlace, ray, rough );
    light = mix( light, sRGBTransferEOTF( vec4( found.rgb, 1.0 ) ).rgb, found.a );
  }${finish}
  vec3 shed = light * shine * clear * ( 1.0 - seen.a );
  // Un reflejo sin valor no puede dejar el píxel negro: se queda sin reflejo.
  if ( any( isnan( shed ) ) || any( isinf( shed ) ) ) discard;
  vec3 color = sRGBTransferEOTF( vec4( seen.rgb, 1.0 ) ).rgb + shed;
  gl_FragColor = sRGBTransferOETF( vec4( color, 1.0 ) );
}`;

/**
 * Asfalto mojado: vuelve a dibujar la calzada sobre la imagen terminada y le suma el reflejo de lo que se ve en
 * pantalla (naves, barreras, pórticos, rótulos), a su resolución y en su sitio.
 */
export const wetRoadMaterial = (source: MirrorSource, city: THREE.CubeTexture): THREE.ShaderMaterial =>
  mirrorMaterial(ROAD, source, city, { wetness: { value: wetTexture() } });

/** Mar: el mismo repaso, con las olas en lugar de los charcos. */
export const seaMirrorMaterial = (source: MirrorSource, city: THREE.CubeTexture, swell: Swell): THREE.ShaderMaterial =>
  mirrorMaterial(WATER, source, city, { ...swell });

/** Lago helado: lo que se alza sobre él se ve boca abajo en el hielo limpio. */
export const lakeMirrorMaterial = (source: MirrorSource, city: THREE.CubeTexture, ice: { value: THREE.Texture }): THREE.ShaderMaterial =>
  mirrorMaterial(POLISHED, source, city, { ice });

function mirrorMaterial(surface: Surface, source: MirrorSource, city: THREE.CubeTexture, own: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...source, ...own, city: { value: city } },
    vertexShader: VERTEX, fragmentShader: fragment(surface), fog: true, depthTest: false, depthWrite: false,
  });
}
