import * as THREE from 'three';
import type { Vec3 } from '../math/vec3';
import type { Landmark } from '../track/landmarks';
import type { Track, TrackFrame } from '../track/track';
import { createFrame, isSteep } from '../track/track';
import { TrackClearance } from './clearance';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import type { Theme } from './palette';
import { PALETTE } from './palette';
import { SLAB_DEPTH, WALL_WIDTH, point, roadHalf } from './roadShape';
import { BILLBOARD_COUNT, billboardTexture, gantryTexture } from './textures';

/** Curvatura a partir de la cual se señaliza una curva. */
const SIGN_CURVATURE = 1 / 3300;

/** Pórticos y pantallas publicitarias que cruzan la pista. */
export function buildLandmarks(track: Track, landmarks: readonly Landmark[], group: THREE.Group): void {
  const body = new MeshBuilder(), glow = new MeshBuilder(), ads = new MeshBuilder();
  const a = createFrame(), b = createFrame();
  const { edgeLeft, edgeRight, barrier, barrierTop, dark, white } = PALETTE;
  const clearance = new TrackClearance(track);
  let ad = 0;
  for (const { s, kind } of landmarks) {
    // Aros, túneles y loopings tienen su propio archivo.
    if (kind === 'ring' || kind === 'portal' || kind === 'rib') continue;
    track.sample(s, a);
    track.sample(s + 34, b);
    const w = roadHalf(track, s, a) + WALL_WIDTH + 12;
    /** Viga entre dos puntos de la sección, con canto `t`. */
    const beam = (m: MeshBuilder, x0: number, y0: number, x1: number, y1: number, t: number, color: number, inset = 0): void => {
      const len = Math.hypot(x1 - x0, y1 - y0), nx = (-(y1 - y0) / len) * t, ny = ((x1 - x0) / len) * t;
      const at = (x: number, y: number, z: 0 | 1): Vec3 => {
        const p = point(z ? b : a, x, y);
        return p.addScaled(a.basis.forward, z ? -inset : inset);
      };
      m.box((i, j, k) => at((i ? x1 : x0) + (j ? nx : 0), (i ? y1 : y0) + (j ? ny : 0), k), color);
    };
    const height = kind === 'arch' ? 215 : 235, crown = kind === 'arch' ? height + 25 : height + 118;
    // Donde otro tramo pasa muy cerca, no cabe.
    if ([[w + 26, 0], [w + 14, height], [w - 70, height], [230, crown], [0, crown], [-230, crown], [70 - w, height], [-w - 14, height], [-w - 26, 0]].some(([x, y]) => clearance.blocks(point(a, x, y), s))) continue;
    for (const side of [1, -1]) {
      const color = side > 0 ? edgeLeft : edgeRight;
      beam(body, side * (w + 26), -SLAB_DEPTH, side * (w + 14), height - 60, side * 18, barrier);
      beam(body, side * (w + 14), height - 60, side * (w - 70), height, side * 18, barrierTop);
      beam(glow, side * (w + 3), 40, side * (w - 5), height - 66, side * 4, color, 10);
    }
    beam(body, w - 70, height, -w + 70, height, -20, barrier);
    if (kind === 'arch') {
      // Faldón luminoso y focos.
      beam(glow, w - 90, height - 1, 20, height - 1, 5, edgeLeft, -2);
      beam(glow, -20, height - 1, -w + 90, height - 1, 5, edgeRight, -2);
      for (let k = -3; k <= 3; k++) beam(glow, k * 60 + 8, height + 21, k * 60 - 8, height + 21, -4, white, 6);
    } else {
      const top = height + 118, half = 230;
      beam(body, half + 10, height + 8, -half - 10, height + 8, -(top - height), dark, 6);
      const row = ad++ % BILLBOARD_COUNT, v0 = 1 - (row + 1) / BILLBOARD_COUNT, v1 = 1 - row / BILLBOARD_COUNT;
      const p = (x: number, y: number): Vec3 => point(a, x, y).addScaled(a.basis.forward, 2);
      ads.quad(p(half, height + 6), p(-half, height + 6), p(-half, top), p(half, top), white,
        [[0, v0], [1, v0], [1, v1], [0, v1]]);
    }
  }
  if (body.isEmpty) return;
  group.add(
    new THREE.Mesh(body.build({ glow }), mixedMaterial({ side: THREE.DoubleSide })),
  );
  if (!ads.isEmpty) {
    group.add(new THREE.Mesh(ads.build(), new THREE.MeshBasicMaterial({ map: billboardTexture(), side: THREE.DoubleSide })));
  }
}

