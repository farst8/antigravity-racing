import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { Vec3 } from '../math/vec3';
import type { Landmark } from '../track/landmarks';
import type { Track, TrackFrame } from '../track/track';
import { createFrame, isClosedSection, isSteep } from '../track/track';
import { createFlashes } from './cityLife';
import { TrackClearance } from './clearance';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import type { Theme } from './palette';
import { SLAB_DEPTH, WALL_HEIGHT, WALL_WIDTH, point, roadHalf } from './roadShape';
import { crowdTexture, glowTexture, tickerTexture } from './textures';
import { LIGHT_BLENDING } from './wetRoad';

export interface TrackDetail { readonly group: THREE.Group; animate(seconds: number): void }

const STEEL = 0x2c333f;
const DARK = 0x171b23;
const RUST = 0x4a342a;
const SODIUM = 0xffa648;
const TEAL = 0x59dff0;
const BAY = 200;
const LAMP_SPACING = 640;
const LAMP_MIN_HALF = 120;
const LAMP_HEIGHT = 205;
const TICKER_HEIGHT = 30;
const TICKER_TILE = 1250;
const TICKER_FROM = 1000;
const TICKER_TO = 2600;
/** Tramos de pista por malla, para descartar lo que no se ve. */
const CHUNKS = 14;

interface Chunk { readonly solid: MeshBuilder; readonly glow: MeshBuilder; readonly light: MeshBuilder; readonly pools: MeshBuilder; readonly ticker: MeshBuilder; readonly crowd: MeshBuilder }

/** Estructura, alumbrado, paneles, gradas y bocas del tubo: todo lo que viste la pista sin tocar su superficie. */
class TrackDresser {
  readonly flashes: THREE.Vector3[] = [];
  readonly chunks: readonly Chunk[] = Array.from({ length: CHUNKS }, () => ({
    solid: new MeshBuilder(), glow: new MeshBuilder(), light: new MeshBuilder(), pools: new MeshBuilder(), ticker: new MeshBuilder(), crowd: new MeshBuilder(),
  }));
  private readonly a = createFrame();
  private readonly b = createFrame();
  private readonly random = seededRandom(515);
  private readonly clearance: TrackClearance;

  constructor(private readonly track: Track, private readonly landmarks: readonly Landmark[]) { this.clearance = new TrackClearance(track); }

  chunk(s: number): Chunk { return this.chunks[Math.min(CHUNKS - 1, Math.floor((this.track.wrap(s) / this.track.length) * CHUNKS))]; }

  /** Viga recta de canto `t` entre dos puntos. */
  private beam(m: MeshBuilder, from: Vec3, to: Vec3, t: number, color: number): void {
    const axis = new Vec3().subVectors(to, from).normalize();
    const side = new Vec3().crossVectors(axis, Math.abs(axis.y) > 0.9 ? new Vec3(1, 0, 0) : new Vec3(0, 1, 0)).normalize(), up = new Vec3().crossVectors(side, axis);
    m.box((i, j, k) => new Vec3().copy(k ? from : to).addScaled(side, (i - 0.5) * t).addScaled(up, (j - 0.5) * t), color);
  }

  /** Celosía bajo la losa, tuberías por el canto y luces de servicio. */
  truss(): void {
    const { track, a, b } = this, bays = Math.round(track.length / BAY), ds = track.length / bays;
    for (let i = 0; i < bays; i++) {
      const s = i * ds;
      track.sample(s, a); track.sample(s + ds, b);
      if (Math.abs(a.bend) > 0.4 || Math.abs(b.bend) > 0.4 || track.gapAhead(s, ds)) continue;
      const wa = roadHalf(track, s, a) + WALL_WIDTH - 6, wb = roadHalf(track, s + ds, b) + WALL_WIDTH - 6, { solid, glow } = this.chunk(s);
      for (const side of [1, -1]) {
        const top = [point(a, side * wa, -SLAB_DEPTH), point(b, side * wb, -SLAB_DEPTH)] as const;
        const low = [point(a, side * (wa - 34), -SLAB_DEPTH - 74), point(b, side * (wb - 34), -SLAB_DEPTH - 74)] as const;
        this.beam(solid, low[0], low[1], 15, STEEL);
        this.beam(solid, top[0], low[0], 11, STEEL);
        this.beam(solid, i % 2 ? top[0] : low[0], i % 2 ? low[1] : top[1], 9, DARK);
        // Dos conducciones por el canto de la losa.
        this.beam(solid, point(a, side * (wa + 22), -18), point(b, side * (wb + 22), -18), 11, side > 0 ? RUST : STEEL);
        this.beam(solid, point(a, side * (wa + 21), -33), point(b, side * (wb + 21), -33), 7, DARK);
        if (i % 3 === 0) this.beam(glow, point(a, side * (wa - 34), -SLAB_DEPTH - 84), point(a, side * (wa - 60), -SLAB_DEPTH - 84), 8, side > 0 ? SODIUM : TEAL);
      }
      if (i % 2 === 0) {
        this.beam(solid, point(a, wa - 34, -SLAB_DEPTH - 74), point(a, -wa + 34, -SLAB_DEPTH - 74), 11, STEEL);
        this.beam(solid, point(a, wa - 34, -SLAB_DEPTH - 74), point(b, -wb + 34, -SLAB_DEPTH - 74), 7, DARK);
      }
    }
  }

