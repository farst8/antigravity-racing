import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { Vec3 } from '../math/vec3';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import { createBeacons, createBlinkers } from './cityLife';
import type { Living } from './cityLife';
import { flameTexture } from './cityTextures';
import { DECK, standBox, strut } from './islands';
import { PORT_YARDS } from './cityPlans';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import { PALETTE } from './palette';
import { SLAB_DEPTH, WALL_WIDTH, point, roadHalf } from './roadShape';
import { tower } from './seaLife';
import { glowTexture } from './textures';
import { LIGHT_BLENDING } from './wetRoad';

/**
 * El puerto espacial de Catapult Bay: la rampa es una catapulta de bobinas sobre pilares en el mar, dentro de la gran curva hay un
 * cohete en su torre y alrededor, muelles, naves de carga y depósitos. Diseño propio; todo queda fuera del asfalto y del vuelo.
 */
const STEEL = 0x303442;
const DARK = 0x191b24;
const RUST = 0x54382a;
const CONCRETE = 0x4a4c55;
const YELLOW = 0x9a7420;
const HULL = 0xb9bdc8;
const ORANGE = 0xff8a2c;
const LAMP = 0xffe6bc;
const XENON = 0xe4ecff;
const RED = 0xff3a2a;

/** Bobinas de la catapulta: separación, largo y altura junto al filo. */
const COIL_SPACING = 380;
const COIL_LONG = 120;
const COIL_HIGH = 215;
/** Pilares de la rampa: separación y profundidad de la viga que apoyan. */
const PIER_SPACING = 1150;
const GIRDER_DEPTH = 235;
/** Postes de focos de la zona de aterrizaje: a cuánto del filo empieza (antes se vuela a su altura), separación, y cuánto quedan por fuera del muro. */
const MAST_START = 5000;
const MAST_SPACING = 1150;
const MAST_ASIDE = 280;
/** Cuánto dura el ciclo del cohete lejano, cuándo despega, cuánto sube y cuándo sale el siguiente del silo. */
const LAUNCH = { period: 52, ignite: 4, leave: 7, gone: 30, rise: 38, ready: 50, pull: 31 } as const;

interface Bits { readonly solid: MeshBuilder; readonly glow: MeshBuilder }
interface Site extends Bits { readonly lamps: THREE.Vector3[]; readonly beacons: THREE.Vector3[]; readonly vents: THREE.Vector3[] }

const bits = (): Bits => ({ solid: new MeshBuilder(), glow: new MeshBuilder() });
const shade = (color: number, k: number): number => {
  const c = (shift: number): number => Math.min(255, Math.round(((color >> shift) & 255) * k));
  return (c(16) << 16) | (c(8) << 8) | c(0);
};

/**
 * Cuerpo de revolución alumbrado por focos desde el suelo: la luz va ya puesta en el color, más fuerte abajo.
 * @param profile de abajo arriba: altura, radio y color del tramo que empieza ahí
 */
function floodlit(m: MeshBuilder, x: number, y: number, z: number, profile: ReadonlyArray<readonly [number, number, number]>, sides: number, reach: number): void {
  const p = (i: number, h: number, r: number): Vec3 => new Vec3(x + Math.cos((i / sides) * Math.PI * 2) * r, y + h, z - Math.sin((i / sides) * Math.PI * 2) * r);
  const light = (h: number): number => 0.16 + 0.62 * Math.exp(-Math.max(0, h) / reach);
  for (let k = 0; k + 1 < profile.length; k++) {
    const [h0, r0, color] = profile[k], [h1, r1] = profile[k + 1];
    for (let i = 0; i < sides; i++) {
      // Cuatro focos alrededor: las caras que miran entre dos quedan más oscuras.
      const side = 0.5 + 0.5 * Math.cos(((i + 0.5) / sides) * Math.PI * 8) ** 2;
      m.gradient(p(i + 1, h0, r0), p(i + 1, h1, r1), p(i, h1, r1), p(i, h0, r0), shade(color, light(h0) * side), shade(color, light(h1) * side));
    }
  }
}

/** Cohete de dos etapas con aceleradores, en unidades de su propio tamaño; la base de las toberas queda en `y`. */
function rocket(m: MeshBuilder, x: number, y: number, z: number, size: number, accent: number): void {
  const at = (list: ReadonlyArray<readonly [number, number, number]>): Array<readonly [number, number, number]> => list.map(([h, r, c]) => [h * size, r * size, c]);
  const reach = 1500 * size;
  floodlit(m, x, y, z, at([
    [0, 96, DARK], [70, 62, 0x6a6e7c], [90, 168, HULL], [330, 168, accent], [400, 168, HULL], [820, 168, 0x30343f], [850, 168, HULL], [1240, 168, HULL],
    [1500, 168, 0x2a2d38], [1590, 140, HULL], [1980, 140, accent], [2030, 140, HULL], [2240, 140, HULL], [2430, 104, HULL], [2560, 58, accent], [2650, 16, 0x9aa0ae], [2790, 5, HULL], [2800, 0, HULL],
  ]), 14, reach);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4 + 0.125) * Math.PI * 2, bx = x + Math.cos(a) * 245 * size, bz = z + Math.sin(a) * 245 * size;
    floodlit(m, bx, y, bz, at([[0, 60, DARK], [50, 38, 0x6a6e7c], [66, 78, HULL], [270, 78, accent], [310, 78, HULL], [980, 78, 0x30343f], [1010, 78, HULL], [1110, 44, accent], [1180, 0, accent]]), 9, reach);
  }
}

