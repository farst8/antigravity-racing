import * as THREE from 'three';
import type { CameraPose } from '../camera/chaseCamera';
import { lensOf } from '../camera/lens';
import { Basis, Vec3, clamp, lerp } from '../math/vec3';
import type { Vehicle } from '../physics/vehicle';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import type { Place } from './startFraming';
import { AHEAD, SIZE, frameStart } from './startFraming';
import { glowTexture } from './textures';
import { LIGHT_BLENDING } from './wetRoad';

/** Pasos que tarda en llegar desde lo alto; tras la salida, pasos en que arranca hacia arriba y en que ya se ha ido. */
export const ARRIVAL_STEPS = 100;
export const LIFT_OFF = 15;
export const DEPARTURE = 62;
/** Pasos que dura cada número (racer.c, gRaceIntroTimer: 220, 160, 100 y 40). */
const BEAT = 60;

/** Desde dónde baja: una parábola que pasa por encima de la cámara (racer.c, 1500·t² hacia arriba y hacia atrás). */
const REACH = 1500;

/** Puntos de luz de la pantalla. */
const COLUMNS = 88;
const ROWS = 50;
const CELLS = ['', '3', '2', '1', 'GO!'] as const;
const TONES = [0x59dff0, 0xff3b2a, 0xff8a1e, 0xffd21e, 0x4dff8c].map((c) => new THREE.Color(c));

const FRAME = 0x2b3340;
const DARK = 0x12161d;
const STEEL = 0x596575;
const HAZARD = 0xd8921a;
const ION = 0x6fdcff;

const ORIGIN = new THREE.Vector3();
const FORWARD = new THREE.Vector3(0, 0, 1);
const SIDE = new THREE.Vector3(1, 0, 0);

const smooth = (t: number): number => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

/** Cuánto llenan las cifras: parte de la altura, parte del ancho que no pasan nunca, y lo que se ensanchan. */
const DIGIT_HEIGHT = 0.76;
const DIGIT_WIDTH = 0.84;
const DIGIT_STRETCH = 1.3;

/**
 * Una cifra blanca, inclinada hacia delante y recortada justo por donde acaba su tinta. Cada letra trae su propio aire a los lados y
 * la inclinación la corre de sitio: solo así queda en el centro con cualquier tipo de letra que tenga el equipo.
 */
function inkOf(text: string, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas'), cut = document.createElement('canvas');
  canvas.width = size * 5;
  canvas.height = size * 2;
  const g = canvas.getContext('2d', { willReadFrequently: true }), out = cut.getContext('2d');
  if (!g || !out) throw new Error('Cannot create the texture canvas');
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = `900 ${size}px "Arial Black", "Inter", system-ui, sans-serif`;
  g.transform(1, 0, -0.16, 1, canvas.width / 2, size * 1.5);
  g.fillText(text, 0, 0);
  const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
  let left = canvas.width, right = -1, top = canvas.height, bottom = -1;
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
    if (data[(y * canvas.width + x) * 4 + 3] < 128) continue;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  // Sin tinta, como en un navegador de pruebas, queda la hoja entera.
  if (right < 0) return canvas;
  cut.width = right - left + 1;
  cut.height = bottom - top + 1;
  out.drawImage(canvas, -left, -top);
  return cut;
}

