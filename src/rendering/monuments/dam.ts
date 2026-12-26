import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { seededRandom } from '../../math/random';
import { Vec3, clamp, lerp } from '../../math/vec3';
import { DAM, DAM_CREST } from '../../track/flumeCircuit';
import type { Track } from '../../track/track';
import { createFrame } from '../../track/track';
import { TrackClearance } from '../clearance';
import { FLUME_LAND } from '../jungle/lands';
import { Masonry } from '../jungle/masonry';
import { Timber, barkMaterial } from '../jungle/timber';
import type { Fall, Rapid } from '../jungle/water';
import { createWater } from '../jungle/water';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import { SLAB_DEPTH, WALL_WIDTH, point, roadHalf } from '../roadShape';
import type { Monument, MonumentPlan } from './monument';
import { HAZE, livingSkin } from './monument';

/**
 * La presa de Monsoon Flume, a la medida de su trazado (track/flumeCircuit.ts): un arco de piedra con su centro en el origen del mapa, el
 * embalse detrás y, en la cara, cinco mascarones por los que sale el agua. La pista corre por encima y por la cara.
 */
const LAKE = { level: 3650, x: 0, z: -9500, wide: 9500, deep: 7600 } as const;
/** El fondo del valle, y por dónde lo cruza el río. */
const VALLEY = { x: 0, z: 2600, wide: 4700, deep: 7300, floor: 380 } as const;
const RIVER = [[0, -3300], [500, 0], [1500, 3600], [600, 7400], [-900, 10300], [-2300, 12600], [-1900, 15200], [-3600, 18600]] as const;
/** Hasta dónde bajan los muros. */
const FOOTING = 150;
/** Lo que mide cada hilera de sillares, y cada paño entre contrafuertes. */
const COURSE = 300;
const BAY = 330;
/** Mascarones, en grados desde el estribo por el que se entra; su tamaño y a qué altura les queda la barbilla. */
const FACES = [34, 62, 90, 118, 146] as const;
const FACE = { size: 1230, chin: 2580 } as const;
/** Canalones que echan el agua a través de la pista, igual. */
const GUTTERS = [48, 104, 132] as const;
const GUTTER = { y: 2640, from: 3860, to: 3130, wide: 150 } as const;
/** Los dos guardianes, a los lados de donde empieza la tubería: lo que se apartan y su altura. */
const GATE = { aside: 1350, size: 2700 } as const;

const TONE = { deep: 0x1c3a44, light: 0x6c94a4, foam: 0xe4f0f6 } as const;
const RUST = 0x5a3a2a, RUST_LIGHT = 0x8a5a3c, STEEL = 0x3c444c;

const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bumps = valueNoise(733);
/** Menos de 1, dentro del embalse; la orilla, con sus entrantes. */
const lakeAt = (x: number, z: number): number => ((x - LAKE.x) / LAKE.wide) ** 2 + ((z - LAKE.z) / LAKE.deep) ** 2 + 0.34 * (bumps(x / 1900, z / 1900) - 0.5);
/** Aguas arriba de la presa. */
const upstream = (x: number, z: number): boolean => z < -900 && Math.hypot(x, z) > DAM_CREST + 120;

