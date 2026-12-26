import * as THREE from 'three';
import { Vec3 } from '../math/vec3';
import type { Landmark } from '../track/landmarks';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import type { Living } from './cityLife';
import type { Arcology } from './cityPlans';
import { strut } from './islands';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import { PALETTE } from './palette';
import { SLAB_DEPTH, WALL_WIDTH, point, roadHalf } from './roadShape';
import { glowTexture } from './textures';

/**
 * Lo que sostiene y llena la pista de Death Race: la viga que la recorre por fuera, garras a los lados, columnas, un reactor en el
 * centro atado a las esquinas y una corona que gira por encima. Diseño propio. Todo va por fuera del asfalto y de por donde caen las naves.
 */
const STEEL = 0x2b2a32;
const DARK = 0x16151b;
const RUST = 0x452c26;
const EMBER = 0xff4a28;
const AMBER = 0xffa648;
const ICE = 0x59dff0;

/** Viga maestra bajo la losa: semiancho, y entre qué profundidades va. */
const GIRDER = { half: 170, top: 135, bottom: 430 } as const;
const GIRDER_BAYS = 132;
/** Garras: separación, cuánto asoman del borde y hasta dónde suben. */
const CLAW_SPACING = 640;
const CLAW_REACH = 190;
const CLAW_HEIGHT = 190;
const CLAW_DEPTH = 64;
/** Las gradas ocupan los lados de la recta de meta (trackDetail.ts). */
const STANDS = [-2000, 1150] as const;
/** Arcos y pantallas cruzan la pista: ahí no caben garras. */
const ARCH_ROOM = 170;
const COLUMN_SPACING = 1150;

const CORE = 620;
/** Jaula del reactor, y distancia a la que acaban los tirantes en cada esquina, contada desde el asfalto. */
const CAGE = 1500;
const ANCHOR = 330;
/** Los tirantes van por fuera de la calzada: tan lejos del plano de la pista como esto. */
const TIE_ASIDE = 760;
const TIE_BAYS = 13;
const TIE_WIDTH = 92;
/** Giro de cada aro del reactor: radio, inclinación y velocidad. */
const GIMBALS = [[980, 0.35, 0.21, EMBER], [1190, -0.7, -0.15, AMBER], [1400, 1.15, 0.1, ICE]] as const;
/** Corona por encima del techo: altura y los dos aros. */
const CROWN_RISE = 2300;
const CROWN = [[3300, 0.045, EMBER], [4300, -0.03, AMBER]] as const;

/** Centro del cuadrado. */
export function centreOf(track: Track): Vec3 {
  const f = createFrame();
  let low = Infinity, high = -Infinity, left = Infinity, right = -Infinity;
  for (let s = 0; s < track.length; s += 100) {
    const { pos: { x, y } } = track.sample(s, f);
    low = Math.min(low, y); high = Math.max(high, y);
    left = Math.min(left, x); right = Math.max(right, x);
  }
  return new Vec3((left + right) / 2, (low + high) / 2, 0);
}

