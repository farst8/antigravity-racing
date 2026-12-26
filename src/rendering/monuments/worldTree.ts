import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { Vec3, clamp, lerp } from '../../math/vec3';
import type { Track } from '../../track/track';
import { createFrame } from '../../track/track';
import { WORLDROOT } from '../../track/worldrootCircuit';
import { TrackClearance } from '../clearance';
import { ROOT_LAND } from '../jungle/lands';
import { Timber, barkMaterial } from '../jungle/timber';
import { point } from '../roadShape';
import type { Monument, MonumentPlan } from './monument';

/** El tronco, por alturas: la rampa le da vueltas a 2700 y por dentro llega a unas 2250 (track/worldrootCircuit.ts). */
const TRUNK = [[-200, 2080], [380, 1960], [760, 1820], [1500, 1760], [2500, 1740], [3500, 1740], [4500, 1760], [5300, 1840], [5900, 1900], [6500, 1700], [7300, 1150], [8000, 520]] as const;
/** La raíz hueca por la que se baja, en fracción de la vuelta, y lo que engorda donde nace del tronco. */
const ROOT = { from: 0.5945, to: 0.6925 } as const;
const COLLAR = { at: 1950, reach: 900, thick: 420 } as const;
/** Lo que se abre el tronco para dejarla pasar. */
const MOUTH = 470;
const LIMBS = 9;
/** Las raíces, del pie a la punta: distancia al centro, altura sobre el suelo y grueso. */
const SPREAD = [[1450, 1300, 330], [1850, 760, 300], [2250, 330, 230], [2750, 130, 190], [3500, 90, 170], [4300, 60, 140], [5100, -90, 90]] as const;
const KNUCKLE = 160;

/** Lo que puede engordar la raíz en cada sitio sin tocar la rampa. */
function roomAround(track: Track): (s: number) => number {
  const f = createFrame(), at = new Vec3(), other: Vec3[] = [], start = 0.02 * track.length, end = 0.55 * track.length;
  for (let s = start; s < end; s += 90) { track.sample(s, f); for (const k of [-1.12, -0.5, 0, 0.5, 1.12]) other.push(point(f, k * f.halfWidth, -20)); }
  return (s) => {
    track.sample(s, f);
    at.copy(f.pos).addScaled(f.basis.up, f.halfWidth / Math.PI);
    return other.reduce((least, p) => Math.min(least, Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z)), Infinity) - 110;
  };
}

