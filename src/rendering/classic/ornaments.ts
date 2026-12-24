import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { Vec3 } from '../../math/vec3';
import type { Ornament } from '../../original/layout';
import type { Track } from '../../track/track';
import { createFrame } from '../../track/track';
import { TrackClearance } from '../clearance';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import { point, roadHalf } from '../roadShape';
import { BILLBOARD_COUNT, billboardTexture, gantryTexture } from '../textures';
import type { TrackDetail } from '../trackDetail';
import type { ClassicLook } from './look';
import { CLASSIC_SKIES, CLASSIC_VENUES } from './look';

/** Altura del suelo del original, en las unidades de sus trazados (background.c, relativeEyeHeight). El nuestro puede quedar más abajo. */
const FLOOR = -750;
/** Lo que se apartan los edificios del borde de la pista (course_gadgets.c, Course_TallBuildingsInit), y los carteles (Course_SignsInit). */
const BUILDING_ASIDE = 500;
const SIGN_ASIDE = 58;
const STEEL = 0x5a6470, DARK = 0x20262e, PALE = 0xb8c2cc;

type At = (x: number, y: number, z: number) => Vec3;

/** Puertas, edificios y carteles, donde los pone el original y con su tamaño (los vértices de course_track_gfx). El dibujo es nuestro. */
class Dresser {
  readonly solid = new MeshBuilder();
  readonly glow = new MeshBuilder();
  readonly ads = new MeshBuilder();
  readonly title = new MeshBuilder();
  private readonly f = createFrame();
  private readonly clearance: TrackClearance;
  private ad = 0;
  private readonly random = seededRandom(640);

  constructor(private readonly track: Track, private readonly tint: number, private readonly night: boolean) { this.clearance = new TrackClearance(track); }

  /** Caja entre dos esquinas. */
  private box(at: At, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, lit = false): void {
    (lit ? this.glow : this.solid).box((i, j, k) => at(i ? x1 : x0, j ? y1 : y0, k ? z0 : z1), color);
  }
  /** Viga de canto `t` entre dos puntos del plano de una puerta. */
  private beam(at: At, x0: number, y0: number, x1: number, y1: number, t: number, z0: number, z1: number, color: number, lit = false): void {
    const long = Math.hypot(x1 - x0, y1 - y0), nx = (-(y1 - y0) / long) * t, ny = ((x1 - x0) / long) * t;
    (lit ? this.glow : this.solid).box((i, j, k) => at((i ? x1 : x0) + (j ? nx : 0), (i ? y1 : y0) + (j ? ny : 0), k ? z0 : z1), color);
  }