/** Los cinco dibujos de la pantalla, uno por punto de luz: en espera, 3, 2, 1 y salida. */
function dotTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'), scale = 6;
  canvas.width = COLUMNS * CELLS.length;
  canvas.height = ROWS;
  const big = document.createElement('canvas');
  big.width = canvas.width * scale;
  big.height = canvas.height * scale;
  const g = big.getContext('2d'), out = canvas.getContext('2d');
  if (!g || !out) throw new Error('Cannot create the texture canvas');
  g.fillStyle = '#000';
  g.fillRect(0, 0, big.width, big.height);
  CELLS.forEach((text, i) => {
    const x = (i + 0.5) * COLUMNS * scale, y = ROWS * scale;
    if (text) {
      const ink = inkOf(text, y), high = y * DIGIT_HEIGHT, wide = Math.min((ink.width / ink.height) * high * DIGIT_STRETCH, COLUMNS * scale * DIGIT_WIDTH);
      g.drawImage(ink, x - wide / 2, (y - high) / 2, wide, high);
      return;
    }
    // En espera: galones que apuntan hacia delante.
    g.fillStyle = '#fff';
    for (let k = -1; k <= 1; k++) {
      const c = x + k * 146;
      g.beginPath();
      for (const [dx, dy] of [[-58, 26], [0, -58], [58, 26], [58, 62], [0, -20], [-58, 62]]) g.lineTo(c + dx, y / 2 + dy);
      g.fill();
    }
  });
  out.imageSmoothingQuality = 'high';
  out.drawImage(big, 0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

/** Panel de luces: cada punto es redondo de cerca y se funde con los demás de lejos. */
function panelMaterial(uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, dots: { value: dotTexture() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `
      uniform sampler2D dots; uniform float cell; uniform float beat; uniform float time; uniform vec3 tone;
      varying vec2 vUv;
      const vec2 GRID = vec2( ${COLUMNS.toFixed(1)}, ${ROWS.toFixed(1)} );
      void main() {
        vec2 at = vUv * GRID, spot = floor( at ), middle = ( spot + 0.5 ) / GRID;
        float mask = texture2D( dots, vec2( ( cell + middle.x ) / ${CELLS.length.toFixed(1)}, middle.y ) ).r;
        vec2 from = ( middle - 0.5 ) * vec2( GRID.x / GRID.y, 1.0 );
        float standby = 1.0 - step( 0.5, cell );
        // La cifra se enciende del centro hacia fuera con un anillo de luz, y pierde fuerza hasta la siguiente.
        float front = beat * 4.6, reach = length( from );
        float on = smoothstep( front, front - 0.18, reach ), wave = smoothstep( 0.16, 0.0, abs( reach - front ) );
        float glow = mask * on * ( 1.5 - 0.45 * beat ) + wave * 0.7;
        // En espera, los galones se encienden por turno.
        glow = mix( glow, mask * ( 0.25 + 0.75 * step( 0.5, fract( time * 1.4 - middle.x * 0.9 ) ) ), standby );
        // Marco que se vacía: el tiempo que queda de cada número.
        vec2 rim = min( spot, GRID - 1.0 - spot );
        float turn = fract( atan( from.x, from.y ) / 6.2832 + 1.0 );
        glow += step( min( rim.x, rim.y ), 1.0 ) * step( beat, turn ) * 0.55 * ( 1.0 - standby );
        // Barrido y algún punto que parpadea.
        glow *= 0.86 + 0.14 * sin( spot.y * 0.9 - time * 24.0 );
        glow += 0.035 + 0.05 * step( 0.985, fract( sin( dot( spot, vec2( 12.9, 78.2 ) ) + floor( time * 9.0 ) ) * 43758.5 ) );
        float size = max( fwidth( at.x ), fwidth( at.y ) );
        float dot_ = smoothstep( 0.5 + size * 0.5, 0.34 - size * 0.5, length( at - spot - 0.5 ) );
        dot_ = mix( dot_, 0.72, smoothstep( 0.35, 0.9, size ) );
        vec3 color = mix( tone, vec3( 1.0 ), 0.35 * clamp( glow - 0.7, 0.0, 1.0 ) ) * glow * dot_ * 1.25;
        gl_FragColor = vec4( color + vec3( 0.006, 0.008, 0.012 ), 1.0 );
        #include <colorspace_fragment>
      }`,
  });
}

const HALF_W = 104;
const HALF_H = 59;