/** Torre de servicio en celosía con brazos hacia el cohete, focos y pararrayos. `to` es la dirección en la que queda. */
function gantry({ solid, glow, lamps, beacons }: Site, x: number, y: number, z: number, high: number, to: readonly [number, number], reach: number): void {
  const half = 105, levels = Math.round(high / 235), leg = (sx: number, sz: number, h: number): Vec3 => new Vec3(x + sx * half, y + h, z + sz * half);
  for (const [sx, sz, tx, tz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) {
    strut(solid, leg(sx, sz, 0), leg(sx, sz, high), 24, RUST);
    for (let k = 0; k < levels; k++) {
      const h0 = (k / levels) * high, h1 = ((k + 1) / levels) * high;
      strut(solid, k % 2 ? leg(sx, sz, h0) : leg(tx, tz, h0), k % 2 ? leg(tx, tz, h1) : leg(sx, sz, h1), 11, RUST);
      strut(solid, leg(sx, sz, h1), leg(tx, tz, h1), 13, RUST);
    }
  }
  standBox(solid, x, y, z, 90, high, 90, DARK, STEEL);
  for (let k = 1; k < levels; k += 2) {
    const h = (k / levels) * high;
    standBox(solid, x, y + h, z, half * 2.5, 12, half * 2.5, STEEL);
    standBox(glow, x, y + h + 26, z, half * 1.98, 9, half * 1.98, k % 4 === 1 ? LAMP : 0xc99a44);
  }
  const [dx, dz] = to;
  for (const t of [0.24, 0.5, 0.74]) {
    const from = new Vec3(x + dx * half, y + high * t, z + dz * half), end = new Vec3(x + dx * reach, y + high * t, z + dz * reach);
    strut(solid, from, end, 34, YELLOW);
    strut(solid, new Vec3(from.x, from.y + 90, from.z), end, 12, RUST);
    strut(glow, new Vec3(from.x, from.y - 22, from.z), new Vec3(end.x, end.y - 22, end.z), 7, LAMP);
  }
  strut(solid, new Vec3(x, y + high, z), new Vec3(x, y + high + 380, z), 16, STEEL);
  beacons.push(new THREE.Vector3(x, y + high + 390, z), new THREE.Vector3(x + half, y + high, z + half), new THREE.Vector3(x - half, y + high, z - half));
  lamps.push(new THREE.Vector3(x + dx * half, y + high * 0.98, z + dz * half));
}

/** Plataforma de lanzamiento: zócalo, foso, focos en postes y cohete en su torre. */
function launchPad(site: Site, x: number, z: number, deck: number, size: number, accent: number, facing: readonly [number, number]): void {
  const { solid, glow, lamps, beacons, vents } = site, wide = 560 * size, top = deck + 110;
  tower(solid, x, z, deck, wide * 1.12, top, wide, 8, CONCRETE);
  tower(glow, x, z, top - 26, wide * 1.035, top - 14, wide * 1.03, 8, ORANGE);
  // Foso de llamas: una boca encendida a cada lado.
  for (const s of [1, -1]) standBox(glow, x + facing[1] * s * wide * 0.99, deck + 16, z + facing[0] * s * wide * 0.99, 60 + 200 * Math.abs(facing[0]), 62, 60 + 200 * Math.abs(facing[1]), 0xc8541c);
  standBox(solid, x, top, z, 420 * size, 60, 420 * size, YELLOW, DARK);
  rocket(glow, x, top + 60, z, size, accent);
  const out = 420 * size;
  gantry(site, x - facing[0] * out, top, z - facing[1] * out, 2350 * size, facing, out - 170 * size);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4 + 0.125) * Math.PI * 2, px = x + Math.cos(a) * wide * 1.45, pz = z + Math.sin(a) * wide * 1.45, high = 1050 * size;
    strut(solid, new Vec3(px, deck, pz), new Vec3(px, deck + high, pz), 26, STEEL);
    strut(solid, new Vec3(px + 60, deck, pz + 60), new Vec3(px, deck + high * 0.7, pz), 12, STEEL);
    const head = new Vec3(px, deck + high, pz), inward = new Vec3(x - px, 0, z - pz).normalize();
    standBox(solid, head.x, head.y, head.z, 92, 60, 92, DARK);
    standBox(glow, head.x + inward.x * 14, head.y + 8, head.z + inward.z * 14, 86, 42, 86, XENON);
    lamps.push(new THREE.Vector3(px + inward.x * 50, head.y + 30, pz + inward.z * 50));
    beacons.push(new THREE.Vector3(px, deck + high + 80, pz));
  }
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    vents.push(new THREE.Vector3(x + Math.cos(a) * wide * 0.62, top + 40, z + Math.sin(a) * wide * 0.62));
  }
}

