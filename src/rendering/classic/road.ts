import * as THREE from 'three';
import { Vec3, clamp } from '../../math/vec3';
import type { Shape } from '../../original/courseData';
import type { Stretch } from '../../original/layout';
import { dressingOf } from '../../original/layout';
import type { Track, TrackFrame } from '../../track/track';
import { createFrame, isClosedSection } from '../../track/track';
import { draw } from '../canvas';
import { createGroundView } from '../groundView';
import { createJumpRamps } from '../jumpRamps';
import { createLeapBands } from '../leapBands';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import { createMinesView } from '../minesView';
import { point, roadHalf } from '../roadShape';
import { glowTexture } from '../textures';
import type { TrackView } from '../trackView';
import { dim, liftsOf, roadBetween } from '../trackView';
import { LIGHT_BLENDING, markRoad } from '../wetRoad';
import type { ClassicLook, Pavement, Pipe, Vault } from './look';
import { CLASSIC_SKIES, CLASSIC_VENUES, CYLINDERS, HALF_PIPES, PIPES, TUNNELS, pavementOf } from './look';
import { createOrnaments } from './ornaments';
import type { Lamplit } from './painter';
import { paintTwice } from './painter';
import { RAIL_LIGHT, RAIL_TILE, lamplitMaterial, railTexture } from './rails';
import { GRAIN_GAIN, GRAIN_TILE, grainTexture } from './surfaces';

const STEP = 50;
const CHUNK_STEPS = 64;
/** Cortes de una calzada llana, de borde a borde, y divisiones de una curva. */
const FLAT = [1, 0.78, 0.52, 0.26, 0, -0.26, -0.52, -0.78, -1] as const;
const CURVED_COLUMNS = 32;
/**
 * Perfil del bordillo: lo que se aparta del asfalto, su altura y a qué altura de su dibujo corresponde. Las proporciones son las del original
 * (course.c, Course_ChunkCalculateRoadAirReferencePos): un talud ancho y bajo, un canto y la panza en quilla.
 */
type Profile = ReadonlyArray<readonly [out: number, height: number, across: number]>;
const RAIL: Profile = [[0, 0, 0], [6, 13, 0.1], [32, 17, 0.72], [41, 6, 0.84], [46, -40, 1]];
/** El de los muros altos (Course_ChunkCalculateWalledRoadReferencePos). */
const WALL: Profile = [[0, 0, 0], [28, 122, 0.76], [44, 124, 0.86], [54, -40, 1]];
const KEEL = 88;
/** Casco de tubos y túneles. */
const SHELL = 32;
/** Bóveda del túnel: qué parte del ancho y a qué altura. Más alta que la del original, para que quepan los saltos y la cámara. */
const ARCH = [[1, 0], [1.02, 118], [0.93, 226], [0.72, 304], [0.38, 346], [0, 358]] as const;
/** De un corte a otro el asfalto se aclara y se oscurece: es la referencia que da la velocidad. */
const BAND = 0.84;
const RAINBOW = [0xb4489e, 0x5a50b8, 0x3a8ea8, 0x3c9c48, 0x8a9a38, 0xb08a34, 0xb8623a, 0xb0444c] as const;
const PALE = 0x94a898;

const ink = new THREE.Color(), other = new THREE.Color();
const mix = (a: number, b: number, t: number): number => ink.set(a).lerp(other.set(b), t).getHex();
/** Color de una lista repartida de 0 a 1. */
function along(tones: readonly number[], at: number): number {
  const k = clamp(at, 0, 1) * (tones.length - 1), i = Math.min(tones.length - 2, Math.floor(k));
  return mix(tones[i], tones[i + 1], k - i);
}

const ROUND: Partial<Record<Shape, readonly Pipe[]>> = { pipe: PIPES, cylinder: CYLINDERS, halfPipe: HALF_PIPES };

