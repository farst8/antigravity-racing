import * as THREE from 'three';
import { Vec3, clamp } from '../math/vec3';
import type { MachineStats } from '../physics/machine';
import { Vehicle } from '../physics/vehicle';
import { planOf } from '../shipyard/fleet';
import { buildCircuit } from '../track/circuitBuilder';
import { createFrame } from '../track/track';
import { Effects } from './effects';
import { captureCity } from './reflections';
import type { ShipLook } from './shipModel';
import { liveryOf, shipGeometry } from './shipModel';
import { ShipView, hullMaterial } from './shipView';

/** Trozo de pantalla de cada nave y, dentro de él, dónde va ella. En píxeles de la página, desde arriba a la izquierda. */
export interface Slot {
  readonly left: number; readonly top: number; readonly width: number; readonly height: number;
  /** Centro y tamaño del hueco para la nave. */
  readonly x: number; readonly y: number; readonly size: number;
}

/** Cómo se enseña una nave: `angle` es hacia dónde apunta y `height` la altura de la cámara, en radianes. */
interface Pose {
  angle: number; height: number; lastHeight: number;
  /** Velocidades de giro y de subida, que siguen a la palanca. */
  spin: number; climb: number;
  /** Hacia dónde se está girando sola, si se le ha pedido. */
  aim: number | null;
  /** De 1 a 0 mientras entra. */
  entry: number;
  sway: number;
  /** Lo que pide la palanca en este paso; se gasta al aplicarlo. */
  readonly push: { x: number; y: number };
}

const MAX_PIXEL_RATIO = 1.5;
/** Cámara a esta distancia, algo por encima de la nave: alturas en radianes, la de entrada y las que alcanza la palanca. */
const DISTANCE = 238;
const HEIGHT = 0.263;
const HEIGHTS = [0.03, 1.1] as const;
/** Lo que ocupa una nave al girar, en unidades: el hueco se llena con esto. */
const SPAN = 74;
/** Pose de presentación: de tres cuartos y con el morro hacia quien mira, como en los retratos de la rejilla. Con 0 mira de frente. */
const FRONT = -0.62;
/** De tres cuartos por detrás, para enseñar los motores. */
const REAR = 2.45;
const AIM_RATE = 0.1;
/** Al entrar cae y acaba de girar hasta esa pose, sin dar la espalda en ningún momento. */
const ENTRY = 1.25;
const ENTRY_STEPS = 34;
const FALL = 34;
/** Vaivén en reposo, en radianes: lo justo para que los reflejos corran por el casco. */
const SWAY = 0.09;
const SWAY_RATE = 0.017;
/** Giro con la palanca a tope, en radianes por paso (una vuelta en algo más de dos segundos), y lo que tarda en cogerlo y soltarlo. */
const TURN = 0.05;
const CLIMB = 0.022;
const GRIP = 0.16;
/** El suelo queda a esta distancia por debajo de la nave. */
const FLOOR = 20;
/** Los retratos: de tres cuartos, por delante y por detrás. */
export const PORTRAIT_YAW = Math.PI - 0.62;
export const REAR_YAW = 0.62;
/** Encuadre de un retrato. */
export interface Shot {
  /** Hacia dónde mira la nave: lo normal es de tres cuartos y de frente. */
  readonly yaw?: number;
  /** Cuánto se acerca. */
  readonly zoom?: number;
  /** A qué parte se apunta: su altura, y lo lejos que cae del centro hacia la popa. Sin ella, la nave entera. */
  readonly aim?: readonly [up: number, along: number];
}
const THUMB = { width: 288, height: 180, fov: 17 } as const;
/** Las del astillero suelen acabar en un morro largo y fino, que las alejaría de más: se retratan algo más cerca. */
const YARD_CLOSER = 0.9;
const PILLARS = 26;
const WHITE = new THREE.Color(1, 1, 1);

/** Una explanada llana: la física y los efectos de las naves necesitan una pista bajo ellas, aunque no se vea. */
const pad = () => buildCircuit({
  corners: [{ x: 0, z: -3000, radius: 900 }, { x: 3000, z: -3000, radius: 900 }, { x: 3000, z: 0, radius: 900 }, { x: 0, z: 0, radius: 900 }],
  startAt: 0.5, heights: [[0, 0], [1, 0]], halfWidths: [[0, 300], [1, 300]], bends: [[0, 0], [1, 0]], maxBank: 0, boostPads: [], pits: [], open: [],
});

