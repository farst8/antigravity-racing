import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { Vec3 } from '../math/vec3';
import type { LinePoint } from './clearance';
import type { Blinkers } from './cityLife';
import { createBeacons, createBlinkers, createFlames } from './cityLife';
import { standBox, strut } from './islands';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import { glowTexture } from './textures';
import { LIGHT_BLENDING } from './wetRoad';

/** Lo que hay en el mar: [x, z] de cada pieza y rutas de los cargueros. */
export interface SeaPlan {
  readonly lighthouses: ReadonlyArray<readonly [number, number]>;
  readonly rigs: ReadonlyArray<readonly [number, number]>;
  /** Parque eólico: esquina, separación y filas × columnas. */
  readonly windFarm: { readonly x: number; readonly z: number; readonly dx: number; readonly dz: number; readonly columns: number; readonly rows: number };
  /** Rutas rectas: eje por el que navegan, posición en el otro eje y sentido. */
  readonly routes: ReadonlyArray<{ readonly alongX: boolean; readonly at: number; readonly start: number; readonly speed: number }>;
  /** Centro del círculo por el que nada la ballena de luz, su radio y su altura sobre el agua. */
  readonly whale: { readonly x: number; readonly z: number; readonly radius: number; readonly height: number };
}

export const OCEAN_LIFE: SeaPlan = {
  lighthouses: [[11600, -500], [-1700, 3300], [-13800, 15800]],
  rigs: [[-5400, 9500], [13200, 21600], [14600, 2300], [-14800, 9400]],
  windFarm: { x: -15500, z: 21200, dx: 2300, dz: 1700, columns: 6, rows: 3 },
  routes: [
    { alongX: true, at: -1500, start: 0.42, speed: 95 }, { alongX: true, at: 20200, start: 0.63, speed: -80 },
    { alongX: false, at: 14300, start: 0.52, speed: 70 }, { alongX: false, at: -25200, start: 0.4, speed: -90 }, { alongX: true, at: -8200, start: 0.7, speed: 60 },
  ],
  whale: { x: -11200, z: 15600, radius: 2100, height: 1500 },
};

const STEEL = 0x1c242e;
const CONCRETE = 0x39434f;
const RUST = 0x5a2f22;
const YELLOW = 0x9a6a1c;
const WINDOW = 0xffc987;
const COLD = 0x8fe4f2;
const RED = 0xff3a2a;

/** Tronco de cono de `sides` caras. */
export function tower(m: MeshBuilder, x: number, z: number, y0: number, r0: number, y1: number, r1: number, sides: number, color: number): void {
  const p = (i: number, y: number, r: number): Vec3 => new Vec3(x + Math.cos((i / sides) * Math.PI * 2) * r, y, z - Math.sin((i / sides) * Math.PI * 2) * r);
  for (let i = 0; i < sides; i++) {
    m.quad(p(i, y0, r0), p(i + 1, y0, r0), p(i + 1, y1, r1), p(i, y1, r1), color);
    m.tri(new Vec3(x, y1, z), p(i, y1, r1), p(i + 1, y1, r1), color);
  }
}