/** Bóveda por dentro: costillas, rejillas y dos hileras de luces. De arriba (el techo) abajo (el suelo). */
const vaultTexture = ({ wall, frame, light }: Vault): Lamplit => paintTwice(1024, 512, (p) => {
  p.box(0, 0, 1024, 512, wall, 0.4);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 8; col++) p.block(col * 128 + 6, 24 + row * 118, 116, 106, mix(wall, frame, (col * 3 + row * 5) % 7 / 16), 4);
  p.pipe(120, 26, frame).pipe(356, 34, frame).pipe(484, 28, frame);
  for (let i = 0; i < 2; i++) {
    p.block(i * 512, 0, 74, 512, mix(frame, 0x000000, 0.25), 8).block(i * 512 + 18, 0, 38, 512, frame, 6);
    p.box(i * 512 + 32, 0, 12, 512, light, 0.9);
    p.lamp(i * 512 + 130, 178, 120, 40, light).lamp(i * 512 + 330, 178, 120, 40, light);
    p.lamp(i * 512 + 210, 424, 180, 26, light);
  }
});

/** Loseta de la parrilla: placa con un aspa. */
const padTexture = (): THREE.CanvasTexture => draw(256, 256, (g) => {
  g.fillStyle = '#5a5a60'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#a0a0a8'; g.fillRect(12, 12, 232, 232);
  g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(12, 12, 232, 6); g.fillRect(12, 12, 6, 232);
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(12, 238, 232, 6); g.fillRect(238, 12, 6, 232);
  g.strokeStyle = '#ffffff'; g.lineWidth = 30;
  g.beginPath(); g.moveTo(64, 74); g.lineTo(192, 182); g.moveTo(192, 74); g.lineTo(64, 182); g.stroke();
});

/** Las mallas de un trozo de pista, una por material. */
class Chunk {
  private readonly parts = new Map<string, MeshBuilder>();
  of(key: string): MeshBuilder {
    const found = this.parts.get(key);
    if (found) return found;
    const fresh = new MeshBuilder();
    this.parts.set(key, fresh);
    return fresh;
  }
  get all(): Iterable<[string, MeshBuilder]> { return this.parts; }
}

class RoadBuilder {
  readonly group = new THREE.Group();
  readonly surface: THREE.BufferGeometry[] = [];
  private readonly a = createFrame();
  private readonly b = createFrame();
  private readonly steps: number;
  private readonly ds: number;
  private readonly lifts: Float32Array;
  private readonly materials = new Map<string, THREE.Material>();
  private readonly venue;
  private readonly sky;

  constructor(private readonly track: Track, private readonly look: ClassicLook, private readonly stretches: readonly Stretch[]) {
    // Múltiplo de 32: los dibujos más largos cierran sin salto en la meta.
    this.steps = Math.round(track.length / STEP / 32) * 32;
    this.ds = track.length / this.steps;
    this.lifts = liftsOf(track, this.steps);
    this.venue = CLASSIC_VENUES[look.layout.venue];
    this.sky = CLASSIC_SKIES[look.layout.sky];
    for (let start = 0; start < this.steps; start += CHUNK_STEPS) this.chunk(start, Math.min(start + CHUNK_STEPS, this.steps));
  }

  private stretchAt(s: number): Stretch {
    const { track, stretches } = this, at = track.wrap(s);
    return stretches.find(({ start, length }) => at >= start && at < start + length) ?? stretches[stretches.length - 1];
  }

