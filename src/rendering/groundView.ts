import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { clamp, lerp } from '../math/vec3';
import type { GroundKind, Track } from '../track/track';
import { createFrame, laneOf } from '../track/track';
import { alpha, blob, draw } from './canvas';
import { point, roadHalf } from './roadShape';

const SLICE = 60;
const COLUMNS = 6;
/** Altura sobre el asfalto: la misma que los paneles. */
const LIFT = 1.4;
/** Unidades que abarca una repetición del dibujo. */
const TILE = 640;
/** Lo que la mancha se dibuja más allá de donde actúa: ahí su borde se deshace, y el de verdad queda en medio. */
const BLEED = 34;
/** Donde la mancha llega al muro no hay borde que deshacer. */
const NO_RIM = 400;

interface GroundLook {
  readonly texture: () => THREE.CanvasTexture;
  /** De noche hay poca luz: cuánto se aclara la pintura, y cuánta luz devuelve por sí sola. */
  readonly gain: number;
  readonly glow: number;
  /** Orla de la mancha: escarcha o barro removido. */
  readonly rim: string;
  /** Parte del reflejo del asfalto mojado que se pierde encima. */
  readonly dull: number;
}

type Point = readonly [number, number];
const SIZE = 1024;

/** Repite un trazo en las ocho losetas vecinas que toca, para que la textura no tenga costuras. */
function wrapped(g: CanvasRenderingContext2D, reach: number, x: number, y: number, paint: () => void): void {
  for (const dx of [-SIZE, 0, SIZE]) for (const dy of [-SIZE, 0, SIZE]) {
    if (x + dx + reach < 0 || x + dx - reach > SIZE || y + dy + reach < 0 || y + dy - reach > SIZE) continue;
    g.save();
    g.translate(x + dx, y + dy);
    paint();
    g.restore();
  }
}

const trace = (g: CanvasRenderingContext2D, path: readonly Point[]): void => {
  g.beginPath();
  for (const [x, y] of path) g.lineTo(x, y);
  g.stroke();
};

/** Grieta que avanza a quiebros y se ramifica; se guarda respecto a su origen. */
function crack(random: () => number, angle: number, length: number, width: number, out: Array<{ path: Point[]; width: number }>, from: Point = [0, 0]): void {
  const path: Point[] = [from];
  let [x, y] = from, heading = angle;
  for (let done = 0; done < length;) {
    const step = 18 + random() * 46;
    heading += (random() - 0.5) * 1.1;
    x += Math.cos(heading) * step;
    y += Math.sin(heading) * step;
    path.push([x, y]);
    done += step;
    if (width > 1 && random() < 0.3) crack(random, heading + (random() < 0.5 ? -1 : 1) * (0.5 + random() * 0.7), (length - done) * 0.6, width * 0.55, out, [x, y]);
  }
  out.push({ path, width });
}

/** Hielo: capas azules en profundidad, grietas blancas con su sombra, burbujas atrapadas y escarcha barrida. */
const iceTexture = (): THREE.CanvasTexture => draw(SIZE, SIZE, (g) => {
  const random = seededRandom(83);
  g.fillStyle = '#3d8fa8';
  g.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 90; i++) {
    const r = 60 + random() * 170, color = ['#124a63', '#8fd8ea', '#2a7593', '#c4eef6'][i % 4], strength = 0.2 + random() * 0.35;
    wrapped(g, r, random() * SIZE, random() * SIZE, () => { g.scale(1, 0.75); blob(g, 0, 0, r, color, strength); });
  }
  // Placas: cada grieta grande tiene debajo su sombra, desplazada, que da el grosor del hielo.
  for (let i = 0; i < 17; i++) {
    const lines: Array<{ path: Point[]; width: number }> = [], x = random() * SIZE, y = random() * SIZE;
    crack(random, random() * Math.PI * 2, 240 + random() * 420, 5, lines);
    wrapped(g, 760, x, y, () => {
      g.lineCap = g.lineJoin = 'round';
      for (const [dx, dy, color, gain] of [[7, 10, 'rgba(6,42,62,0.5)', 1.8], [0, 0, 'rgba(190,240,250,0.35)', 2.8], [0, 0, 'rgba(244,254,255,0.95)', 0.8]] as const) {
        g.strokeStyle = color;
        for (const { path, width } of lines) {
          g.lineWidth = width * gain;
          trace(g, path.map(([px, py]) => [px + dx, py + dy]));
        }
      }
    });
  }
  for (let i = 0; i < 260; i++) {
    const r = 1.5 + random() ** 3 * 7;
    wrapped(g, r, random() * SIZE, random() * SIZE, () => {
      g.strokeStyle = 'rgba(226,250,255,0.55)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
    });
  }
  // Escarcha barrida por las naves, en el sentido de la marcha.
  for (let i = 0; i < 46; i++) {
    const r = 70 + random() * 150, strength = 0.14 + random() * 0.24;
    wrapped(g, r * 1.6, random() * SIZE, random() * SIZE, () => { g.rotate((random() - 0.5) * 0.2); g.scale(0.16, 1.5); blob(g, 0, 0, r, '#eefcff', strength); });
  }
});