/** Galón en el plano XY que apunta hacia -X (izquierda del piloto). */
function chevronGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0); s.lineTo(0.1, 0.5); s.lineTo(0.5, 0.5);
  s.lineTo(-0.1, 0); s.lineTo(0.5, -0.5); s.lineTo(0.1, -0.5); s.closePath();
  return new THREE.ShapeGeometry(s);
}

export function buildSigns(track: Track, group: THREE.Group): void {
  const f = createFrame(), near = createFrame();
  const panels: THREE.Matrix4[] = [], arrows: THREE.Matrix4[] = [], floor = new MeshBuilder();
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  const three = (v: Vec3, out: THREE.Vector3, k = 1): THREE.Vector3 => out.set(v.x * k, v.y * k, v.z * k);

  for (let s = 0; s < track.length; s += 700) {
    track.sample(s, f);
    if (Math.abs(f.curvature) < SIGN_CURVATURE || Math.abs(f.bend) > 0.1 || track.isGap(s) || track.isCovered(s)) continue;
    const turn = Math.sign(f.curvature); // +1 izquierda
    three(f.basis.left, x, -1); three(f.basis.up, y); three(f.basis.forward, z, -1);
    // Los paneles van en el lado exterior, girados hacia quien llega.
    const place = point(f, -turn * (roadHalf(track, s, f) + 70), 95);
    const panel = new THREE.Matrix4().makeBasis(x, y, z).setPosition(place.x, place.y, place.z);
    panel.multiply(new THREE.Matrix4().makeRotationY(turn * 0.35));
    panels.push(panel.clone().scale(new THREE.Vector3(150, 95, 1)));
    arrows.push(panel.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 3))
      .scale(new THREE.Vector3(85 * turn, 70, 1)));
  }
  // Flechas en el suelo justo antes de cada curva, sin amontonar dos avisos seguidos.
  let lastWarning = -Infinity;
  for (let s = 0; s < track.length; s += 50) {
    track.sample(s, f);
    track.sample(s - 50, near);
    if (Math.abs(f.curvature) < SIGN_CURVATURE || Math.abs(near.curvature) >= SIGN_CURVATURE) continue;
    if (s - lastWarning < 2200) continue;
    lastWarning = s;
    const turn = Math.sign(f.curvature);
    for (let k = 1; k <= 3; k++) {
      track.sample(s - 480 * k, near);
      if (Math.abs(near.bend) > 0.1 || track.gapAhead(s - 480 * k - ARROW_LENGTH, 2 * ARROW_LENGTH)) continue;
      paintArrow(track, s - 480 * k, turn, floor);
    }
  }

  const add = (geometry: THREE.BufferGeometry, color: number, list: THREE.Matrix4[]): void => {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere();
    group.add(mesh);
  };
  add(new THREE.PlaneGeometry(1, 1), PALETTE.dark, panels);
  add(chevronGeometry(), PALETTE.white, arrows);
  if (!floor.isEmpty) group.add(new THREE.Mesh(floor.build(), new THREE.MeshBasicMaterial({ vertexColors: true })));
}

const ARROW_WIDTH = 105;
const ARROW_LENGTH = 250;
const ARROW_LIFT = 3;
/** Trozos de cada brazo de la flecha: así sigue los badenes de la pista en vez de hundirse en ellos. */
const ARROW_SLICES = 6;