function toRiver(x: number, z: number): number {
  let least = Infinity;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    least = Math.min(least, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return least;
}

function shape(x: number, z: number, height: number): number {
  const rough = (bumps(x / 520, z / 520) - 0.5) * 170;
  let h = height;
  if (upstream(x, z)) {
    const e = lakeAt(x, z);
    // Embalse, playa y monte.
    h = e < 1 ? LAKE.level - 90 - 700 * (1 - e) : lerp(LAKE.level - 90, Math.max(h, LAKE.level + 420 + rough), smooth(1, 1.35, e));
  } else {
    const e = ((x - VALLEY.x) / VALLEY.wide) ** 2 + ((z - VALLEY.z) / VALLEY.deep) ** 2;
    h = lerp(Math.min(h, VALLEY.floor + rough), h, smooth(0.72, 1.25, e));
  }
  // El cauce queda por debajo del nivel del agua.
  return z > -3600 && !upstream(x, z) ? lerp(BED, h, smooth(330, 820, toRiver(x, z))) : h;
}
const BED = -700;

/** Punto de la presa: grados desde el estribo oeste, a la derecha según se mira aguas arriba, y distancia al centro. */
const onArc = (degrees: number, radius: number, y: number): Vec3 => { const a = (degrees * Math.PI) / 180; return new Vec3(-Math.cos(a) * radius, y, -Math.sin(a) * radius); };

/** Fracción de la vuelta en la que la pista de la cara pasa por esos grados de la presa: da la vuelta con ella y sigue un poco más. */
const alongFace = (degrees: number): number => DAM.arc[0] + ((DAM.arc[1] - DAM.arc[0]) * degrees) / 205;

/** El cuerpo de la presa: sigue a la calzada de la coronación por debajo, de una ladera a la otra y un trozo de aliviadero abajo. */
function raiseWall(work: Masonry, track: Track, clearance: TrackClearance): void {
  const from = track.fromPlan(DAM.crest[0]) - 3900, to = track.fromPlan(DAM.chute[0]) + 3300, count = Math.round((to - from) / BAY), f = createFrame();
  const rings = Array.from({ length: count + 1 }, (_, i) => {
    const s = from + ((to - from) * i) / count;
    track.sample(track.wrap(s), f);
    const half = roadHalf(track, track.wrap(s), f) + WALL_WIDTH, right = new Vec3(-f.basis.left.x, 0, -f.basis.left.z).normalize(), edges = [-half, half].map((side) => point(f, side, -SLAB_DEPTH - 12)), top = Math.min(edges[0].y, edges[1].y, point(f, 0, -SLAB_DEPTH - 12).y);
    // La cara de aguas abajo cae a plomo; la del embalse, en talud.
    const inner = new Vec3().copy(f.pos).addScaled(right, half + 30), outer = new Vec3().copy(f.pos).addScaled(right, -half - 30);
    return { inner: (y: number): Vec3 => new Vec3(inner.x, y, inner.z), outer: (y: number): Vec3 => new Vec3(outer.x, y, outer.z).addScaled(right, -Math.max(0, top - y) * 0.16), top, right, forward: new Vec3(-right.z, 0, right.x) };
  });
  for (let i = 0; i < count; i++) {
    const a = rings[i], b = rings[i + 1], rows = Math.max(1, Math.round((a.top - FOOTING) / COURSE));
    const at = (r: typeof a, k: number): number => r.top + ((FOOTING - r.top) * k) / rows;
    for (let k = 0; k < rows; k++) {
      const finish = k === 0 || k === 5 ? 'frieze' : 'blocks', wear = 1.08 - 0.035 * k;
      work.face(b.inner(at(b, k + 1)), a.inner(at(a, k + 1)), a.inner(at(a, k)), b.inner(at(b, k)), finish, k === 0 ? 1.15 : wear);
      if (k < 3) work.face(a.outer(at(a, k + 1)), b.outer(at(b, k + 1)), b.outer(at(b, k)), a.outer(at(a, k)), finish, wear);
    }
    work.face(a.inner(a.top), b.inner(b.top), b.outer(b.top), a.outer(a.top), 'plain', 0.8);
    // Farolas por el borde del abismo, y su charco de luz en la piedra.
    if (i % 3 === 1) work.lamp(a.inner(a.top - 150).addScaled(a.right, 16), a.forward, a.right, 60, 90, 34);
    // Contrafuertes, delgados: la pista pasa a un palmo.
    if (i % 3 === 0) for (let k = 0; k < rows; k += 3) {
      const low = at(a, Math.min(rows, k + 3)), base = a.inner(low).addScaled(a.right, 14);
      if (!clearance.crosses(base, a.inner(at(a, k)).addScaled(a.right, 60))) work.block(base, a.forward, a.right, 150, at(a, k) - low - 20, 56, 'blocks', 1.12);
    }
  }
}

/** Tubería de acero roblonado, con sus abrazaderas, alrededor del tubo de la pista; se apoya en machones de piedra. */
function layPipe(solid: MeshBuilder, work: Masonry, track: Track, heightAt: (x: number, z: number) => number, clearance: TrackClearance): void {
  const from = track.fromPlan(DAM.pipe[0]), to = track.fromPlan(DAM.pipe[1]), count = Math.round((to - from) / 150), sides = 20, f = createFrame(), tone = new THREE.Color(), dark = new THREE.Color(RUST), light = new THREE.Color(RUST_LIGHT), steel = new THREE.Color(STEEL);
  const ring = (s: number, extra: number): { at: Vec3[]; centre: Vec3; r: number } => {
    track.sample(track.wrap(s), f);
    const R = f.halfWidth / Math.PI, centre = new Vec3().copy(f.pos).addScaled(f.basis.up, R), r = R + SLAB_DEPTH + 34 + extra;
    return { at: Array.from({ length: sides + 1 }, (_, k) => { const a = ((k % sides) / sides) * Math.PI * 2; return new Vec3().copy(centre).addScaled(f.basis.up, -Math.cos(a) * r).addScaled(f.basis.left, Math.sin(a) * r); }), centre, r };
  };
  const band = (a: readonly Vec3[], b: readonly Vec3[], seed: number, metal: boolean): void => {
    for (let k = 0; k < sides; k++) solid.quad(a[k + 1], a[k], b[k], b[k + 1], tone.copy(metal ? steel : dark).lerp(light, (metal ? 0.25 : 0.8) * bumps(k * 1.7 + seed, seed * 2.3)).multiplyScalar(0.75 + 0.5 * bumps(k * 0.6, seed * 0.4 + 5)).getHex());
  };
  for (let i = 0; i < count; i++) {
    const s0 = from + ((to - from) * i) / count, s1 = from + ((to - from) * (i + 1)) / count;
    band(ring(s0, 0).at, ring(s1, 0).at, i, false);
    if (i % 4 === 0) {
      const collar = [ring(s0 - 36, 4), ring(s0 - 30, 34), ring(s0 + 30, 34), ring(s0 + 36, 4)];
      for (let k = 0; k < 3; k++) band(collar[k].at, collar[k + 1].at, i + k * 9 + 100, true);
    }
    if (i % 8 === 4) {
      const { centre, r } = ring(s0, 0), floor = heightAt(centre.x, centre.z), base = new Vec3(centre.x, floor - 60, centre.z), top = centre.y - r * 0.97 - (150 * Math.abs(f.basis.forward.y)) / Math.hypot(f.basis.forward.x, f.basis.forward.z);
      if (top - floor > 40 && !clearance.crosses(base, new Vec3(centre.x, top - 260, centre.z), s0)) work.block(base, new Vec3(f.basis.left.x, 0, f.basis.left.z).normalize(), new Vec3(-f.basis.forward.x, 0, -f.basis.forward.z).normalize(), r * 1.7, top - base.y, 260, 'blocks');
    }
  }
}

export const DAM_WORKS: MonumentPlan = {
  land: {
    ...FLUME_LAND, shape,
    clear: (x, z, radius) => (upstream(x, z) ? lakeAt(x, z) > 1.12 : Math.hypot(x, z) < 3500 - radius || z > 1400 || Math.abs(x) > 5000) && toRiver(x, z) > 460 + radius * 0.3,
  },
  veils: GUTTERS.map(alongFace),
  raise(track, ground, heightAt): Monument {
    const group = new THREE.Group(), time = { value: 0 }, work = new Masonry(FLUME_LAND.ruins!), clearance = new TrackClearance(track), f = createFrame(), falls: Fall[] = [], random = seededRandom(5150);
    raiseWall(work, track, clearance);
    const spot = (p: Vec3): readonly [number, number] => [p.x, p.z];
    for (const degrees of FACES) {
      const base = onArc(degrees, 3850, FACE.chin), out = new Vec3(-base.x, 0, -base.z).normalize(), right = new Vec3().crossVectors(new Vec3(0, 1, 0), out), u = FACE.size / 10;
      work.mask(base, right, out, FACE.size);
      const mouth = new Vec3().copy(base).addScaled(out, u * 1.2 - 60), lip = (k: number): readonly [number, number] => spot(new Vec3().copy(mouth).addScaled(right, k * u * 2.1));
      // Sale despedida y pasa por encima de las naves.
      falls.push({ lip: [lip(-1), lip(-0.3), lip(0.3), lip(1)], top: FACE.chin + u * 2.3, bottom: ground, lean: 1050 });
    }
    for (const degrees of GUTTERS) {
      const back = onArc(degrees, GUTTER.from, GUTTER.y), tip = onArc(degrees, GUTTER.to, GUTTER.y), out = new Vec3().subVectors(tip, back).normalize(), side = new Vec3(-out.z, 0, out.x), long = GUTTER.from - GUTTER.to;
      work.block(new Vec3().lerpVectors(back, tip, 0.5), side, out, GUTTER.wide, 110, long, 'frieze', 1.1);
      for (const k of [-1, 1]) work.block(new Vec3().lerpVectors(back, tip, 0.5).addScaled(side, k * GUTTER.wide * 0.42).addScaled(new Vec3(0, 1, 0), 110), side, out, 26, 46, long, 'plain', 1.2);
      work.mask(new Vec3(tip.x, tip.y - 40, tip.z), new Vec3().crossVectors(new Vec3(0, 1, 0), out), out, 200);
      const edge = (k: number): readonly [number, number] => spot(new Vec3().lerpVectors(back, tip, k).addScaled(side, -90)), across = onArc(degrees, 3560, 0);
      falls.push({ lip: [edge(0.06), edge(0.35), edge(0.65), edge(0.97)], top: GUTTER.y + 120, bottom: ground, lean: 60, veil: { at: spot(across), half: 420 } });
    }

    // Los guardianes, a los lados de la boca de la tubería.
    track.sample(track.fromPlan(DAM.pipe[0]), f);
    const back = new Vec3(-f.basis.forward.x, 0, -f.basis.forward.z).normalize(), left = new Vec3(f.basis.left.x, 0, f.basis.left.z).normalize();
    for (const side of [1, -1]) {
      const base = new Vec3().copy(f.pos).addScaled(left, side * GATE.aside), out = new Vec3().copy(back).addScaled(left, -side * 0.3).normalize(), right = new Vec3().crossVectors(new Vec3(0, 1, 0), out);
      base.y = heightAt(base.x, base.z) + 120;
      const mouth = work.colossus(base, right, out, GATE.size), half = GATE.size * 0.066, lip = (k: number): readonly [number, number] => [mouth.x + right.x * half * k - out.x * 150, mouth.z + right.z * half * k - out.z * 150];
      falls.push({ lip: [lip(-1), lip(-0.3), lip(0.4), lip(1)], top: mouth.y, bottom: Math.max(ground, heightAt(mouth.x + out.x * 200, mouth.z + out.z * 200)) });
    }

    // Por el aliviadero baja el agua a los dos lados de la calzada, entre muros.
    const rapids: Rapid[] = [], down = [track.fromPlan(DAM.chute[0]) - 300, track.fromPlan(DAM.chute[1]) + 500] as const, steps = Math.round((down[1] - down[0]) / 130);
    for (const side of [1, -1]) {
      const rows = Array.from({ length: steps + 1 }, (_, i) => {
        const s = down[0] + ((down[1] - down[0]) * i) / steps;
        track.sample(track.wrap(s), f);
        // La losa, sin contar la curva del canal: el agua corre por fuera.
        const flat = new Vec3(f.basis.left.x, 0, f.basis.left.z).normalize(), rim = point(f, side * (roadHalf(track, track.wrap(s), f) + WALL_WIDTH), -SLAB_DEPTH), at = (out: number, up: number): Vec3 => new Vec3().copy(rim).addScaled(flat, side * out).addScaled(new Vec3(0, 1, 0), up);
        return { near: at(10, -120), far: at(330, -120), crown: at(350, 60), back: at(430, 60), foot: at(430, -900), under: at(10, -900) };
      });
      rapids.push(rows.map(({ near, far }) => (side > 0 ? [far, near] : [near, far]) as readonly [Vec3, Vec3]));
      for (let i = 0; i < steps; i++) {
        const a = rows[i], b = rows[i + 1], wall = (p: Vec3, q: Vec3, r: Vec3, t: Vec3, k: number): void => { if (side > 0) work.face(p, q, r, t, 'blocks', k); else work.face(q, p, t, r, 'blocks', k); };
        wall(a.far, b.far, b.crown, a.crown, 1); wall(a.crown, b.crown, b.back, a.back, 1.2); wall(b.foot, a.foot, a.back, b.back, 0.95); wall(b.under, a.under, a.near, b.near, 0.8);
      }
    }

    const metal = new MeshBuilder();
    layPipe(metal, work, track, heightAt, clearance);
    // Enredaderas que se descuelgan de la coronación.
    const vines = new Timber(FLUME_LAND, 88);
    for (let i = 0; i < 120; i++) {
      const p = onArc(18 + 144 * random(), 3838, 3890 - 260 * random());
      if (FACES.some((d) => Math.abs(Math.atan2(-p.z, -p.x) * (180 / Math.PI) - d) < 8)) continue;
      vines.tuft(p, 90 + 90 * random(), new Vec3(0, -0.7, 0));
      vines.strand(p, 220 + 700 * random());
    }

    const water = createWater([], falls, TONE, rapids), lake = new MeshBuilder(), cells = 46;
    for (let i = 0; i < cells; i++) for (let j = 0; j < 9; j++) {
      const at = (u: number, v: number): Vec3 => onArc(18 + (144 * u) / cells, DAM_CREST + 380 + 13500 * (v / 9) ** 1.6, LAKE.level);
      lake.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), 0xffffff);
    }
    const surface = new THREE.Mesh(lake.build(), livingSkin(time, `vec2 at = vPlace.xz;
  float swell = drift( at / 620.0 + vec2( time * 0.13, time * 0.09 ) ), chop = drift( at / 150.0 - vec2( time * 0.5, time * 0.2 ) + swell * 2.0 );
  // Cada gota de lluvia abre un anillo.
  vec2 cell = floor( at / 64.0 ), inside = fract( at / 64.0 ) - 0.5 + 0.3 * ( vec2( chance( cell ), chance( cell + 7.0 ) ) - 0.5 );
  float age = fract( time * 1.3 + chance( cell + 3.0 ) ), ringed = smoothstep( 0.05, 0.0, abs( length( inside ) - age * 0.4 ) ) * ( 1.0 - age ) * smoothstep( 2400.0, 500.0, length( vToEye ) );
  float graze = 1.0 - abs( normalize( vToEye ).y );
  color = mix( vec3( 0.012, 0.03, 0.04 ), vec3( 0.075, 0.115, 0.15 ), 0.25 + 0.55 * graze * graze + 0.3 * swell * chop ) + vec3( 0.07, 0.1, 0.12 ) * ringed;`)), steel = mixedMaterial({ side: THREE.DoubleSide });
    steel.defines = { HAZE };
    group.add(work.build(), new THREE.Mesh(metal.build(), steel), vines.build(barkMaterial(time)), surface, water.group);
    return { group, animate: (seconds, camera) => { time.value = seconds % 3600; water.animate(seconds, camera); } };
  },
};
