import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { Vec3, clamp, lerp } from '../../math/vec3';
import type { Track } from '../../track/track';
import { createFrame } from '../../track/track';
import { TEMPLE } from '../../track/templeCircuit';
import { TEMPLE_LAND } from '../jungle/lands';
import { Masonry } from '../jungle/masonry';
import { createTorches } from '../jungle/torches';
import type { Monument, MonumentPlan } from './monument';

/** La pirámide, a la medida de las terrazas (track/templeCircuit.ts): media anchura, lo que la obra queda por debajo del asfalto, y el rellano a cada lado de la calzada. */
const HALF = 4300;
const UNDER = 60;
const LANDING = 540;
const COLUMNS = 43;
const SOUTH = TEMPLE.first + LANDING + 60;
const NORTH = -2350;
/** La escalinata: hasta dónde baja, y media anchura de los peldaños y de las alfardas. */
const STAIR = { end: -10350, half: 830, rail: 1090, every: 132 } as const;
/** Las gradas de fuera. */
const TIERS = 5;
const TIER_OUT = 185;
const FLOOR = 215;
/** El lago que rodea la curva grande. */
const LAKE = { x: -5000, z: -10100, radius: 2500, shore: 1300 } as const;

const JADE = 0x3f8a68;
const JADE_DARK = 0x1f4a3c;
const OCHRE = 0xc07a34;

const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const legZ = (i: number): number => TEMPLE.first - i * TEMPLE.step;

/** Lo que sobresale un punto de la planta de la pirámide; dentro, cero. */
const outside = (x: number, z: number): number => Math.min(
  Math.hypot(Math.max(0, Math.abs(x) - HALF), Math.max(0, z - SOUTH, NORTH - z)),
  Math.hypot(Math.max(0, Math.abs(x) - STAIR.rail), Math.max(0, z - NORTH, STAIR.end - z)),
);

function shape(x: number, z: number, height: number): number {
  // Bajo la obra, el suelo llano de antes de construirla.
  const h = lerp(Math.min(height, FLOOR), height, smooth(TIERS * TIER_OUT, TIERS * TIER_OUT + 1500, outside(x, z)));
  return lerp(-60, h, smooth(LAKE.radius, LAKE.radius + LAKE.shore, Math.hypot(x - LAKE.x, z - LAKE.z)));
}

/** Alturas de la calzada: en cada terraza según la x, y en la escalinata según la z. */
function heightsOf(track: Track): { readonly leg: (i: number, x: number) => number; readonly stair: (z: number) => number } {
  const f = createFrame(), legs: Array<Array<readonly [number, number]>> = Array.from({ length: TEMPLE.legs }, () => []), stair: Array<readonly [number, number]> = [];
  for (let s = -0.02 * track.length; s < 0.56 * track.length; s += 60) {
    const { pos: { x, y, z } } = track.sample(track.wrap(s), f), i = Math.round((TEMPLE.first - z) / TEMPLE.step);
    if (s < 0.44 * track.length && i >= 0 && i < TEMPLE.legs && Math.abs(z - legZ(i)) < 30) legs[i].push([x, y]);
    if (s > 0.42 * track.length && Math.abs(x) < 20) stair.push([z, y]);
  }
  for (const list of [...legs, stair]) list.sort((a, b) => a[0] - b[0]);
  const read = (list: ReadonlyArray<readonly [number, number]>, v: number): number => {
    let k = 0;
    while (k < list.length - 2 && list[k + 1][0] < v) k++;
    const [a, ya] = list[k], [b, yb] = list[k + 1];
    return lerp(ya, yb, clamp((v - a) / (b - a), 0, 1));
  };
  return { leg: (i, x) => read(legs[i], x), stair: (z) => read(stair, z) };
}

const RIGHT = new Vec3(1, 0, 0), SOUTHWARD = new Vec3(0, 0, 1), NORTHWARD = new Vec3(0, 0, -1), WEST = new Vec3(-1, 0, 0);

