import * as THREE from 'three';
import { valueNoise } from '../../math/noise';
import { seededRandom } from '../../math/random';
import { Vec3, clamp, lerp } from '../../math/vec3';
import { createFrame } from '../../track/track';
import { createBeacons } from '../cityLife';
import { CANOPY_LAND } from '../jungle/lands';
import { Timber } from '../jungle/timber';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import { HAZE } from './monument';
import type { Monument, MonumentPlan } from './monument';

/** La nave, en planta: atravesada sobre la recta del oeste de Canopy Run (track/canopyCircuit.ts), que pasa justo por donde se partió. */
const NOSE = { x: -10000, z: -2900 } as const;
const STERN = { x: -10000, z: 8800 } as const;
/** Lo que el morro se hunde en la selva, y lo que el eje queda por encima de la calzada donde la cruza. */
const BURIED = -260;
const OVER = 330;
/** Por dónde se partió: caben la calzada y mucho aire a cada lado. Y lo que la mitad de delante se ha torcido. */
const BREAK = [0.435, 0.565] as const;
const TWIST = 0.12;
/** Media sección, de la proa a la popa: ancho y alto. */
const HULL = [[0, 60, 40], [0.06, 330, 170], [0.2, 720, 330], [0.4, 980, 470], [0.62, 1060, 560], [0.86, 1120, 620], [0.94, 1000, 600], [1, 860, 540]] as const;
/** Contorno de la sección: plana por abajo, con pantoque, y un lomo por arriba. */
const OUTLINE = [[0, 1], [0.34, 0.94], [0.52, 0.66], [0.9, 0.42], [1, 0.1], [0.94, -0.2], [0.62, -0.62], [0.24, -0.78], [0, -0.8]] as const;
const STATIONS = 60;
const PLATES = [0x5c6468, 0x4e5458, 0x6c726e, 0x454c52, 0x747468];
const RUST = 0x7a4a2c;
const RIB = 0x33383c;
const patches = valueNoise(1301), burns = valueNoise(1302);

const size = (t: number): readonly [number, number] => {
  let k = 0;
  while (k < HULL.length - 2 && HULL[k + 1][0] < t) k++;
  const [t0, w0, h0] = HULL[k], [t1, w1, h1] = HULL[k + 1], v = clamp((t - t0) / (t1 - t0), 0, 1);
  return [lerp(w0, w1, v), lerp(h0, h1, v)];
};

/** ¿Cabe ahí un árbol de ese radio? Bajo la popa, que está muy alta, solo sobran los gigantes. */
function clear(x: number, z: number, radius: number): boolean {
  const dx = STERN.x - NOSE.x, dz = STERN.z - NOSE.z, t = clamp(((x - NOSE.x) * dx + (z - NOSE.z) * dz) / (dx * dx + dz * dz), 0, 1), away = Math.hypot(NOSE.x + dx * t - x, NOSE.z + dz * t - z);
  return away > 1050 + radius * 0.7 || (t > BREAK[0] && radius < 420) || (t < BREAK[0] && away > size(t)[0] * 0.72 + radius * 0.4 && radius < 420);
}

