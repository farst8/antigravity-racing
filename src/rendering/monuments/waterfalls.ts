import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { Vec3, clamp, lerp } from '../../math/vec3';
import { createFrame } from '../../track/track';
import type { Track } from '../../track/track';
import { FALLS_CAVE } from '../../track/fallsCircuit';
import { FALLS_LAND } from '../jungle/lands';
import type { River, WaterTone } from '../jungle/water';
import { createWater } from '../jungle/water';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import { WALL_WIDTH, point, roadHalf } from '../roadShape';
import type { Monument, MonumentPlan } from './monument';
import { livingLight } from './monument';

/**
 * El río de Thunder Falls, a la medida de su trazado (track/fallsCircuit.ts): baja por la derecha del mapa bajo la pista, cae por dos
 * escalones justo donde la pista salta y se despeña con ella en el tercero, en herradura, hasta el lago. Esa última catarata tapa la boca
 * de la cueva, que sube por dentro de la roca y sale arriba, por la boca de un géiser.
 */
const LEVELS = [4690, 3930, 2940] as const;
const LAKE = 350;
const RIVERS: readonly River[] = [
  { path: [[11300, -19500], [9900, -16600], [10500, -12500], [10500, -6240]], y: LEVELS[0], half: 1080 },
  { path: [[10500, -6160], [10500, -3000], [10300, -900], [8900, -60], [6640, 0]], y: LEVELS[1], half: 1000 },
  { path: [[6540, 0], [3200, 0], [900, 260], [-80, 1500], [-200, 4040]], y: LEVELS[2], half: 1080 },
];
/** El borde de la herradura, de oeste a este: delante de la cueva pasa justo por encima de la pista. */
const HORSESHOE = [[-7700, 6560], [-6700, 6330], [-5700, 6150], [-4850, 6040], [-4100, 5420], [-3200, 4740], [-2000, 4300], [-700, 4080], [900, 4010], [2000, 4240], [2900, 4760]] as const;
const CAVE = { x: -5700, z: 6150 } as const;
/** Por dentro de la roca: dónde empieza a subir la rampa y dónde sale (z), y cómo de ancho es el cerro que la tapa. */
const SHAFT = { foot: 5300, floor: 520, mouth: 1030, half: 760 } as const;
/** Lo que hay de la calzada a lo alto del cerro. */
const OVERHEAD = 1080;
const TONE: WaterTone = { deep: 0x0b3a4c, light: 0x4fa3bc, foam: 0xe2f6ff };
const ROCK = 0x3a464e, ROCK_LIGHT = 0x66757f, MOSS = 0x2f5638;

const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bumps = valueNoise(907);

/** Distancia a una línea quebrada. */
function away(path: ReadonlyArray<readonly [number, number]>, x: number, z: number): number {
  let least = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    least = Math.min(least, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return least;
}
/** Hasta dónde llega el llano hacia el sur, en cada meridiano de la herradura. */
function brink(x: number): number {
  for (let i = 0; i < HORSESHOE.length - 1; i++) {
    const [ax, az] = HORSESHOE[i], [bx, bz] = HORSESHOE[i + 1];
    if (x >= ax && x <= bx) return az + ((bz - az) * (x - ax)) / (bx - ax);
  }
  return x < HORSESHOE[0][0] ? HORSESHOE[0][1] : HORSESHOE[HORSESHOE.length - 1][1];
}

/** Escalón recto: a un lado del corte queda alto y al otro bajo, y se funde con lo que haya alrededor. */
const step = (h: number, past: number, along: number, half: number, reach: number, high: number, low: number): number =>
  lerp(h, past < 0 ? high : low, (1 - smooth(half * 0.75, half * 1.5, Math.abs(along))) * (1 - smooth(reach * 0.5, reach, Math.abs(past))));

function shape(x: number, z: number, height: number): number {
  const rough = (bumps(x / 520, z / 520) - 0.5) * 150;
  let h = height;
  h = step(h, z + 6210, x - 10500, 2700, 2700, LEVELS[0] + 60 + rough, LEVELS[1] + 60 + rough);
  h = step(h, 6590 - x, z, 2700, 2600, LEVELS[1] + 60 + rough, LEVELS[2] + 60 + rough);
  // La herradura: llano arriba y lago abajo.
  const past = z - brink(x), side = 1 - smooth(5600, 7300, Math.abs(x + 2500));
  h = lerp(h, past < 0 ? LEVELS[2] + 70 + rough : LAKE - 260 + 520 * smooth(5200, 7600, past) + rough, side * (past < 0 ? 1 - smooth(1500, 5200, -past) : 1 - smooth(6200, 8800, past)));
  // El cerro del géiser: sube con la rampa que lleva dentro y acaba en un cortado, que es por donde se sale.
  if (z > SHAFT.mouth - 700 && z < CAVE.z - 100) {
    const run = Math.max(0, SHAFT.foot - z), road = SHAFT.floor + 0.69 * (run < 1600 ? (run * run) / 3200 : run - 800), over = road + OVERHEAD + rough * 0.6;
    h = Math.max(h, lerp(h, over, (1 - smooth(SHAFT.half, SHAFT.half * 2.5, Math.abs(x - CAVE.x))) * smooth(SHAFT.mouth - 560, SHAFT.mouth - 60, z)));
  }
  for (const { path, y, half } of RIVERS) {
    const d = away(path, x, z);
    // El cauce, y sus orillas un poco por encima del agua. Junto a los bordes manda el escalón.
    if (d < half + 700 && Math.abs(h - y) < 520) h = lerp(y - 90, Math.max(h, y + 40), smooth(half - 460, half - 40, d));
  }
  return h;
}

/** Boca de la cueva: un arco de roca partida que tapa el corte del terreno alrededor del túnel. */
function caveMouth(solid: MeshBuilder, track: Track, s: number, facing: 1 | -1, ceiling: number, seed: number): void {
  const f = track.sample(s, createFrame()), sides = 18, tone = new THREE.Color(), dark = new THREE.Color(ROCK), light = new THREE.Color(ROCK_LIGHT), moss = new THREE.Color(MOSS);
  // Por arriba no pasa del borde del llano: por ahí cae el agua.
  const ring = (radius: number, out: number, wild: number): Vec3[] => Array.from({ length: sides }, (_, k) => {
    const a = (k / sides) * Math.PI * 2, r = radius * (1 + wild * (bumps(k * 1.7 + seed, radius * 0.01) - 0.3));
    return new Vec3().copy(f.pos).addScaled(new Vec3(0, 1, 0), Math.min(ceiling - f.pos.y, 95 + Math.cos(a) * r)).addScaled(f.basis.left, Math.sin(a) * r).addScaled(f.basis.forward, facing * out * (0.6 + 0.8 * bumps(k * 2.3 + seed, out * 0.01)));
  });
  // La de detrás de la catarata no asoma por delante del agua; la del cerro sí sobresale.
  const rings = [ring(660, -60, 0), ring(676, 100, 0.02), ...(facing > 0 ? [ring(860, 130, 0.22), ring(1160, 40, 0.4), ring(1560, -320, 0.5)] : [ring(800, 60, 0.1), ring(960, -170, 0.2), ring(1250, -700, 0.3)])];
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
    const n = (k + 1) % sides, up = Math.cos(((k + 0.5) / sides) * Math.PI * 2);
    tone.copy(dark).lerp(light, bumps(k * 3.1, i * 2.7 + seed)).lerp(moss, i > 1 && up > 0.2 ? 0.6 * bumps(k * 1.3 + 9, i) + 0.2 : 0);
    if (facing > 0) solid.quad(rings[i][k], rings[i][n], rings[i + 1][n], rings[i + 1][k], tone.getHex());
    else solid.quad(rings[i][n], rings[i][k], rings[i + 1][k], rings[i + 1][n], tone.getHex());
  }
}