export const TEMPLE_RUINS: MonumentPlan = {
  land: { ...TEMPLE_LAND, shape, clear: (x, z, radius) => outside(x, z) > TIERS * TIER_OUT + 60 + radius * 0.6 },
  raise(track): Monument {
    const group = new THREE.Group(), work = new Masonry(TEMPLE_LAND.ruins!), { leg, stair } = heightsOf(track), torches: Array<{ at: Vec3; size: number }> = [], random = seededRandom(277);
    const p = (x: number, y: number, z: number): Vec3 => new Vec3(x, y, z);

    // Perfil de sur a norte en cada columna: rellano, gradas y rellano, terraza a terraza.
    const profile = (x: number): Array<readonly [z: number, y: number]> => {
      const out: Array<readonly [number, number]> = [[SOUTH, leg(0, x) - UNDER]];
      for (let i = 0; i < TEMPLE.legs - 1; i++) {
        const low = leg(i, x) - UNDER, high = leg(i + 1, x) - UNDER, from = legZ(i) - LANDING, to = legZ(i + 1) + LANDING, steps = 4;
        out.push([from, low]);
        for (let k = 1; k <= steps; k++) { const y = lerp(low, high, k / steps); out.push([lerp(from, to, (k - 1) / (steps - 1)), y]); if (k < steps) out.push([lerp(from, to, k / (steps - 1)), y]); }
      }
      out.push([NORTH, leg(TEMPLE.legs - 1, x) - UNDER]);
      return out;
    };
    const columns = Array.from({ length: COLUMNS + 1 }, (_, c) => { const x = lerp(-HALF, HALF, c / COLUMNS); return { x, line: profile(x) }; });
    for (let c = 0; c < COLUMNS; c++) {
      const a = columns[c], b = columns[c + 1];
      for (let k = 0; k < a.line.length - 1; k++) {
        const [z0, ya0] = a.line[k], [z1, ya1] = a.line[k + 1], [, yb0] = b.line[k], [, yb1] = b.line[k + 1];
        if (z0 === z1 && ya0 === ya1 && yb0 === yb1) continue;
        // El remate de cada terraza lleva la greca.
        const riser = z0 - z1 < 1, crest = riser && (k - 1) % 8 === 6;
        work.face(p(a.x, ya0, z0), p(b.x, yb0, z0), p(b.x, yb1, z1), p(a.x, ya1, z1), crest ? 'frieze' : riser ? 'blocks' : 'plain', riser ? 0.92 : 1.05);
      }
    }

    // Gradas por fuera: siguen el contorno y bajan hasta el suelo.
    type Rim = { readonly at: Vec3; readonly out: Vec3 };
    const tiers = (rim: readonly Rim[]): void => {
      for (let i = 0; i < rim.length - 1; i++) for (let k = 0; k < TIERS; k++) {
        const corner = ({ at, out }: Rim, n: number, drop: number): Vec3 => new Vec3(at.x + out.x * TIER_OUT * n, lerp(at.y, FLOOR - 30, drop / TIERS), at.z + out.z * TIER_OUT * n);
        const [a, b] = [rim[i], rim[i + 1]];
        work.face(corner(a, k, k + 1), corner(b, k, k + 1), corner(b, k, k), corner(a, k, k), k % 2 ? 'blocks' : 'frieze', 0.92);
        work.face(corner(a, k + 1, k + 1), corner(b, k + 1, k + 1), corner(b, k, k + 1), corner(a, k, k + 1), 'plain', 1.05);
      }
    };
    const [first] = columns, last = columns[COLUMNS], edge = (x: number, line: ReadonlyArray<readonly [number, number]>, out: number): Rim[] => line.map(([z, y]) => ({ at: p(x, y, z), out: p(out, 0, 0) }));
    // En las esquinas, las gradas doblan en diagonal.
    const bend = (rim: Rim[], from: number, to: number): Rim[] => rim.map((r, i) => (i === 0 ? { at: r.at, out: p(r.out.x, 0, from) } : i === rim.length - 1 ? { at: r.at, out: p(r.out.x, 0, to) } : r));
    tiers(columns.map(({ x, line }, i) => ({ at: p(x, line[0][1], SOUTH), out: p(i === 0 ? -1 : i === COLUMNS ? 1 : 0, 0, 1) })));
    tiers(bend(edge(HALF, last.line, 1), 1, -1));
    tiers(bend(edge(-HALF, first.line, -1), 1, -1).reverse());
    const top = (x: number): number => leg(TEMPLE.legs - 1, x) - UNDER;
    for (const [from, to] of [[HALF, STAIR.rail], [-STAIR.rail, -HALF]] as const) tiers(Array.from({ length: 13 }, (_, i) => { const x = lerp(from, to, i / 12); return { at: p(x, top(x), NORTH), out: p(Math.abs(x) === HALF ? Math.sign(x) : 0, 0, -1) }; }));

    // La escalinata: peldaños a los dos lados de la calzada, y las alfardas.
    const flights = Math.round((NORTH - STAIR.end) / STAIR.every), tread = (k: number): number => stair(NORTH - (k + 0.5) * STAIR.every) - UNDER - 6;
    for (let k = 0; k < flights; k++) {
      const z0 = NORTH - k * STAIR.every, z1 = z0 - STAIR.every, y = tread(k), next = k === flights - 1 ? FLOOR - 40 : tread(k + 1);
      work.face(p(-STAIR.half, y, z0), p(STAIR.half, y, z0), p(STAIR.half, y, z1), p(-STAIR.half, y, z1), 'plain', k % 2 ? 1.12 : 0.98);
      work.face(p(STAIR.half, next, z1), p(-STAIR.half, next, z1), p(-STAIR.half, y, z1), p(STAIR.half, y, z1), 'plain', 0.7);
    }
    const slope = (side: number): Rim[] => Array.from({ length: 21 }, (_, i) => { const z = lerp(NORTH, STAIR.end, i / 20); return { at: p(side * STAIR.rail, stair(z) - UNDER + 20, z), out: p(side, 0, i === 20 ? -1 : 0) }; });
    tiers(slope(1));
    tiers(slope(-1).reverse());
    for (const side of [1, -1]) for (let i = 0; i < 20; i++) {
      const [a, b] = [slope(side)[i].at, slope(side)[i + 1].at], inner = (q: Vec3, down: number): Vec3 => p(side * STAIR.half, q.y - down, q.z);
      const strip = (q: readonly [Vec3, Vec3, Vec3, Vec3], finish: 'plain' | 'blocks'): void => { if (side > 0) work.face(...q, finish); else work.face(q[1], q[0], q[3], q[2], finish); };
      strip([inner(a, 0), a, b, inner(b, 0)], 'plain');
      strip([inner(b, 90), inner(a, 90), inner(a, 0), inner(b, 0)], 'blocks');
    }
    tiers([1, 0.5, 0, -0.5, -1].map((k) => ({ at: p(k * STAIR.rail, stair(STAIR.end) - UNDER, STAIR.end), out: p(Math.abs(k) === 1 ? k : 0, 0, -1) })));

    // Dos serpientes bajan por las alfardas y levantan la cabeza al llegar al suelo.
    for (const side of [1, -1]) serpent(work, side, stair);

    // Un mascarón en cada horquilla, de cara a quien llega; y antorchas por los rellanos.
    for (let i = 0; i < TEMPLE.legs - 1; i++) {
      const side = i % 2 ? -1 : 1, y = leg(i, side * HALF) - UNDER, z = legZ(i) - TEMPLE.step / 2;
      work.mask(p(side * (HALF - 130), y, z), p(0, 0, side), p(-side, 0, 0), 860);
      for (const dz of [-1, 1]) torches.push(brazier(work, p(side * (HALF - 160), y, z + dz * 760), 300));
    }
    for (let i = 0; i < TEMPLE.legs; i++) for (let x = -3000; x <= 3000; x += 1000) {
      const z = legZ(i) - LANDING + 60;
      if (i === TEMPLE.legs - 1 ? x > -1500 : Math.abs(leg(i + 1, x) - leg(i, x)) < 150) continue;
      torches.push(brazier(work, p(x, leg(i, x) - UNDER, z), 210));
    }
    for (let k = 0; k <= 7; k++) for (const side of [1, -1]) { const z = lerp(NORTH - 300, STAIR.end + 500, k / 7); torches.push(brazier(work, p(side * 960, stair(z) - UNDER, z), 190)); }

    sanctuary(work, torches, top(1700));

    // Columnas partidas y estelas por la explanada de abajo.
    for (let i = 0; i < 26; i++) {
      const west = i % 2 === 0, x = west ? -11400 + 5200 * random() : -3600 + 7600 * random(), z = west ? 7250 + 900 * random() : 8300 + 900 * random(), tall = 260 + 520 * random();
      const y = 330;
      for (let k = 0; k < 4 && k * 130 < tall; k++) work.block(p(x + 14 * random(), y + k * 130 - 260, z), RIGHT, SOUTHWARD, 150 - 6 * k, 130, 150 - 6 * k, 'plain', 0.85 + 0.3 * random());
    }

    const fire = createTorches(torches);
    group.add(work.build(), fire.group);
    return { group, animate: (seconds, camera) => fire.animate(seconds, camera) };
  },
};