  /** Material de cada clase de malla. La clase va delante y, detrás, lo que la distingue. */
  private materialOf(key: string): THREE.Material {
    const known = this.materials.get(key);
    if (known) return known;
    const [kind, name] = key.split(':'), glow = this.sky.night ? 1 : 0.75;
    const make = (): THREE.Material => {
      switch (kind) {
        case 'road': {
          const material = new THREE.MeshLambertMaterial({ vertexColors: true, map: grainTexture(name as Pavement['grain']) });
          material.color.setScalar(GRAIN_GAIN);
          markRoad(material);
          return material;
        }
        // Por dentro de un tubo no llega el sol: su luz va ya en el color.
        case 'inside': return Object.assign(new THREE.MeshBasicMaterial({ vertexColors: true, map: grainTexture('sheet') }), { color: new THREE.Color().setScalar(GRAIN_GAIN) });
        case 'rail': return lamplitMaterial(railTexture(name as Pavement['rail']), glow);
        case 'vault': return lamplitMaterial(vaultTexture(TUNNELS[Number(name)] ?? TUNNELS[0]), 1);
        case 'wash': return new THREE.MeshBasicMaterial({ vertexColors: true, map: glowTexture(), transparent: true, ...LIGHT_BLENDING, depthWrite: false, fog: false });
        case 'pads': return new THREE.MeshLambertMaterial({ vertexColors: true, map: padTexture() });
        default: return mixedMaterial();
      }
    };
    const material = make();
    this.materials.set(key, material);
    return material;
  }

  private chunk(start: number, end: number): void {
    const { track, ds } = this, chunk = new Chunk(), glow = new MeshBuilder();
    for (let i = start; i < end; i++) {
      const part = roadBetween(track, i * ds, (i + 1) * ds);
      if (part) this.slice(chunk, glow, i, part[0], part[1]);
    }
    if (!glow.isEmpty) chunk.of('body');
    for (const [key, mesh] of chunk.all) {
      if (mesh.isEmpty && key !== 'body') continue;
      const piece = new THREE.Mesh(mesh.build(key === 'body' ? { glow } : {}), this.materialOf(key));
      piece.matrixAutoUpdate = false;
      this.group.add(piece);
      if (key.startsWith('road:')) this.surface.push(piece.geometry);
    }
  }

