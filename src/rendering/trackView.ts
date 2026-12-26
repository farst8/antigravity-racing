import * as THREE from 'three';
import { Vec3 } from '../math/vec3';
import type { Landmark } from '../track/landmarks';
import type { Track, TrackFrame } from '../track/track';
import { createFrame, isClosedSection } from '../track/track';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import type { Theme } from './palette';
import { PALETTE } from './palette';
import { LIGHT_BLENDING, markRoad } from './wetRoad';
import { createLightTunnels } from './lightTunnel';
import { createGroundView } from './groundView';
import { createJumpRamps } from './jumpRamps';
import { createLeapBands } from './leapBands';
import { createMinesView } from './minesView';
import { COASTER_LOOP, NEON_LOOP, createLoopFrames } from './loopFrame';
import { createRingGates } from './ringGates';
import { woodRoadTexture } from './jungle/woodRoad';
import { SLAB_DEPTH, WALL_HEIGHT, WALL_WIDTH, point, roadHalf } from './roadShape';
import { PAINT_GAIN, ROAD_TILE, roadTexture } from './textures';
import { createTrackDetail } from './trackDetail';
import type { TrackDetail } from './trackDetail';
import { buildLandmarks, buildPillars, buildSigns, buildStart } from './trackProps';

const STEP = 50;
const CHUNK_STEPS = 64;
const EDGE_WIDTH = 14;
/** Anchura de la luz que las barreras proyectan sobre el asfalto. */
const SPILL_WIDTH = 120;
/**
 * Referencias que dan la velocidad: todo lo que se repite cada 200 unidades pasa unas 13 veces por segundo a 1000 km/h,
 * lo más seguido que se puede sin que a 60 FPS parezca ir hacia atrás. El original lo consigue con bandas claras y oscuras
 * por toda la calzada.
 */
const BAND_LIGHT = 0xffffff;
const BAND_DARK = 0x9c9cac;
const RUMBLE_WIDTH = 32;
const RUMBLE_LIGHT = 0xc9d2ea;
const RUMBLE_DARK = 0x0b0d16;
/** La luz de la barrera empieza después: encima de los bloques les quitaría el contraste. */
const SPILL_START = EDGE_WIDTH + RUMBLE_WIDTH;
const LANE_MARK = 0x8d97b3;
/** Los anillos cruzan todo lo demás que hay pintado: van un poco por encima. */
const RING_LIFT = 1.7;
/**
 * Lo pintado va algo más alto donde la calzada se cierra en tubo o cambia de peralte: las caras del asfalto, más anchas que las
 * rayas, asomarían por encima. Lo que sobresalen es un cuarto de su anchura por lo que se retuercen de un corte al siguiente.
 */
const CURVED_LIFT = 1.5;
const TWIST_LIFT = 24;
const POST_HEIGHT = 40;
/** Altura a partir de la cual un muro es de los altos, y lo que baja su remate de luz. */
const TALL = 100;
const TALL_TRIM = 6;
/** Lo que se recorta el asfalto en un hueco, para dar con el sitio exacto. */
const LIP = 0.5;
/** Desde qué arco es ya un tronco, si la pista los tiene. */
const WOODEN = Math.PI * 0.8;
/** Divisiones laterales de una sección curva. */
const CURVED_COLUMNS = 24;
/**
 * La calzada llana también va a tiras: donde el peralte cambia, una sola a todo lo ancho se doblaría en diente de sierra y
 * asomaría por encima de lo pintado. Los cortes caen en las rayas y en el borde del bordillo: fracción de media calzada, y
 * unidades desde ahí hacia dentro.
 */
const FLAT_CUTS: ReadonlyArray<readonly [edge: number, inset: number]> = [
  [1, 0], [1, SPILL_START], [0.5, 0], [0.25, 0], [0, 0], [-0.25, 0], [-0.5, 0], [-1, -SPILL_START], [-1, 0],
];

/** Color multiplicado por `k`: atenúa las luces que se suman sobre el asfalto. */
export const dim = (color: number, k: number): number => new THREE.Color(color).multiplyScalar(k).getHex();

/** Lo que hay de pista entre dos puntos: entera, hasta el filo de un hueco, desde el otro lado, o nada. */
export function roadBetween(track: Track, from: number, to: number): readonly [number, number] | null {
  const gap = track.gapAhead(from, to - from);
  if (!gap) return [from, to];
  const start = from + track.wrap(gap.start - from), end = from + track.wrap(gap.start + gap.length - from);
  if (track.isGap(from)) return end < to - LIP ? [end, to] : null;
  return start > from + LIP ? [from, start] : null;
}