/** Pebetero: un pilar corto con su cuenco, y dónde va la llama. */
function brazier(work: Masonry, base: Vec3, tall: number): { at: Vec3; size: number } {
  const wide = tall * 0.3, up = (y: number): Vec3 => new Vec3(base.x, base.y + y, base.z);
  work.block(up(-20), RIGHT, SOUTHWARD, wide * 1.4, tall * 0.14 + 20, wide * 1.4);
  work.block(up(tall * 0.14), RIGHT, SOUTHWARD, wide, tall * 0.62, wide, 'frieze');
  work.block(up(tall * 0.76), RIGHT, SOUTHWARD, wide * 1.7, tall * 0.18, wide * 1.7);
  return { at: up(tall * 0.94), size: tall * 0.62 };
}

/** Cuerpo de escamas por la alfarda y, abajo, la cabeza con las fauces abiertas. */
function serpent(work: Masonry, side: number, stair: (z: number) => number): void {
  const x = side * 1090, path: Array<readonly [y: number, z: number, r: number]> = [], tone = new THREE.Color(), sides = 9;
  for (let i = 0; i <= 40; i++) { const z = lerp(NORTH + 80, STAIR.end, i / 40); path.push([stair(z) + 34 + 26 * Math.sin(i * 1.1), z, lerp(70, 138, i / 40)]); }
  const [y0, z0] = path[path.length - 1];
  path.push([y0 + 60, z0 - 170, 150], [y0 + 250, z0 - 290, 150], [y0 + 470, z0 - 380, 150], [y0 + 610, z0 - 540, 165]);
  const rings = path.map(([y, z, r], i) => {
    const [ya, za] = path[Math.max(0, i - 1)], [yb, zb] = path[Math.min(path.length - 1, i + 1)], long = Math.hypot(yb - ya, zb - za), ny = -(zb - za) / long, nz = (yb - ya) / long;
    return Array.from({ length: sides }, (_, k) => { const a = (k / sides) * Math.PI * 2; return new Vec3(x + Math.sin(a) * r, y + Math.cos(a) * r * ny, z + Math.cos(a) * r * nz); });
  });
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
    const n = (k + 1) % sides, belly = Math.cos(((k + 0.5) / sides) * Math.PI * 2) < -0.4;
    // Rombos de escamas.
    tone.set(belly ? OCHRE : (i + k) % 3 === 0 ? OCHRE : (i + k) % 2 ? JADE : JADE_DARK).multiplyScalar(0.8 + 0.3 * ((i * 7 + k * 3) % 5) / 4);
    work.solid.quad(rings[i][k], rings[i][n], rings[i + 1][n], rings[i + 1][k], tone.getHex());
  }
  // La cabeza, mirando al norte.
  const [yh, zh] = path[path.length - 1], at = (dx: number, dy: number, dz: number): Vec3 => new Vec3(x + dx, yh + dy, zh - dz);
  const block = (dx: number, dy: number, dz: number, w: number, h: number, d: number, color: number): void => {
    const c = at(dx, dy, dz);
    work.solid.box((i, j, k) => new Vec3(c.x + (i - 0.5) * w, c.y + j * h, c.z + (k - 0.5) * d), color);
  };
  block(0, 10, 60, 380, 190, 420, JADE); block(0, 60, 330, 300, 130, 300, JADE); block(0, 40, 500, 230, 110, 120, OCHRE);
  block(0, -170, 230, 290, 80, 460, JADE_DARK); block(0, -96, 200, 230, 30, 420, 0x9c2c22);
  for (const s of [1, -1]) {
    block(s * 130, 190, 90, 110, 70, 200, OCHRE); block(s * 120, 200, 130, 70, 150, 60, JADE_DARK);
    work.lamp(at(s * 152, 96, 215), RIGHT, NORTHWARD, 60, 60, 90);
    // Colmillos, arriba y abajo.
    for (const [dz, down] of [[480, -120], [400, -80]] as const) {
      const root = 60;
      work.solid.tri(at(s * 100 - 22, root, dz), at(s * 100, down, dz + 16), at(s * 100 + 22, root, dz), 0xf0e2c0);
      work.solid.tri(at(s * 100, root, dz - 34), at(s * 100 - 22, root, dz), at(s * 100, down, dz + 16), 0xd8c8a4);
      work.solid.tri(at(s * 100 + 22, root, dz), at(s * 100, root, dz - 34), at(s * 100, down, dz + 16), 0xd8c8a4);
    }
    // Penacho.
    for (let k = 0; k < 4; k++) work.solid.tri(at(s * (150 + k * 18), 200 - k * 60, -60), at(s * (170 + k * 18), 120 - k * 60, -80), at(s * (330 + k * 26), 330 - k * 110, -330), k % 2 ? OCHRE : 0xa83a2a);
  }
}

