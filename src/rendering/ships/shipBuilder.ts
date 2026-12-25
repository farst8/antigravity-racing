import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { Vec3 } from '../../math/vec3';
import { MeshBuilder } from '../meshBuilder';
import { packGeometry } from '../packGeometry';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';

/** Sección transversal: profundidad y contorno, del lomo a la panza. */
export interface Section { readonly z: number; readonly outline: ReadonlyArray<readonly [number, number]> }

/** `wide`: semiancho de una tobera en ranura; sin él es redonda. */
export interface Nozzle { readonly x: number; readonly y: number; readonly z: number; readonly radius: number; readonly wide?: number }

/** Centro, semiancho y semialto de la banda de motor. */
export interface EngineBar { readonly y: number; readonly z: number; readonly halfWidth: number; readonly halfHeight: number }

/** Rotor de luz: centro, radio e inclinación lateral en radianes. Tiene su simétrico. */
export interface RotorGlow { readonly x: number; readonly y: number; readonly z: number; readonly radius: number; readonly tilt: number }

/** Con qué brillo se acaba la pintura (FINISHES, en shipyard/catalogue.ts), y qué colores son pintura: los metales, las gomas y el cristal se quedan como son. */
export interface Coating { readonly finish: number; readonly paints: ReadonlySet<number> }

/** Arco eléctrico entre un punto y su simétrico. */
export interface EnergyArc { readonly x: number; readonly y: number; readonly z: number }

/** Diseño de una nave: morro hacia -Z, unas 66 unidades de largo. */
export interface ShipDesign {
  /** Las dos primeras toberas dejan la estela. */
  readonly nozzles: readonly Nozzle[];
  /** Banda de luz continua que cruza la popa. */
  readonly bar?: EngineBar;
  readonly rotors?: RotorGlow;
  readonly arc?: EnergyArc;
  /** Color de su fuego, si no es el de siempre. */
  readonly flame?: number;
  /** Luz de neón bajo la panza, que se derrama por la pista. */
  readonly under?: number;
  /** Pintura de fábrica. */
  readonly paint: Paint;
  build(livery: Paint): THREE.BufferGeometry;
}

export const v = (x: number, y: number, z: number): Vec3 => new Vec3(x, y, z);

/** Unidades de casco que cubre una repetición de la textura de paneles. */
const PANEL_SIZE = 46;

/** Trazos de cada cifra, en una rejilla de 2 de ancho por 4 de alto: x0, y0, x1, y1. */
const STROKES = { a: [0, 0, 2, 0.6], b: [1.4, 0, 2, 2.3], c: [1.4, 1.7, 2, 4], d: [0, 3.4, 2, 4], e: [0, 1.7, 0.6, 4], f: [0, 0, 0.6, 2.3], g: [0, 1.7, 2, 2.3] } as const;
const DIGITS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgecd', 'abc', 'abcdefg', 'abcdfg'];

/** Punto de un perfil de revolución: profundidad y radio. */
export type Turn = readonly [z: number, radius: number];

