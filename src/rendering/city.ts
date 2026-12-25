import * as THREE from 'three';
import * as exact from '../math/exact';
import { seededRandom } from '../math/random';
import { Vec3 } from '../math/vec3';
import { adFrame, adTexture, AD_COUNT } from './adTexture';
import type { CityPlan, HologramSpot, Lane } from './cityLife';
import { planLanes } from './cityLife';
import type { CitySpec } from './cityPlans';
import { arcologyTexture, FACADE_HEIGHT, FACADE_WIDTH, facades, signTexture, SIGN_COUNT } from './cityTextures';
import { MeshBuilder, settleDepth } from './meshBuilder';
import type { Keep, UV } from './meshBuilder';
import type { Theme } from './palette';

/** Punto de la línea central de la pista, en planta, con su altura. */
/** Punto del trazado; `extra` es lo que la pista se ensancha ahí por encima de lo normal. */
export type LinePoint = readonly [x: number, z: number, y: number, extra: number, dip: number];

const CLEARANCE = 600;
/** Los edificios junto a la pista son más bajos, para no tapar la siguiente curva. */
const LOW_RISE_DISTANCE = 1250;
/** A partir de aquí no se distinguen tuberías, aparatos ni barandillas. */
const DETAIL_DISTANCE = 2700;
/** Borde de las islas que queda libre para el muelle. */
const QUAY = 170;
const LANE_CLEARANCE = 75;
const BRIDGES = 46;
const COLUMNS = 10;

const CONCRETE = 0x2a303a;
const STEEL = 0x1a1f27;
const RUST = 0x3a2a24;
const RED_LAMP = 0xff3a2a;

/** Recorrido en planta de una nave que se sale por un tramo sin muros. */
export interface Drop { readonly from: THREE.Vector2; readonly to: THREE.Vector2; /** Hueco a cada lado, si hace falta más del normal. */ readonly room?: number }
/** Ancho libre a cada lado de esas caídas, para que se vea el choque contra el suelo. */
const DROP_CLEARANCE = 240;
/** Cuánto por debajo de la pista empezaría a contar la altura de las torres en una ciudad de azoteas. */
const ROOFTOP_DROP = 720;
/** Lo más que se aparta la cámara de la línea de la pista o de una caída. */
const CAMERA_REACH = 480;

interface Tower { readonly x: number; readonly z: number; readonly w: number; readonly d: number; readonly h: number; readonly distance: number }
/** Cuerpo macizo: centro, medio ancho, medio fondo y altura de la azotea. En línea tiene que estar en el mismo sitio en todos los equipos (math/exact.ts). */
interface Solid { readonly x: number; readonly z: number; readonly w: number; readonly d: number; readonly top: number }
/** Holgura para que la nave reviente delante de la fachada y no con el morro dentro. */
const HULL_REACH = 22;
interface Cell { readonly solid: MeshBuilder; readonly glow: MeshBuilder }
/** Celdas por lado de la rejilla en que se parte la ciudad: pocas llamadas de dibujo y descarte de lo que no se ve. */
const GRID = 6;
/** Cada familia de fachada ocupa su propio intervalo de la coordenada horizontal; el primero es para lo que no lleva textura. */
const FACADE_SPAN = 64;

/**
 * Material único de los edificios: fachadas con textura, piezas lisas y luces. El cuarto componente del color
 * vale 0 en lo que brilla por sí solo.
 */