/** Faros: torre a franjas sobre un islote de roca y dos haces que barren el mar. */
function createLighthouses(spots: SeaPlan['lighthouses'], sea: number, solid: MeshBuilder, glow: MeshBuilder): Blinkers {
  const group = new THREE.Group(), random = seededRandom(88), reach = 7200;
  const cone = new THREE.CylinderGeometry(560, 26, reach, 20, 1, true).translate(0, reach / 2, 0).rotateZ(-Math.PI / 2);
  // El haz se ve más cuanto más de frente se atraviesa, y se apaga con la distancia.
  const light = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...LIGHT_BLENDING,
    vertexShader: `
      varying float vAlong; varying vec3 vNormalView; varying vec3 vToEye;
      void main() {
        vec4 p = modelViewMatrix * vec4( position, 1.0 );
        vAlong = abs( position.x ) / ${reach.toFixed(1)};
        vNormalView = normalMatrix * normal; vToEye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying float vAlong; varying vec3 vNormalView; varying vec3 vToEye;
      void main() {
        float facing = abs( dot( normalize( vNormalView ), normalize( vToEye ) ) );
        gl_FragColor = vec4( vec3( 1.0, 0.93, 0.74 ) * pow( facing, 1.8 ) * pow( max( 0.0, 1.0 - vAlong ), 2.2 ) * 0.3, 1.0 );
        #include <colorspace_fragment>
      }`,
  });
  const lamps = spots.map(([x, z], n) => {
    for (let i = 0; i < 16; i++) {
      const a = random() * Math.PI * 2, r = random() * 270, w = 130 + random() * 190;
      standBox(solid, x + Math.cos(a) * r, sea - 40, z + Math.sin(a) * r, w, 70 + random() * 90 * (1 - r / 380), w * (0.6 + random() * 0.6), 0x141a20);
    }
    const base = sea + 90, height = 860;
    tower(solid, x, z, base - 60, 150, base, 140, 14, CONCRETE);
    for (let k = 0; k < 6; k++) tower(solid, x, z, base + (k / 6) * height, 96 - k * 7, base + ((k + 1) / 6) * height, 89 - k * 7, 14, k % 2 ? 0x8a2a22 : 0xa9b2ba);
    for (let k = 0; k < 5; k++) standBox(glow, x, base + 90 + k * 150, z, 2 * (98 - k * 8.4), 20, 22, WINDOW);
    tower(solid, x, z, base + height, 92, base + height + 14, 92, 14, STEEL);
    tower(glow, x, z, base + height + 14, 44, base + height + 84, 44, 10, 0xfff0c4);
    tower(solid, x, z, base + height + 84, 62, base + height + 130, 6, 10, 0x8a2a22);
    // Casa del farero.
    standBox(solid, x - 170, base - 40, z + 60, 150, 110, 110, CONCRETE, STEEL); standBox(glow, x - 170, base + 10, z + 60, 154, 26, 60, WINDOW);
    const head = new THREE.Group(), halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffe9b8, transparent: true, depthWrite: false, fog: false, ...LIGHT_BLENDING }));
    head.position.set(x, base + height + 50, z);
    const one = new THREE.Mesh(cone, light), other = new THREE.Mesh(cone, light);
    other.rotation.y = Math.PI;
    head.add(one, other, halo);
    group.add(head);
    return { head, halo, phase: n * 1.9 };
  });
  return {
    group,
    animate(seconds) {
      for (const { head, halo, phase } of lamps) {
        head.rotation.y = seconds * 0.62 + phase;
        halo.scale.setScalar(900 + 260 * Math.sin(seconds * 5.4 + phase) ** 2);
      }
    },
  };
}