/** Depósitos esféricos de combustible sobre patas, con una escalera de luces. */
function fuelSphere({ solid, glow }: Bits, x: number, y: number, z: number, r: number): void {
  const rows = 7, at = (k: number): readonly [number, number] => [y + r * 1.25 - Math.cos((k / rows) * Math.PI) * r, Math.sin((k / rows) * Math.PI) * r];
  for (let k = 0; k < rows; k++) {
    const [y0, r0] = at(k), [y1, r1] = at(k + 1), sides = 14, p = (i: number, h: number, w: number): Vec3 => new Vec3(x + Math.cos((i / sides) * Math.PI * 2) * w, h, z - Math.sin((i / sides) * Math.PI * 2) * w);
    for (let i = 0; i < sides; i++) solid.quad(p(i, y0, r0), p(i + 1, y0, r0), p(i + 1, y1, r1), p(i, y1, r1), k === 3 ? 0x8a4a24 : 0x8b909e);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    strut(solid, new Vec3(x + Math.cos(a) * r * 0.92, y, z + Math.sin(a) * r * 0.92), new Vec3(x + Math.cos(a) * r * 0.92, y + r * 1.25, z + Math.sin(a) * r * 0.92), 18, STEEL);
  }
  tower(glow, x, z, y + r * 1.25 - 5, r * 1.015, y + r * 1.25 + 5, r * 1.015, 14, ORANGE);
  standBox(glow, x, y + r * 2.25, z, 26, 10, 26, RED);
}

/** Hangar de montaje con la puerta abierta y la luz saliendo hacia `door`. */
function hangar({ solid, glow, beacons }: Site, x: number, y: number, z: number, w: number, h: number, d: number, door: 1 | -1): void {
  standBox(solid, x, y, z, w, h, d, 0x3c404e, STEEL);
  for (let k = 0; k <= 8; k++) for (const s of [1, -1]) standBox(solid, x - w / 2 + (k / 8) * w, y, z + (s * d) / 2, 40, h + 24, 36, STEEL);
  for (let k = 0; k < 5; k++) for (const s of [1, -1]) standBox(solid, x + (s * w) / 2, y, z + ((k + 0.5) / 5 - 0.5) * d, 36, h + 24, 40, STEEL);
  const face = z + (door * d) / 2, v = (px: number, py: number, off: number): Vec3 => new Vec3(x + px * w * 0.31 * door, y + py * h * 0.82, face + off * door);
  // Dentro hay luz de taller, más fuerte abajo.
  glow.gradient(v(1, 0, 24), v(1, 1, 24), v(-1, 1, 24), v(-1, 0, 24), 0xffd08a, 0x6a4420);
  for (let k = 1; k < 7; k++) standBox(solid, x + (k / 7 - 0.5) * w * 0.62, y, face + door * 22, 12, h * 0.82, 12, DARK);
  for (const t of [0.25, 0.5, 0.75]) standBox(solid, x, y + h * 0.82 * t, face + door * 22, w * 0.62, 12, 12, DARK);
  for (const s of [1, -1]) standBox(glow, x + s * w * 0.4, y + h * 0.1, face + door * 20, 14, h * 0.76, 10, 0xffc42c);
  standBox(glow, x, y + h * 0.88, face + door * 20, w * 0.7, 18, 10, XENON);
  standBox(solid, x, y + h, z, w * 0.5, 90, d * 0.5, DARK, STEEL);
  for (const sx of [1, -1]) for (const sz of [1, -1]) beacons.push(new THREE.Vector3(x + (sx * w) / 2, y + h + 50, z + (sz * d) / 2));
}

const FREIGHTER = { long: 1500, wide: 330 } as const;
/** Nave de carga, con el morro a +X y la panza en y = 0. */
function freighterGeometry(seed: number, accent: number): THREE.BufferGeometry {
  const { solid, glow } = bits(), random = seededRandom(seed), { long: L, wide: W } = FREIGHTER;
  // Sección de ocho lados que cambia a lo largo: cola cuadrada, bodega ancha y morro en cuña.
  const ribs: ReadonlyArray<readonly [number, number, number, number]> = [[-L, 0.72, 90, 400], [-L * 0.86, 0.95, 40, 470], [-L * 0.3, 1, 20, 420], [L * 0.42, 1, 20, 400], [L * 0.7, 0.72, 60, 350], [L * 0.94, 0.4, 130, 280], [L, 0.26, 160, 240]];
  const ring = ([x, w, low, high]: (typeof ribs)[number]): Vec3[] => {
    const cut = (high - low) * 0.27;
    return [[1, low + cut], [1, high - cut], [0.7, high], [-0.7, high], [-1, high - cut], [-1, low + cut], [-0.7, low], [0.7, low]].map(([s, y]) => new Vec3(x, y, s * w * W));
  };
  for (let i = 0; i + 1 < ribs.length; i++) {
    const a = ring(ribs[i]), b = ring(ribs[i + 1]);
    for (let k = 0; k < 8; k++) solid.quad(a[k], b[k], b[(k + 1) % 8], a[(k + 1) % 8], k === 2 ? 0x3a3e4a : k === 6 ? 0x23252e : (i + k) % 3 ? 0x5a5f6e : 0x4c505e);
  }
  const back = ring(ribs[0]), nose = ring(ribs[ribs.length - 1]);
  for (let k = 1; k < 7; k++) { solid.tri(back[0], back[k], back[k + 1], DARK); solid.tri(nose[0], nose[k + 1], nose[k], STEEL); }
  // Franja de la compañía, contenedores en cubierta y puente a popa.
  for (const s of [1, -1]) {
    standBox(solid, L * 0.06, 170, s * W * 1.005, L * 1.36, 60, 10, accent);
    for (let k = 0; k < 15; k++) standBox(glow, -L * 0.74 + k * L * 0.094, 262, s * W * 1.0, 46, 13, 8, k % 4 ? LAMP : 0x7fdcee);
    standBox(solid, -L * 0.56, 60, s * W * 1.12, L * 0.62, 190, W * 0.34, 0x3b3f4c, STEEL);
    standBox(glow, -L * 0.24, 118, s * W * 1.12, 12, 70, W * 0.24, XENON);
  }
  for (let x = -L * 0.28; x < L * 0.5; x += 190) for (const s of [-1, 0, 1]) if (random() < 0.86) standBox(solid, x, 402, s * W * 0.44, 172, 40 + Math.floor(random() * 2) * 46, W * 0.4, [0x6a3524, 0x2d4a56, 0x6a5a24, 0x3a3f58, 0x565b66][Math.floor(random() * 5)]);
  standBox(solid, -L * 0.66, 440, 0, 320, 170, W * 1.05, 0x565b6a, STEEL); standBox(solid, -L * 0.63, 610, 0, 190, 66, W * 0.7, 0x565b6a, STEEL);
  standBox(glow, -L * 0.62, 632, 0, 184, 20, W * 0.72, 0x9fe8ff); standBox(glow, -L * 0.655, 545, 0, 322, 14, W * 0.92, LAMP);
  strut(solid, new Vec3(-L * 0.68, 676, 0), new Vec3(-L * 0.68, 860, 0), 12, STEEL);
  // Tres toberas, y las de los costados.
  for (const [y, z, r] of [[250, 0, 112], [230, 1.12, 74], [230, -1.12, 74]] as const) {
    const x = z === 0 ? -L : -L * 0.87, sides = 12, p = (i: number, px: number, k: number): Vec3 => new Vec3(px, y + Math.sin((i / sides) * Math.PI * 2) * r * k, z * W + Math.cos((i / sides) * Math.PI * 2) * r * k);
    for (let i = 0; i < sides; i++) {
      solid.quad(p(i, x, 0.8), p(i + 1, x, 0.8), p(i + 1, x - 130, 1), p(i, x - 130, 1), DARK);
      glow.tri(new Vec3(x - 96, y, z * W), p(i, x - 118, 0.86), p(i + 1, x - 118, 0.86), 0xffc890);
    }
  }
  standBox(glow, L * 0.985, 196, 0, 26, 16, W * 0.44, XENON); standBox(glow, -L * 0.6, 240, W * 1.3, 24, 18, 12, RED); standBox(glow, -L * 0.6, 240, -W * 1.3, 24, 18, 12, 0x30ff70);
  return solid.build({ glow });
}