/** Viga, garras y luces que siguen a la pista. Van en varias mallas para no dibujar lo que queda a la espalda. */
function frameParts(track: Track, landmarks: readonly Landmark[]): THREE.BufferGeometry[] {
  const chunks = Array.from({ length: 12 }, () => ({ solid: new MeshBuilder(), glow: new MeshBuilder() })), a = createFrame(), b = createFrame();
  const chunk = (s: number): (typeof chunks)[number] => chunks[Math.floor((track.wrap(s) / track.length) * chunks.length) % chunks.length];
  const bay = track.length / GIRDER_BAYS, { half, top, bottom } = GIRDER;
  for (let i = 0; i < GIRDER_BAYS; i++) {
    const s = i * bay, { solid, glow } = chunk(s);
    track.sample(s, a); track.sample(s + bay, b);
    solid.box((x, y, z) => point(z ? a : b, x ? -half : half, y ? -top : -bottom), i % 4 === 0 ? RUST : i % 2 ? STEEL : DARK);
    for (const side of [1, -1]) {
      // Brazos de la viga al borde de la losa y dos líneas de luz por el costado.
      strut(solid, point(a, side * half, -bottom + 40), point(a, side * (roadHalf(track, s, a) - 10), -SLAB_DEPTH - 70), 34, STEEL);
      strut(glow, point(a, side * (half + 6), -top - 60), point(b, side * (half + 6), -top - 60), 12, i % 8 < 6 ? EMBER : PALETTE.white);
      strut(glow, point(a, side * (half + 6), -bottom + 24), point(b, side * (half + 6), -bottom + 24), 8, AMBER);
    }
  }
  const claws = Math.round(track.length / CLAW_SPACING);
  for (let i = 0; i < claws; i++) {
    const s = ((i + 0.5) * track.length) / claws, near = s > track.length / 2 ? s - track.length : s;
    if (near > STANDS[0] && near < STANDS[1]) continue;
    // Por los lados abiertos caen las naves: ahí no asoma nada.
    if ([-300, 0, 300].some((d) => track.isOpen(s + d)) || landmarks.some((l) => Math.abs(l.s - s) < ARCH_ROOM)) continue;
    track.sample(s, a); track.sample(s + CLAW_DEPTH, b);
    const w = roadHalf(track, s, a) + WALL_WIDTH, { solid, glow } = chunk(s);
    for (const side of [1, -1]) {
      const tone = side > 0 ? PALETTE.edgeLeft : PALETTE.edgeRight;
      /** Tramo de la garra entre dos puntos de la sección, con su grueso hacia fuera. */
      const limb = (m: MeshBuilder, x0: number, y0: number, x1: number, y1: number, t0: number, t1: number, color: number, inset = 0): void => {
        const long = Math.hypot(x1 - x0, y1 - y0), nx = (y1 - y0) / long, ny = -(x1 - x0) / long;
        m.box((k, j, z) => {
          const u = k ? x1 : x0, v = k ? y1 : y0, t = j ? (k ? t1 : t0) : 0;
          return point(z ? b : a, side * (u + nx * t), v + ny * t).addScaled(a.basis.forward, z ? inset : -inset);
        }, color);
      };
      limb(solid, half, -bottom + 60, w + CLAW_REACH * 0.7, -150, 70, 56, STEEL);
      limb(solid, w + CLAW_REACH * 0.7, -150, w + CLAW_REACH, 40, 56, 44, DARK);
      limb(solid, w + CLAW_REACH, 40, w + CLAW_REACH * 0.78, CLAW_HEIGHT, 44, 16, STEEL);
      // Filo encendido por la cara de dentro.
      limb(glow, w + CLAW_REACH - 4, 44, w + CLAW_REACH * 0.78 - 4, CLAW_HEIGHT - 8, 5, 5, tone, -25);
      limb(glow, w + CLAW_REACH * 0.7 - 5, -140, w + CLAW_REACH - 5, 28, 5, 5, EMBER, -25);
    }
  }
  return chunks.map(({ solid, glow }) => solid.build({ glow }));
}

/** Columnas del suelo, anclajes de las paredes a las dos torres que las sujetan, y tirantes de las esquinas al reactor. */
function supports(track: Track, centre: Vec3, towers: readonly Arcology[]): THREE.BufferGeometry {
  const solid = new MeshBuilder(), glow = new MeshBuilder(), f = createFrame(), { ground } = track;
  for (let s = 0; s < track.length; s += COLUMN_SPACING) {
    const { pos, basis: { up } } = track.sample(s, f);
    if (up.y < 0.999) continue;
    const top = pos.y - GIRDER.bottom;
    for (const z of [-1, 1]) {
      solid.box((x, y, k) => new Vec3(pos.x + (x - 0.5) * (y ? 90 : 170), y ? top : ground, z * (y ? 110 : 260) + (k - 0.5) * (y ? 90 : 170)), STEEL);
      glow.box((x, y, k) => new Vec3(pos.x + (x - 0.5) * 138, ground + (y ? 520 : 506), z * 206 + (k - 0.5) * 138), EMBER);
    }
    solid.box((x, y, k) => new Vec3(pos.x + (x - 0.5) * 60, ground + (y ? 640 : 560), (k - 0.5) * 420), DARK);
  }
  // Cada pared cuelga de su torre: puntales a varias alturas, tumbados y en aspa.
  for (const { x, z, base, top, height } of towers) {
    const side = Math.sign(x - centre.x), wall = centre.x + side * (track.sample(track.length * 0.22, f).pos.x - centre.x + GIRDER.bottom);
    const slope = (y: number): number => x - side * ((base + (top - base) * (y / height)) / 2 + 30);
    for (let k = 0; k < 6; k++) {
      const y = 3300 + k * 1050;
      if (y > height - 200) break;
      for (const d of [-150, 150]) {
        strut(solid, new Vec3(wall, ground + y, z + d), new Vec3(slope(y), ground + y, z + d * 1.8), 66, STEEL);
        strut(solid, new Vec3(wall, ground + y, z + d), new Vec3(slope(y - 700), ground + y - 700, z + d * 1.8), 38, DARK);
      }
      strut(glow, new Vec3(wall, ground + y + 40, z), new Vec3(slope(y), ground + y + 40, z), 12, k % 2 ? AMBER : EMBER);
    }
  }
  for (const { from, to } of ties(track, centre)) {
    const axis = new Vec3().subVectors(to, from).normalize(), across = new Vec3().crossVectors(axis, new Vec3(0, 0, 1)).normalize(), deep = new Vec3().crossVectors(axis, across);
    const chord = (t: number, k: number): Vec3 => {
      const angle = (k / 3) * Math.PI * 2, r = TIE_WIDTH * (1.25 - 0.55 * t);
      return new Vec3().lerpVectors(from, to, t).addScaled(across, Math.cos(angle) * r).addScaled(deep, Math.sin(angle) * r);
    };
    for (let i = 0; i < TIE_BAYS; i++) {
      const t0 = i / TIE_BAYS, t1 = (i + 1) / TIE_BAYS;
      for (let k = 0; k < 3; k++) {
        strut(solid, chord(t0, k), chord(t1, k), 26, STEEL);
        strut(solid, chord(t0, k), chord(t1, k + 1), 13, DARK);
        strut(i % 3 ? solid : glow, chord(t0, k), chord(t0, k + 1), 14, i % 3 ? DARK : EMBER);
      }
    }
  }
  return solid.build({ glow });
}