/** Barro: tierra removida, roderas hondas con el lomo levantado, charcos y piedras. */
const mudTexture = (): THREE.CanvasTexture => draw(SIZE, SIZE, (g) => {
  const random = seededRandom(57);
  g.fillStyle = '#4e3520';
  g.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 170; i++) {
    const r = 26 + random() * 110, color = ['#2b1a0e', '#84592f', '#3f2814', '#9c6f3e'][i % 4], strength = 0.25 + random() * 0.4;
    wrapped(g, r * 1.4, random() * SIZE, random() * SIZE, () => { g.scale(0.7, 1.4); blob(g, 0, 0, r, color, strength); });
  }
  // Roderas: surco oscuro y, a los lados, el barro apartado, que coge la luz.
  for (let i = 0; i < 15; i++) {
    const x = random() * SIZE, width = 12 + random() * 20, sway = 8 + random() * 26, phase = random() * 6.3, turns = 1 + Math.floor(random() * 2);
    const line = (offset: number): Point[] => Array.from({ length: 41 }, (_, k) => [offset + Math.sin(phase + (k / 40) * Math.PI * 2 * turns) * sway, (k / 40) * SIZE] as const);
    for (const dx of [-SIZE, 0, SIZE]) {
      g.save();
      g.translate(x + dx, 0);
      g.lineJoin = 'round';
      for (const [offset, w, color] of [[-width * 0.8, width * 0.5, 'rgba(178,128,76,0.6)'], [width * 0.8, width * 0.4, 'rgba(140,98,56,0.55)'], [0, width, 'rgba(24,14,7,0.72)']] as const) {
        g.strokeStyle = color;
        g.lineWidth = w;
        trace(g, line(offset));
      }
      g.restore();
    }
  }
  // Agua en los hoyos: manchas quebradas, oscuras, con un filo claro del lado del cielo.
  for (let i = 0; i < 11; i++) {
    const long = 50 + random() * 90, wide = long * (0.24 + random() * 0.2), lobes = Array.from({ length: 18 }, () => 0.62 + random() * 0.55);
    const outline = (k: number): void => {
      g.beginPath();
      for (let n = 0; n <= 36; n++) {
        // Contorno a golpes, suavizado entre un lóbulo y el siguiente.
        const at = (n % 36) / 2, a = Math.floor(at), r = k * (lobes[a] + (lobes[(a + 1) % 18] - lobes[a]) * (at - a)), turn = (n / 36) * Math.PI * 2;
        g.lineTo(Math.cos(turn) * wide * r, Math.sin(turn) * long * r);
      }
      g.fill();
    };
    wrapped(g, long * 1.5, random() * SIZE, random() * SIZE, () => {
      g.fillStyle = 'rgba(26,15,8,0.55)';
      outline(1.25);
      const water = g.createLinearGradient(0, -long, 0, long);
      water.addColorStop(0, '#5f7076'); water.addColorStop(0.25, '#23272a'); water.addColorStop(1, '#100d0a');
      g.fillStyle = water;
      outline(1);
    });
  }
  // Terrones: cada uno con su sombra.
  for (let i = 0; i < 900; i++) {
    const r = 1.2 + random() ** 5 * 8, light = random() < 0.4, x = random() * SIZE, y = random() * SIZE, turn = random() * 3;
    wrapped(g, r * 2 + 3, x, y, () => {
      g.rotate(turn);
      g.fillStyle = 'rgba(14,8,4,0.55)';
      g.beginPath(); g.ellipse(1.5, 2.5, r * 1.5, r * 0.9, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = alpha(light ? '#8f6a44' : '#5b3e25', 0.9);
      g.beginPath(); g.ellipse(0, 0, r * 1.5, r * 0.9, 0, 0, Math.PI * 2); g.fill();
    });
  }
});

const LOOKS: Record<GroundKind, GroundLook> = {
  ice: { texture: iceTexture, gain: 0.95, glow: 0.06, rim: 'vec3( 0.42, 0.66, 0.76 )', dull: 0 },
  mud: { texture: mudTexture, gain: 1.35, glow: 0.05, rim: 'diffuseColor.rgb * 0.45', dull: 0.6 },
};