/** Cuánto se alza la pintura en cada uno de los cortes de la vuelta. Va de corte en corte, para que la raya sea continua. */
export function liftsOf(track: Track, steps: number): Float32Array {
  const a = createFrame(), b = createFrame(), ds = track.length / steps, lifts = new Float32Array(steps + 1);
  for (let i = 0; i < steps; i++) {
    track.sample(i * ds, a);
    track.sample((i + 1) * ds, b);
    const twist = Math.max(Math.abs(a.basis.left.dot(b.basis.up)), Math.abs(b.basis.left.dot(a.basis.up)));
    const lift = Math.max(twist * TWIST_LIFT, Math.max(Math.abs(a.bend), Math.abs(b.bend)) > 0.001 ? CURVED_LIFT : 0);
    lifts[i] = Math.max(lifts[i], lift);
    lifts[i + 1] = lift;
  }
  lifts[0] = lifts[steps] = Math.max(lifts[0], lifts[steps]);
  return lifts;
}

/** @returns los tramos de asfalto */
function buildRoad(track: Track, theme: Theme, group: THREE.Group): THREE.BufferGeometry[] {
  const asphalt = new THREE.MeshLambertMaterial({ vertexColors: true, map: roadTexture(theme) });
  asphalt.color.setScalar(PAINT_GAIN);
  if (theme.smog) markRoad(asphalt);
  const wood = theme.timber ? asphalt.clone() : asphalt;
  if (theme.timber) {
    wood.map = woodRoadTexture(theme.timber);
    if (theme.smog) markRoad(wood);
  }
  const solid = mixedMaterial();
  const spill = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, ...LIGHT_BLENDING, depthWrite: false, fog: false,
  });
  // Una sola pasada: por defecto Three.js dibuja dos veces lo transparente de dos caras y rehace el
  // material en cada una. Con el techo del tubo a la vista eran unas 30 veces por fotograma, y tirones.
  const glass = new THREE.MeshBasicMaterial({
    color: PALETTE.glass, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true,
  });
  const steps = Math.round(track.length / STEP / 16) * 16; // Múltiplo de 16: el patrón cierra sin salto.
  const ds = track.length / steps;
  // La textura se repite un número entero de veces para que cierre en la salida.
  const vPerStep = Math.round(track.length / ROAD_TILE) / steps;
  const a = createFrame(), b = createFrame(), near = createFrame(), surface: THREE.BufferGeometry[] = [];
  const lifts = liftsOf(track, steps);

  for (let start = 0; start < steps; start += CHUNK_STEPS) {
    const road = new MeshBuilder(), timber = new MeshBuilder(), body = new MeshBuilder(), glow = new MeshBuilder();
    const wash = new MeshBuilder(), window = new MeshBuilder();
    const end = Math.min(start + CHUNK_STEPS, steps);
    let bend = 0;
    for (let i = start; i <= end; i++) bend = Math.max(bend, Math.abs(track.sample(i * ds, a).bend));
    const curved = bend > 0.001;

    for (let i = start; i < end; i++) {
      const part = roadBetween(track, i * ds, (i + 1) * ds);
      if (!part) continue;
      const [from, to] = part;
      track.sample(from, a);
      track.sample(to, b);
      const wa = roadHalf(track, from, a), wb = roadHalf(track, to, b);
      const v0 = (from / ds) * vPerStep, v1 = (to / ds) * vPerStep;
      /** Esquinas de una tira. `edge` va de -1 a 1; `inset` y `height` van en unidades; `la` y `lb` la alzan en cada corte. */
      const corners = (e0: number, i0: number, h0: number, e1: number, i1: number, h1: number, la = 0, lb = 0): [Vec3, Vec3, Vec3, Vec3] => [
        point(a, e0 * wa + i0, h0 + la), point(a, e1 * wa + i1, h1 + la),
        point(b, e1 * wb + i1, h1 + lb), point(b, e0 * wb + i0, h0 + lb),
      ];
      const strip = (m: MeshBuilder, e0: number, i0: number, h0: number, e1: number, i1: number, h1: number, color: number): void =>
        m.quad(...corners(e0, i0, h0, e1, i1, h1), color);
      /** Raya pintada sobre el asfalto. */
      const paint = (m: MeshBuilder, e0: number, i0: number, e1: number, i1: number, height: number, color: number): void =>
        m.quad(...corners(e0, i0, height, e1, i1, height, lifts[i], lifts[i + 1]), color);
      /** Normal del asfalto: continua a lo largo de la pista, para que los reflejos no se corten entre tramos. */
      const upright = (f: TrackFrame, w: number, e: number): Vec3 => new Vec3().subVectors(point(f, e * w, 1), point(f, e * w, 0)).normalize();
      const rounded = theme.timber && Math.abs(a.bend) > WOODEN && Math.abs(b.bend) > WOODEN;
      const paved = (e0: number, e1: number, repeat: number, color: number, i0 = 0, i1 = 0): void => {
        const across = (e: number, inset: number, w: number): number => ((1 - e + inset / w) / 2) * repeat;
        (rounded ? timber : road).quad(...corners(e0, -i0, 0, e1, -i1, 0), color, [[across(e0, i0, wa), v0], [across(e1, i1, wa), v0], [across(e1, i1, wb), v1], [across(e0, i0, wb), v1]],
          [upright(a, wa, e0 - i0 / wa), upright(a, wa, e1 - i1 / wa), upright(b, wb, e1 - i1 / wb), upright(b, wb, e0 - i0 / wb)]);
      };

      const tone = i % 4 < 2 ? BAND_DARK : BAND_LIGHT;
      if (curved) {
        const closed = isClosedSection(a.bend) && isClosedSection(b.bend), outside = a.bend < 0;
        // Anillos bicolores: dentro del tubo y por fuera del cilindro indican qué lado es cada uno.
        const ring = i % 8 === 0;
        for (let c = 0; c < CURVED_COLUMNS; c++) {
          const e0 = 1 - (2 * c) / CURVED_COLUMNS, e1 = 1 - (2 * (c + 1)) / CURVED_COLUMNS;
          const side = c < CURVED_COLUMNS / 2 ? PALETTE.edgeLeft : PALETTE.edgeRight;
          const fromTop = Math.min(c, CURVED_COLUMNS - 1 - c);
          // El techo del tubo es una cristalera con costillas.
          if (closed && !outside && fromTop < 5 && i % 8 > 1) {
            strip(window, e0, 0, 0, e1, 0, 0, PALETTE.white);
            // Filo de luz continuo donde el cristal se une al casco.
            if (fromTop === 4) strip(glow, c < CURVED_COLUMNS / 2 ? e1 : e0, 4, 1.6, c < CURVED_COLUMNS / 2 ? e1 : e0, -4, 1.6, dim(side, 0.7));
            if (fromTop === 4) strip(body, e0, 0, 1, e0, -8, 1, theme.slab);
            continue;
          }
          paved(e0, e1, 3, fromTop % 4 === 0 ? BAND_LIGHT : tone);
          // Por dentro del cilindro no pasa nadie: no hace falta cara interior.
          if (!closed || !outside) strip(body, e1, 0, -SLAB_DEPTH, e0, 0, -SLAB_DEPTH, theme.slab);
          if (ring) paint(glow, e0, 0, e1, 0, RING_LIFT, i % 16 === 0 ? side : dim(side, 0.45));
          // Balizas longitudinales: marcan el ritmo de la velocidad.
          if (!ring && i % 4 === 2 && fromTop % 3 === 2) paint(glow, e0, -4, e0, 4, 1.4, PALETTE.white);
        }
      } else {
        const repeat = Math.max(1, Math.round(wa / 300));
        for (let c = 1; c < FLAT_CUTS.length; c++) {
          const [e0, i0] = FLAT_CUTS[c - 1], [e1, i1] = FLAT_CUTS[c];
          paved(e0, e1, repeat, tone, i0, i1);
        }
        strip(body, -1, -WALL_WIDTH - 10, -SLAB_DEPTH, 1, WALL_WIDTH + 10, -SLAB_DEPTH, theme.slab);
        // Viga central bajo la losa.
        strip(body, 0, 110, -SLAB_DEPTH, 0, 70, -SLAB_DEPTH - 55, dim(theme.slab, 0.7));
        strip(body, 0, -70, -SLAB_DEPTH - 55, 0, -110, -SLAB_DEPTH, dim(theme.slab, 0.7));
        strip(body, 0, -70, -SLAB_DEPTH - 55, 0, 70, -SLAB_DEPTH - 55, dim(theme.slab, 0.5));
      }
      // Corte de la losa en los dos filos de un hueco. El del otro lado lleva una luz: es donde hay que caer.
      for (const [f, w, facing, brink] of [[a, wa, -1, track.isGap(from - 1)], [b, wb, 1, track.isGap(to + 1)]] as const) {
        if (!brink) continue;
        const face = (m: MeshBuilder, x: number, y0: number, y1: number, c: number): void => {
          const [p, q, r, s] = [point(f, x, y0), point(f, -x, y0), point(f, -x, y1), point(f, x, y1)].map((corner) => corner.addScaled(f.basis.forward, facing * (m === glow ? 1.5 : 0)));
          if (facing < 0) m.quad(p, q, r, s, c);
          else m.quad(q, p, s, r, c);
        };
        face(body, w + WALL_WIDTH + 10, -SLAB_DEPTH, 0, theme.slab);
        face(body, 110, -SLAB_DEPTH - 55, -SLAB_DEPTH, dim(theme.slab, 0.6));
        if (facing < 0) face(glow, w, -14, -5, PALETTE.white);
      }
      if (i % 8 < 3) paint(glow, 0, 5, 0, -5, 1.2, PALETTE.roadDash);
      if (!curved && i % 4 < 2) for (const e of [0.5, -0.5]) paint(glow, e, 4, e, -4, 1.2, LANE_MARK);
      if (isClosedSection(a.bend) && isClosedSection(b.bend)) continue;

      for (const [side, color] of [[1, PALETTE.edgeLeft], [-1, PALETTE.edgeRight]] as const) {
        const wall = (m: MeshBuilder, i0: number, h0: number, i1: number, h1: number, c: number): void => {
          // Se invierte el orden en el lado derecho para que la cara mire siempre a la pista.
          if (side > 0) strip(m, 1, i0, h0, 1, i1, h1, c);
          else strip(m, -1, -i1, h1, -1, -i0, h0, c);
        };
        const painted = (m: MeshBuilder, i0: number, i1: number, height: number, c: number): void =>
          (side > 0 ? paint(m, 1, i0, 1, i1, height, c) : paint(m, -1, -i1, -1, -i0, height, c));
        // Línea de borde y luz que derrama la barrera sobre el asfalto.
        painted(glow, 0, -7, 1, color);
        painted(body, -7, -EDGE_WIDTH, 0.8, PALETTE.dark);
        // Bordillo, o franja de peligro donde no hay muro: una u otra, que a la misma altura se verían a cuadraditos.
        const open = track.isOpen(from), hazard = i % 2 === 0 ? PALETTE.arrow : PALETTE.white;
        painted(glow, -EDGE_WIDTH, -SPILL_START, 1.2, open ? hazard : i % 4 < 2 ? RUMBLE_LIGHT : RUMBLE_DARK);
        const [p0, p1, p2, p3] = corners(side, -side * SPILL_START, 2, side, -side * SPILL_WIDTH, 2, lifts[i], lifts[i + 1]);
        const lit = dim(open ? PALETTE.arrow : color, theme.spill * 0.7);
        if (side > 0) wash.gradient(p0, p1, p2, p3, lit, 0);
        else wash.gradient(p1, p0, p3, p2, 0, lit);
        if (open) {
          // Sin muro, el canto queda a la vista.
          wall(glow, WALL_WIDTH, -2, 0, 0, hazard);
          wall(body, WALL_WIDTH + 10, -SLAB_DEPTH, WALL_WIDTH, -2, theme.slab);
          continue;
        }
        // Barrera: zócalo, tubo de luz, panel y remate inclinado.
        const joint = i % 4 === 0;
        wall(body, 0, 11, 0, 0, joint ? PALETTE.dark : PALETTE.barrier);
        wall(glow, 0.5, 17, 0.5, 11, i % 8 < 6 ? color : PALETTE.white);
        wall(body, 0, WALL_HEIGHT, 0, 17, joint ? PALETTE.dark : PALETTE.barrier);
        wall(body, WALL_WIDTH, WALL_HEIGHT + 5, 0, WALL_HEIGHT, i % 8 < 4 ? color : PALETTE.barrierTop);
        wall(body, WALL_WIDTH + 10, -SLAB_DEPTH, WALL_WIDTH, WALL_HEIGHT + 5, joint ? dim(theme.slab, 0.6) : theme.slab);
        wall(glow, WALL_WIDTH + 9, -10, WALL_WIDTH + 8, -4, color);
        // Los muros altos siguen hacia arriba en cristal, con el canto encendido: se ve lo que hay detrás.
        const top = track.wallTop(from), tall = top > TALL && Number.isFinite(top) ? top : 0;
        if (tall > 0) {
          wall(window, 3, tall - TALL_TRIM, 3, WALL_HEIGHT + 4, PALETTE.white);
          wall(body, 9, tall, 2, tall, PALETTE.barrierTop);
          wall(glow, 2, tall, 2, tall - TALL_TRIM, color);
        }
        // Balizas sobre la barrera, enfrentadas a los dos lados.
        if (i % 4 === 0) {
          track.sample(from + 9, near);
          const high = tall > 0 ? tall - WALL_HEIGHT : POST_HEIGHT;
          const post = (y0: number, y1: number) => (x: 0 | 1, y: 0 | 1, z: 0 | 1): Vec3 =>
            point(z ? near : a, side * (wa + 4 + ((side > 0 ? 1 - x : x) ? 7 : 0)), WALL_HEIGHT + (y ? y1 : y0));
          body.box(post(0, high - 16), PALETTE.barrierTop, PALETTE.barrierTop, false);
          glow.box(post(high - 16, high), i % 16 === 0 ? PALETTE.white : color, color, false);
        }
        // Contrafuertes exteriores.
        if (i % 8 === 0) {
          const along = 14;
          track.sample(from + along, near);
          const buttress = (x: number, y: number, z: number): Vec3 =>
            point(z ? near : a, side * (wa + WALL_WIDTH + (x ? (y ? 14 : 30) : 0)), y ? WALL_HEIGHT + 12 : -SLAB_DEPTH);
          body.box((x, y, z) => buttress(side > 0 ? 1 - x : x, y, z), PALETTE.barrierTop, color);
        }
      }
    }
    for (const [builder, material] of [[road, asphalt], [timber, wood], [body, solid], [wash, spill], [window, glass]] as const) {
      // El cilindro no tiene más cuerpo que sus luces.
      if (builder.isEmpty && (builder !== body || glow.isEmpty)) continue;
      const chunk = new THREE.Mesh(builder.build(builder === body ? { glow } : {}), material);
      chunk.matrixAutoUpdate = false;
      group.add(chunk);
      if (builder === road || builder === timber) surface.push(chunk.geometry);
    }
  }
  return surface;
}