/** Por dónde va cada tirante: de las cuatro esquinas a la jaula, dos por esquina, uno a cada lado de la pista. */
function ties(track: Track, centre: Vec3): ReadonlyArray<{ readonly from: Vec3; readonly to: Vec3 }> {
  const f = createFrame(), out: Array<{ from: Vec3; to: Vec3 }> = [];
  for (let s = 0, last = -Infinity; s < track.length; s += 25) {
    const { pos, basis: { up } } = track.sample(s, f);
    // En mitad de cada esquina, lo que queda arriba apunta al centro en diagonal.
    if (Math.abs(Math.abs(up.x) - Math.abs(up.y)) > 0.012 || s - last < 2000) continue;
    last = s;
    const inward = new Vec3().subVectors(centre, pos).normalize();
    for (const z of [-TIE_ASIDE, TIE_ASIDE]) {
      const from = new Vec3().copy(pos).addScaled(inward, ANCHOR), to = new Vec3().copy(centre).addScaled(inward, -CAGE);
      from.z = z; to.z = z * 0.62;
      out.push({ from, to });
    }
  }
  return out;
}

/** Aro de acero con luces, tumbado y con el centro en el origen. */
function hoop(radius: number, thick: number, tall: number, sides: number, tone: number): THREE.BufferGeometry {
  const solid = new MeshBuilder(), glow = new MeshBuilder();
  const at = (i: number, r: number, y: number): Vec3 => new Vec3(Math.cos((i / sides) * Math.PI * 2) * r, y, -Math.sin((i / sides) * Math.PI * 2) * r);
  for (let i = 0; i < sides; i++) {
    solid.box((x, y, z) => at(i + x, radius + (z ? thick : 0), y ? tall : -tall), i % 6 === 0 ? RUST : i % 2 ? STEEL : DARK);
    if (i % 6 === 5) continue;
    glow.box((x, y, z) => at(i + 0.08 + x * 0.84, radius + (z ? -3 : -9), y ? tall * 0.22 : -tall * 0.22), tone);
    glow.box((x, y, z) => at(i + 0.2 + x * 0.6, radius + thick + (z ? 9 : 3), y ? tall * 0.16 : -tall * 0.16), tone);
  }
  return solid.build({ glow });
}