  /** Farolas de brazo curvo, alternas, con su haz en la bruma y su charco de luz sobre el asfalto. */
  lamps(): void {
    const { track, a, b } = this, count = Math.floor(track.length / LAMP_SPACING);
    for (let i = 0; i < count; i++) {
      const s = ((i + 0.5) * track.length) / count, side = i % 2 ? 1 : -1;
      track.sample(s, a); track.sample(s + 8, b);
      if (Math.abs(a.bend) > 0.15 || track.isCovered(s) || track.isGap(s) || this.landmarks.some((l) => Math.abs(l.s - s) < (l.kind === 'portal' ? 420 : 130)) || track.isLoop(s) || s < 260 || track.length - s < 200) continue;
      const w = roadHalf(track, s, a);
      // En una pista más estrecha que su brazo, la lámpara colgaría sobre el medio y el haz taparía a las naves.
      if (w < LAMP_MIN_HALF) continue;
      const { solid, glow, light, pools } = this.chunk(s), color = i % 5 === 4 ? TEAL : SODIUM;
      const at = (inward: number, height: number): Vec3 => point(a, side * (w + WALL_WIDTH + 12 - inward), height);
      if ([at(0, 0), at(0, LAMP_HEIGHT / 2), at(20, LAMP_HEIGHT), at(112, LAMP_HEIGHT)].some((p) => this.clearance.blocks(p, s))) continue;
      this.beam(solid, at(0, -SLAB_DEPTH), at(0, LAMP_HEIGHT - 50), 11, STEEL);
      this.beam(solid, at(-3, -10), at(-3, 60), 19, DARK);
      this.beam(solid, at(0, LAMP_HEIGHT - 52), at(34, LAMP_HEIGHT - 8), 9, STEEL);
      this.beam(solid, at(33, LAMP_HEIGHT - 9), at(112, LAMP_HEIGHT), 8, STEEL);
      this.beam(solid, at(74, LAMP_HEIGHT + 2), at(124, LAMP_HEIGHT + 4), 15, DARK);
      this.beam(glow, at(78, LAMP_HEIGHT - 6), at(120, LAMP_HEIGHT - 4), 8, color);
      this.beam(glow, at(-10, 34), at(-10, 46), 5, 0xff4a34);
      // Haz: un velo que nace en la lámpara y se apaga antes de tocar el suelo.
      const dim = new THREE.Color(color).multiplyScalar(0.22).getHex();
// Haz de luz: brilla en el eje y se apaga hacia los bordes y hacia el suelo.
      const lampAxis = at(99, LAMP_HEIGHT - 8), foot = at(99, 8);
      for (const [top, bottom] of [[82, 0], [116, 198]] as const) {
        light.vertex(at(top, LAMP_HEIGHT - 8), 0); light.vertex(lampAxis, dim); light.vertex(foot, 0);
        light.vertex(at(top, LAMP_HEIGHT - 8), 0); light.vertex(foot, 0); light.vertex(at(bottom, 8), 0);
      }
      const pool = (across: number, along: number): Vec3 => {
        track.sample(s + along, b);
        return point(b, side * (w - 86) + across, 1.9);
      };
      const wash = new THREE.Color(color).multiplyScalar(0.36).getHex();
      for (const [z0, z1] of [[-250, 0], [0, 250]] as const) {
        const v0 = z0 / 500 + 0.5, v1 = z1 / 500 + 0.5;
        pools.quad(pool(150, z0), pool(-150, z0), pool(-150, z1), pool(150, z1), wash, [[0, v0], [1, v0], [1, v1], [0, v1]]);
      }
    }
  }