/** El mismo galón, pintado en el suelo. @param turn 1 hacia la izquierda, -1 hacia la derecha */
function paintArrow(track: Track, s: number, turn: number, paint: MeshBuilder): void {
  const a = createFrame(), b = createFrame();
  for (const arm of [1, -1]) {
    for (let i = 0; i < ARROW_SLICES; i++) {
      const t0 = i / ARROW_SLICES, t1 = (i + 1) / ARROW_SLICES;
      track.sample(s + (arm * t0 * ARROW_LENGTH) / 2, a);
      track.sample(s + (arm * t1 * ARROW_LENGTH) / 2, b);
      // La punta está en medio y los brazos se abren hacia atrás, igual que en los paneles.
      const at = (f: TrackFrame, t: number, inner: number): Vec3 => point(f, turn * ARROW_WIDTH * (0.5 - 0.6 * t - 0.4 * inner), ARROW_LIFT);
      const [p, q, u, v] = [at(a, t0, 0), at(a, t0, 1), at(b, t1, 1), at(b, t1, 0)];
      if (turn * arm > 0) paint.quad(p, q, u, v, PALETTE.arrow);
      else paint.quad(v, u, q, p, PALETTE.arrow);
    }
  }
}

/** @param course nombre de la pista, para la pantalla del puente */
export function buildStart(track: Track, course: string, terms: string, group: THREE.Group): void {
  const mesh = new MeshBuilder();
  const a = createFrame(), b = createFrame();
  const columns = 20;
  for (let row = 0; row < 3; row++) {
    track.sample(row * 26, a);
    track.sample((row + 1) * 26, b);
    const cell = (2 * a.halfWidth) / columns;
    for (let c = 0; c < columns; c++) {
      const s0 = a.halfWidth - c * cell, s1 = s0 - cell;
      // Por encima de rayas y bordillos, que siguen por debajo.
      mesh.quad(point(a, s0, 1.7), point(a, s1, 1.7), point(b, s1, 1.7), point(b, s0, 1.7),
        (row + c) % 2 === 0 ? PALETTE.white : PALETTE.dark);
    }
  }
  // Cajones de la parrilla, alternos a ambos lados.
  for (let i = 0; i < 10; i++) {
    const back = -160 - i * 95, x = i % 2 === 0 ? 120 : -120;
    const line = (s0: number, s1: number, l: number, r: number): void => {
      track.sample(s0, a);
      track.sample(s1, b);
      mesh.quad(point(a, x + l, 1.4), point(a, x + r, 1.4), point(b, x + r, 1.4), point(b, x + l, 1.4), PALETTE.white);
    };
    line(back + 60, back + 65, 36, -36);
    line(back, back + 60, 36, 32);
    line(back, back + 60, -32, -36);
  }
  group.add(new THREE.Mesh(mesh.build(), new THREE.MeshBasicMaterial({ vertexColors: true })));

  buildGantry(track, course, terms, group);
}