  /** Una rodaja de pista, de `from` a `to`. */
  private slice(chunk: Chunk, glow: MeshBuilder, i: number, from: number, to: number): void {
    const { track, a, b, ds, venue, sky, lifts } = this;
    track.sample(from, a);
    track.sample(to, b);
    const { shape, finish } = this.stretchAt((from + to) / 2), wa = roadHalf(track, from, a), wb = roadHalf(track, to, b), body = chunk.of('body');
    const curved = Math.max(Math.abs(a.bend), Math.abs(b.bend)) > 0.001, closed = isClosedSection(a.bend) && isClosedSection(b.bend), outside = a.bend + b.bend < 0;
    /** Cara entre dos puntos de la sección, cada uno a una fracción del ancho más unas unidades. Mira hacia dentro si se va de izquierda a derecha. */
    const strip = (m: MeshBuilder, e0: number, i0: number, h0: number, e1: number, i1: number, h1: number, color: number): void =>
      m.quad(point(a, e0 * wa + i0, h0), point(a, e1 * wa + i1, h1), point(b, e1 * wb + i1, h1), point(b, e0 * wb + i0, h0), color);
    /** Lo mismo, pintado sobre el asfalto. */
    const paint = (m: MeshBuilder, e0: number, i0: number, e1: number, i1: number, height: number, color: number): void =>
      m.quad(point(a, e0 * wa + i0, height + lifts[i]), point(a, e1 * wa + i1, height + lifts[i]), point(b, e1 * wb + i1, height + lifts[i + 1]), point(b, e0 * wb + i0, height + lifts[i + 1]), color);
    const upright = (f: TrackFrame, w: number, e: number): Vec3 => new Vec3().subVectors(point(f, e * w, 1), point(f, e * w, 0)).normalize();
    const tiles = Math.round(track.length / GRAIN_TILE) / track.length, v0 = from * tiles, v1 = to * tiles;
    /** Asfalto entre dos cortes, con un color en cada borde. */
    const paved = (m: MeshBuilder, e0: number, e1: number, c0: number, c1: number): void => {
      const corner = (f: TrackFrame, w: number, e: number, v: number, color: number): void => m.vertex(point(f, e * w, 0), color, [-(e * w) / GRAIN_TILE, v], upright(f, w, e));
      corner(a, wa, e0, v0, c0); corner(a, wa, e1, v0, c1); corner(b, wb, e1, v1, c1);
      corner(a, wa, e0, v0, c0); corner(b, wb, e1, v1, c1); corner(b, wb, e0, v1, c0);
    };
    const band = i % 4 < 2 ? BAND : 1, round = ROUND[shape]?.[finish] ?? (curved ? ROUND[shape]?.[0] : undefined), tunnel = shape === 'tunnel' ? TUNNELS[finish] ?? TUNNELS[0] : null;

    if (round && curved) this.curve(chunk, glow, i, round, { closed, outside, band, strip, paint, paved });
    else {
      const paving = pavementOf(this.look.layout.venue, shape, finish), tones = tunnel?.floor ?? paving.tones, m = chunk.of(tunnel ? 'road:sheet' : `road:${paving.grain}`);
      const shade = (e: number): number => {
        const at = Math.abs(e);
        if (!tunnel && paving.pattern === 'rainbow') return dim(RAINBOW[Math.floor(i / 4) % RAINBOW.length], (sky.night ? 1.45 : 1.05) - at * 0.25);
        const base = dim(along(tones, at), band);
        return !tunnel && paving.pattern === 'bars' && (i % 8 === 3 || i % 8 === 4) ? mix(base, PALE, 0.55 * (1 - at * 0.6)) : base;
      };
      for (let c = 1; c < FLAT.length; c++) paved(m, FLAT[c - 1], FLAT[c], shade(FLAT[c - 1]), shade(FLAT[c]));
      if (!tunnel && paving.pattern) this.marks(paving, body, i, paint);
      const lamp = tunnel?.light ?? paving.lamp ?? (sky.night ? RAIL_LIGHT[paving.rail] : undefined);
      if (lamp !== undefined && i % 4 === 1 && shape !== 'open') this.wash(chunk.of('wash'), from + ds / 2, dim(lamp, sky.night ? 0.5 : 0.42));
      if (this.stretchAt(from).finish === 0 && shape === 'road' && i % 2 === 0) this.pads(chunk.of('pads'), from);
    }

    // La panza, en quilla.
    if (!curved && !tunnel) for (const side of [1, -1]) {
      const out = shape === 'open' ? 10 : 46, [e0, i0, h0, e1, i1, h1] = side > 0 ? [0, 0, -KEEL, 1, out, -40] as const : [-1, -out, -40, 0, 0, -KEEL] as const;
      strip(body, e0, i0, h0, e1, i1, h1, dim(venue.belly, i % 8 === 0 ? 0.6 : 1));
    }
    this.brinks(body, glow, from, to, wa, wb);
    if (tunnel) this.vault(chunk, i, tunnel, wa, wb, from, to);
    else if (shape === 'open' || (round && shape === 'halfPipe')) this.edge(body, glow, i, round ? [round.light, round.shell[1]] : venue.brink, strip, paint);
    else if (!closed) this.rail(chunk, shape, finish, from, to, wa, wb);
  }

  /** Bordillo a los dos lados, o muros altos. */
  private rail(chunk: Chunk, shape: Shape, finish: number, from: number, to: number, wa: number, wb: number): void {
    const { track, a, b } = this, style = pavementOf(this.look.layout.venue, ROUND[shape] ? 'road' : shape, finish).rail, m = chunk.of(`rail:${style}`), profile = shape === 'walled' ? WALL : RAIL;
    const repeats = Math.round(track.length / RAIL_TILE) / track.length, u0 = from * repeats, u1 = to * repeats;
    for (const side of [1, -1]) for (let k = 1; k < profile.length; k++) {
      const [o0, h0, t0] = profile[k - 1], [o1, h1, t1] = profile[k], tone = k === profile.length - 1 ? 0xb8b8b8 : 0xffffff;
      const p = point(a, side * (wa + o0), h0), q = point(a, side * (wa + o1), h1), r = point(b, side * (wb + o1), h1), s = point(b, side * (wb + o0), h0);
      if (side > 0) m.quad(q, p, s, r, tone, [[u0, 1 - t1], [u0, 1 - t0], [u1, 1 - t0], [u1, 1 - t1]]);
      else m.quad(p, q, r, s, tone, [[u0, 1 - t0], [u0, 1 - t1], [u1, 1 - t1], [u1, 1 - t0]]);
    }
  }