  /** Panel LED sobre la barrera izquierda, solo en la recta de salida. */
  ticker(): void {
    const { track, a, b } = this, step = 50, y0 = WALL_HEIGHT + 4, y1 = y0 + TICKER_HEIGHT;
    for (let s = TICKER_FROM; s < TICKER_TO; s += step) {
      track.sample(s, a); track.sample(s + step, b);
      if (Math.abs(a.bend) > 0.15 || Math.abs(b.bend) > 0.15 || track.isOpen(s - 200) || track.isOpen(s + 250) || track.isCovered(s) || track.gapAhead(s, step) || Number.isFinite(track.wallTop(s)) && track.wallTop(s) > y1) continue;
      const { ticker, solid } = this.chunk(s), wa = roadHalf(track, s, a) + 10, wb = roadHalf(track, s + step, b) + 10;
      const u0 = s / TICKER_TILE, u1 = (s + step) / TICKER_TILE;
      ticker.quad(point(a, wa, y0), point(b, wb, y0), point(b, wb + 5, y1), point(a, wa + 5, y1), 0xffffff, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
      solid.box((x, y, z) => point(z ? a : b, (z ? wa : wb) + (x ? 14 : 6), y ? y1 + 4 : y0 - 4), DARK);
    }
  }

  /** Gradas cubiertas a los dos lados de la recta de meta. */
  stands(from: number, to: number): void {
    const { track, a, b, random } = this, bay = 230, rows = 6;
    for (let s = from, i = 0; s < to; s += bay, i++) {
      if (i % 5 === 4) continue;
      for (const side of [1, -1]) {
        track.sample(s, a); track.sample(s + bay - 14, b);
        // En una pista del cartucho no se sabe qué hay alrededor de la meta: solo se ponen donde es carretera, y al aire libre.
        if (Math.abs(a.bend) > 0.15 || Math.abs(b.bend) > 0.15 || isSteep(a.basis.up) || track.isCovered(s) || track.gapAhead(s, bay)) continue;
        const { solid, glow, crowd } = this.chunk(s), base = Math.max(roadHalf(track, s, a), roadHalf(track, s + bay, b)) + WALL_WIDTH + 26;
        const p = (z: number, out: number, y: number): Vec3 => point(z ? b : a, side * (base + out), y);
        /** Cuatro esquinas orientadas hacia la pista en cualquiera de los lados. */
        const face = (m: MeshBuilder, o0: number, y0: number, o1: number, y1: number, color: number, uv?: readonly [number, number]): void => {
          const [q0, q1, q2, q3] = side > 0 ? [p(0, o0, y0), p(1, o0, y0), p(1, o1, y1), p(0, o1, y1)] : [p(1, o0, y0), p(0, o0, y0), p(0, o1, y1), p(1, o1, y1)];
          m.quad(q0, q1, q2, q3, color, uv && [[uv[0], 0], [uv[1], 0], [uv[1], 1], [uv[0], 1]]);
        };
        if ([0, 1].some((z) => [0, 100, rows * 32].some((out) => [0, 120, 300].some((y) => this.clearance.blocks(p(z, out, y), s))))) continue;
        face(solid, 0, -SLAB_DEPTH, 0, 44, STEEL);
        for (let r = 0; r < rows; r++) {
          const out = r * 32, y = 44 + r * 24, u = random();
          face(crowd, out, y, out + 6, y + 24, 0xffffff, [u, u + 0.42]);
          face(solid, out + 6, y + 24, out + 32, y + 24, DARK);
        }
        for (let k = 0; k < 2; k++) {
          const spot = p(0, 0, 0).addScaled(new Vec3().subVectors(p(1, 0, 0), p(0, 0, 0)), random()), r = Math.floor(random() * rows);
          const lift = new Vec3().subVectors(p(0, r * 32, 58 + r * 24), p(0, 0, 0));
          this.flashes.push(new THREE.Vector3(spot.x + lift.x, spot.y + lift.y, spot.z + lift.z));
        }
        const back = rows * 32, high = 44 + rows * 24;
        solid.box((x, y, z) => p(side > 0 ? 1 - z : z, x ? back + 10 : back, y ? high + 108 : -SLAB_DEPTH - 60), STEEL);
        // Marquesina con focos en el canto.
        solid.box((x, y, z) => p(side > 0 ? 1 - z : z, x ? back + 10 : 18, (y ? 10 : 0) + high + (x ? 98 : 122)), DARK, STEEL);
        face(glow, 17, high + 124, 17, high + 130, i % 2 ? SODIUM : TEAL);
        for (const z of [0, 1]) this.beam(solid, p(z, back - 4, high), p(z, 40, high + 118), 7, STEEL);
        face(glow, -1, 30, -1, 38, side > 0 ? 0xffc61a : 0x19d3e6);
        this.beam(solid, p(0, 90, -SLAB_DEPTH), p(0, 0, -SLAB_DEPTH - 130), 13, STEEL);
        this.beam(solid, p(0, back, -SLAB_DEPTH - 50), p(0, 0, -SLAB_DEPTH - 130), 13, STEEL);
      }
    }
  }

  /** Costillas por fuera del tubo y tres aros encajados en cada boca. */
  tube(): void {
    const { track, a } = this, step = 25;
    let inside = false, last = -Infinity;
    for (let s = 0; s < track.length; s += step) {
      track.sample(s, a);
      const closed = a.bend > 0 && isClosedSection(a.bend);
      if (closed !== inside) {
        const outward = closed ? -1 : 1;
        for (let k = 0; k < 3; k++) this.ring(s + outward * k * 95, 26 + k * 44, 52, [SODIUM, 0xff4a34, TEAL][k], 30);
        inside = closed;
        last = s;
      } else if (closed && s - last > 430) {
        this.ring(s, 14, 26, SODIUM, 20);
        last = s;
      }
    }
  }

  /** Aro alrededor de la sección, separado `gap` del tubo. */
  private ring(s: number, gap: number, thick: number, color: number, sides: number): void {
    const { track, a, b } = this, { solid, glow } = this.chunk(s);
    track.sample(s, a); track.sample(s + thick * 0.8, b);
    const radius = a.halfWidth / Math.max(a.bend / 2, 2.6), angle = (i: number): number => (i / sides) * Math.PI * 2;
    const p = (f: TrackFrame, i: number, r: number): Vec3 => new Vec3().copy(f.pos)
      .addScaled(f.basis.up, radius - Math.cos(angle(i)) * (radius + r)).addScaled(f.basis.left, Math.sin(angle(i)) * (radius + r));
    for (let i = 0; i < sides; i++) {
      solid.box((x, y, z) => p(z ? a : b, i + (x ? 0 : 1), gap + (y ? thick : 0)), i % 2 ? STEEL : DARK);
      if (i % 3 !== 2) glow.quad(p(a, i + 0.12, gap + thick * 0.42), p(a, i + 0.88, gap + thick * 0.42), p(a, i + 0.88, gap + thick * 0.62), p(a, i + 0.12, gap + thick * 0.62), color);
    }
  }
}

export function createTrackDetail(track: Track, course: string, theme: Theme, landmarks: readonly Landmark[]): TrackDetail {
  const group = new THREE.Group();
  if (!theme.smog) return { group, animate: () => undefined };
  const dresser = new TrackDresser(track, landmarks);
  dresser.truss();
  dresser.lamps();
  dresser.ticker();
  dresser.stands(-1700, 900);
  dresser.tube();

  const add = { transparent: true, ...LIGHT_BLENDING, depthWrite: false, fog: false } as const;
  const ticker = tickerTexture(course);
  const materials = {
    solid: mixedMaterial({ side: THREE.DoubleSide }),
    light: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true, ...add }),
    pools: new THREE.MeshBasicMaterial({ vertexColors: true, map: glowTexture(), ...add }),
    ticker: new THREE.MeshBasicMaterial({ map: ticker }),
    crowd: new THREE.MeshBasicMaterial({ map: crowdTexture() }),
  };
  for (const chunk of dresser.chunks) {
    for (const name of Object.keys(materials) as Array<keyof typeof materials>) {
      if (!chunk[name].isEmpty) group.add(new THREE.Mesh(chunk[name].build(name === 'solid' ? { glow: chunk.glow } : {}), materials[name]));
    }
  }
  const flashes = createFlashes(dresser.flashes);
  group.add(flashes.group);
  return {
    group,
    animate(seconds) {
      ticker.offset.x = (seconds * 0.16) % 1;
      flashes.animate(seconds);
    },
  };
}