/** El santuario, en lo alto y de cara a la última terraza: tres cuerpos, puerta encendida, mascarón y crestería. */
function sanctuary(work: Masonry, torches: Array<{ at: Vec3; size: number }>, floor: number): void {
  const x = 2050, z = -760, at = (dx: number, dy: number, dz: number): Vec3 => new Vec3(x + dx, floor + dy, z + dz), out = WEST, right = SOUTHWARD;
  const body = (dy: number, wide: number, tall: number, deep: number, finish: 'blocks' | 'frieze' | 'plain', k = 1, dx = 0): void => work.block(at(dx, dy, 0), right, out, wide, tall, deep, finish, k);
  body(0, 2900, 130, 2300, 'blocks'); body(130, 2650, 120, 2050, 'blocks');
  // Cuerpo bajo, partido por la puerta.
  for (const s of [1, -1]) work.block(at(0, 250, s * 830), right, out, 860, 620, 1700, 'blocks');
  body(250, 900, 620, 900, 'blocks', 0.6, 380);
  body(870, 2560, 190, 1800, 'frieze', 1.15); body(1060, 2300, 80, 1560, 'plain');
  body(1140, 1900, 460, 1250, 'blocks'); body(1600, 2000, 170, 1330, 'frieze', 1.15);
  body(1770, 1300, 330, 800, 'blocks', 1.05); body(2100, 1400, 110, 860, 'plain', 1.1);
  // Crestería calada.
  for (let k = -3; k <= 3; k++) work.block(at(0, 2210, k * 190), right, out, 110, 420 - Math.abs(k) * 70, 160, 'frieze', 1.1);
  // La puerta: el resplandor del fondo y dos columnas delante.
  work.lamp(at(-80, 250, 0), right, out, 780, 560, 40, 0xff8a2c);
  for (const s of [-1, 1]) { work.block(at(-760, 250, s * 290), right, out, 130, 620, 130, 'frieze'); torches.push(brazier(work, at(-1000, 130, s * 1010), 330)); }
  work.mask(at(-960, 890, 0), new Vec3(0, 0, -1), out, 900);
  for (const s of [-1, 1]) torches.push(brazier(work, at(-760, 1770, s * 780), 240));
}