/** Plataforma petrolífera: patas de celosía, dos cubiertas, torre de perforación, grúa, helipuerto y antorcha. Devuelve la boca de la antorcha. */
function raiseRig(solid: MeshBuilder, glow: MeshBuilder, beacons: THREE.Vector3[], x: number, z: number, sea: number, random: () => number): THREE.Vector3 {
  const at = (dx: number, dy: number, dz: number): Vec3 => new Vec3(x + dx, sea + dy, z + dz), half = 300, deck = 330;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    strut(solid, at(sx * (half + 40), -30, sz * (half + 40)), at(sx * (half - 40), deck, sz * (half - 40)), 58, YELLOW);
    standBox(glow, x + sx * (half + 28), sea + 60, z + sz * (half + 28), 64, 7, 64, RED);
  }
  // Arriostrado en equis de los cuatro costados.
  for (const s of [-1, 1]) for (const [y0, y1] of [[10, 170], [170, 320]] as const) {
    const w0 = half + 30 - y0 * 0.2, w1 = half + 30 - y1 * 0.2;
    for (const k of [-1, 1]) {
      strut(solid, at(-k * w0, y0, s * w0), at(k * w1, y1, s * w1), 14, STEEL);
      strut(solid, at(s * w0, y0, -k * w0), at(s * w1, y1, k * w1), 14, STEEL);
    }
  }
  standBox(solid, x, sea + deck, z, 900, 34, 900, CONCRETE, STEEL);
  standBox(solid, x - 40, sea + deck + 150, z + 30, 760, 26, 720, CONCRETE, STEEL);
  for (const y of [deck + 40, deck + 182]) standBox(glow, x, sea + y, z, y < deck + 100 ? 700 : 560, 5, y < deck + 100 ? 700 : 520, 0x6b4a22);
  for (const s of [-1, 1]) {
    standBox(glow, x, sea + deck + 12, z + s * 450, 880, 8, 4, WINDOW); standBox(glow, x + s * 450, sea + deck + 12, z, 4, 8, 880, WINDOW);
  }
  // Módulos entre cubiertas, con ventanas.
  for (let i = 0; i < 14; i++) {
    const w = 80 + random() * 130, d = 80 + random() * 130, h = 60 + random() * 56, px = x + (random() - 0.5) * 660, pz = z + (random() - 0.5) * 660;
    standBox(solid, px, sea + deck + 34, pz, w, h, d, random() < 0.3 ? RUST : 0x2a333e, STEEL);
    standBox(glow, px, sea + deck + 34 + h * 0.5, pz, w + 3, 9, d + 3, random() < 0.7 ? WINDOW : COLD);
  }
  // Alojamientos y helipuerto.
  standBox(solid, x + 230, sea + deck + 176, z - 180, 250, 190, 280, 0x46515d, STEEL);
  for (let k = 0; k < 4; k++) standBox(glow, x + 230, sea + deck + 196 + k * 44, z - 180, 254, 12, 284, k === 2 ? COLD : WINDOW);
  standBox(solid, x + 280, sea + deck + 372, z - 220, 300, 12, 300, STEEL, 0x1a2a2c);
  for (const s of [-1, 1]) { standBox(glow, x + 280, sea + deck + 384, z - 220 + s * 144, 290, 5, 5, 0x57e08a); standBox(glow, x + 280 + s * 144, sea + deck + 384, z - 220, 5, 5, 290, 0x57e08a); }
  // Torre de perforación en celosía.
  const foot = deck + 176, peak = foot + 760, r = (y: number): number => 95 - 72 * ((y - foot) / (peak - foot)), leg = (sx: number, sz: number, y: number): Vec3 => at(-110 + sx * r(y), y, 60 + sz * r(y));
  const levels = 6;
  for (const [sx, sz, tx, tz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) {
    strut(solid, leg(sx, sz, foot), leg(sx, sz, peak), 13, RUST);
    for (let k = 0; k < levels; k++) {
      const y0 = foot + ((peak - foot) * k) / levels, y1 = foot + ((peak - foot) * (k + 1)) / levels;
      strut(solid, leg(sx, sz, y0), leg(tx, tz, y1), 7, RUST); strut(solid, leg(sx, sz, y1), leg(tx, tz, y1), 7, RUST);
    }
  }
  for (const k of [0.35, 0.7]) standBox(glow, x - 110, sea + foot + (peak - foot) * k, z + 60, 2.1 * r(foot + (peak - foot) * k), 8, 2.1 * r(foot + (peak - foot) * k), RED);
  beacons.push(new THREE.Vector3(x - 110, sea + peak + 20, z + 60), new THREE.Vector3(x + 280, sea + deck + 400, z - 370));
  // Grúa y brazo de la antorcha.
  strut(solid, at(320, deck + 176, 300), at(320, deck + 420, 300), 40, YELLOW); strut(solid, at(320, deck + 400, 300), at(720, deck + 620, 420), 20, YELLOW);
  strut(solid, at(-400, deck + 30, -300), at(-920, deck + 500, -640), 26, STEEL); strut(solid, at(-400, deck + 160, -330), at(-900, deck + 510, -640), 10, STEEL);
  return new THREE.Vector3(x - 920, sea + deck + 512, z - 640);
}