export interface TrackView extends TrackDetail {
  /** Tramos de asfalto, para repasarlos mojados. */
  readonly surface: readonly THREE.BufferGeometry[];
}

/** @param name nombre de la pista, para sus paneles; @param laps vueltas de una carrera, para el de la salida */
export function createTrackView(track: Track, name: string, theme: Theme, landmarks: readonly Landmark[], laps: number): TrackView {
  const course = name.toUpperCase();
  const group = new THREE.Group(), surface = buildRoad(track, theme, group);
  group.add(createGroundView(track, theme.place !== 'glacier'));
  // En la selva los pórticos son árboles (jungle/bowers.ts).
  if (theme.place !== 'jungle') buildLandmarks(track, landmarks, group);
  buildSigns(track, group);
  buildStart(track, course, theme.place === 'arena' ? '30 SHIPS  ·  LAST ONE STANDING' : `START  ·  ${laps} LAPS`, group);
  if (landmarks.some(({ kind }) => kind === 'ring')) group.add(createRingGates(track, landmarks, track.ground));
  // En el cañón y en Death Race la sostiene su propia estructura (trestle.ts, killBox.ts).
  else if (theme.place !== 'canyon' && theme.place !== 'arena' && theme.place !== 'jungle') buildPillars(track, theme, track.ground, group);
  const detail = createTrackDetail(track, course, theme, landmarks);
  const parts = [detail, createLightTunnels(track, theme.tunnel), createLoopFrames(track, landmarks, track.ground, theme.place === 'canyon' ? COASTER_LOOP : NEON_LOOP), createJumpRamps(track), createLeapBands(track), createMinesView(track)];
  for (const part of parts) group.add(part.group);
  return { group, surface, animate: (seconds) => { for (const part of parts) part.animate(seconds); } };
}