export const WATERFALLS: MonumentPlan = {
  land: { ...FALLS_LAND, shape, clear: (x, z, radius) => RIVERS.every(({ path, half }) => away(path, x, z) > half + radius * 0.3) },
  veils: [FALLS_CAVE[0]],
  raise(track): Monument {
    const group = new THREE.Group(), water = createWater(RIVERS, [
      { lip: [[9420, -6230], [10000, -6170], [10600, -6190], [11200, -6160], [11580, -6230]], top: LEVELS[0], bottom: LEVELS[1] },
      { lip: [[6600, -1000], [6540, -400], [6560, 250], [6530, 700], [6600, 1000]], top: LEVELS[1], bottom: LEVELS[2] },
      { lip: HORSESHOE, top: LEVELS[2], bottom: LAKE, veil: { at: [CAVE.x, CAVE.z], half: 560 } },
    ], TONE, [], Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2; return new Vec3(CAVE.x + Math.cos(a) * 900, 3250 + 420 * bumps(i * 0.7, 3), SHAFT.mouth - 380 + Math.sin(a) * 620); })), rock = new MeshBuilder();
    for (const { start, length } of track.zones.tunnels) { caveMouth(rock, track, start, -1, LEVELS[2] - 40, 3); caveMouth(rock, track, track.wrap(start + length), 1, 4300, 17); }
    // Los chorros del géiser, a los dos lados de la rampa por la que se sale.
    const jets = new MeshBuilder(), time = { value: 0 }, lip = track.zones.jumps[2].lip, f = createFrame();
    for (let i = 0; i < 8; i++) {
      const s = lip - 40 - 210 * Math.floor(i / 2), side = i % 2 ? 1 : -1, base = point(track.sample(s, f), side * (roadHalf(track, s, f) + WALL_WIDTH + 90), -160), tall = 1050 - 90 * Math.floor(i / 2) + 160 * bumps(i * 1.9, 5);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI + i, x = Math.cos(a), z = Math.sin(a), at = (u: number, v: number): Vec3 => new Vec3(base.x + x * u * (60 + 130 * v), base.y + tall * v, base.z + z * u * (60 + 130 * v));
        jets.quad(at(-1, 0), at(1, 0), at(1, 1), at(-1, 1), 0xffffff, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    }
    const spray = new THREE.Mesh(jets.build(), livingLight(time, `float side = max( 0.0, 1.0 - abs( vUv.x * 2.0 - 1.0 ) ), beat = 0.75 + 0.25 * sin( time * 3.0 + vPlace.z * 0.01 );
  float up = vUv.y / beat, foam = drift( vec2( vUv.x * 5.0 + vPlace.x * 0.01, vUv.y * 5.0 - time * 5.5 ) ) * 0.65 + drift( vec2( vUv.x * 15.0, vUv.y * 13.0 - time * 9.0 ) ) * 0.35;
  color = vec3( 0.52, 0.8, 0.95 ) * 0.2 * side * smoothstep( 0.22, 0.75, foam + 0.3 * side ) * smoothstep( 1.0, 0.35, up );`));
    spray.renderOrder = 4;
    group.add(water.group, new THREE.Mesh(rock.build(), mixedMaterial({ side: THREE.DoubleSide })), spray);
    return { group, animate: (seconds, camera) => { time.value = seconds % 3600; water.animate(seconds, camera); } };
  },
};