const GLOW_VERTEX = `
varying vec3 vNormalView;
varying vec3 vPlace;
void main() {
  vPlace = normalize( position );
  vNormalView = normalize( normalMatrix * normal );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;
/** Plasma del reactor: remolinos que se retuercen sobre sí mismos, blancos en lo más caliente. */
const CORE_FRAGMENT = `
uniform float time;
varying vec3 vNormalView;
varying vec3 vPlace;
void main() {
  vec3 p = vPlace * 3.4;
  for ( int i = 0; i < 3; i ++ ) p += sin( p.yzx * 1.75 + time * vec3( 0.7, -0.5, 0.9 ) ) * 0.62;
  float heat = 0.5 + 0.5 * sin( p.x + p.y * 1.3 + p.z );
  float rim = pow( max( 0.0, 1.0 - abs( vNormalView.z ) ), 1.6 );
  vec3 color = mix( vec3( 0.62, 0.05, 0.02 ), vec3( 1.0, 0.36, 0.1 ), smoothstep( 0.1, 0.62, heat ) );
  color = mix( color, vec3( 1.0, 0.93, 0.8 ), smoothstep( 0.62, 1.0, heat ) );
  gl_FragColor = vec4( color + vec3( 1.0, 0.42, 0.16 ) * rim * 0.75, 1.0 );
  #include <colorspace_fragment>
}`;
const PULSE_VERTEX = `
varying float vAlong;
varying float vEdge;
void main() {
  vAlong = position.y + 0.5;
  vec4 view = viewMatrix * instanceMatrix * vec4( position, 1.0 );
  vEdge = abs( normalize( ( viewMatrix * instanceMatrix * vec4( normal, 0.0 ) ).xyz ).z );
  gl_Position = projectionMatrix * view;
}`;
/** Pulsos que corren por dentro de los tirantes, de las esquinas al reactor. */
const PULSE_FRAGMENT = `
uniform float time;
varying float vAlong;
varying float vEdge;
void main() {
  float wave = fract( vAlong * 5.0 - time * 0.85 );
  float pulse = smoothstep( 0.0, 0.12, wave ) * ( 1.0 - smoothstep( 0.16, 0.7, wave ) );
  vec3 color = mix( vec3( 0.42, 0.05, 0.02 ), vec3( 1.0, 0.62, 0.34 ), pulse );
  gl_FragColor = vec4( color * ( 0.3 + 0.7 * vEdge ) * ( 0.35 + pulse ), 1.0 );
  #include <colorspace_fragment>
}`;

/** @param towers las dos pirámides que hay detrás de las paredes */
export function createKillBox(track: Track, landmarks: readonly Landmark[], towers: readonly Arcology[]): Living {
  const group = new THREE.Group(), centre = centreOf(track), time = { value: 0 };
  const material = mixedMaterial({ side: THREE.DoubleSide });
  // La estructura se tiene que leer de un lado a otro del cuadrado.
  material.defines = { ...material.defines, HAZE: '0.7' };
  for (const geometry of [...frameParts(track, landmarks), supports(track, centre, towers)]) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }

  const heart = new THREE.Group();
  heart.position.set(centre.x, centre.y, centre.z);
  heart.add(new THREE.Mesh(new THREE.IcosahedronGeometry(CORE, 5), new THREE.ShaderMaterial({ uniforms: { time }, vertexShader: GLOW_VERTEX, fragmentShader: CORE_FRAGMENT })));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff5a2c, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  halo.scale.setScalar(CORE * 8.5);
  heart.add(halo);
  const spinning: Array<{ readonly ring: THREE.Mesh; readonly speed: number }> = GIMBALS.map(([radius, tilt, speed, tone]) => {
    const holder = new THREE.Group(), ring = new THREE.Mesh(hoop(radius, 70, 46, 54, tone), material);
    holder.rotation.set(Math.PI / 2 + tilt, 0, tilt * 0.6);
    holder.add(ring);
    heart.add(holder);
    return { ring, speed };
  });
  const cage = new THREE.Mesh(hoop(CAGE, 110, 70, 60, EMBER), material);
  for (const z of [-1, 1]) {
    const face = cage.clone();
    face.rotation.x = Math.PI / 2;
    face.position.z = z * TIE_ASIDE * 0.62;
    heart.add(face);
  }
  group.add(heart);

  const paths = ties(track, centre), pulse = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(30, 44, 1, 8, 1, true),
    new THREE.ShaderMaterial({ uniforms: { time }, vertexShader: PULSE_VERTEX, fragmentShader: PULSE_FRAGMENT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), paths.length);
  const from = new THREE.Vector3(), to = new THREE.Vector3(), upright = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
  paths.forEach((path, i) => {
    from.set(path.from.x, path.from.y, path.from.z); to.set(path.to.x, path.to.y, path.to.z);
    const long = from.distanceTo(to);
    turn.setFromUnitVectors(upright, to.clone().sub(from).normalize());
    pulse.setMatrixAt(i, new THREE.Matrix4().compose(from.lerp(to, 0.5), turn, new THREE.Vector3(1, long, 1)));
  });
  pulse.computeBoundingSphere();
  group.add(pulse);

  const top = track.sample(track.length * 0.47, createFrame()).pos.y;
  for (const [radius, speed, tone] of CROWN) {
    const ring = new THREE.Mesh(hoop(radius, 190, 90, 72, tone), material);
    ring.position.set(centre.x, top + CROWN_RISE + (speed > 0 ? 0 : 520), 0);
    spinning.push({ ring, speed });
    group.add(ring);
  }
  return {
    group,
    animate(seconds) {
      time.value = seconds;
      for (const { ring, speed } of spinning) ring.rotation.y = seconds * speed;
      halo.material.opacity = 0.68 + 0.1 * Math.sin(seconds * 2.1);
    },
  };
}