/** Cuna de atraque sobre el agua: caballetes, pasarelas y focos a los lados de una nave de carga. */
function cradle({ solid, glow, lamps }: Site, x: number, z: number, sea: number, belly: number): void {
  const { long: L, wide: W } = FREIGHTER;
  for (let k = -3; k <= 3; k++) {
    const px = x + k * L * 0.25;
    for (const s of [1, -1]) {
      strut(solid, new Vec3(px, sea - 20, z + s * W * 1.75), new Vec3(px, belly + 380, z + s * W * 1.75), 44, STEEL);
      strut(solid, new Vec3(px, sea + 60, z + s * W * 1.75), new Vec3(px, belly + 10, z + s * W * 0.6), 30, YELLOW);
      if (k % 2) { standBox(glow, px, belly + 380, z + s * W * 1.7, 60, 26, 60, XENON); lamps.push(new THREE.Vector3(px, belly + 400, z + s * W * 1.62)); }
    }
    standBox(solid, px, belly - 40, z, 40, 40, W * 3.5, DARK);
  }
  for (const s of [1, -1]) {
    standBox(solid, x, belly + 210, z + s * W * 1.75, L * 1.6, 16, 70, STEEL);
    standBox(glow, x, belly + 202, z + s * W * 1.75, L * 1.58, 6, 8, LAMP);
  }
}

/** Dónde acaba la llegada del vuelo y empieza la recta de vuelta, en distancia de pista: ahí hay focos. */
interface Reach { readonly foot: number; readonly lip: number; readonly end: number; readonly calm: number }
function reachOf(track: Track): Reach {
  const [{ lip, end }] = track.zones.jumps, f = createFrame();
  // El pie de la rampa: hacia atrás desde el filo, donde deja de bajar.
  let foot = lip;
  for (let y = track.sample(lip, f).pos.y; foot > lip - 30000 && track.sample(foot - 100, f).pos.y < y - 0.5; foot -= 100) y = f.pos.y;
  let calm = end;
  while (calm < lip + 30000 && track.sample(calm, f).halfWidth > 700) calm += 100;
  return { foot, lip, end, calm };
}