/** Carguero de proa a +X, con pilas de contenedores, puente iluminado y luces de navegación. */
function cargoGeometry(seed: number): THREE.BufferGeometry {
  const solid = new MeshBuilder(), glow = new MeshBuilder(), random = seededRandom(seed), v = (x: number, y: number, z: number): Vec3 => new Vec3(x, y, z);
  const L = 620, B = 100, D = 92, hull = 0x20303a, red = 0x4a1d18;
  // Casco: cuerpo recto, proa afilada con lanzamiento y popa.
  const ribs: ReadonlyArray<readonly [number, number, number]> = [[-L, 0.82, 0.96], [-L * 0.86, 1, 1], [L * 0.7, 1, 1], [L * 0.9, 0.52, 0.8], [L, 0.02, 0.16]];
  for (let i = 0; i + 1 < ribs.length; i++) {
    const [x0, low0, high0] = ribs[i], [x1, low1, high1] = ribs[i + 1], lean = i === 3 ? 60 : 0, lean0 = i === 4 ? 60 : 0;
    for (const s of [1, -1]) {
      const a = v(x0, -20, s * B * low0), b = v(x1, -20, s * B * low1), c = v(x1 + lean, D, s * B * high1), d = v(x0 + lean0, D, s * B * high0);
      const mid = (p: Vec3, q: Vec3): Vec3 => new Vec3().copy(p).addScaled(new Vec3().subVectors(q, p), 0.34), e = mid(a, d), f = mid(b, c);
      if (s > 0) { solid.quad(a, b, f, e, red); solid.quad(e, f, c, d, hull); } else { solid.quad(b, a, e, f, red); solid.quad(f, e, d, c, hull); }
    }
    solid.quad(v(x0 + lean0, D, B * high0), v(x1 + lean, D, B * high1), v(x1 + lean, D, -B * high1), v(x0 + lean0, D, -B * high0), 0x161c22);
  }
  solid.quad(v(-L, -20, -B * 0.82), v(-L, -20, B * 0.82), v(-L, D, B * 0.96), v(-L, D, -B * 0.96), hull);
  // Contenedores.
  for (let x = -L * 0.56; x < L * 0.78; x += 76) for (let row = -2; row <= 2; row++) {
    const high = 1 + Math.floor(random() * 4);
    for (let n = 0; n < high; n++) standBox(solid, x, D + n * 30, row * 36, 70, 28, 33, [0x4a2a20, 0x1f3f4a, 0x4a4426, 0x27304a, 0x3a3f45][Math.floor(random() * 5)]);
  }
  // Puente, chimenea y mástil.
  standBox(solid, -L * 0.76, D, 0, 120, 210, 168, 0x4b5661, STEEL); standBox(solid, -L * 0.74, D + 210, 0, 90, 34, 224, 0x4b5661, STEEL);
  for (let k = 0; k < 5; k++) standBox(glow, -L * 0.76, D + 26 + k * 38, 0, 123, 9, 150, k % 2 ? WINDOW : 0xffe3b4);
  standBox(glow, -L * 0.74, D + 218, 0, 93, 14, 214, COLD);
  standBox(solid, -L * 0.9, D, 0, 70, 200, 60, red, STEEL); standBox(solid, -L * 0.74, D + 244, 0, 9, 90, 9, STEEL);
  standBox(glow, -L * 0.74, D + 330, 0, 16, 14, 16, 0xffffff); standBox(glow, L * 0.92, D + 60, 0, 12, 12, 12, 0xffffff); standBox(solid, L * 0.92, D, 0, 6, 60, 6, STEEL);
  // Babor rojo y estribor verde.
  standBox(glow, -L * 0.74, D + 200, -114, 18, 16, 10, 0xff3020); standBox(glow, -L * 0.74, D + 200, 114, 18, 16, 10, 0x30ff70);
  for (let x = -L * 0.5; x < L * 0.8; x += 150) for (const s of [1, -1]) standBox(glow, x, D + 6, s * 96, 10, 8, 6, WINDOW);
  return solid.build({ glow });
}