  /** Marco alrededor de la calzada: cuadrado, de seis lados o el de la salida. */
  gate(s: number, kind: 'square' | 'start' | 'hexagon'): void {
    const { track, f, tint } = this;
    track.sample(s, f);
    const w = roadHalf(track, s, f), at: At = (x, y, z) => point(f, x, y).addScaled(f.basis.forward, z), k = (2 * f.halfWidth + 165) / 120;
    if (kind === 'square') {
      const x = Math.max(w + 74, 64 * k), high = Math.max(230, 43 * k), deep = 46;
      for (const side of [1, -1]) {
        const l = side > 0 ? x : -x - 44;
        this.box(at, l, -90, -deep, l + 44, high, deep, STEEL);
        for (let y = -60; y < high - 50; y += 62) this.box(at, l - 5, y, -deep - 5, l + 49, y + 26, deep + 5, y % 124 ? DARK : PALE);
        for (let y = 24; y < high - 40; y += 62) this.box(at, side > 0 ? l - 7 : l + 44, y, -16, side > 0 ? l : l + 51, y + 34, 16, tint, true);
      }
      this.box(at, -x - 44, high, -deep, x + 44, high + 46, deep, STEEL);
      this.box(at, -x - 54, high + 46, -deep - 8, x + 54, high + 58, deep + 8, PALE);
      this.box(at, -x - 44, -112, -deep, x + 44, -92, deep, DARK);
      for (let i = -4; i <= 4; i++) this.box(at, (i * x) / 4.6 - 26, high + 12, -deep - 6, (i * x) / 4.6 + 26, high + 32, deep + 6, i % 2 ? tint : 0xfff6e0, true);
    } else if (kind === 'hexagon') {
      const x = Math.max(w + 120, 102 * k * 0.72), high = Math.max(290, 62 * k * 0.72), low = -0.3 * high, deep = 150;
      const shape = [[x, high * 0.12], [x * 0.62, high], [-x * 0.62, high], [-x, high * 0.12], [-x * 0.62, low], [x * 0.62, low]] as const;
      shape.forEach(([x0, y0], i) => {
        const [x1, y1] = shape[(i + 1) % shape.length];
        this.beam(at, x0, y0, x1, y1, -40, -deep, deep, i % 2 ? STEEL : PALE);
        for (const z of [-deep - 6, deep + 6]) this.beam(at, x0 * 0.98, y0 * 0.98, x1 * 0.98, y1 * 0.98, -12, z - 4, z + 4, tint, true);
      });
    } else {
      const x = w + 92, high = 235, top = x * 0.72, deep = 44;
      for (const side of [1, -1]) {
        this.beam(at, side * (x + 34), -70, side * top, high, side * -44, -deep, deep, STEEL);
        this.beam(at, side * (x + 30), -60, side * (top + 2), high - 8, side * -10, -deep - 6, deep + 6, tint, true);
        this.box(at, side * (x + 34) - 46, -96, -deep - 26, side * (x + 34) + 46, -58, deep + 26, DARK);
      }
      this.box(at, -top - 40, high, -deep, top + 40, high + 96, deep, DARK);
      this.box(at, -top - 56, high + 96, -deep - 10, top + 56, high + 110, deep + 10, PALE);
      this.box(at, -top - 56, high - 12, -deep - 10, top + 56, high, deep + 10, PALE);
      for (const z of [-1, 1]) {
        const p = (u: number, y: number): Vec3 => at(z < 0 ? u : -u, y, z * (deep + 2));
        this.title.quad(p(top + 20, high + 4), p(-top - 20, high + 4), p(-top - 20, high + 92), p(top + 20, high + 92), 0xffffff, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
      for (let i = -2; i <= 2; i++) this.box(at, i * 60 - 18, high - 46, -deep - 4, i * 60 + 18, high - 18, deep + 4, i % 2 ? 0xffe23c : 0x6cff8c, true);
    }
  }

  /** Edificio de pie en el suelo, girado como la pista. @returns si cabe sin tocar otro tramo */
  building(s: number, side: number, kind: 'tall' | 'short' | 'spire' | 'crag' | 'gold'): void {
    const { track, f, clearance, random, night } = this;
    track.sample(s, f);
    const turn = new Vec3(f.basis.forward.x, 0, f.basis.forward.z), flat = Math.hypot(turn.x, turn.z);
    if (flat < 0.01) turn.set(1, 0, 0); else turn.scale(1 / flat);
    const left = new Vec3(turn.z, 0, -turn.x), away = side * (f.halfWidth + BUILDING_ASIDE), { ground } = track;
    const at: At = (x, y, z) => new Vec3(f.pos.x, y, f.pos.z).addScaled(left, away + x).addScaled(turn, z);
    const high = { tall: 2400, short: 1200, spire: 1350, crag: 1250, gold: 1750 }[kind], half = kind === 'gold' ? 250 : 300, roof = FLOOR + high, lit = night ? 0xffc860 : 0xfff0c0;
    // Donde otro tramo pasa por medio, no cabe: en el original lo atravesaría.
    for (let y = ground; y < roof; y += 110) for (const [x, z] of [[-half, -half], [half, -half], [half, half], [-half, half], [0, 0], [half, 0], [-half, 0]] as const) if (clearance.blocks(at(x, y, z))) return;
    if (kind === 'crag') {
      // Peñasco: capas cada vez más estrechas, a golpes.
      const layers = 9, sides = 9, ring = Array.from({ length: layers + 1 }, (_, i) => Array.from({ length: sides }, (_, n) => {
        const t = i / layers, r = half * (1.15 - 0.98 * t) * (0.78 + random() * 0.44), a = (n / sides) * Math.PI * 2;
        return at(Math.cos(a) * r + t * 90, ground + (roof - ground) * Math.min(1, t * (0.94 + random() * 0.1)), Math.sin(a) * r);
      }));
      for (let i = 0; i < layers; i++) for (let n = 0; n < sides; n++) {
        const m = (n + 1) % sides, tone = i > 5 ? [0x5c7a3a, 0x4a6a30, 0x6e8a48][(n + i) % 3] : [0x7a5c40, 0x68503a, 0x8a6a48][(n * 2 + i) % 3];
        this.solid.tri(ring[i][n], ring[i + 1][n], ring[i + 1][m], tone);
        this.solid.tri(ring[i][n], ring[i + 1][m], ring[i][m], tone);
      }
      return;
    }
    if (kind === 'spire') {
      const steps = 9;
      for (let i = 0; i < steps; i++) {
        const y0 = i ? ground + (roof - ground) * (i / steps) : ground, y1 = ground + (roof - ground) * ((i + 1) / steps), r = half * (1 - (i / steps) ** 0.8);
        this.box(at, -r, y0, -r, r, y1, r, i % 2 ? 0xf06a28 : 0xc8481c);
        this.box(at, -r - 12, y1 - 16, -r - 12, r + 12, y1, r + 12, 0xffd8a0);
        for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) this.box(at, x * (r + 3) - (x ? 4 : r * 0.4), y0 + 34, z * (r + 3) - (z ? 4 : r * 0.4), x * (r + 3) + (x ? 4 : r * 0.4), y0 + 70, z * (r + 3) + (z ? 4 : r * 0.4), i % 3 ? 0x60ff70 : 0xfff6e0, true);
      }
      return;
    }
    const [wall, trim] = kind === 'gold' ? [0x6a3208, 0xf0b428] : kind === 'short' ? [0x9ea4cc, 0xf0f2ff] : [0x6c7888, 0xd4dce8], floors = Math.floor((roof - ground) / 150);
    this.box(at, -half, ground, -half, half, roof, half, wall);
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) this.box(at, x * half - 26, ground, z * half - 26, x * half + 26, roof + 40, z * half + 26, trim);
    for (let i = 1; i <= floors; i++) {
      const y = roof - i * 150 + 60;
      this.box(at, -half - 9, y + 66, -half - 9, half + 9, y + 82, half + 9, i % 4 ? wall : trim);
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (let n = -2; n <= 2; n++) {
        if (random() < (night ? 0.3 : 0.42)) continue;
        const c = n * half * 0.36, l = 38, color = kind === 'gold' ? (random() < 0.5 ? 0xffd040 : 0xff7a18) : random() < 0.2 ? this.tint : lit, u = x ? [x * (half + 3) - 4, x * (half + 3) + 4, c - l, c + l] : [c - l, c + l, z * (half + 3) - 4, z * (half + 3) + 4];
        this.box(at, u[0], y, u[2], u[1], y + 42, u[3], color, true);
      }
    }
    this.box(at, -half * 0.55, roof, -half * 0.55, half * 0.55, roof + 90, half * 0.55, trim);
    this.box(at, -14, roof + 90, -14, 14, roof + 330, 14, STEEL);
    this.box(at, -20, roof + 330, -20, 20, roof + 360, 20, 0xff4030, true);
  }