/** Armazón: mira a +Z, con la pantalla en el centro, cuatro turbinas en brazos y tres faros de salida. */
function hull(): THREE.BufferGeometry {
  const solid = new MeshBuilder(), glow = new MeshBuilder(), v = (x: number, y: number, z: number): Vec3 => new Vec3(x, y, z);
  const box = (m: MeshBuilder, x: number, y: number, z: number, w: number, h: number, d: number, color: number, top = color): void =>
    m.box((i, j, k) => v(x + (i - 0.5) * w, y + (j - 0.5) * h, z + (k - 0.5) * d), color, top);
  const W = HALF_W, H = HALF_H;
  // Marco achaflanado alrededor de la pantalla.
  const rim = (r: number): Array<readonly [number, number]> => {
    const w = W + r, h = H + r, c = 20 + r * 0.4;
    return [[-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]];
  };
  const inner: Array<readonly [number, number]> = [[-W, -H], [W, -H], [W, -H], [W, H], [W, H], [-W, H], [-W, H], [-W, -H]], outer = rim(15), back = rim(4);
  for (let i = 0; i < 8; i++) {
    const n = (i + 1) % 8, at = (ring: ReadonlyArray<readonly [number, number]>, k: number, z: number): Vec3 => v(ring[k][0], ring[k][1], z);
    if (inner[i] !== inner[n]) solid.quad(at(outer, i, 10), at(outer, n, 10), at(inner, n, 4), at(inner, i, 4), i % 2 ? HAZARD : FRAME);
    solid.quad(at(outer, n, 10), at(outer, i, 10), at(outer, i, -12), at(outer, n, -12), i % 2 ? HAZARD : STEEL);
    solid.quad(at(outer, n, -12), at(outer, i, -12), at(back, i, -34), at(back, n, -34), FRAME);
    solid.tri(v(0, 0, -34), at(back, n, -34), at(back, i, -34), DARK);
    // Filo de luz en el canto.
    if (i % 2 === 0) glow.quad(at(outer, i, 10.6), at(outer, n, 10.6), v(outer[n][0] * 0.985, outer[n][1] * 0.97, 10), v(outer[i][0] * 0.985, outer[i][1] * 0.97, 10), ION);
  }
  // Costillas, rejillas y depósito de la espalda.
  for (const x of [-66, -33, 33, 66]) box(solid, x, 0, -38, 9, 104, 10, STEEL);
  for (let k = -3; k <= 3; k++) box(solid, 0, k * 13, -38, 48, 5, 10, k % 2 ? STEEL : FRAME);
  box(solid, 0, 0, -48, 66, 38, 18, FRAME, STEEL); box(glow, 0, 0, -58, 40, 5, 2, 0xff5a34);
  // Brazos con turbinas: aro facetado, buje y álabes.
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = sx * (W + 58), y = sy * (H - 6), z = -14, R = 34, sides = 14;
    solid.box((i, j, k) => v(sx * (W + (i ? 30 : 6)) * 1, y + (j - 0.5) * 13 - sy * (i ? 0 : 8), z + (k - 0.5) * 16), FRAME, STEEL);
    const p = (i: number, r: number, h: number): Vec3 => v(x + Math.cos((i / sides) * Math.PI * 2) * r, y + h, z - Math.sin((i / sides) * Math.PI * 2) * r);
    for (let i = 0; i < sides; i++) {
      solid.quad(p(i, R, -13), p(i + 1, R, -13), p(i + 1, R, 11), p(i, R, 11), i % 7 < 2 ? HAZARD : STEEL);
      solid.quad(p(i, R, 11), p(i + 1, R, 11), p(i + 1, R - 6, 14), p(i, R - 6, 14), FRAME);
      solid.quad(p(i + 1, R - 6, -13), p(i, R - 6, -13), p(i, R - 6, 14), p(i + 1, R - 6, 14), DARK);
      glow.quad(p(i + 1, R + 0.6, -11), p(i, R + 0.6, -11), p(i, R - 8, -13.5), p(i + 1, R - 8, -13.5), ION);
    }
    box(solid, x, y, z, 15, 20, 15, STEEL);
    for (const a of [0, 1, 2]) {
      const c = Math.cos((a * Math.PI) / 3), s = Math.sin((a * Math.PI) / 3), q = (d: number, h: number, o: number): Vec3 => v(x + c * d - s * o, y + h, z + s * d + c * o);
      solid.quad(q(-R + 6, -3, -5), q(R - 6, 3, -5), q(R - 6, -3, 5), q(-R + 6, 3, 5), STEEL); solid.quad(q(-R + 6, 3, 5), q(R - 6, -3, 5), q(R - 6, 3, -5), q(-R + 6, -3, -5), DARK);
    }
    box(glow, x + sx * 35, y, z, 4, 7, 7, sx < 0 ? 0xff3020 : 0x30ff70);
  }
  // Cresta con antena, cámara bajo el marco y patas plegadas.
  box(solid, 0, H + 21, -8, 96, 12, 26, FRAME, STEEL); box(solid, 34, H + 35, -10, 3, 18, 3, STEEL); box(glow, 34, H + 45, -10, 7, 7, 7, 0xff3a2a);
  box(solid, 0, -H - 24, -4, 34, 18, 26, FRAME, STEEL); box(solid, 0, -H - 25, 13, 15, 13, 12, DARK); box(glow, 0, -H - 25, 19.5, 7, 7, 2, 0xff3a2a);
  for (const s of [-1, 1]) { box(solid, s * 66, -H - 20, -12, 10, 12, 34, STEEL); box(glow, s * 66, -H - 26.5, -2, 7, 2, 12, 0xfff0cc); }
  return solid.build({ glow });
}