export class ShipBuilder {
  readonly mesh = new MeshBuilder();
  /** Piezas que brillan con luz propia. */
  readonly light = new MeshBuilder();

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: number): void { this.mesh.quad(a, b, c, d, color); }

  /** Añade una copia de otra pieza, movida `dx` hacia un lado. */
  graft({ mesh, light }: ShipBuilder, dx: number): void {
    this.mesh.graft(mesh, dx);
    this.light.graft(light, dx);
  }

  /** Dibuja la cara y su simétrica. */
  both(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: number): void {
    const m = (p: Vec3): Vec3 => v(-p.x, p.y, p.z);
    this.quad(a, b, c, d, color);
    this.quad(m(a), m(d), m(c), m(b), color);
  }

  /** Une secciones consecutivas. `color(tramo, tira)` elige el color de cada panel. */
  loft(sections: readonly Section[], color: (segment: number, strip: number) => number, cx = 0): void {
    for (let i = 0; i < sections.length - 1; i++) {
      const a = sections[i], b = sections[i + 1];
      for (let k = 0; k < a.outline.length - 1; k++) {
        const p = (s: Section, j: number): Vec3 => v(cx + s.outline[j][0], s.outline[j][1], s.z);
        const face = [p(a, k), p(b, k), p(b, k + 1), p(a, k + 1)] as const;
        this.both(...face, color(i, k));
      }
    }
  }

  /** Pieza simétrica respecto a su propio eje, en `cx`, y sin pareja al otro lado de la nave. */
  loftAt(cx: number, sections: readonly Section[], color: (segment: number, strip: number) => number): void {
    for (let i = 0; i < sections.length - 1; i++) {
      const a = sections[i], b = sections[i + 1];
      for (let k = 0; k < a.outline.length - 1; k++) {
        for (const side of [1, -1]) {
          const p = (s: Section, j: number): Vec3 => v(cx + side * s.outline[j][0], s.outline[j][1], s.z);
          this.quad(p(a, k), p(b, k), p(b, k + 1), p(a, k + 1), color(i, k));
        }
      }
    }
  }

  /** Góndola a cada lado, con centro en `x` y `-x`. */
  pods(sections: readonly Section[], x: number, color: (segment: number, strip: number) => number): void {
    for (const side of [1, -1]) {
      this.loft(sections.map((s) => ({ z: s.z, outline: s.outline.map(([px, py]) => [px * side, py] as const) })), color, x);
    }
  }

  /** Placa y su simétrica: cuatro esquinas de la cara superior (en orden) y grosor hacia abajo. */
  plate(corners: readonly [Vec3, Vec3, Vec3, Vec3], thickness: number, top: number, side: number, under = side): void {
    const low = corners.map((p) => v(p.x, p.y - thickness, p.z));
    this.both(...corners, top);
    this.both(low[3], low[2], low[1], low[0], under);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.both(corners[i], low[i], low[j], corners[j], side);
    }
  }

  boxes(x: number, y: number, z: number, w: number, h: number, d: number, color: number, top = color): void {
    for (const side of x === 0 ? [1] : [1, -1]) {
      this.mesh.box((i, j, k) => v(side * x + (i - 0.5) * w, y + (j - 0.5) * h, z + (k - 0.5) * d), color, top);
    }
  }

  /** Caja suelta, sin simétrica. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, top = color): void {
    this.mesh.box((i, j, k) => v(x + (i - 0.5) * w, y + (j - 0.5) * h, z + (k - 0.5) * d), color, top);
  }

  /** Luz de posición o panel luminoso, y su simétrico si no está en el centro. */
  lamp(x: number, y: number, z: number, w: number, h: number, d: number, color: number, mirror = true): void {
    for (const side of mirror && x !== 0 ? [1, -1] : [1]) {
      this.light.box((i, j, k) => v(side * x + (i - 0.5) * w, y + (j - 0.5) * h, z + (k - 0.5) * d), color);
    }
  }

  /** Cara luminosa y su simétrica. */
  glow(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: number): void {
    const m = (p: Vec3): Vec3 => v(-p.x, p.y, p.z);
    this.light.quad(a, b, c, d, color);
    this.light.quad(m(a), m(d), m(c), m(b), color);
  }

  /** Cuerpo de revolución a lo largo de la nave, con `n` caras. `squash` lo aplasta en vertical. */
  turned(x: number, y: number, profile: readonly Turn[], n: number, color: (segment: number, face: number) => number, mirror = true, squash = 1): void {
    for (const side of mirror && x !== 0 ? [1, -1] : [1]) {
      const at = ([z, r]: Turn, i: number): Vec3 => {
        const a = ((i + 0.5) / n) * Math.PI * 2;
        return v(side * (x + Math.sin(a) * r), y + Math.cos(a) * r * squash, z);
      };
      for (let k = 0; k < profile.length - 1; k++) {
        for (let i = 0; i < n; i++) this.quad(at(profile[k], i), at(profile[k + 1], i), at(profile[k + 1], i + 1), at(profile[k], i + 1), color(k, i));
      }
    }
  }

  /** Viga de sección rectangular entre dos puntos, y su simétrica. */
  beam(a: Vec3, b: Vec3, w: number, h: number, color: number, top = color, mirror = true, target = this.mesh): void {
    const along = new Vec3().subVectors(b, a).normalize();
    const across = new Vec3().crossVectors(along, Math.abs(along.y) > 0.9 ? v(1, 0, 0) : v(0, 1, 0)).normalize();
    const up = new Vec3().crossVectors(across, along);
    for (const side of mirror ? [1, -1] : [1]) {
      target.box((i, j, k) => {
        const p = new Vec3().copy(k ? b : a).addScaled(across, (i - 0.5) * w).addScaled(up, (j - 0.5) * h);
        return v(p.x * side, p.y, p.z);
      }, color, top);
    }
  }

  /** Tubería o cable que pasa por varios puntos. */
  pipe(points: readonly Vec3[], thickness: number, color: number, mirror = true): void {
    for (let i = 0; i < points.length - 1; i++) this.beam(points[i], points[i + 1], thickness, thickness, color, color, mirror);
  }

  /** Dorsal: cifras planas. `right` y `down` miden una cuarta parte del alto de la cifra. */
  number(text: string, origin: Vec3, right: Vec3, down: Vec3, color: number, target = this.mesh): void {
    [...text].forEach((digit, i) => {
      const at = (x: number, y: number): Vec3 => new Vec3().copy(origin).addScaled(right, x + i * 2.7).addScaled(down, y);
      for (const key of DIGITS[Number(digit)]) {
        const [x0, y0, x1, y1] = STROKES[key as keyof typeof STROKES];
        target.quad(at(x0, y0), at(x0, y1), at(x1, y1), at(x1, y0), color);
      }
    });
  }

  /** Maquinaria a la vista: cajas pequeñas repartidas por una superficie horizontal. */
  greebles(x: readonly [number, number], z: readonly [number, number], y: number, count: number, seed: number, colors: readonly number[], mirror = true): void {
    const random = seededRandom(seed);
    for (let i = 0; i < count; i++) {
      const w = 0.7 + random() * 1.9, d = 0.7 + random() * 2.8, h = 0.4 + random() * 1.1;
      const at = (range: readonly [number, number], size: number): number => range[0] + size / 2 + random() * Math.max(0, range[1] - range[0] - size);
      const px = at(x, w), pz = at(z, d), color = colors[Math.floor(random() * colors.length)];
      if (mirror) this.boxes(px, y + h / 2, pz, w, h, d, color);
      else this.box(px, y + h / 2, pz, w, h, d, color);
    }
  }

  /** Anillo con cara trasera: aro exterior, boca y fondo hundido. */
  nozzle(x: number, y: number, z: number, radius: number): void {
    const n = 10;
    const ring = (r: number, dz: number, i: number): Vec3 => {
      const a = (i / n) * Math.PI * 2;
      return v(x + Math.cos(a) * r, y + Math.sin(a) * r, z + dz);
    };
    for (let i = 0; i < n; i++) {
      const j = i + 1;
      this.quad(ring(radius * 1.32, -5, i), ring(radius * 1.32, -5, j), ring(radius * 1.45, -1.5, j), ring(radius * 1.45, -1.5, i), PALETTE.metal);
      this.quad(ring(radius * 1.45, -1.5, i), ring(radius * 1.45, -1.5, j), ring(radius * 1.12, 0.8, j), ring(radius * 1.12, 0.8, i), i % 2 ? PALETTE.metalDark : PALETTE.metal);
      this.quad(ring(radius * 1.12, 0.8, i), ring(radius * 1.12, 0.8, j), ring(radius * 0.8, -2.5, j), ring(radius * 0.8, -2.5, i), PALETTE.dark);
      if (i % 2) this.quad(ring(0, -2.5, 0), ring(radius * 0.8, -2.5, i - 1), ring(radius * 0.8, -2.5, i), ring(radius * 0.8, -2.5, j), PALETTE.dark);
    }
  }

  /** Carcasa de la banda de motor: marco oscuro hundido, con láminas verticales, donde se apoya la luz. */
  engineBar({ y, z, halfWidth: w, halfHeight: h }: EngineBar): void {
    this.boxes(0, y + h + 0.7, z - 1.6, w * 2 + 2, 1.4, 4.4, PALETTE.metalDark, PALETTE.metal);
    this.boxes(0, y - h - 0.7, z - 1.6, w * 2 + 2, 1.4, 4.4, PALETTE.metalDark);
    this.boxes(w + 0.6, y, z - 1.6, 1.2, h * 2, 4.4, PALETTE.metalDark);
    this.boxes(0, y, z - 2.6, w * 2, h * 2, 1, PALETTE.glass, PALETTE.white);
    const fins = Math.floor(w / 4);
    for (let i = 1; i <= fins; i++) this.boxes((i * w) / (fins + 1), y, z - 1.4, 0.5, h * 2, 2, PALETTE.metalDark);
  }

  /**
   * Cierra la malla: oclusión fingida (las partes bajas y los huecos reciben menos luz), coordenadas de la
   * textura de paneles y, en el cuarto componente del color, qué es cada cara: 0 si tiene luz propia, 1 si no, y de ahí en adelante la
   * pintura con otro acabado.
   */
  finish(coating?: Coating): THREE.BufferGeometry {
    const tone = new THREE.Color(), keyOf = (r: number, g: number, b: number): string => `${r} ${g} ${b}`;
    const paints = new Set(coating && coating.finish > 0 ? [...coating.paints].map((color) => { tone.set(color); return keyOf(tone.r, tone.g, tone.b); }) : []);
    const positions: number[] = [], colors: number[] = [], uvs: number[] = [];
    const corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
    for (const [{ soup: { positions: p, colors: c } }, glows] of [[this.mesh, false], [this.light, true]] as const) {
      let across = 0, kind = 1;
      for (let i = 0; i < p.length / 3; i++) {
        const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
        const k = glows ? 1 : THREE.MathUtils.clamp(0.62 + (y + 3) * 0.045, 0.55, 1.08);
        positions.push(x, y, z);
        if (i % 3 === 0 && coating && paints.size > 0) kind = paints.has(keyOf(c[i * 4], c[i * 4 + 1], c[i * 4 + 2])) ? 1 + coating.finish : 1;
        colors.push(c[i * 4] * k, c[i * 4 + 1] * k, c[i * 4 + 2] * k, glows ? 0 : kind);
        // Cada cuadrilátero son seis vértices: todos proyectan según la orientación del primer triángulo.
        if (i % 6 === 0) {
          corner.forEach((v, n) => v.fromArray(p, (i + n) * 3));
          const [a, b, d] = corner, normal = d.sub(b).cross(a.sub(b));
          const nx = Math.abs(normal.x), ny = Math.abs(normal.y), nz = Math.abs(normal.z);
          across = ny >= nx && ny >= nz ? 0 : nx >= nz ? 1 : 2;
        }
        const [s, t] = across === 0 ? [Math.abs(x), z] : across === 1 ? [y + 11, z] : [Math.abs(x), y];
        uvs.push(s / PANEL_SIZE, t / PANEL_SIZE);
      }
    }
    return packGeometry({ positions, colors, uvs }, true);
  }
}

/** Contorno de ocho puntos: lomo, hombro, canto, faldón y panza. */
export const outline = (w: number, top: number, side: number, bottom: number, spine = 0.22): Section['outline'] => [
  [0, top], [w * spine, top], [w * 0.68, side + (top - side) * 0.62], [w, side + 0.6],
  [w, side - 0.6], [w * 0.7, bottom], [0, bottom],
];

/** Góndola de motor, centrada en x = 0. */
export const podOutline = (w: number, top: number, bottom: number): Section['outline'] => {
  const mid = (top + bottom) / 2;
  return [
    [0, top], [w * 0.55, top], [w, mid + (top - mid) * 0.4], [w, mid - (mid - bottom) * 0.4], [w * 0.55, bottom], [0, bottom],
  ];
};