  /** Filo de un tramo sin bordes: una raya a trozos y el canto a la vista. */
  private edge(body: MeshBuilder, glow: MeshBuilder, i: number, [bright, deep]: readonly [number, number], strip: Strip, paint: Paint): void {
    for (const side of [1, -1]) {
      const [e0, i0, e1, i1] = side > 0 ? [1, 0, 1, -13] as const : [-1, 13, -1, 0] as const;
      paint(glow, e0, i0, e1, i1, 1.2, i % 2 ? bright : dim(bright, 0.3));
      if (side > 0) strip(body, 1, 10, -40, 1, 0, 0, deep);
      else strip(body, -1, 0, 0, -1, -10, -40, deep);
    }
  }

  /** Dibujos grandes sobre el asfalto: la zeta de Sector Alpha y las rayas de Space Plant. */
  private marks({ pattern }: Pavement, body: MeshBuilder, i: number, paint: Paint): void {
    const at = i % 8, line = 0x182636;
    if (pattern === 'zigzag') {
      // Un trazo que cruza por el centro, sube en diagonal y sale hacia el borde.
      const w = 0.012;
      if (at === 2) paint(body, 0.28, 0, -0.28, 0, 1.1, line);
      for (const side of [1, -1]) {
        if (at >= 2 && at < 5) { const e = side * (0.28 + (at - 2) * 0.09); paint(body, e + 0.045 + w, 0, e - 0.045 - w, 0, 1.1, line); }
        if (at === 5) paint(body, side > 0 ? 1 : -0.55, 0, side > 0 ? 0.55 : -1, 0, 1.1, line);
      }
    }
    if (pattern === 'centre') {
      for (const side of [1, -1]) paint(body, side * 0.2 + 0.05, 0, side * 0.2 - 0.05, 0, 1.1, i % 8 === 0 ? 0x4a5450 : 0xd6dcd4);
      if (at === 0) for (const [e0, e1] of [[1, 0.26], [0.14, -0.14], [-0.26, -1]] as const) paint(body, e0, 0, e1, 0, 1.1, 0x2a3432);
    }
  }

  /** Luz de una lámpara del bordillo sobre el asfalto. */
  private wash(m: MeshBuilder, s: number, color: number): void {
    const { track } = this, near = createFrame(), far = createFrame(), reach = 84;
    track.sample(s - reach, near); track.sample(s + reach, far);
    const wn = roadHalf(track, s - reach, near), wf = roadHalf(track, s + reach, far);
    for (const side of [1, -1]) {
      const [p, q] = side > 0 ? [0, -128] : [128, 0];
      m.quad(point(near, side * wn + p, 2.4), point(near, side * wn + q, 2.4), point(far, side * wf + q, 2.4), point(far, side * wf + p, 2.4), color,
        side > 0 ? [[0.5, 0], [1, 0], [1, 1], [0.5, 1]] : [[0, 0], [0.5, 0], [0.5, 1], [0, 1]]);
    }
  }

  /** Losetas de la parrilla, dos a lo ancho. */
  private pads(m: MeshBuilder, s: number): void {
    const { track, a, b, venue: { grid }, ds } = this;
    track.sample(s + 6, a); track.sample(s + ds * 2 - 6, b);
    for (const side of [1, -1]) {
      const [l, r] = side > 0 ? [0.94, 0.06] : [-0.06, -0.94];
      m.quad(point(a, l * a.halfWidth, 1.2), point(a, r * a.halfWidth, 1.2), point(b, r * b.halfWidth, 1.2), point(b, l * b.halfWidth, 1.2), grid, [[0, 0], [1, 0], [1, 1], [0, 1]], [a.basis.up, a.basis.up, b.basis.up, b.basis.up]);
    }
    track.sample(s, a); track.sample(s + ds, b);
  }