/** Dónde se planta para un jugador: el asfalto bajo su nave y los ejes de la pista allí. */
interface Spot {
  readonly ground: Vec3;
  readonly basis: Basis;
  /** Encuadre en el paso anterior y en el actual. */
  readonly before: Place;
  readonly now: Place;
}

/**
 * Pantalla voladora de la salida: baja del cielo por encima de la cámara, se planta delante del jugador, cuenta
 * 3, 2, 1 y se marcha con la salida. A dos jugadores cada uno ve la suya, delante de su nave y encuadrada en su mitad. Todo sale del reloj de la carrera, así que ni se adelanta ni se puede saltar.
 */
export class StartScreen {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly uniforms = { cell: { value: 0 }, beat: { value: 0 }, time: { value: 0 }, tone: { value: new THREE.Color() } };
  private readonly lamps: readonly THREE.MeshBasicMaterial[];
  private readonly wash: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly jets: readonly THREE.Sprite[];
  /** Dónde se planta para cada jugador. */
  private spots: readonly Spot[] = [];
  private readonly anchor = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly left = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  /** Pasos que faltan para la salida, negativos después de ella; el del paso anterior y el actual. */
  private before = Infinity;
  private now = Infinity;

  constructor() {
    const { body, group, uniforms } = this, halo = glowTexture();
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, HALF_H * 2), panelMaterial(uniforms));
    panel.position.z = 4.5;
    // Tres faros sobre la pantalla: se encienden con cada número y a la salida se ponen verdes.
    this.lamps = [-30, 0, 30].map((x) => {
      const material = new THREE.MeshBasicMaterial({ fog: false }), lamp = new THREE.Mesh(new THREE.CircleGeometry(8.5, 18), material);
      lamp.position.set(x, HALF_H + 21, 5.4);
      body.add(lamp);
      return material;
    });
    const light = { map: halo, transparent: true, depthWrite: false, fog: false, ...LIGHT_BLENDING } as const;
    this.jets = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => {
      const jet = new THREE.Sprite(new THREE.SpriteMaterial({ ...light, color: ION, opacity: 0.5 }));
      jet.position.set(sx * (HALF_W + 58), sy * (HALF_H - 6) - 22, -14);
      body.add(jet);
      return jet;
    }));
    body.add(new THREE.Mesh(hull(), mixedMaterial({ side: THREE.DoubleSide })), panel);
    // Luz que la pantalla derrama sobre la pista.
    this.wash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ ...light }));
    this.wash.matrixAutoUpdate = false;
    group.add(body, this.wash);
    this.hide();
  }

  /** Prepara la llegada delante de las naves de los jugadores, paradas en la parrilla. */
  begin(players: readonly Vehicle[]): void {
    const place = (): Place => ({ ahead: AHEAD, above: 0, size: SIZE });
    this.spots = players.map(({ pos, height, surface: { basis } }) => ({ ground: new Vec3().copy(pos).addScaled(basis.up, -height), basis: new Basis().copy(basis), before: place(), now: place() }));
    this.before = this.now = Infinity;
    this.hide();
  }

  hide(): void { this.group.visible = false; }

  /**
   * Un paso. El encuadre sigue a la cámara de cada jugador, que puede cambiarla mientras espera, y se queda como esté al salir.
   * @param left pasos que faltan para la salida, negativos después de ella; @param aspect proporción de la vista de cada uno
   */
  step(left: number, poses: readonly CameraPose[], aspect: number): void {
    const first = !Number.isFinite(this.now);
    this.before = first ? left : this.now;
    this.now = left;
    this.spots.forEach(({ ground, basis, before, now }, i) => {
      Object.assign(before, now);
      const pose = poses[i];
      if (left > 0 && pose) frameStart(pose, lensOf(pose.fov, aspect, pose), ground, basis, now);
      if (first) Object.assign(before, now);
    });
  }

  /** @param t fracción entre el paso anterior (0) y el actual (1); @param view jugador para el que se dibuja */
  draw(camera: THREE.Camera, t: number, view: number): void {
    const left = this.before + (this.now - this.before) * t, count = BEAT * 3, spot = this.spots[view];
    this.group.visible = spot !== undefined && left < count + ARRIVAL_STEPS && left > -DEPARTURE;
    if (!spot || !this.group.visible) return;
    const { body, uniforms, eye, up, forward, anchor } = this, { ground, basis, before, now } = spot;
    const ahead = lerp(before.ahead, now.ahead, t), above = lerp(before.above, now.above, t), scale = lerp(before.size, now.size, t);
    // Cuanto más pequeña y cerca, más corto el viaje: en la imagen se mueve siempre igual.
    const reach = scale / SIZE;
    anchor.set(ground.x, ground.y, ground.z);
    forward.set(basis.forward.x, basis.forward.y, basis.forward.z);
    up.set(basis.up.x, basis.up.y, basis.up.z);
    this.left.set(basis.left.x, basis.left.y, basis.left.z);
    body.scale.setScalar(scale);
    const coming = clamp((left - count) / ARRIVAL_STEPS, 0, 1), gone = clamp((-left - LIFT_OFF) / (DEPARTURE - LIFT_OFF), 0, 1);
    const sway = left / 60, bank = Math.sin(coming * Math.PI) * 0.55;
    // Llega por la parábola del original, con un giro de costado, y se va hacia delante y arriba.
    body.position.copy(anchor)
      .addScaledVector(forward, ahead + reach * (900 * gone * gone - REACH * coming * coming + 5 * Math.sin(sway * 1.3)))
      .addScaledVector(up, above + reach * (REACH * 0.8 * coming * coming - 26 * Math.sin(coming * Math.PI) * (1 - coming) + 1500 * gone ** 1.5 + 4 * Math.sin(sway * 2.6)))
      .addScaledVector(this.left, reach * (210 * Math.sin(coming * Math.PI) * coming + 7 * Math.sin(sway * 1.7) - 260 * gone * gone));
    // Mira a la cámara, con la vertical de la pista; al llegar y al irse, hacia atrás y algo abajo. Con el movimiento se inclina.
    const away = clamp(smooth(coming * 1.6) + smooth(gone * 2), 0, 1);
    this.axis.copy(forward).negate().addScaledVector(up, -0.35 * away);
    eye.copy(camera.position).sub(body.position).normalize().lerp(this.axis, away).normalize();
    this.basis.lookAt(eye, ORIGIN, up);
    body.quaternion.setFromRotationMatrix(this.basis);
    body.quaternion.multiply(this.turn.setFromAxisAngle(FORWARD, bank + 0.03 * Math.sin(sway * 1.7) - 0.5 * gone));
    body.quaternion.multiply(this.turn.setFromAxisAngle(SIDE, -0.35 * smooth(gone * 3) + 0.05 * Math.sin(sway * 1.1)));

    const cell = left > count ? 0 : left > 0 ? 4 - Math.ceil(left / BEAT) : 4;
    uniforms.cell.value = cell;
    uniforms.beat.value = cell === 0 ? 0 : cell === 4 ? clamp(-left / BEAT, 0, 1) : 1 - (left / BEAT - Math.floor((left - 1e-6) / BEAT));
    uniforms.time.value = -left / 60 + 100;
    uniforms.tone.value.copy(TONES[cell]);
    this.lamps.forEach((lamp, i) => lamp.color.set(cell === 4 ? 0x4dff8c : i < cell ? 0xff2a1a : 0x2a0a08));
    for (const jet of this.jets) jet.scale.setScalar(74 + 10 * Math.sin(sway * 90) + 70 * Math.max(coming, gone));
    // Charco de luz en el asfalto, bajo la pantalla.
    const height = Math.max(20 * reach, eye.copy(body.position).sub(anchor).dot(up)), size = 330 * reach + height * 0.5;
    this.wash.material.color.copy(TONES[cell]).multiplyScalar(0.34 * clamp(1.6 - height / (240 * reach), 0, 1));
    eye.copy(body.position).addScaledVector(up, 3 - height).addScaledVector(forward, -40 * reach);
    this.basis.makeBasis(this.left, forward, up);
    this.wash.matrix.copy(this.basis).scale(this.axis.set(size, size, 1)).setPosition(eye);
  }
}