/** Estela: dos crestas de espuma que se abren tras el casco. */
function wakeGeometry(): THREE.BufferGeometry {
  const m = new MeshBuilder(), v = (x: number, z: number): Vec3 => new Vec3(x, 2.5, z);
  for (const s of [1, -1]) {
    const p = [v(560, s * 40), v(560, s * 58), v(-3400, s * 640), v(-3400, s * 400)] as const;
    if (s > 0) m.gradient(p[1], p[2], p[3], p[0], 0x2f5560, 0); else m.gradient(p[0], p[3], p[2], p[1], 0x2f5560, 0);
  }
  const p = [v(-600, -70), v(-600, 70), v(-3000, 150), v(-3000, -150)] as const;
  m.gradient(p[0], p[3], p[2], p[1], 0x27474f, 0);
  return m.build();
}

const ROUTE = 36000;

function createCargo(routes: SeaPlan['routes'], sea: number): Blinkers {
  const group = new THREE.Group(), paint = mixedMaterial();
  const foam = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...LIGHT_BLENDING });
  const wake = wakeGeometry();
  const ships = routes.map(({ alongX, at, start, speed }, i) => {
    const ship = new THREE.Group();
    ship.add(new THREE.Mesh(cargoGeometry(40 + i), paint), new THREE.Mesh(wake, foam));
    ship.rotation.y = (alongX ? 0 : -Math.PI / 2) + (speed < 0 ? Math.PI : 0);
    group.add(ship);
    return { ship, alongX, at, start, speed };
  });
  return {
    group,
    animate(seconds) {
      for (const { ship, alongX, at, start, speed } of ships) {
        const turn = start + (seconds * speed) / (2 * ROUTE), along = (turn - Math.floor(turn)) * 2 * ROUTE - ROUTE;
        ship.position.set(alongX ? along : at, sea + 3 * Math.sin(seconds * 0.5 + at), alongX ? at : along);
      }
    },
  };
}

/** Aerogeneradores en el mar, con las palas en marcha. */
function createWindFarm({ x, z, dx, dz, columns, rows }: SeaPlan['windFarm'], sea: number, solid: MeshBuilder, glow: MeshBuilder, beacons: THREE.Vector3[]): Blinkers {
  const random = seededRandom(5150), hubs: Array<{ readonly place: THREE.Vector3; readonly phase: number; readonly rate: number }> = [], height = 1250;
  for (let c = 0; c < columns; c++) for (let r = 0; r < rows; r++) {
    const px = x + (c + (r % 2) * 0.5) * dx + (random() - 0.5) * 300, pz = z + r * dz + (random() - 0.5) * 300;
    tower(solid, px, pz, sea - 20, 62, sea + 70, 62, 10, YELLOW); tower(solid, px, pz, sea + 70, 40, sea + height, 24, 10, 0x7d8894);
    standBox(solid, px, sea + height - 20, pz + 10, 54, 56, 170, 0x7d8894); standBox(glow, px, sea + 74, pz, 100, 6, 100, WINDOW);
    beacons.push(new THREE.Vector3(px, sea + height + 60, pz + 40));
    hubs.push({ place: new THREE.Vector3(px, sea + height + 8, pz - 92), phase: random() * 6, rate: 0.75 + random() * 0.3 });
  }
  const m = new MeshBuilder();
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2, along = (d: number, side: number, deep: number): Vec3 => new Vec3(Math.cos(a) * d - Math.sin(a) * side, Math.sin(a) * d + Math.cos(a) * side, deep);
    m.box((i, j, n) => along(j ? 760 : 20, (i - 0.5) * (j ? 14 : 62) * -1, (n - 0.5) * (j ? 5 : 22)), 0x99a4ae);
  }
  tower(m, 0, 0, 0, 1, 1, 1, 3, STEEL);
  const rotors = new THREE.InstancedMesh(m.build(), mixedMaterial({ side: THREE.DoubleSide }), hubs.length), matrix = new THREE.Matrix4(), group = new THREE.Group();
  const turn = (seconds: number): void => {
    hubs.forEach(({ place, phase, rate }, i) => rotors.setMatrixAt(i, matrix.makeRotationZ(phase + seconds * rate).setPosition(place)));
    rotors.instanceMatrix.needsUpdate = true;
  };
  turn(0);
  rotors.computeBoundingSphere();
  group.add(rotors);
  return { group, animate: turn };
}