  /** Tubo por dentro, cilindro por fuera o medio tubo, con su casco. */
  private curve(chunk: Chunk, glow: MeshBuilder, i: number, { tones, line, light, shell }: Pipe, { closed, outside, band, strip, paint, paved }: Curve): void {
    const m = chunk.of(outside || !closed ? 'road:sheet' : 'inside:'), body = chunk.of('body');
    for (let c = 0; c < CURVED_COLUMNS; c++) {
      const e0 = 1 - (2 * c) / CURVED_COLUMNS, e1 = 1 - (2 * (c + 1)) / CURVED_COLUMNS, at = Math.abs(e0 + e1) / 2;
      paved(m, e0, e1, dim(along(tones, Math.abs(e0)), band), dim(along(tones, Math.abs(e1)), band));
      // El cilindro es macizo a la vista; el tubo y el medio tubo enseñan el casco.
      if (!outside) strip(body, e1, 0, -SHELL, e0, 0, -SHELL, dim(mix(shell[1], shell[0], at), i % 8 === 0 ? 0.55 : i % 4 < 2 ? 0.9 : 1));
      if (i % 16 === 0 && c % 4 !== 3) paint(glow, e0, -2, e1, 2, 1.6, dim(light, outside ? 0.42 : 0.7));
      // Pilotos en fila, cada dos cortes largos, y líneas que recorren el tubo: marcan el ritmo.
      const lane = Math.min(c, CURVED_COLUMNS - 1 - c);
      if (i % 8 < 5 && i % 8 > 1 && lane === 5) paint(glow, e0, -8, e1, 8, 1.5, light);
      if (lane === 11 && i % 4 < 3) paint(glow, e0, -11, e1, 11, 1.5, dim(line, 0.8));
    }
  }

  /** Corte de la calzada en los filos de un hueco. El del otro lado lleva una luz: es donde hay que caer. */
  private brinks(body: MeshBuilder, glow: MeshBuilder, from: number, to: number, wa: number, wb: number): void {
    const { track, a, b, venue: { belly } } = this;
    for (const [f, w, facing, brink] of [[a, wa, -1, track.isGap(from - 1)], [b, wb, 1, track.isGap(to + 1)]] as const) {
      if (!brink) continue;
      const face = (m: MeshBuilder, x0: number, y0: number, x1: number, y1: number, color: number): void => {
        const [p, q, r, s] = [point(f, x0, y0), point(f, -x0, y0), point(f, -x1, y1), point(f, x1, y1)].map((corner) => corner.addScaled(f.basis.forward, facing * (m === glow ? 1.5 : 0)));
        if (facing < 0) m.quad(p, q, r, s, color);
        else m.quad(q, p, s, r, color);
      };
      face(body, w + 46, -40, w, 0, belly);
      face(body, 1, -KEEL, w + 46, -40, dim(belly, 0.7));
      if (facing < 0) face(glow, w, -15, w, -4, 0xffffff);
    }
  }