export const WORLD_TREE: MonumentPlan = {
  land: { ...ROOT_LAND, clear: (x, z, radius) => Math.hypot(x - WORLDROOT.x, z - WORLDROOT.z) > 2300 + radius * 0.5 },
  raise(track, _ground, heightAt): Monument {
    const group = new THREE.Group(), time = { value: 0 }, bark = barkMaterial(time, ROOT_LAND.foliage.glow), clearance = new TrackClearance(track), random = seededRandom(977), f = createFrame();
    const tree = new Timber(ROOT_LAND, 81), root = new Timber(ROOT_LAND, 82);

    // El eje de la raíz, para abrirle paso en el tronco.
    const axis: Vec3[] = [];
    for (let s = ROOT.from * track.length; s < ROOT.to * track.length; s += 120) { track.sample(s, f); axis.push(new Vec3().copy(f.pos).addScaled(f.basis.up, f.halfWidth / Math.PI)); }
    const trunk: Vec3[] = [], girth: number[] = [];
    for (let h = TRUNK[0][0]; h <= TRUNK[TRUNK.length - 1][0]; h += 230) {
      const i = Math.max(0, TRUNK.findIndex(([y]) => y > h) - 1), [y0, r0] = TRUNK[i], [y1, r1] = TRUNK[Math.min(TRUNK.length - 1, i + 1)];
      trunk.push(new Vec3(WORLDROOT.x, h, WORLDROOT.z));
      girth.push(lerp(r0, r1, clamp((h - y0) / Math.max(1, y1 - y0), 0, 1)));
    }
    tree.column(trunk, girth, { sides: 44, seed: 3, ribs: 0.13, count: 9, keep: (x, y, z) => axis.every((p) => Math.hypot(p.x - x, p.y - y, p.z - z) > MOUTH) });
    root.hollow(track, {
      from: ROOT.from * track.length, to: ROOT.to * track.length, holes: 0.34, seed: 31, limit: roomAround(track),
      thick: (s) => { const { pos } = track.sample(s, f), d = Math.abs(Math.abs(pos.x) - COLLAR.at) / COLLAR.reach; return 80 + COLLAR.thick * Math.exp(-d * d * 2.2); },
    });

    // Raíces: salen del pie, pasan por debajo de la rampa y se hunden.
    for (let k = 0; k < 13; k++) {
      const a = (k / 13) * Math.PI * 2 + 0.2 * random(), bow = (random() - 0.5) * 0.35, path: Vec3[] = [], radii: number[] = [], sunk: number[] = [];
      for (let out = SPREAD[0][0]; out <= SPREAD[SPREAD.length - 1][0]; out += KNUCKLE) {
        const i = Math.max(1, SPREAD.findIndex(([far]) => far >= out)), [o0, h0, r0] = SPREAD[i - 1], [o1, h1, r1] = SPREAD[i], t = (out - o0) / (o1 - o0), r = lerp(r0, r1, t);
        const turn = bow * ((out - 1450) / 3600), x = Math.cos(a + turn) * out, z = Math.sin(a + turn) * out, p = new Vec3(x, heightAt(x, z) + lerp(h0, h1, t), z);
        // Donde pasa la pista, la raíz va enterrada lo que haga falta.
        const cos = Math.cos(a + turn), sin = Math.sin(a + turn), blocked = (down: number): boolean => [1.8, 0.9, 0].some((up) => [-1, 0, 1].some((aside) => [-0.5, 0.5, 1.4].some((ahead) => clearance.blocks(new Vec3(x + (cos * ahead - sin * aside) * r, p.y - down + up * r, z + (sin * ahead + cos * aside) * r)))));
        let down = 0;
        while (down < 1500 && blocked(down)) down += 50;
        path.push(p);
        radii.push(r);
        sunk.push(down && down + 150);
      }
      // Se hunde y sale en cuesta, no de golpe.
      path.forEach((p, i) => { p.y -= Math.max(...sunk.map((down, k) => down * (1 - 0.1 * Math.abs(k - i) ** 1.5))); });
      tree.column(path, radii, { sides: 9, seed: k * 4.1, ribs: 0.1 });
    }

    // Ramas y copa: por encima de lo más alto de la pista.
    const boughs: Array<readonly [Vec3, number, number]> = [];
    for (let k = 0; k < LIMBS; k++) {
      const a = (k / LIMBS) * Math.PI * 2 + 0.3 * random(), far = 5200 + 2600 * random(), lift = 700 + 900 * random();
      const at = (out: number, high: number, turn = 0): Vec3 => new Vec3(Math.cos(a + turn) * out, high, Math.sin(a + turn) * out);
      const path = [at(300, 5850), at(1500, 6250), at(2700, 6700 + lift * 0.2), at(far * 0.7, 7000 + lift * 0.6, 0.06), at(far, 7150 + lift, 0.16)];
      tree.column(path, [760, 600, 430, 300, 130], { sides: 11, seed: k * 6.7, ribs: 0.12 });
      for (const side of [-1, 1]) {
        const from = path[2], to = at(far * 0.72, 7400 + lift + 500 * random(), side * (0.32 + 0.16 * random()));
        tree.column([from, new Vec3().lerpVectors(from, to, 0.5).addScaled(new Vec3(0, 1, 0), 180), to], [290, 200, 80], { sides: 8, seed: k + side, ribs: 0.1 });
        boughs.push([to, 1500 + 700 * random(), 700 + 250 * random()]);
      }
      boughs.push([path[4], 1700 + 600 * random(), 760 + 260 * random()], [at(far * 0.62, 7500 + lift), 1500, 720]);
    }
    boughs.push([new Vec3(0, 8900, 0), 3100, 1250]);
    for (const [at, wide, tall] of boughs) {
      tree.bough(at, wide, tall);
      for (let i = 0; i < 11; i++) {
        const a = random() * Math.PI * 2, out = wide * (0.25 + 0.65 * Math.sqrt(random())), top = new Vec3(at.x + Math.cos(a) * out, at.y - tall * 0.12, at.z + Math.sin(a) * out), long = 500 + 1300 * random();
        // Que no cuelguen sobre la calzada más de la cuenta.
        let free = long;
        while (free > 200 && clearance.crosses(top, new Vec3(top.x, top.y - free - 160, top.z))) free -= 200;
        if (free > 200 && Math.hypot(top.x, top.z) > 2100) tree.strand(top, free);
      }
    }
    // Setas de repisa por el tronco: alumbran la subida.
    for (let i = 0; i < 90; i++) {
      const a = random() * Math.PI * 2, h = 700 + 4700 * random(), out = new Vec3(Math.cos(a), 0, Math.sin(a)), at = new Vec3(0, h, 0).addScaled(out, 1790);
      if (axis.every((p) => Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z) > 900)) tree.shelf(at, out, 120 + 130 * random());
    }
    group.add(tree.build(bark), tree.crown(), root.build(bark));
    return { group, animate: (seconds) => { time.value = seconds % 3600; } };
  },
};