/**
 * Lo mismo fuera de Titan's Hand, donde no hay ni nieve ni luz del norte que lo descubran: sobre la calzada oscura y azul de una ciudad
 * o del mar, el hielo tiene que verse de lejos por sí solo.
 */
const LIT: Record<GroundKind, GroundLook> = {
  ice: { ...LOOKS.ice, gain: 1.5, glow: 0.34, rim: 'vec3( 0.74, 0.95, 1.0 )', dull: 0.45 },
  mud: { ...LOOKS.mud, gain: 2.1, glow: 0.3, dull: 0.85 },
};

/** Color de la mancha, deshecho en el borde con ruido. No toca la marca del asfalto más que en `dull`, así que también refleja. */
function groundMaterial({ texture, gain, glow, rim, dull }: GroundLook): THREE.MeshLambertMaterial {
  const map = texture();
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const material = new THREE.MeshLambertMaterial({
    map, transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusConstantAlphaFactor, blendAlpha: dull,
  });
  material.color.setScalar(gain);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 rim;\nvarying vec4 vRim;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRim = rim;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vRim;
float grit( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float ragged( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( grit( i ), grit( i + vec2( 1.0, 0.0 ) ), f.x ), mix( grit( i + vec2( 0.0, 1.0 ) ), grit( i + 1.0 ), f.x ), f.y );
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float inside = min( min( vRim.x, vRim.y ), min( vRim.z, vRim.w ) ) + ( ragged( vMapUv * 13.0 ) * 0.65 + ragged( vMapUv * 41.0 ) * 0.35 - 0.5 ) * 62.0;
  if ( inside < 26.0 ) discard;
  diffuseColor.rgb = mix( ${rim}, diffuseColor.rgb, smoothstep( 32.0, 62.0, inside ) );
  diffuseColor.a = smoothstep( 26.0, 38.0, inside );`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`);
  };
  material.customProgramCacheKey = () => `ground${dull}/${glow}`;
  return material;
}

/** Manchas de hielo y de barro sobre la calzada, siguiendo sus curvas y su peralte: una malla por clase de suelo. @param lit con luz propia */
export function createGroundView(track: Track, lit = false): THREE.Group {
  const group = new THREE.Group(), f = createFrame();
  for (const kind of ['ice', 'mud'] as const) {
    const zones = track.zones.grounds.filter((zone) => zone.kind === kind);
    if (zones.length === 0) continue;
    const positions: number[] = [], normals: number[] = [], uvs: number[] = [], rims: number[] = [], indices: number[] = [];
    zones.forEach((zone, z) => {
      const { start, length } = zone, from = start - BLEED, total = length + BLEED * 2, slices = Math.ceil(total / SLICE), first = positions.length / 3;
      for (let i = 0; i <= slices; i++) {
        const along = (i / slices) * total, s = from + along;
        track.sample(s, f);
        const { lateral, halfWidth } = laneOf(zone, clamp(along - BLEED, 0, length)), road = roadHalf(track, s, f), left = Math.min(road, lateral + halfWidth + BLEED), right = Math.max(-road, lateral - halfWidth - BLEED);
        // El borde que da contra el muro no se deshace.
        const walls = [lateral + halfWidth + BLEED >= road, lateral - halfWidth - BLEED <= -road];
        for (let c = 0; c <= COLUMNS; c++) {
          const side = lerp(left, right, c / COLUMNS), p = point(f, side, LIFT), up = point(f, side, LIFT + 1).addScaled(p, -1);
          positions.push(p.x, p.y, p.z);
          normals.push(up.x, up.y, up.z);
          // Cada mancha empieza en otro punto del dibujo.
          uvs.push(-side / TILE + z * 0.37, along / TILE + z * 0.61);
          rims.push(walls[0] ? NO_RIM : left - side, walls[1] ? NO_RIM : side - right, along, total - along);
        }
        if (i === slices) continue;
        for (let c = 0; c < COLUMNS; c++) {
          const a = first + i * (COLUMNS + 1) + c, b = a + COLUMNS + 1;
          indices.push(a, a + 1, b + 1, a, b + 1, b);
        }
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('rim', new THREE.Float32BufferAttribute(rims, 4));
    geometry.setIndex(indices);
    const mesh = new THREE.Mesh(geometry, groundMaterial((lit ? LIT : LOOKS)[kind]));
    // Antes que las sombras, las luces de los bordes y los motores, que caen encima.
    mesh.renderOrder = -3;
    group.add(mesh);
  }
  return group;
}