/** Un carguero de las estrellas que cayó hace siglos: la selva se lo ha ido quedando, y aún le parpadea alguna luz. Diseño propio. */
export const WRECK: MonumentPlan = {
  land: { ...CANOPY_LAND, clear },
  raise(track, _ground, heightAt): Monument {
    const group = new THREE.Group(), solid = new MeshBuilder(), glow = new MeshBuilder(), green = new Timber(CANOPY_LAND, 95), random = seededRandom(1303), tone = new THREE.Color(), beacons: THREE.Vector3[] = [];
    const cross = createFrame();
    let s = 0.72 * track.length;
    while (track.sample(s, cross).pos.x > NOSE.x && s < 0.78 * track.length) s += 20;
    const low = heightAt(NOSE.x, NOSE.z) + BURIED, high = low + (cross.pos.y + OVER - low) / ((cross.pos.z - NOSE.z) / (STERN.z - NOSE.z)), forward = new Vec3(NOSE.x - STERN.x, low - high, NOSE.z - STERN.z), long = forward.length();
    forward.normalize();
    const right = new Vec3().crossVectors(forward, new Vec3(0, 1, 0)).normalize(), up = new Vec3().crossVectors(right, forward);
    /** Punto del casco: `t` de proa a popa, `a` y `b` en medias secciones. La mitad de delante cuelga torcida. */
    const at = (t: number, a: number, b: number): Vec3 => {
      const front = t < BREAK[0] + 0.02, roll = front ? TWIST : 0.05, sag = front ? -230 * (t / BREAK[0]) ** 2 : 0, c = Math.cos(roll), s = Math.sin(roll), x = a * c - b * s, y = a * s + b * c;
      return new Vec3(NOSE.x, low, NOSE.z).addScaled(forward, -t * long).addScaled(right, x + (front ? 160 * (t / BREAK[0]) ** 2 : 0)).addScaled(up, y + sag);
    };
    const rim: ReadonlyArray<readonly [number, number]> = [...OUTLINE, ...[...OUTLINE].slice(1, -1).reverse().map(([a, b]) => [-a, b] as const)], sides = rim.length;
    const section = (t: number, k: number, grow = 1): Vec3 => { const [w, h] = size(t), [a, b] = rim[(k + sides) % sides]; return at(t, a * w * grow, b * h * grow); };

    for (let i = 0; i < STATIONS; i++) {
      const t0 = i / STATIONS, t1 = (i + 1) / STATIONS, open = t0 >= BREAK[0] && t1 <= BREAK[1] + 0.001;
      for (let k = 0; k < sides; k++) {
        const hole = burns(i * 0.42, k * 0.6 + 3), near = Math.min(Math.abs(t0 - BREAK[0]), Math.abs(t1 - BREAK[1]));
        // Junto a la rotura faltan casi todas las planchas; en el resto, alguna suelta.
        if (open || hole > 0.8 || hole + 0.06 / (0.02 + near) > 1.62) continue;
        const stain = patches(i * 0.5, k * 0.45), [a, b, c, d] = [section(t0, k), section(t0, k + 1), section(t1, k + 1), section(t1, k)];
        tone.set(PLATES[Math.floor(random() * PLATES.length)]).lerp(new THREE.Color(RUST), 0.75 * clamp(stain * 2 - 0.9, 0, 1)).multiplyScalar(0.8 + 0.35 * random());
        // Por arriba, verde: siglos de hojas encima.
        const top = rim[k][1] > 0.35 && rim[(k + 1) % sides][1] > 0.35;
        if (top) tone.lerp(new THREE.Color(CANOPY_LAND.soil.grass), 0.35 + 0.5 * burns(i * 0.3 + 9, k * 0.5));
        solid.quad(b, a, d, c, tone.getHex());
        if (top && random() < 0.4) green.tuft(new Vec3().lerpVectors(a, c, random()), 90 + 110 * random());
        // Filas de portillas; casi todas, apagadas para siempre.
        if (!top && rim[k][1] < 0.5 && rim[k][1] > -0.3 && i > 6 && i < 56 && i % 2 === 0) for (let n = 0; n < 5; n++) {
          const v = 0.12 + n * 0.17, p = (dv: number, dh: number): Vec3 => new Vec3().lerpVectors(new Vec3().lerpVectors(a, d, v + dv), new Vec3().lerpVectors(b, c, v + dv), 0.5 + dh).addScaled(new Vec3().subVectors(a, at((t0 + t1) / 2, 0, 0)).normalize(), 6);
          const lit = random() < 0.13;
          (lit ? glow : solid).quad(p(0, -0.07), p(0.09, -0.07), p(0.09, 0.07), p(0, 0.07), lit ? 0xffd08a : 0x15191c);
        }
      }
      // Cuadernas: por dentro de toda la nave, y a la vista donde se rompió.
      if (i % 3 === 0 || open) for (let k = 0; k < sides; k++) {
        const bent = open ? 0.86 + 0.16 * burns(i, k) : 0.95;
        // Sobre la calzada solo quedan los lomos de algunas cuadernas, muy por encima de las naves.
        if (open && (rim[k][1] < 0.6 || rim[(k + 1) % sides][1] < 0.6 || burns(i * 2.1 + 5, 3) > 0.62)) continue;
        const a = section(t0, k, bent), b = section(t0, k + 1, bent), c = section(t0, k + 1, bent - 0.1), d = section(t0, k, bent - 0.1), e = section(t0 + 0.006, k, bent), f = section(t0 + 0.006, k + 1, bent);
        solid.quad(a, b, c, d, RIB); solid.quad(b, a, e, f, RIB);
      }
    }
    // El espinazo aguantó: une las dos mitades por lo más alto.
    for (let i = Math.round(BREAK[0] * STATIONS); i < Math.round(BREAK[1] * STATIONS); i++) {
      const p = (t: number, a: number, b: number): Vec3 => { const [, h] = size(t); return at(t, a, h * 0.97 + b); };
      solid.box((x, y, z) => p((i + z) / STATIONS, (x - 0.5) * 130, y ? 0 : -70), i % 2 ? RIB : 0x40464a);
    }
    // Cubiertas, a la vista en los dos labios de la rotura.
    for (const [t0, t1] of [[BREAK[0] - 0.09, BREAK[0] + 0.012], [BREAK[1] - 0.012, BREAK[1] + 0.09]] as const) for (const level of [-0.45, -0.1, 0.25, 0.55]) {
      const [w, h] = size(t0), wide = w * (level > 0.4 ? 0.5 : 0.84), p = (t: number, a: number, dy: number): Vec3 => at(t, a, level * h + dy);
      solid.box((x, y, z) => p(z ? t1 : t0, (x - 0.5) * 2 * wide, y ? 22 : 0), 0x3c4448, 0x4a5254);
      for (let n = 0; n < 5; n++) if (random() < 0.5) glow.box((x, y, z) => p((z ? 0.008 : 0) + lerp(t0, t1, 0.4), lerp(-wide, wide, (n + 0.5) / 5) + (x - 0.5) * 90, y ? -8 : -20), random() < 0.5 ? 0xff9a4a : 0x8fe0ff);
    }

    // Torre de mando, con su aleta partida.
    const tower = (t0: number, t1: number, w0: number, w1: number, h0: number, h1: number, color: number): void => { const [, h] = size(t0); solid.box((x, y, z) => at((z ? t1 : t0) + (y ? 0.012 : 0), (x - 0.5) * (y ? w1 : w0), h + (y ? h1 : h0)), color); };
    tower(0.7, 0.86, 760, 560, -60, 330, 0x586064); tower(0.735, 0.83, 500, 380, 320, 640, 0x646c6e); tower(0.76, 0.8, 1240, 1180, 520, 610, 0x4c5458); tower(0.79, 0.82, 70, 46, 630, 1500, 0x5a6264); tower(0.8, 0.83, 640, 40, 1180, 1240, 0x4c5458);
    for (let n = 0; n < 7; n++) if (n !== 2 && n !== 5) { const [, h] = size(0.735); glow.box((x, y, z) => at(0.7335 + (z ? 0.0015 : 0) + (y ? 0.001 : 0), (n - 3) * 62 + (x - 0.5) * 40, h + (y ? 560 : 510)), 0xffe0a0); }
    for (const [t, a, b] of [[0.82, 0, 1530], [0.78, 620, 640], [0.78, -620, 640]] as const) { const [, h] = size(t), p = at(t, a, h + b); beacons.push(new THREE.Vector3(p.x, p.y, p.z)); }

    // Toberas: tres campanas grandes, una de ellas rota.
    for (const [a, b, r] of [[0, 60, 330], [-560, -40, 250], [560, -40, 250]] as const) for (let k = 0; k < 14; k++) {
      const p = (q: number, t: number, radius: number): Vec3 => at(t, a + Math.cos((q / 14) * Math.PI * 2) * radius, b + Math.sin((q / 14) * Math.PI * 2) * radius);
      if (a > 0 && k > 1 && k < 5) continue;
      solid.quad(p(k, 0.985, r * 0.62), p(k + 1, 0.985, r * 0.62), p(k + 1, 1.045, r), p(k, 1.045, r), k % 2 ? 0x3a3e42 : 0x464b4e);
      solid.quad(p(k + 1, 0.99, r * 0.5), p(k, 0.99, r * 0.5), p(k, 1.045, r * 0.94), p(k + 1, 1.045, r * 0.94), 0x1c1e20);
      solid.tri(p(k, 0.992, r * 0.52), p(k + 1, 0.992, r * 0.52), at(0.992, a, b), 0x0e1012);
    }
    // El mamparo de popa.
    for (let k = 0; k < sides; k++) solid.tri(section(1, k), section(1, k + 1), at(1, 0, 0), 0x31363a);

    // Lo que ha crecido encima: copas en el lomo y lianas por los costados.
    for (let n = 0; n < 15; n++) {
      const t = 0.1 + 0.82 * ((n + random() * 0.8) / 15), [w, h] = size(t);
      if (t > BREAK[0] - 0.03 && t < BREAK[1] + 0.03 || t > 0.68 && t < 0.87) continue;
      const wide = 170 + 190 * random();
      green.bough(at(t, (random() - 0.5) * w * 0.7, h + wide * 0.35), wide, wide * 0.62);
    }
    for (let n = 0; n < 60; n++) {
      const t = 0.12 + 0.86 * random(), [w, h] = size(t), side = random() < 0.5 ? 1 : -1, from = at(t, side * w * 1.005, h * 0.12), drop = 200 + 700 * random(), wide = 5 + 5 * random();
      const p = (dx: number, dy: number): Vec3 => new Vec3().copy(from).addScaled(forward, dx).addScaled(new Vec3(0, 1, 0), -dy).addScaled(right, side * 10);
      if (t > BREAK[0] - 0.01 && t < BREAK[1] + 0.01) continue;
      solid.quad(p(-wide, 0), p(wide, 0), p(wide * 0.4, drop), p(-wide * 0.4, drop), tone.set(CANOPY_LAND.foliage.light).multiplyScalar(0.35 + 0.4 * random()).getHex());
    }

    const hull = mixedMaterial({ side: THREE.DoubleSide }), blink = createBeacons(beacons), leaves = green.crown();
    hull.defines = { HAZE };
    group.add(new THREE.Mesh(solid.build({ glow }), hull), leaves, new THREE.Mesh(green.solid.build(), hull), blink.group);
    return { group, animate: (seconds) => blink.animate(seconds) };
  },
};