function cityMaterial(litWindows: number): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { map, light } = facades(litWindows);
  material.onBeforeCompile = (shader) => {
    settleDepth(shader);
    shader.uniforms.facadeMap = { value: map };
    shader.uniforms.facadeLight = { value: light };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFacadeUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFacadeUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2DArray facadeMap;\nuniform sampler2DArray facadeLight;\nvarying vec2 vFacadeUv;')
      .replace('#include <color_fragment>', `
        float family = floor( vFacadeUv.x / ${FACADE_SPAN.toFixed(1)} + 0.001 );
        vec3 facadeUv = vec3( vFacadeUv.x - family * ${FACADE_SPAN.toFixed(1)}, vFacadeUv.y, max( 0.0, family - 1.0 ) );
        float isFacade = min( 1.0, family );
        diffuseColor.rgb *= vColor.rgb * vColor.a * mix( vec3( 1.0 ), texture( facadeMap, facadeUv ).rgb, isFacade );`)
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += vColor.rgb * ( 1.0 - vColor.a ) + texture( facadeLight, facadeUv ).rgb * isFacade;`);
  };
  return material;
}

/** Levanta la ciudad en unas pocas mallas y decide dónde va lo que se mueve. */
export class City {
  readonly group = new THREE.Group();
  readonly plan: CityPlan;
  /** Balizas rojas de las alturas. */
  readonly beacons: THREE.Vector3[] = [];
  private readonly random = seededRandom(1998);
  private readonly cells: readonly Cell[];
  private readonly signs = new MeshBuilder();
  private readonly screens = new MeshBuilder();
  private readonly towers: Tower[] = [];
  private readonly solids: Solid[] = [];
  private readonly ads = adTexture();
  private readonly size: THREE.Vector2;

  /** @param ground altura de las calles; @param line recorrido de la pista; @param drops por dónde caen las naves que se salen */
  constructor(private readonly theme: Theme, private readonly spec: CitySpec, private readonly ground: number, private readonly line: readonly LinePoint[], private readonly bounds: THREE.Box2, private readonly drops: readonly Drop[]) {
    this.size = bounds.getSize(new THREE.Vector2());
    this.cells = Array.from({ length: GRID * GRID }, () => ({ solid: new MeshBuilder(), glow: new MeshBuilder() }));
    const ceiling = Math.max(...line.map(([, , y]) => y));
    const lanes = planLanes(bounds, ground, ceiling, spec.lanes);
    this.raiseTowers(lanes);
    this.raiseInfill(lanes);
    this.joinTowers();
    const stacks = this.raiseStacks(), beams = this.raiseArcologies();
    this.plan = {
      ads: this.ads, bounds, lanes, stacks, beams, holograms: this.placeHolograms(),
      airship: { center: new THREE.Vector3(spec.airship.x, ceiling + 1150, spec.airship.z), radius: spec.airship.radius },
    };
    this.assemble();
  }

  /** ¿Está ese punto dentro de un edificio? */
  contains({ x, y, z }: Vec3): boolean {
    return this.solids.some((s) => y < s.top && Math.abs(x - s.x) < s.w && Math.abs(z - s.z) < s.d);
  }

  private pick<T>(list: readonly T[]): T { return list[Math.floor(this.random() * list.length)]; }

  /** Punto de la pista más cercano en planta, contando lo que se ensanche. */
  private nearest(x: number, z: number): { readonly distance: number; readonly point: LinePoint } {
    let distance = Infinity, point = this.line[0];
    for (const p of this.line) {
      const d = exact.hypot(p[0] - x, p[1] - z) - p[3];
      if (d < distance) { distance = d; point = p; }
    }
    return { distance, point };
  }

  private cellAt(x: number, z: number): Cell {
    const index = (v: number): number => Math.min(GRID - 1, Math.max(0, Math.floor(v * GRID)));
    return this.cells[index((x - this.bounds.min.x) / this.size.x) * GRID + index((z - this.bounds.min.y) / this.size.y)];
  }

  private box(m: MeshBuilder, x: number, z: number, w: number, d: number, y0: number, y1: number, color: number, top = color, bottom = true): void {
    m.box((i, j, k) => new Vec3(x + (i - 0.5) * w, j ? y1 : y0, z + (k - 0.5) * d), color, top, bottom);
  }

  /** Caja apoyada en una azotea: la cara de abajo no se ve nunca. */
  private stand(m: MeshBuilder, x: number, z: number, w: number, d: number, y0: number, y1: number, color: number, top = color): void {
    this.box(m, x, z, w, d, y0, y1, color, top, false);
  }

  /** Descarta las caras que dan la espalda a todos los sitios por los que pasa la cámara: casi la mitad de la ciudad. */
  private visibleFrom(): Keep {
    const spots: number[] = [];
    this.line.forEach(([x, z, y], i) => { if (i % 2 === 0) spots.push(x, y, z); });
    for (const { from, to } of this.drops) {
      const { point: [, , y] } = this.nearest(from.x, from.y);
      for (const t of [0.35, 0.7, 1]) for (const h of [this.ground + 60, y]) spots.push(from.x + (to.x - from.x) * t, h, from.y + (to.y - from.y) * t);
    }
    return (ax, ay, az, bx, by, bz, cx, cy, cz) => {
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, reach = -CAMERA_REACH * Math.hypot(nx, ny, nz);
      for (let i = 0; i < spots.length; i += 3) if ((spots[i] - ax) * nx + (spots[i + 1] - ay) * ny + (spots[i + 2] - az) * nz > reach) return true;
      return false;
    };
  }

  private blocksLane(lanes: readonly Lane[], x: number, z: number, w: number, d: number): boolean {
    return lanes.some((lane) => Math.abs((lane.alongX ? z : x) - lane.at) < (lane.alongX ? d : w) / 2 + LANE_CLEARANCE);
  }

  /** ¿Taparía o cortaría la caída desde un tramo abierto? */
  private blocksDrop(x: number, z: number, size: number): boolean {
    return this.drops.some(({ from, to, room = DROP_CLEARANCE }) => {
      const dx = to.x - from.x, dz = to.y - from.y, t = THREE.MathUtils.clamp(((x - from.x) * dx + (z - from.y) * dz) / (dx * dx + dz * dz), 0, 1);
      return exact.hypot(from.x + dx * t - x, from.y + dz * t - z) < size / 2 + room;
    });
  }

  /** ¿Cabe entero en tierra firme? Donde no hay islas, todo lo es. */
  private onLand(x: number, z: number, w: number, d: number): boolean {
    const { islands } = this.spec;
    return !islands || islands.some((i) => Math.abs(x - i.x) + w / 2 < i.w / 2 - QUAY && Math.abs(z - i.z) + d / 2 < i.d / 2 - QUAY);
  }

  private insideArcology(x: number, z: number, margin: number): boolean {
    return this.spec.arcologies.some((a) => Math.max(Math.abs(x - a.x), Math.abs(z - a.z)) < a.base / 2 + margin);
  }

  /** Bloque recto con fachada en los cuatro lados y azotea lisa. */
  private block({ solid }: Cell, style: number, x: number, z: number, w: number, d: number, y0: number, y1: number, color: number): void {
    this.solids.push({ x, z, w: w / 2 + HULL_REACH, d: d / 2 + HULL_REACH, top: y1 });
    const p = (i: number, y: number, k: number): Vec3 => new Vec3(x + (i - 0.5) * w, y, z + (k - 0.5) * d);
    const v0 = (y0 - this.ground) / FACADE_HEIGHT, v1 = (y1 - this.ground) / FACADE_HEIGHT, shift = Math.floor(this.random() * COLUMNS) / COLUMNS + (style + 1) * FACADE_SPAN;
    const side = (a: [number, number], b: [number, number], width: number): void => {
      const u = Math.max(1, Math.round((width / FACADE_WIDTH) * COLUMNS)) / COLUMNS;
      const uvs: [UV, UV, UV, UV] = [[shift, v0], [shift + u, v0], [shift + u, v1], [shift, v1]];
      solid.quad(p(a[0], y0, a[1]), p(b[0], y0, b[1]), p(b[0], y1, b[1]), p(a[0], y1, a[1]), color, uvs);
    };
    side([0, 1], [1, 1], w); side([1, 1], [1, 0], d); side([1, 0], [0, 0], w); side([0, 0], [0, 1], d);
    solid.quad(p(0, y1, 1), p(1, y1, 1), p(1, y1, 0), p(0, y1, 0), STEEL);
  }

  private raiseTowers(lanes: readonly Lane[]): void {
    const { random, bounds, size, ground, spec } = this;
    for (let placed = 0, tries = 0; placed < spec.buildings && tries < spec.buildings * 30; tries++) {
      const x = bounds.min.x + random() * size.x, z = bounds.min.y + random() * size.y;
      let w = 280 + random() * 480, d = 280 + random() * 480;
      if (!this.onLand(x, z, w * 1.5, d * 1.5)) continue;
      const near = this.nearest(x, z), distance = near.distance - Math.max(w, d) / 2;
      if (distance < CLEARANCE || this.blocksLane(lanes, x, z, w, d) || this.insideArcology(x, z, 500) || this.blocksDrop(x, z, Math.max(w, d))) continue;
      placed++;
      const giant = distance > 2300 && random() < 0.16;
      if (giant) { w *= 1.5; d *= 1.5; }
      // Con las azoteas a la altura de la pista, cada torre se mide desde el tramo que tiene al lado.
      const base = spec.rooftops ? near.point[2] - ground - ROOFTOP_DROP : 0;
      const h = base + (giant ? 2700 + random() * 1500 : distance < LOW_RISE_DISTANCE ? 430 + random() * 640 : 700 + exact.square(random()) * 2700);
      const tower = { x, z, w, d, h, distance };
      this.towers.push(tower);
      this.raise(tower, near.point, giant ? 2 : Math.floor(random() * 3), ground);
    }
  }

  /** Un edificio: cuerpos escalonados, azotea con maquinaria y, si está cerca, tuberías, cornisas y rótulos. */
  private raise({ x, z, w, d, h, distance }: Tower, toward: LinePoint, style: number, ground: number): void {
    const { random, theme } = this, cell = this.cellAt(x, z), { solid, glow } = cell;
    const color = this.pick(theme.buildings), detailed = distance < DETAIL_DISTANCE;
    const tiers = h > 1300 ? 2 + Math.floor(random() * 2) : random() < 0.4 ? 2 : 1;
    let y = ground, tw = w, td = d;
    for (let t = 0; t < tiers; t++) {
      const top = t === tiers - 1 ? ground + h : y + (ground + h - y) * (0.45 + random() * 0.25);
      this.block(cell, style, x, z, tw, td, y, top, color);
      // Cornisa y, en uno de cada cuatro, una línea de luz.
      this.box(solid, x, z, tw + 18, td + 18, top - 14, top + 8, CONCRETE, STEEL);
      if (random() < 0.26) this.box(glow, x, z, tw + 22, td + 22, top - 24, top - 18, this.pick(theme.roofLights));
      if (detailed) this.dress(cell, x, z, tw, td, y, top, style);
      if (t < tiers - 1) {
        // El cuerpo siguiente se retranquea, a veces hacia una esquina.
        y = top; tw *= 0.6 + random() * 0.24; td *= 0.6 + random() * 0.24;
      } else y = top;
    }
    this.roof(cell, x, z, tw, td, y, detailed, h);
    if (distance < 3400) this.hang(x, z, w, d, ground, h, toward);
  }

  /** Costillas, tuberías y cajas adosadas a la fachada. */
  private dress({ solid, glow }: Cell, x: number, z: number, w: number, d: number, y0: number, y1: number, style: number): void {
    const { random } = this;
    if (style === 2) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(solid, x + (sx * w) / 2, z + (sz * d) / 2, 46, 46, y0, y1 + 30, CONCRETE);
    }
    const runs = 2 + Math.floor(random() * 4);
    for (let i = 0; i < runs; i++) {
      const alongX = random() < 0.5, sign = random() < 0.5 ? -1 : 1, k = (random() - 0.5) * 0.86, t = 9 + random() * 15;
      const px = alongX ? x + k * w : x + sign * (w / 2 + t / 2), pz = alongX ? z + sign * (d / 2 + t / 2) : z + k * d;
      this.box(solid, px, pz, t, t, y0, y1 - random() * (y1 - y0) * 0.4, random() < 0.4 ? RUST : STEEL);
    }
    const boxes = 2 + Math.floor(random() * 4);
    for (let i = 0; i < boxes; i++) {
      const alongX = random() < 0.5, sign = random() < 0.5 ? -1 : 1, k = (random() - 0.5) * 0.8, y = y0 + (y1 - y0) * (0.15 + random() * 0.75);
      const depth = 24 + random() * 34, long = 60 + random() * 120, high = 26 + random() * 60;
      const px = alongX ? x + k * w : x + sign * (w / 2 + depth / 2), pz = alongX ? z + sign * (d / 2 + depth / 2) : z + k * d;
      this.box(solid, px, pz, alongX ? long : depth, alongX ? depth : long, y, y + high, CONCRETE);
      if (random() < 0.5) this.box(glow, px, pz, (alongX ? long : depth) + 3, (alongX ? depth : long) + 3, y + high * 0.42, y + high * 0.58, random() < 0.6 ? 0xc77a35 : 0x3f9aa6);
    }
  }

  private roof({ solid, glow }: Cell, x: number, z: number, w: number, d: number, y: number, detailed: boolean, h: number): void {
    const { random } = this;
    this.stand(solid, x + w * 0.14, z - d * 0.12, w * 0.42, d * 0.36, y, y + 58, CONCRETE, STEEL);
    if (detailed) {
      const units = 3 + Math.floor(random() * 5);
      for (let i = 0; i < units; i++) {
        const s = 26 + random() * 46;
        this.stand(solid, x + (random() - 0.5) * (w - s), z + (random() - 0.5) * (d - s), s, s * (0.6 + random() * 0.6), y, y + 16 + random() * 40, random() < 0.3 ? RUST : CONCRETE, STEEL);
      }
      if (random() < 0.4) this.box(glow, x + w * 0.14, z - d * 0.12, w * 0.42 + 3, d * 0.36 + 3, y + 30, y + 42, 0xc98a45);
    }
    const kind = random();
    if (kind < 0.42 || h > 2200) {
      // Racimo de antenas con baliza.
      const mast = 180 + random() * 340;
      this.stand(solid, x, z, 16, 16, y, y + mast, STEEL);
      this.stand(solid, x + 44, z + 20, 8, 8, y, y + mast * 0.6, STEEL);
      this.stand(solid, x - 34, z + 28, 8, 8, y, y + mast * 0.45, STEEL);
      for (const k of [0.55, 0.75]) this.box(solid, x, z, 70 * (1.2 - k), 8, y + mast * k, y + mast * k + 6, STEEL);
      this.beacons.push(new THREE.Vector3(x, y + mast + 8, z));
      this.box(glow, x, z, 18, 18, y + mast, y + mast + 14, RED_LAMP);
    } else if (kind < 0.62) {
      // Depósito sobre patas.
      const tx = x - w * 0.24, tz = z + d * 0.22;
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) this.stand(solid, tx + sx * 32, tz + sz * 32, 8, 8, y, y + 52, STEEL);
      this.box(solid, tx, tz, 90, 90, y + 50, y + 138, RUST, STEEL);
      this.stand(solid, tx, tz, 66, 66, y + 138, y + 160, RUST, STEEL);
    } else if (kind < 0.74 && w > 220 && d > 220) {
      // Plataforma de aterrizaje iluminada.
      this.box(solid, x, z, w * 0.72, d * 0.72, y + 64, y + 78, CONCRETE, 0x20262f);
      for (const [sx, sz, lx, lz] of [[0, -1, 1, 0], [0, 1, 1, 0], [-1, 0, 0, 1], [1, 0, 0, 1]] as const) {
        this.box(glow, x + sx * w * 0.32, z + sz * d * 0.32, lx ? w * 0.6 : 7, lz ? d * 0.6 : 7, y + 78, y + 81, 0x4fd6e6);
      }
    }
  }

  /** Rótulos de neón y pantallas en la fachada que mira a la pista. */
  private hang(x: number, z: number, w: number, d: number, ground: number, h: number, [lx, lz, ly]: LinePoint): void {
    const { random, theme } = this, dx = lx - x, dz = lz - z, alongX = Math.abs(dx) / w > Math.abs(dz) / d;
    // Normal de la cara que da a la pista y su dirección horizontal.
    const nx = alongX ? Math.sign(dx) : 0, nz = alongX ? 0 : Math.sign(dz), face = alongX ? w / 2 : d / 2, half = alongX ? d / 2 : w / 2;
    const p = (across: number, out: number, y: number): Vec3 => new Vec3(x + nx * (face + out) - nz * across, y, z + nz * (face + out) + nx * across);
    const { solid } = this.cellAt(x, z);
    const roll = random(), top = ground + h;
    // Se cuelgan a la altura de la pista: es donde mira quien corre.
    const eye = Math.min(top - 60, ly + 160 + random() * 420);
    if (roll < 0.2 && half > 170) {
      const size = Math.min(half * 1.7, 560), y0 = Math.max(ground + 120, eye - size * 0.6), [u0, v0, u1, v1] = adFrame(Math.floor(random() * AD_COUNT));
      if (y0 + size > top + 60) return;
      const s = size / 2;
      // `across` crece hacia la izquierda de quien mira la fachada.
      this.screens.quad(p(s, 22, y0), p(-s, 22, y0), p(-s, 22, y0 + size), p(s, 22, y0 + size), 0xffffff, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
      solid.quad(p(-s, 20, y0), p(s, 20, y0), p(s, 20, y0 + size), p(-s, 20, y0 + size), STEEL);
      const frame = (a0: number, a1: number, b0: number, b1: number): void => solid.box((i, j, k) => p(i ? a1 : a0, k ? 26 : 0, j ? b1 : b0), STEEL);
      frame(-s - 14, s + 14, y0 - 16, y0); frame(-s - 14, s + 14, y0 + size, y0 + size + 16);
      frame(-s - 14, -s, y0, y0 + size); frame(s, s + 14, y0, y0 + size);
      return;
    }
    const count = roll < 0.66 ? 1 + Math.floor(random() * 2) : 0;
    for (let i = 0; i < count; i++) {
      const tall = 260 + random() * 260, wide = tall / 5, y0 = Math.max(ground + 60, Math.min(top - tall, eye - tall / 2 + (random() - 0.5) * 240));
      const across = (random() - 0.5) * half * 1.6, sign = Math.floor(random() * SIGN_COUNT), u0 = sign / SIGN_COUNT, u1 = (sign + 1) / SIGN_COUNT;
      // Banderola perpendicular a la fachada, legible por las dos caras.
      for (const side of [1, -1]) {
        const a = p(across + side * 5, side > 0 ? 10 : 10 + wide, y0), b = p(across + side * 5, side > 0 ? 10 + wide : 10, y0);
        const up = (q: Vec3): Vec3 => new Vec3(q.x, y0 + tall, q.z);
        this.signs.quad(a, b, up(b), up(a), 0xffffff, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
      }
      solid.box((a, j, k) => p(across + (a - 0.5) * 9, k ? 14 + wide : 0, j ? y0 + tall + 8 : y0 + tall), STEEL);
      solid.box((a, j, k) => p(across + (a - 0.5) * 9, k ? 14 + wide : 0, j ? y0 : y0 - 8), STEEL);
    }
    if (theme.roofLights.length > 0 && roll > 0.9) {
      const across = (random() - 0.5) * half * 1.4, tone = this.pick(theme.roofLights);
      this.cellAt(x, z).glow.box((i, j, k) => p(across + (i - 0.5) * 8, k ? 7 : 1, j ? top - 40 : ground + h * 0.35), tone);
    }
  }

  /** Manzanas bajas entre las torres: tejados, chamizos y callejones con luz. */
  private raiseInfill(lanes: readonly Lane[]): void {
    const { random, bounds, size, ground } = this;
    for (let i = 0; i < this.spec.infill; i++) {
      const x = bounds.min.x + random() * size.x, z = bounds.min.y + random() * size.y, w = 200 + random() * 420, d = 200 + random() * 420;
      if (!this.onLand(x, z, w, d) || this.nearest(x, z).distance < Math.max(w, d) / 2 + 130 || this.blocksLane(lanes, x, z, w, d) || this.insideArcology(x, z, 100)) continue;
      // Donde caen las naves solo quedan casas bajas, para que se vea el choque.
      const cell = this.cellAt(x, z), h = this.blocksDrop(x, z, Math.max(w, d)) ? 26 + random() * 40 : 60 + random() * 190;
      this.block(cell, random() < 0.7 ? 0 : 2, x, z, w, d, ground, ground + h, this.pick(this.theme.buildings));
      for (let k = 0; k < 3; k++) this.stand(cell.solid, x + (random() - 0.5) * w * 0.7, z + (random() - 0.5) * d * 0.7, 40 + random() * 60, 40 + random() * 60, ground + h, ground + h + 14 + random() * 36, random() < 0.4 ? RUST : CONCRETE, STEEL);
      if (random() < 0.35) this.box(cell.glow, x, z, w + 6, d + 6, ground + 14, ground + 24, this.pick([0xff8a3a, 0x2fb8c8, 0xff3f8e]));
    }
  }

  /** Pasarelas cubiertas entre torres vecinas, sin cruzar la pista. */
  private joinTowers(): void {
    const { towers, random, ground } = this;
    let built = 0;
    for (let i = 0; i < towers.length && built < BRIDGES; i++) {
      for (let j = i + 1; j < towers.length && built < BRIDGES; j++) {
        const a = towers[i], b = towers[j], alongX = Math.abs(a.x - b.x) > Math.abs(a.z - b.z);
        const [pa, pb, wa, wb] = alongX ? [a.x, b.x, a.w, b.w] : [a.z, b.z, a.d, b.d], [qa, qb, sa, sb] = alongX ? [a.z, b.z, a.d, b.d] : [a.x, b.x, a.w, b.w];
        const gap = Math.abs(pa - pb) - (wa + wb) / 2, lo = Math.max(qa - sa / 2, qb - sb / 2), hi = Math.min(qa + sa / 2, qb + sb / 2);
        if (gap < 90 || gap > 760 || hi - lo < 110) continue;
        const along = pa < pb ? pa + wa / 2 + gap / 2 : pb + wb / 2 + gap / 2, across = (lo + hi) / 2;
        const x = alongX ? along : across, z = alongX ? across : along;
        const low = Math.min(a.h, b.h);
        if (low < 420 || this.nearest(x, z).distance < gap / 2 + 240) continue;
        built++;
        // Por debajo del primer retranqueo los dos cuerpos llegan a la fachada.
        const y = ground + low * (0.24 + random() * 0.18), { solid, glow } = this.cellAt(x, z), long = gap + 24;
        const part = (m: MeshBuilder, wide: number, y0: number, y1: number, color: number): void => this.box(m, x, z, alongX ? long : wide, alongX ? wide : long, y0, y1, color);
        part(solid, 74, y, y + 12, CONCRETE); part(solid, 62, y + 12, y + 26, STEEL); part(glow, 64, y + 26, y + 40, random() < 0.6 ? 0xb87838 : 0x4a9ca8);
        part(solid, 74, y + 40, y + 54, CONCRETE);
        for (let k = 1; k < gap / 60; k++) {
          const o = -gap / 2 + k * 60;
          this.box(solid, x + (alongX ? o : 0), z + (alongX ? 0 : o), alongX ? 7 : 67, alongX ? 67 : 7, y + 26, y + 40, STEEL);
        }
      }
    }
  }

  /** Chimeneas industriales; devuelve sus bocas, donde arde el gas. */
  private raiseStacks(): THREE.Vector3[] {
    const { random, bounds, size, ground } = this, tops: THREE.Vector3[] = [];
    for (let tries = 0; tops.length < this.spec.stacks && tries < 4000; tries++) {
      const x = bounds.min.x + random() * size.x, z = bounds.min.y + random() * size.y, { distance } = this.nearest(x, z);
      if (!this.onLand(x, z, 420, 220) || distance < 1200 || distance > 3000 || this.insideArcology(x, z, 700) || this.blocksDrop(x, z, 200)) continue;
      if (this.towers.some((t) => Math.abs(t.x - x) < t.w / 2 + 120 && Math.abs(t.z - z) < t.d / 2 + 120) || tops.some((t) => Math.hypot(t.x - x, t.z - z) < 4200)) continue;
      const h = 1500 + random() * 800, { solid, glow } = this.cellAt(x, z), sides = 10;
      const ring = (r: number, y: number, i: number): Vec3 => new Vec3(x + Math.cos((i / sides) * Math.PI * 2) * r, ground + y, z - Math.sin((i / sides) * Math.PI * 2) * r);
      const tube = (m: MeshBuilder, r0: number, y0: number, r1: number, y1: number, color: number): void => {
        for (let i = 0; i < sides; i++) m.quad(ring(r0, y0, i), ring(r0, y0, i + 1), ring(r1, y1, i + 1), ring(r1, y1, i), color);
      };
      tube(solid, 105, 0, 62, h * 0.9, CONCRETE); tube(solid, 62, h * 0.9, 84, h * 0.94, STEEL); tube(solid, 84, h * 0.94, 74, h, STEEL);
      for (const k of [0.35, 0.6, 0.85]) { const r = 105 - 43 * k / 0.9; tube(solid, r + 9, h * k - 9, r + 9, h * k + 9, RUST); tube(glow, r + 10, h * k + 9, r + 10, h * k + 13, RED_LAMP); }
      for (let i = 0; i < 4; i++) this.box(solid, x + 150 + i * 60, z + (i % 2) * 70, 50, 50, ground, ground + 240 + random() * 320, RUST, STEEL);
      tops.push(new THREE.Vector3(x, ground + h, z));
    }
    return tops;
  }

  /** Pirámides truncadas con las laderas cuajadas de luces; devuelve de dónde salen los focos. */
  private raiseArcologies(): THREE.Vector3[] {
    const { ground } = this, slopes = new MeshBuilder(), solid = new MeshBuilder(), glow = new MeshBuilder(), beams: THREE.Vector3[] = [];
    for (const { x, z, base, top, height } of this.spec.arcologies) {
      const corner = (i: number, r: number, y: number): Vec3 => {
        const [sx, sz] = [[-1, 1], [1, 1], [1, -1], [-1, -1]][i % 4];
        return new Vec3(x + sx * r, ground + y, z + sz * r);
      };
      const steps = 5;
      for (let s = 0; s < steps; s++) {
        // Cada escalón es una ladera, un andén y un filo de luz.
        const y0 = (s / steps) * height, y1 = ((s + 1) / steps) * height, r0 = (base + (top - base) * (s / steps)) / 2 - s * 26, r1 = (base + (top - base) * ((s + 1) / steps)) / 2 - s * 26;
        for (let i = 0; i < 4; i++) {
          const u0 = (r0 * 2) / 1500, u1 = (r1 * 2) / 1500, v0 = y0 / 1250, v1 = y1 / 1250;
          slopes.quad(corner(i, r0, y0), corner(i + 1, r0, y0), corner(i + 1, r1, y1), corner(i, r1, y1), 0xffffff, [[-u0 / 2, v0], [u0 / 2, v0], [u1 / 2, v1], [-u1 / 2, v1]]);
          solid.quad(corner(i, r1, y1), corner(i + 1, r1, y1), corner(i + 1, r1 - 30, y1), corner(i, r1 - 30, y1), CONCRETE);
          glow.quad(corner(i, r1 + 4, y1 - 14), corner(i + 1, r1 + 4, y1 - 14), corner(i + 1, r1 + 2, y1 - 2), corner(i, r1 + 2, y1 - 2), s === steps - 1 ? 0xffb35c : 0x7a4a24);
        }
      }
      // Contrafuertes de cada ladera y edificio de la cima.
      for (let i = 0; i < 4; i++) for (const k of [0.2, 0.5, 0.8]) {
        const mid = (r: number, y: number, side: number, out: number): Vec3 => {
          const a = corner(i, r + out, y), b = corner(i + 1, r + out, y), t = k + side * 0.018;
          return new Vec3(a.x + (b.x - a.x) * t, a.y, a.z + (b.z - a.z) * t);
        };
        const r0 = base / 2, r1 = top / 2 - 100;
        solid.quad(mid(r0, 0, -1, 190), mid(r0, 0, 1, 190), mid(r1, height, 1, 90), mid(r1, height, -1, 90), 0x12161d);
        solid.quad(mid(r0, 0, 1, 190), mid(r0, 0, 1, -60), mid(r1, height, 1, -60), mid(r1, height, 1, 90), 0x0c1016);
        solid.quad(mid(r0, 0, -1, -60), mid(r0, 0, -1, 190), mid(r1, height, -1, 90), mid(r1, height, -1, -60), 0x0c1016);
        glow.quad(mid(r0, 0, -0.1, 196), mid(r0, 0, 0.1, 196), mid(r1, height, 0.1, 96), mid(r1, height, -0.1, 96), 0xc9762e);
      }
      const flat = top - 260;
      this.box(solid, x, z, flat, flat, ground + height - 4, ground + height + 90, 0x141a22, 0x0d1118);
      this.box(glow, x, z, flat + 8, flat + 8, ground + height + 40, ground + height + 58, 0xffc477);
      this.box(solid, x, z, flat * 0.5, flat * 0.5, ground + height + 90, ground + height + 260, 0x141a22, 0x0d1118);
      this.box(glow, x, z, flat * 0.5 + 8, flat * 0.5 + 8, ground + height + 190, ground + height + 206, 0x7fe6f0);
      beams.push(new THREE.Vector3(x + flat * 0.42, ground + height + 90, z + flat * 0.42), new THREE.Vector3(x - flat * 0.42, ground + height + 90, z + flat * 0.42));
      this.beacons.push(new THREE.Vector3(x, ground + height + 300, z));
    }
    // Se ven a través de más bruma que el resto: son la referencia del horizonte.
    const far = (material: THREE.Material): THREE.Material => { material.defines = { HAZE: '0.36' }; return material; };
    this.group.add(
      new THREE.Mesh(slopes.build(), far(new THREE.MeshBasicMaterial({ map: arcologyTexture() }))),
      new THREE.Mesh(solid.build(), far(new THREE.MeshBasicMaterial({ vertexColors: true }))),
      new THREE.Mesh(glow.build(), far(new THREE.MeshBasicMaterial({ vertexColors: true }))));
    return beams;
  }

  /** Hologramas al lado exterior de la pista, de cara a quien llega. */
  private placeHolograms(): HologramSpot[] {
    const { line } = this, spots: HologramSpot[] = [];
    this.spec.holograms.forEach((t, i) => {
      const at = Math.floor(t * line.length), [x, z, y, extra] = line[at], [bx, bz] = line[(at - 4 + line.length) % line.length], [ax, az] = line[(at + 4) % line.length];
      const len = Math.hypot(ax - bx, az - bz), fx = (ax - bx) / len, fz = (az - bz) / len;
      for (const side of i % 2 ? [1, -1] : [-1, 1]) {
        const out = side * (760 + extra), px = x + fz * out, pz = z - fx * out;
        if (this.nearest(px, pz).distance < 640) continue;
        spots.push({ pos: new THREE.Vector3(px, y + 150, pz), facing: new THREE.Vector2(-fx - fz * side * 0.55, -fz + fx * side * 0.55).normalize(), size: 620, ad: [4, 1, 3, 0, 1, 5][i] });
        break;
      }
    });
    return spots;
  }

  private assemble(): void {
    const buildings = cityMaterial(this.theme.litWindows), keep = this.visibleFrom();
    const add = (builder: MeshBuilder, material: THREE.Material, glow?: MeshBuilder): void => {
      if (!builder.isEmpty) this.group.add(new THREE.Mesh(builder.build({ glow, keep }), material));
    };
    for (const cell of this.cells) add(cell.solid, buildings, cell.glow);
    add(this.signs, new THREE.MeshBasicMaterial({ map: signTexture() }));
    add(this.screens, new THREE.MeshBasicMaterial({ map: this.ads, vertexColors: true }));
  }
}
