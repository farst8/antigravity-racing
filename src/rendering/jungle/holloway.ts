import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { seededRandom } from '../../math/random';
import { Vec3, clamp } from '../../math/vec3';
import type { Track, TrackFrame } from '../../track/track';
import { createFrame } from '../../track/track';
import type { Living } from '../cityLife';
import { MeshBuilder } from '../meshBuilder';
import { livingLight } from '../monuments/monument';
import { WALL_WIDTH, point, roadHalf } from '../roadShape';
import { brushMaterial } from './brush';
import { fireflySwarm } from './fireflies';
import type { JungleLand, Roof } from './land';
import { Timber, barkMaterial } from './timber';

/** Lo que avanza cada anillo de la bóveda, y en cuántas caras se reparte. */
const RING = 125;
const SIDES = 18;
/** Trozo que se dibuja de una vez: lo que queda detrás de la curva no se manda a la tarjeta. */
const CHUNK = 2600;
/** Lo que se aparta la bóveda del muro, lo alta que es sobre la calzada y lo que baja por fuera de ella. */
const ASIDE = 44;
const BULGE = 90;
const CROWN = 490;
const FOOT = 90;
/** Lo que se mete hacia fuera, entre rama y rama. */
const DEEP = 150;
/** Cada cuánto se abre el techo, y lo que mide el claro. */
const LEAK_EVERY = 3700;
const LEAK_LONG = 560;
const LEAF_TILE = 430;
/** Las luciérnagas de la trazada: una cada tantas unidades, a esta altura, y con cuánta antelación se arriman al turbo. */
const STREAM = { every: 17, height: 235, spread: 34, early: 1300 } as const;
/** Y las que van sueltas. */
const LOOSE_EVERY = 95;

const ROUGH = valueNoise(907);
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** La sección de la bóveda en un sitio de la vuelta: `t` va del pie izquierdo (0) al derecho (1), y `out`, hacia fuera. */
type Section = (t: number, out: number) => Vec3;

function sectionAt(track: Track, s: number, f: TrackFrame): Section {
  track.sample(track.wrap(s), f);
  const { left, up } = f.basis, half = roadHalf(track, track.wrap(s), f) + WALL_WIDTH, edge = new Vec3().subVectors(point(f, half, 0), f.pos), wide = edge.dot(left) + ASIDE, rim = edge.dot(up), foot = rim - FOOT, top = Math.max(CROWN, rim + CROWN - 60), pos = new Vec3().copy(f.pos), l = new Vec3().copy(left), u = new Vec3().copy(up);
  return (t, out) => {
    const a = Math.PI * t, sin = Math.max(0, Math.sin(a));
    return new Vec3().copy(pos).addScaled(l, Math.cos(a) * (wide + BULGE * sin + out)).addScaled(u, foot + (top - foot + out) * sin ** 0.72);
  };
}

/** Lo que queda libre sobre la calzada, para las naves y la cámara: más abajo, las hojas solo cuelgan por fuera de los muros. */
const HEADWAY = 210;
/**
 * Una mata que cuelga de la bóveda hacia la pista. En los costados crece hacia arriba y no pasa del muro.
 * @param f la calzada en ese sitio
 */
function hang(timber: Timber, p: Vec3, size: number, f: TrackFrame, way = new Vec3().subVectors(point(f, 0, 105), p).normalize()): void {
  const from = new Vec3().subVectors(p, f.pos), rim = new Vec3().subVectors(point(f, f.halfWidth, 0), f.pos), wide = rim.dot(f.basis.left), lateral = Math.abs(from.dot(f.basis.left)), aside = lateral - wide;
  // En una calzada acunada los bordes suben.
  const height = from.dot(f.basis.up) - rim.dot(f.basis.up) * Math.min(1, lateral / wide) ** 2 - HEADWAY;
  if (height > 60) timber.tuft(p, Math.min(size, Math.max(height, aside * 0.5)), way);
  else if (aside > 16) timber.tuft(p, Math.min(size, aside), new Vec3().copy(f.basis.up));
}

