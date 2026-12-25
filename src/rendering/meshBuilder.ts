import * as THREE from 'three';
import type { Vec3 } from '../math/vec3';
import type { Soup } from './packGeometry';
import { packGeometry } from './packGeometry';

export type UV = readonly [number, number];
export type Quad<T> = readonly [T, T, T, T];
const NO_UV: UV = [0, 0];

/** Decide si una cara se queda, a partir de sus nueve coordenadas. */
export type Keep = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) => boolean;

export interface BuildOptions {
  /** Piezas que brillan con luz propia: van en la misma malla, marcadas con un cero en el cuarto componente del color. */
  readonly glow?: MeshBuilder;
  readonly keep?: Keep;
}

/** Acumula caras de color plano, con degradado o con textura, en una sola malla. */
export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly uvs: number[] = [];
  private readonly normals: number[] = [];
  private readonly color = new THREE.Color();
  private textured = false;

  get isEmpty(): boolean { return this.positions.length === 0; }

  /** Vértices tal como se han ido añadiendo, tres por cara. */
  get soup(): Soup { return { positions: this.positions, colors: this.colors }; }

  vertex(p: Vec3, color: number, uv: UV = NO_UV, normal?: Vec3): void {
    this.color.set(color);
    this.positions.push(p.x, p.y, p.z);
    this.colors.push(this.color.r, this.color.g, this.color.b, 1);
    this.uvs.push(uv[0], uv[1]);
    if (uv !== NO_UV) this.textured = true;
    if (normal) this.normals.push(normal.x, normal.y, normal.z);
  }
  tri(a: Vec3, b: Vec3, c: Vec3, color: number): void {
    this.vertex(a, color); this.vertex(b, color); this.vertex(c, color);
  }
  /** Añade una copia de otra malla de colores planos, movida `dx` hacia un lado. */
  graft({ positions, colors }: MeshBuilder, dx: number): void {
    positions.forEach((value, i) => this.positions.push(i % 3 === 0 ? value + dx : value));
    for (const value of colors) this.colors.push(value);
    for (let i = 0; i < positions.length / 3; i++) this.uvs.push(0, 0);
  }
  /** Vértices en sentido antihorario vistos desde la cara visible. Con `normals`, la luz es continua entre caras. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: number, uvs?: Quad<UV>, normals?: Quad<Vec3>): void {
    const [ua, ub, uc, ud] = uvs ?? [NO_UV, NO_UV, NO_UV, NO_UV];
    this.vertex(a, color, ua, normals?.[0]); this.vertex(b, color, ub, normals?.[1]); this.vertex(c, color, uc, normals?.[2]);
    this.vertex(a, color, ua, normals?.[0]); this.vertex(c, color, uc, normals?.[2]); this.vertex(d, color, ud, normals?.[3]);
  }
  /** Degradado de la arista a-d (color `from`) a la arista b-c (color `to`). */
  gradient(a: Vec3, b: Vec3, c: Vec3, d: Vec3, from: number, to: number): void {
    this.vertex(a, from); this.vertex(b, to); this.vertex(c, to);
    this.vertex(a, from); this.vertex(c, to); this.vertex(d, from);
  }
  /** Caja a partir de sus ocho esquinas: `corner(x, y, z)` con cada coordenada a 0 o 1. Sin `bottom` si descansa sobre algo. */
  box(corner: (x: 0 | 1, y: 0 | 1, z: 0 | 1) => Vec3, color: number, topColor = color, bottom = true): void {
    const p = corner;
    this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), color);
    this.quad(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), color);
    this.quad(p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), color);
    this.quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), color);
    this.quad(p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0), topColor);
    if (bottom) this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), color);
  }

  build({ glow, keep }: BuildOptions = {}): THREE.BufferGeometry {
    const positions: number[] = [], colors: number[] = [], uvs: number[] = [], normals: number[] = [];
    for (const part of glow ? [this, glow] : [this]) {
      const p = part.positions;
      for (let i = 0; i < p.length; i += 9) {
        if (keep && !keep(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5], p[i + 6], p[i + 7], p[i + 8])) continue;
        for (let k = i; k < i + 9; k++) positions.push(p[k]);
        for (let c = (i / 9) * 12, k = 0; k < 12; k++) colors.push(part === glow && k % 4 === 3 ? 0 : part.colors[c + k]);
        for (let u = (i / 9) * 6, k = 0; k < 6; k++) uvs.push(part.uvs[u + k]);
        if (part.normals.length > 0) for (let k = i; k < i + 9; k++) normals.push(part.normals[k]);
      }
    }
    return packGeometry({ positions, colors, uvs: this.textured ? uvs : undefined, normals: normals.length > 0 ? normals : undefined });
  }
}

/**
 * Para que dos caras pegadas en el mismo plano no se disputen el píxel, las pintadas se retrasan un poco y las luces se adelantan,
 * cada una según su color. Lo demás (carteles, asfalto, pantallas) queda en medio, en su sitio. En unidades.
 * La distancia que la profundidad sabe distinguir crece con el cuadrado de lo lejos que está, y el retoque crece con ella.
 */
const PAINT_BACK = 0.35;
const GLOW_AHEAD = 0.1;
const GLOW_SPREAD = 0.2;
const PULL_GROWTH = 5e-7;

/**
 * Evita que parpadeen a cuadraditos las piezas de una malla que comparten plano (se veía sobre todo en Mac, donde la gráfica
 * redondea la profundidad de otra manera). Cada vértice se mueve un dedo por la misma línea por la que se mira: en pantalla
 * sigue en el mismo sitio, pero siempre gana la misma cara. El material tiene que llevar el color de cuatro componentes de
 * MeshBuilder; el cuarto es cero en lo que brilla.
 */
export function settleDepth(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  {
    float hue = fract( dot( color.rgb, vec3( 838.0, 346.6, 179.8 ) ) );
    float pull = color.a < 0.5 ? ${GLOW_AHEAD.toFixed(2)} + ${GLOW_SPREAD.toFixed(2)} * hue : -${PAINT_BACK.toFixed(2)} * hue;
    float reach = max( 4.0, length( mvPosition.xyz ) );
    gl_Position = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - pull * ( 1.0 / reach + ${PULL_GROWTH.toExponential()} * reach ) ), 1.0 );
  }`);
}

/**
 * Material para mallas que juntan piezas iluminadas y piezas con luz propia: una sola llamada de dibujo
 * para las dos. El cuarto componente del color vale 1 en las primeras y 0 en las segundas.
 */
export function mixedMaterial(options: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...options });
  material.onBeforeCompile = (shader) => {
    settleDepth(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * vColor.a;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * ( 1.0 - vColor.a );');
  };
  return material;
}