  /** Cartel de una marca nuestra, sobre la calzada o a un lado. */
  sign(s: number, side: number, kind: 'screen' | 'board' | 'banner' | 'holo' | 'overhead'): void {
    const { track, f, clearance, tint } = this;
    track.sample(s, f);
    const w = roadHalf(track, s, f), row = this.ad++ % BILLBOARD_COUNT, v0 = 1 - (row + 1) / BILLBOARD_COUNT, v1 = 1 - row / BILLBOARD_COUNT;
    const at: At = (x, y, z) => point(f, x, y).addScaled(f.basis.forward, z);
    /** Pantalla de cara a quien llega, y su bastidor. */
    const panel = (x0: number, x1: number, y0: number, y1: number, z: number): void => {
      this.box(at, x1 - 9, y0 - 9, z, x0 + 9, y1 + 9, z + 16, DARK);
      this.ads.quad(at(x0, y0, z - 2), at(x1, y0, z - 2), at(x1, y1, z - 2), at(x0, y1, z - 2), 0xffffff, [[0, v0], [1, v0], [1, v1], [0, v1]]);
      this.box(at, x1 - 9, y0 - 16, z - 6, x0 + 9, y0 - 9, z + 20, tint, true);
    };
    if (kind === 'overhead') {
      const half = (210 * (2 * f.halfWidth + 165)) / 520, y = Math.max(250, 100 * ((2 * f.halfWidth + 165) / 520) + 90), tall = Math.min(110, half * 0.5);
      if (clearance.blocks(at(0, y + tall, 0), s) || clearance.blocks(at(w + 60, 0, 0), s) || clearance.blocks(at(-w - 60, 0, 0), s)) return;
      const wide = Math.min(half, tall * 2);
      for (const one of [1, -1]) {
        this.box(at, one * (w + 70) - 15, -60, 0, one * (w + 70) + 15, y + 40, 30, STEEL);
        this.box(at, one * (w + 70) - 19, 40, -4, one * (w + 70) + 19, 58, 34, tint, true);
      }
      this.box(at, -w - 85, y + tall * 0.4, 6, w + 85, y + tall * 0.4 + 22, 28, PALE);
      panel(wide, -wide, y, y + tall, -4);
      return;
    }
    const base = side * (w + SIGN_ASIDE), wide = { screen: 190, board: 120, banner: 120, holo: 250 }[kind], y0 = kind === 'holo' ? 92 : 78, tall = wide / 2, [l, r] = side > 0 ? [base + wide, base] : [base, base - wide];
    if ([0, 1].some((k) => [y0, y0 + tall].some((y) => clearance.blocks(at(k ? l : r, y, 0), s)))) return;
    this.box(at, (l + r) / 2 - 9, -30, 4, (l + r) / 2 + 9, y0 - 9, 20, STEEL);
    if (kind === 'holo') for (const x of [r + 24, l - 24]) this.box(at, x - 6, -10, 6, x + 6, y0 - 9, 18, PALE);
    this.beam(at, side * (w + 30), -28, (l + r) / 2, 10, 12, 4, 20, DARK);
    panel(l, r, y0, y0 + tall, 0);
  }
}