/** Lo que gira y lo que sube una nave por cada píxel que se arrastra. */
const DRAG_TURN = 0.011;
const DRAG_CLIMB = 0.005;

/**
 * Hangar en el que se eligen las naves: una plataforma a oscuras con las naves encima. Tiene su propio lienzo y no
 * necesita que haya ninguna pista cargada.
 */
export class Showroom {
  readonly canvas: HTMLCanvasElement;
  /** Las naves expuestas: una por jugador en el hangar y las tres primeras en el podio. */
  readonly ships: readonly Vehicle[];
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 10, 4000);
  private readonly hull = hullMaterial();
  private readonly views: readonly ShipView[];
  private readonly echoes: readonly THREE.Mesh[];
  private readonly effects: Effects;
  private readonly looks: ShipLook[];
  private readonly scenery = new THREE.Group();
  private readonly accent = { value: new THREE.Color() };
  private readonly time = { value: 0 };
  private readonly model = new THREE.Mesh(new THREE.BufferGeometry(), this.hull);
  /** Cómo se ve cada nave. */
  private readonly poses: readonly Pose[];
  /** Dónde está cada nave: lejos una de otra, para que las chispas de una no salgan en la imagen de la otra. */
  private readonly spots: readonly Vec3[];
  private readonly up: Vec3;
  private readonly flip = new THREE.Matrix4();
  private readonly size = { width: 0, height: 0 };

  /** @param looks tantas naves como vayan a verse a la vez, como mucho */
  constructor(looks: readonly ShipLook[], stats: readonly MachineStats[]) {
    this.poses = looks.map(() => ({ angle: FRONT, height: HEIGHT, lastHeight: HEIGHT, spin: 0, climb: 0, aim: null, entry: 0, sway: 0, push: { x: 0, y: 0 } }));
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.canvas = this.renderer.domElement;
    this.looks = [...looks];
    const track = pad();
    this.up = track.sample(0, createFrame()).basis.up;
    this.ships = stats.map((own) => new Vehicle(track, own));
    this.ships.forEach((ship, i) => {
      ship.reset((track.length * i) / stats.length);
      ship.thrust = 0.4;
    });
    this.spots = this.ships.map(({ pos }) => new Vec3().copy(pos));
    this.views = looks.map((look) => new ShipView(look, this.hull));
    this.echoes = looks.map((look) => new THREE.Mesh(shipGeometry(look), this.hull));
    this.effects = new Effects(this.looks, undefined);
    this.effects.setPlayers(looks.length);
    const { x, y, z } = this.settle(0), floor = y - FLOOR;
    this.flip.makeTranslation(0, 2 * floor, 0).multiply(new THREE.Matrix4().makeScale(1, -1, 1));
    this.furnish();
    const key = new THREE.DirectionalLight(0xfff1e0, 2.3), rim = new THREE.DirectionalLight(0x6fa8ff, 2.2), side = new THREE.DirectionalLight(0xff8ad0, 0.9);
    key.position.set(-0.6, 1, 0.9);
    rim.position.set(0.7, 0.7, -1);
    side.position.set(1, 0.1, 0.5);
    this.scene.add(this.scenery, key, rim, side, new THREE.HemisphereLight(0xaebcff, 0x241a2c, 1.15));
    this.model.visible = false;
    this.scene.add(this.model, this.effects.group);
    this.hull.envMap = captureCity(this.renderer, this.scene, new THREE.Vector3(x, y + 10, z));
    this.views.forEach((view, i) => {
      this.echoes[i].matrixAutoUpdate = false;
      this.scene.add(view.group, this.echoes[i]);
    });
  }

  /** Lleva el decorado alrededor de una de las naves. @returns dónde está ella */
  private settle(ship: number): Vec3 {
    const spot = this.spots[ship];
    this.scenery.position.set(spot.x, spot.y - FLOOR, spot.z);
    return spot;
  }

  /** Suelo pulido, plataforma y columnas de luz. */
  private furnish(): void {
    const { scenery, accent, time } = this, uniforms = { accent, time };
    const varying = 'varying vec3 vSpot;\nvoid main() { vSpot = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1700, 48, 24), new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, depthWrite: false, vertexShader: varying,
      fragmentShader: `uniform vec3 accent; varying vec3 vSpot;
void main() {
  float up = abs( normalize( vSpot ).y );
  vec3 color = mix( vec3( 0.075, 0.07, 0.15 ), vec3( 0.012, 0.014, 0.034 ), smoothstep( 0.0, 0.32, up ) ) + accent * 0.1 * exp( - up * 9.0 );
  gl_FragColor = vec4( color, 1.0 );
}`,
    }));
    dome.renderOrder = -2;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1500, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms, transparent: true, vertexShader: varying,
      fragmentShader: `uniform vec3 accent; uniform float time; varying vec3 vSpot;
float line( float v, float w ) { float d = fwidth( v ); return 1.0 - smoothstep( w, w + d * 1.5, abs( v ) ); }
void main() {
  float r = length( vSpot.xz ), a = atan( vSpot.z, vSpot.x );
  float deck = smoothstep( 84.0, 82.0, r );
  // Plataforma: aros, marcas de grados y una onda tenue que sale del centro.
  float rings = line( r - 82.0, 0.8 ) + 0.55 * line( r - 70.0, 0.35 ) + 0.4 * line( r - 40.0, 0.25 );
  float ticks = step( 73.0, r ) * step( r, 79.0 ) * step( 0.82, fract( a * 72.0 / 6.2832 ) );
  float wave = fract( time * 0.16 ), sweep = deck * exp( - abs( r - wave * 110.0 ) / 7.0 ) * 0.2 * ( 1.0 - wave );
  // Losas del hangar, que se pierden a lo lejos.
  vec2 slab = abs( fract( vSpot.xz / 120.0 ) - 0.5 );
  float seam = ( 1.0 - smoothstep( 0.0, 0.012, 0.5 - max( slab.x, slab.y ) ) ) * step( 84.0, r ) * exp( - r / 420.0 );
  float halo = exp( - max( 0.0, r - 82.0 ) / 46.0 ) * step( 82.0, r ) * 0.4;
  vec3 color = vec3( 0.016, 0.018, 0.036 ) + accent * ( rings + 0.6 * ticks + sweep + 0.12 * seam + halo * 0.5 );
  float cover = mix( 0.7, 0.92, smoothstep( 60.0, 600.0, r ) );
  gl_FragColor = vec4( color, min( 1.0, cover + rings ) );
}`,
    }));
    floor.renderOrder = 1;
    const tube = new THREE.BoxGeometry(5, 560, 5), post = new THREE.BoxGeometry(34, 640, 26);
    const lights = new THREE.InstancedMesh(tube, new THREE.MeshBasicMaterial(), PILLARS), posts = new THREE.InstancedMesh(post, new THREE.MeshLambertMaterial({ color: 0x1a1f38 }), PILLARS);
    const at = new THREE.Matrix4(), tones = [0x37d8ff, 0x3a4cff, 0xff4fc0, 0x37d8ff, 0xffa63a].map((c) => new THREE.Color(c).multiplyScalar(0.6));
    for (let i = 0; i < PILLARS; i++) {
      const a = ((i + 0.5) / PILLARS) * Math.PI * 2, r = 610 + 90 * (i % 2);
      // También por debajo del suelo, que las deja ver como si las reflejara.
      at.makeRotationY(-a + Math.PI / 2).setPosition(Math.cos(a) * r, 0, Math.sin(a) * r);
      lights.setMatrixAt(i, at);
      lights.setColorAt(i, tones[i % tones.length]);
      at.setPosition(Math.cos(a) * (r + 24), 0, Math.sin(a) * (r + 24));
      posts.setMatrixAt(i, at);
    }
    // Aro de focos sobre la nave: apenas se ve, pero corre por el casco al girar.
    const lamp = new THREE.Mesh(new THREE.TorusGeometry(150, 7, 8, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xeaf2ff }));
    lamp.position.y = 250;
    scenery.add(dome, floor, lights, posts, lamp);
  }

  /** Cambia la nave o la pintura de un jugador. @param entrance la nave es otra: cae desde arriba y queda de cara a quien mira */
  show(player: number, look: ShipLook, stats: MachineStats, entrance: boolean): void {
    this.looks[player] = look;
    this.views[player].setLook(look);
    this.echoes[player].geometry = shipGeometry(look);
    this.effects.refresh(player);
    this.ships[player].stats = stats;
    if (!entrance) return;
    Object.assign(this.poses[player], { angle: FRONT, height: HEIGHT, lastHeight: HEIGHT, spin: 0, climb: 0, aim: null, entry: 1, sway: 0 });
  }

  /** Le da la vuelta a una nave, sin prisa, para que se le vea el morro o la popa. */
  face(player: number, rear: boolean): void {
    const pose = this.poses[player], turn = Math.PI * 2, aim = rear ? REAR : FRONT;
    // Por el lado más corto, esté como esté.
    pose.aim = aim + turn * Math.round((pose.angle - aim) / turn);
  }

  /** Gira una nave a mano, como si se tirase del lado que se ve. Vale para un paso. @param x hacia la derecha @param y hacia abajo, de -1 a 1 */
  turn(player: number, x: number, y: number): void { Object.assign(this.poses[player].push, { x, y }); }

  /** Lo mismo arrastrándola con el ratón o con el dedo: gira lo que se mueva. @param dx píxeles hacia la derecha; @param dy hacia abajo */
  drag(player: number, dx: number, dy: number): void {
    const pose = this.poses[player];
    pose.aim = null;
    pose.angle += dx * DRAG_TURN;
    pose.lastHeight = pose.height = clamp(pose.height + dy * DRAG_CLIMB, ...HEIGHTS);
  }

  /** Fogonazo de motores: la nave ya está elegida. */
  ignite(player: number): void { this.ships[player].boostTimer = 34; }

  resize(width: number, height: number): void {
    if (width === this.size.width && height === this.size.height) return;
    Object.assign(this.size, { width, height });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.setSize(width, height);
  }

  /** Un paso de 1/60 s. */
  step(): void {
    this.ships.forEach((ship, i) => {
      const spot = this.spots[i], pose = this.poses[i], { push } = pose;
      this.views[i].capture(ship);
      pose.spin += (push.x * TURN - pose.spin) * GRIP;
      pose.climb += (push.y * CLIMB - pose.climb) * GRIP;
      if (push.x !== 0) pose.aim = null;
      push.x = push.y = 0;
      pose.angle += pose.spin + (pose.aim === null ? 0 : (pose.aim - pose.angle) * AIM_RATE);
      pose.lastHeight = pose.height;
      pose.height = clamp(pose.height + pose.climb, ...HEIGHTS);
      pose.entry = Math.max(0, pose.entry - 1 / ENTRY_STEPS);
      pose.sway += SWAY_RATE;
      const a = pose.angle + pose.entry ** 3 * ENTRY + Math.sin(pose.sway) * SWAY, { forward } = ship.basis, fall = pose.entry ** 3 * FALL;
      forward.set(Math.sin(a), 0, Math.cos(a));
      ship.basis.up.copy(this.up);
      ship.basis.orthonormalizeAroundUp();
      ship.pos.set(spot.x, spot.y + fall + Math.sin(pose.sway * 2.4) * 0.7, spot.z);
      ship.boostTimer = Math.max(0, ship.boostTimer - 1);
      this.views[i].step(ship, 0);
    });
    this.effects.step(this.ships, this.spots);
  }

  /** @param slots un hueco por nave a la vista, las primeras de la lista; @param t fracción entre el paso anterior (0) y el actual (1) */
  draw(slots: readonly Slot[], t: number, seconds: number): void {
    const { renderer, camera, scene, size } = this;
    this.time.value = seconds % 600;
    this.ships.forEach((ship, i) => this.views[i].draw(ship, t, DISTANCE));
    slots.forEach(({ left, top, width, height, x, y, size: room }, k) => {
      const spot = this.settle(k), { height: now, lastHeight } = this.poses[k], raise = lastHeight + (now - lastHeight) * t;
      camera.position.set(spot.x, spot.y + Math.sin(raise) * DISTANCE, spot.z + Math.cos(raise) * DISTANCE);
      camera.up.set(0, 1, 0);
      camera.lookAt(spot.x, spot.y, spot.z);
      // La lente se cierra hasta que la nave llena su hueco, y se desplaza para dejarla en su centro.
      camera.aspect = width / height;
      camera.fov = (Math.atan((SPAN * height) / (2 * DISTANCE * room)) * 360) / Math.PI;
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[8] -= ((x - left) / width) * 2 - 1;
      camera.projectionMatrix.elements[9] -= 1 - ((y - top) / height) * 2;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      this.views.forEach((view, i) => {
        view.reveal(i === k);
        view.shadow.visible = false;
        this.echoes[i].visible = i === k;
        this.echoes[i].matrix.multiplyMatrices(this.flip, view.placement);
      });
      this.accent.value.setHex(liveryOf(this.looks[k]).accent, THREE.LinearSRGBColorSpace).lerp(WHITE, 0.12);
      this.effects.draw(camera, this.ships, this.views, t);
      const bottom = size.height - top - height;
      renderer.setViewport(left, bottom, width, height);
      renderer.setScissor(left, bottom, width, height);
      renderer.setScissorTest(slots.length > 1);
      renderer.render(scene, camera);
    });
    renderer.setScissorTest(false);
  }

  /** Hasta dónde llega el modelo del retrato, visto con la cámara puesta: 1 es justo el borde de la imagen. */
  private spill(): number {
    const { model, camera } = this, place = model.geometry.getAttribute('position'), point = new THREE.Vector3();
    model.updateMatrixWorld();
    camera.updateMatrixWorld();
    let most = 0;
    for (let i = 0; i < place.count; i++) {
      point.fromBufferAttribute(place, i).applyMatrix4(model.matrixWorld).project(camera);
      most = Math.max(most, Math.abs(point.x), Math.abs(point.y));
    }
    return most;
  }

  /** Retrato de una nave, sobre fondo transparente. */
  portrait(ship: number, livery = 0, { yaw = PORTRAIT_YAW, zoom = 1, aim }: Shot = {}): HTMLCanvasElement {
    const { renderer, scene, camera, model, spots: [pos] } = this, { width, height, fov } = THUMB, picture = document.createElement('canvas'), look = { ship, livery };
    picture.width = width;
    picture.height = height;
    if (this.size.width < width || this.size.height < height) this.resize(Math.max(width, this.size.width), Math.max(height, this.size.height));
    const ratio = renderer.getPixelRatio();
    this.scenery.visible = this.effects.group.visible = false;
    [...this.views.map((view) => view.group), ...this.echoes].forEach((object) => { object.visible = false; });
    model.geometry = shipGeometry(look);
    model.position.set(pos.x, pos.y, pos.z);
    model.rotation.y = yaw;
    model.visible = true;
    const { boundingSphere } = model.geometry, reach = (boundingSphere ? clamp(boundingSphere.radius / 38, 0.8, 1.35) : 1) * (planOf(ship) ? YARD_CLOSER : 1);
    camera.aspect = width / height;
    camera.fov = (fov * reach) / zoom;
    camera.position.set(pos.x, pos.y + 105, pos.z + 212);
    const [up, along] = aim ?? [1, 0], [dx, dz] = [Math.sin(yaw) * along, Math.cos(yaw) * along];
    if (aim) camera.position.set(pos.x + dx, pos.y + up + 105, pos.z + dz + 212);
    camera.lookAt(pos.x + dx, pos.y + up, pos.z + dz);
    camera.updateProjectionMatrix();
    // De cerca, una nave alta o ancha se saldría del retrato: se aleja hasta que quepa entera.
    const spill = zoom > 1 && !aim ? this.spill() / 0.97 : 0;
    if (spill > 1) {
      camera.fov = 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * spill) * (180 / Math.PI);
      camera.updateProjectionMatrix();
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width / ratio, height / ratio);
    renderer.render(scene, camera);
    // El lienzo se copia antes de soltar el hilo: después el navegador lo da por enseñado y lo borra.
    picture.getContext('2d')?.drawImage(this.canvas, 0, this.canvas.height - height, width, height, 0, 0, width, height);
    model.visible = false;
    this.scenery.visible = this.effects.group.visible = true;
    return picture;
  }
}