/** Los tramos de techo, ya en distancia desde la salida. */
export const roofSpans = (track: Track, roofs: readonly Roof[]): Array<Roof & { readonly start: number; readonly end: number }> =>
  roofs.map((roof) => ({ ...roof, start: track.fromPlan(roof.from), end: track.fromPlan(roof.to) }));

/**
 * Por dónde conviene ir en cada sitio: por dentro de las curvas, y hacia el turbo cuando hay uno cerca. Suavizado, para que se pueda seguir.
 */
function racingLine(track: Track, from: number, to: number): (s: number) => number {
  const step = 100, f = createFrame(), n = Math.ceil((to - from) / step) + 1;
  let line = Array.from({ length: n }, (_, i) => {
    const s = track.wrap(from + i * step), pad = track.zones.boostPads.find((p) => track.wrap(p.start + p.length - s) < STREAM.early);
    track.sample(s, f);
    return pad ? pad.lateral : clamp(f.curvature * 1400, -0.5, 0.5) * f.halfWidth;
  });
  for (let pass = 0; pass < 24; pass++) line = line.map((v, i) => (line[Math.max(0, i - 1)] + 2 * v + line[Math.min(n - 1, i + 1)]) / 4);
  return (s) => { const at = clamp((s - from) / step, 0, n - 1.001), i = Math.floor(at); return line[i] + (line[i + 1] - line[i]) * (at - i); };
}

/**
 * La selva cerrada por encima de la pista, a modo de túnel: una bóveda de hojas o de raíces con sus troncos cruzados, claros por los que
 * entra la luna, y un hilo de luciérnagas que va por donde hay que ir. Es solo dibujo.
 * @param heightAt altura del terreno
 */