  /** Bóveda de un túnel, por dentro y por fuera, y el marco de cada boca. */
  private vault(chunk: Chunk, i: number, { light, frame, shell }: Vault, wa: number, wb: number, from: number, to: number): void {
    const { a, b, track } = this, inner = chunk.of(`vault:${TUNNELS.findIndex((one) => one.light === light)}`), body = chunk.of('body'), repeats = Math.round(track.length / RAIL_TILE) / track.length;
    const at = (f: TrackFrame, w: number, side: number, [x, y]: readonly [number, number], out: number): Vec3 => point(f, side * (x * (w + 6) + out * (0.25 + 0.75 * x)), y + (y > 0 ? out * (1 - 0.6 * x) : -40 * Math.sign(out)));
    const ends = [track.isCovered(from - 2) ? null : a, track.isCovered(to + 2) ? null : b];
    for (const side of [1, -1]) for (let k = 1; k < ARCH.length; k++) {
      const p = ARCH[k - 1], q = ARCH[k], v0 = (k - 1) / (ARCH.length - 1), v1 = k / (ARCH.length - 1), u0 = from * repeats, u1 = to * repeats;
      const wall = [at(a, wa, side, p, 0), at(b, wb, side, p, 0), at(b, wb, side, q, 0), at(a, wa, side, q, 0)] as const, hull = [at(a, wa, side, p, SHELL), at(b, wb, side, p, SHELL), at(b, wb, side, q, SHELL), at(a, wa, side, q, SHELL)] as const;
      const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const, tone = dim(mix(shell[1], shell[0], v1), i % 8 === 0 ? 0.6 : 1);
      if (side > 0) { inner.quad(wall[0], wall[1], wall[2], wall[3], 0xffffff, uv); body.quad(hull[1], hull[0], hull[3], hull[2], tone); }
      else { inner.quad(wall[1], wall[0], wall[3], wall[2], 0xffffff, [uv[1], uv[0], uv[3], uv[2]]); body.quad(hull[0], hull[1], hull[2], hull[3], tone); }
      ends.forEach((f, end) => {
        if (!f) return;
        const w = end ? wb : wa, ring = [at(f, w, side, p, 0), at(f, w, side, q, 0), at(f, w, side, q, SHELL), at(f, w, side, p, SHELL)] as const, color = k % 2 ? frame : mix(frame, light, 0.5);
        if ((side > 0) === (end === 0)) body.quad(ring[0], ring[1], ring[2], ring[3], color);
        else body.quad(ring[1], ring[0], ring[3], ring[2], color);
      });
    }
    for (const side of [1, -1]) {
      const p = [point(a, 0, -KEEL), point(a, side * (wa + 6 + SHELL), -40), point(b, side * (wb + 6 + SHELL), -40), point(b, 0, -KEEL)] as const;
      if (side > 0) body.quad(p[0], p[1], p[2], p[3], dim(shell[1], 0.7));
      else body.quad(p[1], p[0], p[3], p[2], dim(shell[1], 0.7));
    }
  }
}
type Strip = (m: MeshBuilder, e0: number, i0: number, h0: number, e1: number, i1: number, h1: number, color: number) => void;
type Paint = (m: MeshBuilder, e0: number, i0: number, e1: number, i1: number, height: number, color: number) => void;
interface Curve { readonly closed: boolean; readonly outside: boolean; readonly band: number; readonly strip: Strip; readonly paint: Paint; readonly paved: (m: MeshBuilder, e0: number, e1: number, c0: number, c1: number) => void }

/** Ajedrezado de la meta, con los colores del sitio. */
function finishLine(track: Track, [light, dark]: readonly [number, number]): THREE.Mesh {
  const mesh = new MeshBuilder(), a = createFrame(), b = createFrame(), columns = 16, rows = 4, deep = 34;
  for (let row = 0; row < rows; row++) {
    track.sample((row - rows / 2) * deep, a);
    track.sample((row + 1 - rows / 2) * deep, b);
    for (let c = 0; c < columns; c++) {
      const l = 1 - (2 * c) / columns, r = l - 2 / columns;
      mesh.quad(point(a, l * a.halfWidth, 2), point(a, r * a.halfWidth, 2), point(b, r * b.halfWidth, 2), point(b, l * b.halfWidth, 2), (row + c) % 2 ? dark : light);
    }
  }
  return new THREE.Mesh(mesh.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
}

/** La pista con el aspecto del original: su asfalto, sus bordillos, sus túneles y lo que hay a los lados. */
export function createClassicTrack(track: Track, name: string, look: ClassicLook): TrackView {
  const { stretches, ornaments } = dressingOf(look.layout), road = new RoadBuilder(track, look, stretches), { group, surface } = road;
  group.add(createGroundView(track, true), finishLine(track, CLASSIC_VENUES[look.layout.venue].check));
  const parts = [createOrnaments(track, name, look, ornaments), createJumpRamps(track), createLeapBands(track), createMinesView(track)];
  for (const part of parts) group.add(part.group);
  return { group, surface, animate: (seconds) => { for (const part of parts) part.animate(seconds); } };
}