/** La catapulta: viga, pilares en el mar y bobinas a los lados, que se estrechan con la rampa. */
function catapult(track: Track, { foot, lip }: Reach, chunks: readonly Bits[], beacons: THREE.Vector3[]): THREE.BufferGeometry {
  const a = createFrame(), b = createFrame(), sea = track.ground, chase: number[] = [], beat: number[] = [], span = lip - foot;
  const chunk = (s: number): Bits => chunks[Math.min(chunks.length - 1, Math.floor(((s - foot) / span) * chunks.length))];
  const bays = Math.round(span / 190), bay = span / bays;
  for (let i = 0; i < bays; i++) {
    const s = foot + i * bay, { solid, glow } = chunk(s);
    track.sample(s, a); track.sample(s + bay, b);
    const wa = roadHalf(track, s, a) * 0.62, wb = roadHalf(track, s + bay, b) * 0.62;
    const deep = Math.min(GIRDER_DEPTH, (i + 1) * 26);
    // Dos vigas en celosía bajo la losa, con una línea de luz por fuera.
    for (const side of [1, -1]) {
      strut(solid, point(a, side * wa, -SLAB_DEPTH - deep), point(b, side * wb, -SLAB_DEPTH - deep), 30, STEEL);
      strut(solid, i % 2 ? point(a, side * wa, -SLAB_DEPTH) : point(a, side * wa, -SLAB_DEPTH - deep), i % 2 ? point(b, side * wb, -SLAB_DEPTH - deep) : point(b, side * wb, -SLAB_DEPTH), 18, i % 6 ? STEEL : RUST);
      strut(glow, point(a, side * (wa + 20), -SLAB_DEPTH - deep), point(b, side * (wb + 20), -SLAB_DEPTH - deep), 8, i % 8 < 6 ? ORANGE : XENON);
    }
    if (i % 2 === 0) strut(solid, point(a, wa, -SLAB_DEPTH - deep), point(a, -wa, -SLAB_DEPTH - deep), 20, DARK);
  }
  // Pilares: dos patas abiertas hasta el agua, con aspas.
  for (let s = foot + PIER_SPACING * 1.4; s < lip - 300; s += PIER_SPACING) {
    track.sample(s, a);
    const { solid, glow } = chunk(s), half = a.halfWidth * 0.62, top = a.pos.y - SLAB_DEPTH - GIRDER_DEPTH, high = top - sea, { left } = a.basis;
    if (high < 60) continue;
    const leg = (side: number, along: number, h: number): Vec3 => new Vec3(a.pos.x + along, sea + h, a.pos.z).addScaled(left, side * (half + (high - h) * 0.13));
    const rows = Math.max(1, Math.round(high / 430));
    for (const along of [-90, 90]) for (const side of [1, -1]) {
      strut(solid, leg(side, along, -30), leg(side, along, high), 46, STEEL);
      for (let k = 0; k < rows; k++) strut(solid, leg(side, along, (k / rows) * high), leg(-side, along, ((k + 1) / rows) * high), 18, RUST);
    }
    for (const side of [1, -1]) {
      for (let k = 0; k <= rows; k++) strut(solid, leg(side, -90, (k / rows) * high), leg(side, 90, (k / rows) * high), 24, DARK);
      const base = leg(side, 0, 0);
      tower(solid, base.x, base.z, sea - 30, 170, sea + 46, 150, 8, CONCRETE);
      tower(glow, base.x, base.z, sea + 28, 160, sea + 36, 158, 8, ORANGE);
    }
  }
  // Bobinas: un bloque de acero a cada lado con una ceja que mira a la pista. La luz corre por ellas hacia el filo.
  const coils = Math.floor((span - 900) / COIL_SPACING);
  for (let i = 0; i < coils; i++) {
    const s = lip - 60 - (coils - 1 - i) * COIL_SPACING, { solid, glow } = chunk(s), grown = 0.55 + 0.45 * (i / coils);
    track.sample(s - COIL_LONG / 2, a); track.sample(s + COIL_LONG / 2, b);
    const wa = roadHalf(track, s, a) + WALL_WIDTH + 34, high = COIL_HIGH * grown;
    for (const side of [1, -1]) {
      const block = (m: MeshBuilder, x0: number, x1: number, y0: number, y1: number, lean: number, inset: number, color: number): void =>
        m.box((x, y, z) => point(z ? b : a, side * (wa + ((side > 0 ? 1 - x : x) ? x1 : x0) + (y ? lean : 0)), y ? y1 : y0).addScaled(a.basis.forward, z ? -inset : inset), color);
      block(solid, 14, 96, -SLAB_DEPTH - 70, 74, 0, 0, i % 4 ? STEEL : YELLOW);
      block(solid, 20, 84, 74, high, 26, 14, DARK);
      block(solid, -8, 70, high, high + 30, 26, 6, i % 4 ? RUST : YELLOW);
      block(glow, 30, 78, high + 30, high + 36, 26, 12, side > 0 ? PALETTE.edgeLeft : PALETTE.edgeRight);
      block(solid, 6, 30, 74, high, 26, 48, STEEL);
      // Espiras del bobinado: se encienden al paso del pulso.
      const turns = 5, face = (z: 0 | 1, t: number): Vec3 => point(z ? b : a, side * (wa + 10 + 25 * t), 82 + (high - 92) * t).addScaled(a.basis.forward, z ? -10 : 10);
      for (let k = 0; k < turns; k++) {
        const t0 = (k + 0.2) / turns, t1 = (k + 0.68) / turns, [p0, p1, p2, p3] = [face(0, t0), face(1, t0), face(1, t1), face(0, t1)];
        for (const p of side > 0 ? [p1, p0, p3, p1, p3, p2] : [p0, p1, p2, p0, p2, p3]) { chase.push(p.x, p.y, p.z); beat.push((s - foot) / span); }
      }
    }
  }
  // Dos torres en el filo, por fuera del paso.
  track.sample(lip - 130, a); track.sample(lip - 30, b);
  const { solid, glow } = chunks[chunks.length - 1], w = roadHalf(track, lip, a) + 210;
  for (const side of [1, -1]) {
    const at = (x: number, y: number, z: number, thin: number): Vec3 => {
      const p = point(z ? b : a, side * (w + (x ? 1 : -1) * 62 * thin), 0), low = y ? a.pos.y + 760 : sea - 30;
      p.y = low;
      return p.addScaled(a.basis.forward, (z ? 1 : -1) * 40 * thin);
    };
    // Núcleo, cuatro nervios en las esquinas, collares y una ranura de luz a media altura de cada tramo.
    solid.box((x, y, z) => at(side > 0 ? 1 - x : x, y, z, y ? 0.42 : 1.6), DARK);
    const top = at(0.5, 1, 0.5, 0), foot = sea - 30, tall = top.y - foot, spread = (h: number): number => 1.95 - 1.35 * ((h - foot) / tall);
    const corner = (sx: number, sz: number, h: number): Vec3 => new Vec3(top.x + sz * 58 * spread(h), h, top.z + sx * 84 * spread(h));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) strut(solid, corner(sx, sz, foot), corner(sx, sz, top.y), 34, STEEL);
    const floors = Math.round(tall / 170);
    for (let k = 1; k <= floors; k++) {
      const h = foot + (k / floors) * tall, low = foot + ((k - 1) / floors) * tall;
      standBox(solid, top.x, h - 20, top.z, 138 * spread(h), 26, 190 * spread(h), k % 3 ? STEEL : YELLOW);
      for (const sx of [-1, 1]) strut(solid, corner(sx, k % 2 ? -1 : 1, low), corner(sx, k % 2 ? 1 : -1, h), 14, RUST);
      if (h > a.pos.y - 300) standBox(glow, top.x, h - 98, top.z, 92 * spread(h), 11, 128 * spread(h), k % 3 ? ORANGE : XENON);
    }
    strut(solid, top, new Vec3(top.x, top.y + 260, top.z), 16, STEEL);
    beacons.push(new THREE.Vector3(top.x, top.y + 270, top.z));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(chase, 3));
  geometry.setAttribute('beat', new THREE.Float32BufferAttribute(beat, 1));
  return geometry;
}