/** Boyas a los dos lados de la pista, rojas a babor y verdes a estribor: marcan por dónde sigue desde lejos. */
function createBuoys(line: readonly LinePoint[], onLand: (x: number, z: number) => boolean, sea: number, solid: MeshBuilder): Blinkers[] {
  const lamps: readonly [THREE.Vector3[], THREE.Vector3[]] = [[], []], every = 5, offset = 620;
  for (let i = 0; i < line.length; i += every) {
    const [x, z] = line[i], [bx, bz] = line[(i - 1 + line.length) % line.length], [ax, az] = line[(i + 1) % line.length], len = Math.hypot(ax - bx, az - bz);
    [1, -1].forEach((side, n) => {
      const px = x + ((az - bz) / len) * side * offset, pz = z - ((ax - bx) / len) * side * offset;
      if (onLand(px, pz) || line.some((q) => Math.hypot(q[0] - px, q[1] - pz) < offset - 60)) return;
      const color = n ? 0x1f5a34 : 0x6a2018;
      tower(solid, px, pz, sea - 10, 34, sea + 16, 34, 8, color); tower(solid, px, pz, sea + 16, 26, sea + 92, 7, 6, color);
      lamps[n].push(new THREE.Vector3(px, sea + 100, pz));
    });
  }
  const beat = '0.25 + 0.75 * step( beat, 0.35 )';
  return [createBlinkers(lamps[0], 'vec3( 1.0, 0.2, 0.12 )', 60000, 0.8, beat), createBlinkers(lamps[1], 'vec3( 0.16, 1.0, 0.45 )', 60000, 0.8, beat)];
}

/**
 * Ballena de luz: un holograma enorme que nada en círculos junto al cilindro. El cuerpo es una malla de anillos;
 * la ondulación, las líneas y el parpadeo los hace la tarjeta gráfica.
 */