/** Puente de salida: dos torres de celosía, pantalla a todo lo ancho y semáforo de cinco luces. */
function buildGantry(track: Track, course: string, terms: string, group: THREE.Group): void {
  const f = track.sample(40, createFrame()), w = roadHalf(track, 40, f) + 46;
  const solid = new MeshBuilder(), glow = new MeshBuilder(), screen = new MeshBuilder();
  const at = (x: number, y: number, z: number): Vec3 => point(f, -x, y).addScaled(f.basis.forward, -z);
  const box = (m: MeshBuilder, x: number, y: number, z: number, bw: number, bh: number, bd: number, color: number): void =>
    m.box((i, j, k) => at(x + (i - 0.5) * bw, y + (j - 0.5) * bh, z + (k - 0.5) * bd), color);
  const { dark, edgeLeft, edgeRight, white } = PALETTE, steel = 0x343c4a;
  for (const [side, color] of [[-1, edgeLeft], [1, edgeRight]] as const) {
    for (const [dx, dz] of [[-24, -24], [24, -24], [24, 24], [-24, 24]] as const) box(solid, side * w + dx, 110, dz, 10, 400, 10, steel);
    for (let i = 0; i < 9; i++) {
      box(solid, side * w, -70 + i * 44, 0, 58, 6, 58, i % 2 ? dark : steel);
      if (i > 1) box(glow, side * (w - 30), -52 + i * 44, 0, 4, 24, 20, color);
    }
    box(solid, side * w, 334, 0, 76, 60, 76, dark);
    box(glow, side * w, 368, 0, 80, 6, 80, color);
  }
  box(solid, 0, 300, 0, 2 * w, 110, 30, dark);
  box(solid, 0, 362, 0, 2 * w, 10, 60, steel); box(solid, 0, 240, 0, 2 * w, 10, 60, steel);
  for (let i = -6; i <= 6; i++) box(solid, (i * w) / 7, 300, -22, 7, 116, 7, steel);
  for (const z of [17, -17]) {
    const [x0, x1] = z > 0 ? [-w + 50, w - 50] : [w - 50, -w + 50];
    screen.quad(at(x0, 254, z), at(x1, 254, z), at(x1, 346, z), at(x0, 346, z), white, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  for (let i = -2; i <= 2; i++) {
    box(solid, i * 58, 206, 0, 46, 50, 26, dark);
    box(solid, i * 58, 236, 0, 8, 16, 8, steel);
    box(glow, i * 58, 206, 13, 28, 28, 3, 0x5cff8a);
  }
  group.add(
    new THREE.Mesh(solid.build({ glow }), mixedMaterial({ side: THREE.DoubleSide })),
    new THREE.Mesh(screen.build(), new THREE.MeshBasicMaterial({ map: gantryTexture(course, terms) })));
}

/** Semiancho que ocupa un pilar con su capitel, y paso con el que se busca pista por debajo. */
const PILLAR_REACH = 560;
const CROSSING_STEP = 200;

/** ¿Atravesaría otro tramo de pista el pilar que baja desde `f`? */
function crossesTrack(track: Track, s: number, f: TrackFrame): boolean {
  const other = createFrame();
  for (let t = 0; t < track.length; t += CROSSING_STEP) {
    if (Math.min(track.wrap(t - s), track.wrap(s - t)) < 2 * PILLAR_REACH) continue;
    const { pos } = track.sample(t, other);
    if (pos.y < f.pos.y - 100 && Math.hypot(pos.x - f.pos.x, pos.z - f.pos.z) < PILLAR_REACH) return true;
  }
  return false;
}

export function buildPillars(track: Track, theme: Theme, ground: number, group: THREE.Group): void {
  const f = createFrame();
  const spots: number[] = [], planned = Math.floor(track.length / 1400);
  // Por el cilindro se corre también por debajo: ahí la pista flota sin apoyos. Los loopings tienen los suyos, y de una pared no cuelga nada.
  for (let i = 0; i < planned; i++) {
    const s = (i * track.length) / planned;
    if (track.sample(s, f).bend > -0.05 && !isSteep(f.basis.up) && !track.isLoop(s) && !track.isGap(s) && !crossesTrack(track, s, f)) spots.push(s);
  }
  const count = spots.length;
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: theme.pillar }), count);
  const heads = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.5, 0.28, 1, 4, 1).rotateY(Math.PI / 4), new THREE.MeshLambertMaterial({ color: theme.slab, flatShading: true }), count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    track.sample(spots[i], f);
    // En los peraltes el capitel baja para no asomar por el lado hundido de la losa.
    const h = f.pos.y - SLAB_DEPTH - 60 - Math.abs(f.basis.left.y) * 330 - ground;
    m.makeRotationY(Math.atan2(f.basis.forward.x, f.basis.forward.z))
      .setPosition(f.pos.x, ground + h - 95, f.pos.z).scale(new THREE.Vector3(520, 190, 150));
    heads.setMatrixAt(i, m);
    m.makeRotationY(Math.atan2(f.basis.forward.x, f.basis.forward.z))
      .setPosition(f.pos.x, ground + h / 2, f.pos.z).scale(new THREE.Vector3(150, h, 70));
    mesh.setMatrixAt(i, m);
  }
  mesh.computeBoundingSphere();
  heads.computeBoundingSphere();
  group.add(mesh, heads);
}