/** Postes de focos a los dos lados de la zona de aterrizaje y de la gran curva. */
function floodMasts(track: Track, { lip, calm }: Reach, chunks: readonly Bits[], lamps: THREE.Vector3[], beacons: THREE.Vector3[]): void {
  const f = createFrame(), sea = track.ground, count = Math.round((calm - lip - MAST_START) / MAST_SPACING);
  for (let i = 0; i <= count; i++) {
    const s = lip + MAST_START + i * MAST_SPACING, { solid, glow } = chunks[Math.min(chunks.length - 1, Math.floor((i / (count + 1)) * chunks.length))];
    track.sample(s, f);
    for (const side of [1, -1]) {
      const foot = point(f, side * (roadHalf(track, s, f) + MAST_ASIDE), 0), top = foot.y + 460, inward = new Vec3().copy(f.basis.left);
      inward.y = 0; inward.normalize();
      const at = (along: number, across: number, h: number): Vec3 => new Vec3(foot.x, h, foot.z).addScaled(f.basis.forward, along).addScaled(inward, across);
      for (const along of [-34, 34]) strut(solid, at(along * 1.8, 0, sea - 30), at(along, 0, top), 26, STEEL);
      for (let h = sea + 100, k = 0; h < top - 60; h += 130, k++) strut(solid, at(k % 2 ? -50 : 50, 0, h), at(k % 2 ? 42 : -42, 0, h + 130), 12, RUST);
      // Panel de focos inclinado hacia la pista.
      solid.box((x, y, z) => at((x - 0.5) * 230, -side * (y ? 34 : 6) + (z - 0.5) * 22, top + (y ? 128 : 0)), DARK);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 2; r++) {
        const lamp = at((c - 1.5) * 54, -side * (22 + r * 12), top + 22 + r * 54);
        standBox(glow, lamp.x, lamp.y, lamp.z, 34, 34, 34, XENON);
      }
      const head = at(0, -side * 46, top + 66);
      lamps.push(new THREE.Vector3(head.x, head.y, head.z));
      if (i % 3 === 0) { const tip = at(0, 0, top + 190); beacons.push(new THREE.Vector3(tip.x, tip.y, tip.z)); }
    }
  }
}

const CHASE_VERTEX = `
attribute float beat; varying float vBeat;
void main() { vBeat = beat; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;
/** Tres pulsos a la vez, cada vez más deprisa hacia el filo; detrás de cada uno la bobina se enfría en naranja. */
const CHASE_FRAGMENT = `
uniform float time; varying float vBeat;
void main() {
  float wave = fract( pow( max( 0.0, vBeat ), 0.7 ) * 3.0 - time * 0.95 );
  float hot = smoothstep( 0.9, 1.0, wave ), ember = pow( wave, 5.0 );
  vec3 color = mix( vec3( 0.30, 0.09, 0.02 ), vec3( 1.0, 0.44, 0.10 ), ember ) + vec3( 0.55, 0.6, 0.7 ) * hot;
  gl_FragColor = vec4( color * ( 0.35 + 0.65 * vBeat + ember * 0.3 ), 1.0 );
  #include <colorspace_fragment>
}`;

/** Vapor de las plataformas: nubes que suben despacio y se deshacen, teñidas por los focos. */
function createVapour(spots: readonly THREE.Vector3[]): Living {
  const time = { value: 0 }, points = new THREE.BufferGeometry().setFromPoints([...spots]);
  const material = new THREE.ShaderMaterial({
    uniforms: { time, map: { value: glowTexture() } }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time; varying float fade; varying float turn;
      void main() {
        float seed = fract( position.x * 0.0137 + position.z * 0.0091 ), life = fract( time * ( 0.07 + 0.04 * seed ) + seed * 7.0 );
        vec3 p = position + vec3( ( seed - 0.3 ) * 260.0 * life, 40.0 + 420.0 * life, ( 0.5 - seed ) * 200.0 * life );
        vec4 view = modelViewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * view;
        gl_PointSize = min( 900.0, ( 240.0 + 460.0 * life ) * projectionMatrix[1][1] * 540.0 / -view.z );
        fade = smoothstep( 0.0, 0.12, life ) * ( 1.0 - life ) * ( 1.0 - life ) * exp( view.z * 0.00006 );
        turn = seed * 6.28 + life;
      }`,
    fragmentShader: `
      uniform sampler2D map; varying float fade; varying float turn;
      void main() {
        vec2 p = gl_PointCoord - 0.5, q = mat2( cos( turn ), sin( turn ), -sin( turn ), cos( turn ) ) * p;
        // Tres bolas juntas: que no se vea un disco.
        float body = max( 0.0, 0.34 - length( q ) ) + max( 0.0, 0.2 - length( q - vec2( 0.17, 0.08 ) ) ) + max( 0.0, 0.18 - length( q + vec2( 0.14, -0.15 ) ) );
        gl_FragColor = vec4( mix( vec3( 0.62, 0.5, 0.4 ), vec3( 0.5, 0.54, 0.66 ), p.y + 0.5 ), min( 1.0, body * 2.2 ) * fade * 0.75 );
      }`,
  });
  const mesh = new THREE.Points(points, material), group = new THREE.Group();
  mesh.frustumCulled = false;
  group.add(mesh);
  return { group, animate: (seconds) => { time.value = seconds; } };
}