/** @param name nombre de la pista, para el arco de salida */
export function createOrnaments(track: Track, name: string, { layout: { venue, sky } }: ClassicLook, ornaments: readonly Ornament[]): TrackDetail {
  const dresser = new Dresser(track, CLASSIC_VENUES[venue].check[0], CLASSIC_SKIES[sky].night), group = new THREE.Group();
  for (const { s, kind, side } of ornaments) {
    switch (kind) {
      case 'square': case 'start': case 'hexagon': dresser.gate(s, kind); break;
      case 'tall': case 'short': case 'spire': case 'crag': case 'gold': dresser.building(s, side, kind); break;
      default: dresser.sign(s, side, kind);
    }
  }
  const { solid, glow, ads, title } = dresser;
  if (!solid.isEmpty) group.add(new THREE.Mesh(solid.build({ glow }), mixedMaterial({ side: THREE.DoubleSide })));
  if (!ads.isEmpty) group.add(new THREE.Mesh(ads.build(), new THREE.MeshBasicMaterial({ map: billboardTexture(), side: THREE.DoubleSide })));
  if (!title.isEmpty) group.add(new THREE.Mesh(title.build(), new THREE.MeshBasicMaterial({ map: gantryTexture(name.toUpperCase(), 'START  ·  FINISH') })));
  return { group, animate: () => undefined };
}