function createWhale({ x, z, radius, height }: SeaPlan['whale'], sea: number): Blinkers {
  const LENGTH = 2900, RINGS = 44, SIDES = 18, positions: number[] = [], index: number[] = [];
  // Perfil de una ballena azul, de la boca (0) a la raíz de la cola (1): semiancho, lomo y vientre.
  const profile = (t: number): readonly [number, number, number] => {
    const body = Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.08) ** 0.62) ** 0.8;
    return [300 * body * (1 - 0.35 * t) + 8, 215 * body * (1 - 0.3 * t) + 8, 330 * body * (1 - 0.55 * t) + 8];
  };
  for (let r = 0; r <= RINGS; r++) {
    const t = r / RINGS, [w, back, belly] = profile(t);
    for (let s = 0; s < SIDES; s++) {
      const a = (s / SIDES) * Math.PI * 2, up = Math.sin(a);
      positions.push((0.5 - t) * LENGTH, up * (up > 0 ? back : belly), Math.cos(a) * w);
      if (r < RINGS) { const p = r * SIDES + s, q = r * SIDES + ((s + 1) % SIDES); index.push(p, q, p + SIDES, q, q + SIDES, p + SIDES); }
    }
  }
  /** Aleta como abanico de triángulos sobre un contorno. */
  const fin = (outline: ReadonlyArray<readonly [number, number, number]>): void => {
    const first = positions.length / 3;
    for (const p of outline) positions.push(...p);
    for (let i = 1; i + 1 < outline.length; i++) index.push(first, first + i, first + i + 1);
  };
  const tail = -LENGTH / 2;
  for (const s of [1, -1]) {
    fin([[tail + 60, 0, 0], [tail - 60, 10, s * 210], [tail - 330, 20, s * 560], [tail - 300, 16, s * 380], [tail - 215, 0, s * 70], [tail - 170, 0, 0]]);
    fin([[620, -170, s * 230], [470, -230, s * 420], [150, -330, s * 760], [90, -340, s * 740], [250, -240, s * 420], [400, -180, s * 250]]);
  }
  fin([[-620, 120, 0], [-790, 250, 0], [-840, 236, 0], [-800, 110, 0]]);
  const geometry = new THREE.BufferGeometry(), time = { value: 0 };
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...LIGHT_BLENDING,
    vertexShader: `
      uniform float time; varying vec3 vBody; varying vec3 vNormalView; varying vec3 vToEye;
      void main() {
        vec3 p = position;
        vBody = position;
        // Nada curvada por el círculo que recorre y batiendo la cola, más cuanto más atrás.
        float back = 0.5 - p.x / ${LENGTH.toFixed(1)};
        p.y += sin( time * 0.9 - back * 3.4 ) * ( 26.0 + 210.0 * back * back );
        p.z += p.x * p.x / ${(2 * radius).toFixed(1)};
        vec4 view = modelViewMatrix * vec4( p, 1.0 );
        vNormalView = normalMatrix * normal; vToEye = -view.xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float time; varying vec3 vBody; varying vec3 vNormalView; varying vec3 vToEye;
      void main() {
        float rim = 1.0 - abs( dot( normalize( vNormalView ), normalize( vToEye ) ) );
        // Malla de proyección: anillos a lo largo y líneas que suben.
        float ring = smoothstep( 0.80, 1.0, cos( vBody.x * 0.0952 ) ), scan = 0.7 + 0.3 * sin( vBody.y * 0.11 - time * 5.0 );
        // Pliegues de la garganta y ojo.
        float throat = step( 180.0, vBody.x ) * step( vBody.y, -30.0 ) * smoothstep( 0.2, 1.0, sin( vBody.z * 0.17 ) );
        float eye = smoothstep( 46.0, 18.0, distance( vBody.xy, vec2( 930.0, -40.0 ) ) );
        float glitch = step( 0.988, fract( sin( floor( time * 6.0 ) * 12.9 ) * 437.5 ) );
        vec3 tone = mix( vec3( 0.10, 0.42, 0.95 ), vec3( 0.42, 0.95, 1.0 ), rim );
        float light = 0.05 + 0.5 * pow( max( 0.0, rim ), 1.7 ) + 0.16 * ring + 0.12 * throat;
        gl_FragColor = vec4( ( tone * light * scan + vec3( 0.8, 1.0, 1.0 ) * eye * 0.7 ) * ( 0.85 - 0.5 * glitch ) * exp( -length( vToEye ) * 0.00006 ), 1.0 );
      }`,
  });
  const whale = new THREE.Mesh(geometry, material), group = new THREE.Group();
  whale.frustumCulled = false;
  group.add(whale);
  return {
    group,
    animate(seconds) {
      time.value = seconds;
      const a = seconds * 0.05;
      whale.position.set(x + Math.cos(a) * radius, sea + height + 130 * Math.sin(seconds * 0.17), z - Math.sin(a) * radius);
      // La cabeza mira a +X: avanza a lo largo de la tangente del círculo.
      whale.rotation.y = a + Math.PI / 2;
    },
  };
}

/** Todo lo que vive en el mar, en pocas mallas. */
export function createSeaLife(plan: SeaPlan, sea: number, line: readonly LinePoint[], onLand: (x: number, z: number) => boolean): Blinkers {
  const solid = new MeshBuilder(), glow = new MeshBuilder(), beacons: THREE.Vector3[] = [], random = seededRandom(404);
  const flares = plan.rigs.map(([x, z]) => raiseRig(solid, glow, beacons, x, z, sea, random));
  const flames = createFlames(flares);
  const parts: Blinkers[] = [
    createLighthouses(plan.lighthouses, sea, solid, glow), createWindFarm(plan.windFarm, sea, solid, glow, beacons),
    createCargo(plan.routes, sea), ...createBuoys(line, onLand, sea, solid), createWhale(plan.whale, sea),
    createBeacons(beacons),
  ];
  const group = new THREE.Group();
  group.add(new THREE.Mesh(solid.build({ glow }), mixedMaterial()), flames.group);
  for (const part of parts) group.add(part.group);
  return { group, animate: (seconds) => { flames.animate(seconds); for (const part of parts) part.animate(seconds); } };
}