/** El cohete lejano: despega, se pierde en las nubes y al rato sube otro del silo. */
function createLaunches(x: number, y: number, z: number, material: THREE.Material): Living {
  const group = new THREE.Group(), m = new MeshBuilder(), ship = new THREE.Group(), look = { transparent: true, depthWrite: false, fog: false, ...LIGHT_BLENDING } as const;
  const size = 1.15, tall = 2800 * size;
  rocket(m, 0, 0, 0, size, 0xd8542a);
  ship.add(new THREE.Mesh(new MeshBuilder().build({ glow: m }), material));
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), rotation: Math.PI, ...look })), light = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffa65a, ...look }));
  flame.center.set(0.5, 0.06);
  ship.add(flame, light);
  // Estela: una columna de humo encendida, que se ensancha y se apaga hacia abajo.
  const trail = new THREE.Mesh(
    new THREE.CylinderGeometry(70, 420, 1, 12, 1, true).translate(0, -0.5, 0),
    new THREE.ShaderMaterial({
      uniforms: { power: { value: 0 } }, side: THREE.DoubleSide, forceSinglePass: true, ...look,
      vertexShader: `
        varying float vDown; varying vec3 vN; varying vec3 vToEye;
        void main() { vDown = -position.y; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vToEye = -p.xyz; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `
        uniform float power; varying float vDown; varying vec3 vN; varying vec3 vToEye;
        void main() {
          float facing = abs( dot( normalize( vN ), normalize( vToEye ) ) );
          vec3 color = mix( vec3( 1.0, 0.62, 0.3 ), vec3( 0.3, 0.2, 0.2 ), smoothstep( 0.0, 0.35, vDown ) );
          gl_FragColor = vec4( color * pow( facing, 1.5 ) * pow( max( 0.0, 1.0 - vDown ), 1.2 ) * power * 0.55, 1.0 );
          #include <colorspace_fragment>
        }`,
    }));
  group.add(ship, trail);
  const { power } = trail.material.uniforms;
  return {
    group,
    animate(seconds) {
      const t = seconds % LAUNCH.period, flying = Math.max(0, t - LAUNCH.leave), burning = t > LAUNCH.ignite && t < LAUNCH.gone;
      const height = t < LAUNCH.gone ? 0.5 * LAUNCH.pull * flying * flying : -tall * (1 - THREE.MathUtils.smoothstep(t, LAUNCH.rise, LAUNCH.ready));
      ship.visible = t < LAUNCH.gone || t > LAUNCH.rise;
      ship.position.set(x, y + height, z);
      const flicker = 0.9 + 0.1 * Math.sin(seconds * 37), heat = burning ? Math.min(1, (t - LAUNCH.ignite) / 2) : 0;
      flame.visible = light.visible = burning;
      flame.scale.set(520 * heat * flicker, 1900 * heat * flicker, 1);
      light.scale.setScalar(5200 * heat * flicker);
      trail.visible = burning && flying > 0;
      trail.position.copy(ship.position);
      trail.scale.set(1 + flying * 0.05, Math.min(height + 1, 9000), 1 + flying * 0.05);
      power.value = heat * (1 - THREE.MathUtils.smoothstep(t, LAUNCH.gone - 8, LAUNCH.gone));
    },
  };
}

/** Rutas de las naves de carga: eje, posición, altura, velocidad y desfase. Ninguna cruza la rampa ni el vuelo. */
const ROUTES = [
  { alongX: true, at: 6300, y: 2650, speed: 620, start: 0.34 },
  { alongX: true, at: -11200, y: 2950, speed: -540, start: 0.62 },
  { alongX: false, at: 21900, y: 2300, speed: 480, start: 0.45 },
] as const;
const ROUTE = 34000;

/** Todo lo que rodea a la pista del puerto, salvo el mar, los muelles y la ciudad. */
export function createSpaceport(track: Track): Living {
  const group = new THREE.Group(), sea = track.ground, deck = sea + DECK, material = mixedMaterial(), reach = reachOf(track);
  const lamps: THREE.Vector3[] = [], beacons: THREE.Vector3[] = [], vents: THREE.Vector3[] = [], time = { value: 0 };
  const ramp = Array.from({ length: 4 }, bits), masts = Array.from({ length: 3 }, bits), complex = bits(), pad = bits(), docks = bits();

  const coils = catapult(track, reach, ramp, beacons);
  floodMasts(track, reach, masts, lamps, beacons);

  // Dentro de la gran curva, el cohete más grande: se ve desde el filo de la rampa y se rodea a toda velocidad.
  launchPad({ ...pad, lamps, beacons, vents }, PORT_YARDS.pad.x, PORT_YARDS.pad.z, deck, 1.3, 0xd8542a, [1, 0]);
  const { pad: { x: px, z: pz } } = PORT_YARDS;
  for (const [dx, dz] of [[-900, 850], [-900, -850], [850, 900]] as const) fuelSphere(pad, px + dx, deck, pz + dz, 150);

  const yard: Site = { ...complex, lamps, beacons, vents }, { complex: { x: cx, z: cz } } = PORT_YARDS;
  launchPad(yard, cx + 4300, cz + 200, deck, 0.95, 0xe0a020, [0, -1]);
  launchPad(yard, cx - 900, cz + 150, deck, 0.8, 0x3f7ad0, [0, -1]);
  hangar(yard, cx - 4200, deck, cz + 150, 1700, 1250, 1500, -1);
  hangar(yard, cx + 1800, deck, cz + 250, 1100, 760, 1200, -1);
  for (let i = 0; i < 5; i++) fuelSphere(yard, cx - 2650 + (i % 3) * 330, deck, cz - 500 + Math.floor(i / 3) * 420, 130);
  for (let i = 0; i < 3; i++) fuelSphere(yard, cx + 6100, deck, cz - 600 + i * 480, 170);

  // Muelle de carga: naves atracadas junto a la rampa.
  const site: Site = { ...docks, lamps, beacons, vents }, hulls = [freighterGeometry(31, 0xb8862a), freighterGeometry(57, 0xa8442a)], moored: ReadonlyArray<readonly [number, number]> = [[2400, 2300], [6300, 2700]];
  moored.forEach(([x, z], i) => {
    const belly = sea + 330, ship = new THREE.Mesh(hulls[i % hulls.length], material);
    cradle(site, x, z, sea, belly);
    ship.position.set(x, belly, z);
    ship.updateMatrix();
    ship.matrixAutoUpdate = false;
    group.add(ship);
  });
  for (let i = 0; i < 4; i++) fuelSphere(site, PORT_YARDS.quay.x - 4200 + i * 420, deck, PORT_YARDS.quay.z + 300, 165);
  hangar(site, PORT_YARDS.quay.x + 2800, deck, PORT_YARDS.quay.z + 250, 2100, 640, 1300, -1);

  // Silo del que salen los lanzamientos lejanos.
  const { silo } = PORT_YARDS;
  tower(docks.solid, silo.x, silo.z, deck, 760, deck + 90, 700, 12, CONCRETE);
  tower(docks.glow, silo.x, silo.z, deck + 60, 736, deck + 74, 728, 12, ORANGE);
  for (const a of [0.6, 2.2, 3.8, 5.4]) {
    const x = silo.x + Math.cos(a) * 1150, z = silo.z + Math.sin(a) * 1150;
    strut(docks.solid, new Vec3(x, deck, z), new Vec3(x, deck + 1500, z), 34, STEEL);
    beacons.push(new THREE.Vector3(x, deck + 1520, z));
  }

  for (const { solid, glow } of [...ramp, ...masts, complex, pad, docks]) {
    const mesh = new THREE.Mesh(solid.build({ glow }), material);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  const chase = new THREE.Mesh(coils, new THREE.ShaderMaterial({ uniforms: { time }, vertexShader: CHASE_VERTEX, fragmentShader: CHASE_FRAGMENT, side: THREE.DoubleSide }));
  chase.matrixAutoUpdate = false;
  group.add(chase);

  const flame = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffa050, transparent: true, depthWrite: false, fog: false, ...LIGHT_BLENDING });
  const cruising = ROUTES.map((route, i) => {
    const ship = new THREE.Group(), jet = new THREE.Sprite(flame);
    jet.position.set(-FREIGHTER.long - 120, 245, 0);
    jet.scale.setScalar(900);
    ship.add(new THREE.Mesh(hulls[i % hulls.length], material), jet);
    ship.rotation.y = (route.alongX ? 0 : -Math.PI / 2) + (route.speed < 0 ? Math.PI : 0);
    group.add(ship);
    return { ship, ...route };
  });
  const parts: ReadonlyArray<{ readonly group: THREE.Group; animate(seconds: number, camera: THREE.Camera): void }> = [
    createBeacons(beacons), createBlinkers(lamps, 'vec3( 0.9, 0.93, 1.0 )', 210000, 0, '0.75'), createVapour(vents), createLaunches(silo.x, deck + 60, silo.z, material),
  ];
  for (const part of parts) group.add(part.group);
  return {
    group,
    animate(seconds, camera) {
      time.value = seconds;
      for (const part of parts) part.animate(seconds, camera);
      for (const { ship, alongX, at, y, speed, start } of cruising) {
        const turn = start + (seconds * speed) / (2 * ROUTE), along = (turn - Math.floor(turn)) * 2 * ROUTE - ROUTE;
        ship.position.set(alongX ? along : at, sea + y + 20 * Math.sin(seconds * 0.3 + at), alongX ? at : along);
      }
    },
  };
}