export function createHolloway(track: Track, heightAt: (x: number, z: number) => number, land: JungleLand): Living | null {
  const spans = roofSpans(track, land.roofs ?? []);
  if (spans.length === 0) return null;
  const { foliage, soil, seed } = land, group = new THREE.Group(), time = { value: 0 }, random = seededRandom(seed + 611), f = createFrame(), tone = new THREE.Color();
  const wood = barkMaterial(time), leafy = brushMaterial(LEAF_TILE), rays = new MeshBuilder(), pools = new MeshBuilder();
  const shade = new THREE.Color(foliage.shade), light = new THREE.Color(foliage.light), other = new THREE.Color(foliage.other), bark = new THREE.Color(foliage.bark), moss = new THREE.Color(soil.moss), mud = new THREE.Color(soil.mud), glow = new THREE.Color(foliage.glow), glowOther = new THREE.Color(foliage.glowOther);
  const spots: number[] = [], tints: number[] = [], phases: number[] = [];
  const firefly = (p: Vec3, color: THREE.Color): void => { spots.push(p.x, p.y, p.z); color.toArray(tints, tints.length); phases.push(random()); };

  spans.forEach(({ start, end, weave }, n) => {
    const leaves = weave === 'leaves', long = end - start, leaks = Array.from({ length: Math.floor((long - 2400) / LEAK_EVERY) }, (_, i) => start + 2300 + i * LEAK_EVERY + 900 * random());
    /** ¿Falta aquí el techo? Los bordes de cada claro, a mordiscos. */
    const open = (s: number, t: number): boolean => leaks.some((at) => Math.abs(s - at) / LEAK_LONG + Math.abs(t - 0.5) / 0.19 < 0.8 + 0.5 * ROUGH(s / 90, t * 9));
    /** Cuánta luna llega a cada sitio de la bóveda. */
    const lit = (s: number): number => Math.max(smooth(start + 1500, start, s), smooth(end - 1500, end, s), ...leaks.map((at) => smooth(1100, 200, Math.abs(s - at))));
    const deep = (s: number, t: number): number => DEEP * ROUGH(s / 330 + n * 40, t * 7) ** 1.4 * smooth(0, 0.12, t) * smooth(1, 0.88, t);
    const count = Math.ceil(long / RING), chunks = Math.ceil(long / CHUNK), perChunk = Math.ceil(count / chunks);

    for (let c = 0; c < count; c += perChunk) {
      const last = Math.min(count, c + perChunk), shell = new MeshBuilder(), timber = new Timber(land, seed + 40 * n + c);
      const rings = Array.from({ length: last - c + 1 }, (_, i) => {
        const s = start + ((c + i) * long) / count, section = sectionAt(track, s, f);
        const ring = Array.from({ length: SIDES + 1 }, (__, k) => section(k / SIDES, deep(s, k / SIDES)));
        // Por fuera, los pies llegan al suelo aunque la calzada vaya inclinada.
        const sill = [ring[0], ring[SIDES]].map((p) => new Vec3(p.x, Math.min(p.y - 20, heightAt(p.x, p.z) - 40), p.z));
        return { s, section, ring, sill };
      });
      for (let i = 0; i < rings.length - 1; i++) {
        const a = rings[i], b = rings[i + 1], moon = lit(a.s);
        for (let k = 0; k < SIDES; k++) {
          const t = (k + 0.5) / SIDES;
          if (open((a.s + b.s) / 2, t)) continue;
          const high = Math.sin(Math.PI * t), patch = ROUGH(a.s / 260, k * 0.7 + n * 9), grain = ROUGH(a.s / 70, k * 1.9);
          if (leaves) tone.copy(shade).lerp(light, patch * 0.55).lerp(other, 0.5 * smooth(0.6, 0.85, ROUGH(a.s / 700, k * 0.4 + 30))).lerp(mud, smooth(0.45, 0.1, high));
          else tone.copy(mud).lerp(bark, patch).lerp(moss, 0.8 * smooth(0.45, 0.75, ROUGH(a.s / 420, k * 0.6 + 12))).lerp(patch > 0.5 ? glow : glowOther, 0.34 * smooth(0.66, 0.86, ROUGH(a.s / 300, k * 0.8 + 50)));
          shell.quad(a.ring[k + 1], a.ring[k], b.ring[k], b.ring[k + 1], tone.multiplyScalar((0.62 + 0.68 * grain) * (0.78 + 0.8 * moon * high)).getHex());
        }
        for (const [j, k] of [[0, 0], [1, SIDES]]) shell.quad(a.ring[k], a.sill[j], b.sill[j], b.ring[k], tone.copy(mud).lerp(moss, 0.5).getHex());
      }

      /** Un tronco que sube desde el pie y se dobla por encima, algo adelantado o atrasado respecto a su base. */
      const arch = (s: number, side: 0 | 1, reach: number, thick: number, lean: number, wander: number): void => {
        const steps = 9, turn = random() * 6, path: Vec3[] = [], radii: number[] = [];
        for (let i = 0; i <= steps; i++) {
          const k = i / steps, t = reach * k ** 1.15, section = sectionAt(track, clamp(s + lean * k + wander * Math.sin(k * 5 + turn), start - 60, end + 60), f), r = thick * (1.15 - 0.85 * k);
          const p = section(side ? 1 - t : t, 8 + r * 0.35);
          if (i === 0) path.push(new Vec3(p.x, Math.min(p.y - 60, heightAt(p.x, p.z) - 60), p.z)), radii.push(thick * 1.5);
          path.push(p);
          radii.push(r);
        }
        timber.column(path, radii, { sides: leaves ? 7 : 8, seed: s * 0.01 + side * 7, ribs: 0.2 });
        for (let i = 3; i < path.length; i++) if (random() < (leaves ? 0.75 : 0.25)) { track.sample(track.wrap(s + lean * (i / steps)), f); hang(timber, path[i], 60 + 80 * random(), f); }
        // Setas de repisa por la cara que mira a la pista.
        for (let i = 2; i < 6; i++) if (random() < (leaves ? 0.16 : 0.42)) {
          const inward = new Vec3().subVectors(point(track.sample(track.wrap(s), f), 0, 200), path[i]).normalize();
          timber.shelf(new Vec3().copy(path[i]).addScaled(inward, radii[i] * 0.8), inward, 26 + 34 * random());
        }
      };
      const from = rings[0].s, to = rings[rings.length - 1].s, every = leaves ? 430 : 300;
      for (let s = from + every * 0.5; s < to; s += every * (0.75 + 0.5 * random())) {
        const stout = (leaves ? 24 : 26) + 46 * random() ** 2, skew = leaves ? 150 : 420;
        arch(s, 0, 0.5 + 0.2 * random(), stout, (random() - 0.5) * 2 * skew, leaves ? 20 : 90);
        arch(s + (random() - 0.5) * 120, 1, 0.5 + 0.2 * random(), stout * (0.7 + 0.5 * random()), (random() - 0.5) * 2 * skew, leaves ? 20 : 90);
      }
      // Raíces y lianas a lo largo de la pared: marcan la curva que viene.
      for (let k = 0; k < (leaves ? 3 : 8); k++) {
        const s0 = from + random() * (to - from) * 0.7, reach = 700 + 1300 * random(), t0 = 0.1 + 0.8 * random(), sway = 0.05 + 0.06 * random(), thick = (leaves ? 9 : 18) + (leaves ? 10 : 30) * random(), steps = 12;
        const path = Array.from({ length: steps + 1 }, (_, i) => { const s = s0 + (reach * i) / steps; return s > end ? null : sectionAt(track, s, f)(clamp(t0 + sway * Math.sin(i * 0.8 + k), 0.06, 0.94), 6); }).filter((p) => p !== null);
        if (path.length > 3) timber.column(path, path.map((_, i) => thick * Math.max(0.25, Math.sin((Math.PI * (i + 0.6)) / (path.length + 0.2)))), { sides: 6, seed: s0 * 0.01, ribs: 0.12 });
      }
      for (const { s, section } of rings) {
        // Hojas que asoman de la bóveda hacia dentro.
        for (let k = 0; k < (leaves ? 7 : 2); k++) {
          const t = 0.08 + 0.84 * random();
          if (open(s, t)) continue;
          track.sample(track.wrap(s), f);
          hang(timber, section(t, 10 + 40 * random()), 70 + 100 * random(), f);
        }
        if (random() < (leaves ? 0.3 : 0.5)) { const t = 0.3 + 0.4 * random(); if (!open(s, t)) timber.strand(section(t, 0), 50 + 80 * random()); }
        // Por dentro, macizos de hojas en los hombros; por fuera, las copas que lo cubren todo.
        if (leaves && random() < 0.3) { const t = random() < 0.5 ? 0.2 + 0.12 * random() : 0.68 + 0.12 * random(); timber.bough(section(t, 95), 120 + 50 * random(), 95 + 40 * random()); }
        for (let k = 0; k < 2; k++) if (random() < 0.42) { const t = 0.12 + 0.76 * random(), size = 190 + 190 * random(); if (!open(s, t)) timber.bough(section(t, 150 + size * 0.8), size, size * 0.75); }
      }
      group.add(new THREE.Mesh(shell.build(), leafy), timber.build(wood), timber.crown());
    }

    // Las bocas: un marco de copas y dos troncos viejos.
    for (const [s, way] of [[start, -1], [end, 1]] as const) {
      const timber = new Timber(land, seed + 900 + n * 2 + way), section = sectionAt(track, s, f), { forward } = track.sample(track.wrap(s), f).basis, ahead = new Vec3().copy(forward);
      for (let k = 0; k <= 13; k++) { const t = 0.03 + (0.94 * k) / 13, size = 150 + 110 * random(); timber.bough(section(t, size * 0.95 + 20).addScaled(ahead, way * (20 + 60 * random())), size, size * 0.85); }
      for (const side of [0, 1]) {
        const path = Array.from({ length: 9 }, (_, i) => section(side ? 1 - i * 0.07 : i * 0.07, 60 - i * 3).addScaled(ahead, way * 40)), base = path[0];
        timber.column([new Vec3(base.x, Math.min(base.y - 60, heightAt(base.x, base.z) - 60), base.z), ...path], [150, 118, 104, 96, 88, 78, 66, 54, 40, 24], { sides: 10, seed: s * 0.01 + side, ribs: 0.24 });
      }
      for (let k = 0; k < 26; k++) { const t = 0.08 + 0.84 * random(), p = section(t, 6).addScaled(ahead, way * 60 * random()); hang(timber, p, 80 + 110 * random(), track.sample(track.wrap(s), f), new Vec3(0, -0.4, 0).addScaled(ahead, way * 0.6)); }
      group.add(timber.build(wood), timber.crown());
    }

    // Un rayo de luna por cada claro, y su charco de luz en el asfalto.
    for (const at of leaks) {
      track.sample(track.wrap(at), f);
      const top = point(f, 0, CROWN + 260), left = new Vec3().copy(f.basis.left), ahead = new Vec3().copy(f.basis.forward), base = point(f, 0, 12), shape = (h: number, dx: number, dz: number): Vec3 => new Vec3().lerpVectors(base, top, h).addScaled(left, dx).addScaled(ahead, dz);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI + 0.3, x = Math.cos(a), z = Math.sin(a), wide = 250, narrow = 150;
        rays.quad(shape(0, x * wide, z * wide), shape(0, -x * wide, -z * wide), shape(1, -x * narrow, -z * narrow), shape(1, x * narrow, z * narrow), 0xffffff, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
      const cells = 8, reach = 300, spot = (u: number, v: number): Vec3 => point(track.sample(track.wrap(at + (v - 0.5) * 2 * reach), f), (u - 0.5) * 2 * Math.min(reach, f.halfWidth), 3);
      for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
        const u0 = i / cells, u1 = (i + 1) / cells, v0 = j / cells, v1 = (j + 1) / cells;
        pools.quad(spot(u1, v0), spot(u0, v0), spot(u0, v1), spot(u1, v1), 0xffffff, [[u1, v0], [u0, v0], [u0, v1], [u1, v1]]);
      }
    }

    // El hilo de luciérnagas empieza un poco antes de la boca y sigue hasta la salida.
    const line = racingLine(track, start - 500, end + 200), colors = land.fireflies.colors.map((c) => new THREE.Color(c));
    for (let s = start - 500; s < end + 200; s += STREAM.every * (0.5 + random())) {
      const spread = (): number => (random() + random() - 1) * STREAM.spread;
      firefly(point(track.sample(track.wrap(s), f), line(s) + spread() * 1.6, STREAM.height + spread()), colors[0]);
    }
    for (let s = start; s < end; s += LOOSE_EVERY * (0.5 + random())) {
      const section = sectionAt(track, s, f);
      firefly(section(0.06 + 0.88 * random(), -70 - 60 * random()), colors[Math.floor(random() * colors.length)]);
    }
  });

  const tint = 'vec3( 0.62, 0.86, 0.72 )';
  const ray = new THREE.Mesh(rays.build(), livingLight(time, `float side = max( 0.0, 1.0 - abs( vUv.x * 2.0 - 1.0 ) ), dust = 0.55 + 0.75 * drift( vec2( vUv.x * 7.0 + time * 0.13, vUv.y * 6.0 - time * 0.22 ) );
  // Al llegar a él se abre: no deslumbra a quien lo cruza.
  color = ${tint} * 0.034 * side * side * dust * smoothstep( 0.0, 0.2, vUv.y ) * smoothstep( 1.0, 0.7, vUv.y ) * smoothstep( 500.0, 2100.0, length( vToEye ) );`));
  const pool = new THREE.Mesh(pools.build(), livingLight(time, `float away = length( vUv - 0.5 ) * 2.0, leafy = drift( vUv * 9.0 + vec2( sin( time * 0.7 ), cos( time * 0.9 ) ) * 0.3 );
  color = ${tint} * 0.06 * max( 0.0, 1.0 - away ) * ( 0.35 + 1.1 * smoothstep( 0.3, 0.7, leafy ) );`));
  ray.renderOrder = 4;
  pool.renderOrder = 1;
  const swarm = fireflySwarm(spots, tints, phases, 0.42);
  group.add(ray, pool, swarm.group);
  return { group, animate: (seconds, camera) => { time.value = seconds % 3600; swarm.animate(seconds, camera); } };
}
