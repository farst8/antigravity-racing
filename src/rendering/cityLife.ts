import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { Vec3 } from '../math/vec3';
import { adFrame } from './adTexture';
import { flameTexture } from './cityTextures';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import { glowTexture } from './textures';
import { LIGHT_BLENDING } from './wetRoad';

/** Lo que se mueve en la ciudad. */
export interface Living { readonly group: THREE.Group; animate(seconds: number, camera: THREE.Camera): void }

/** Luces que parpadean solas, sin depender de la cámara. */
export interface Blinkers { readonly group: THREE.Group; animate(seconds: number): void }

/** Carril recto de tráfico aéreo: eje por el que corre, posición en el otro eje y altura. */
export interface Lane { readonly alongX: boolean; readonly at: number; readonly y: number; readonly direction: 1 | -1 }

const CARS_PER_LANE = 56;
/** Hasta dónde se dibuja el coche entero y hasta dónde su silueta; más allá mide menos de 6 píxeles y solo se ven sus luces. */
const CAR_NEAR = 2200;
const CAR_FAR = 9500;
const NEAR_CARS = 220;
const FAR_CARS = 900;

/** Cuántas avenidas de tráfico pasan por debajo de la pista y cuántas muy por encima. */
export interface LaneCount {
  readonly low: number;
  readonly high: number;
  /** Cuánto suben las de abajo, donde la pista queda muy lejos de las calles. */
  readonly lift?: number;
}

/** Avenidas por las que vuela el tráfico. */
export function planLanes(bounds: THREE.Box2, ground: number, ceiling: number, { low, high, lift = 0 }: LaneCount): Lane[] {
  const lanes: Lane[] = [], random = seededRandom(31);
  const add = (count: number, y: () => number): void => {
    for (let i = 0; i < count; i++) {
      const alongX = i % 2 === 0, from = alongX ? bounds.min.y : bounds.min.x, to = alongX ? bounds.max.y : bounds.max.x;
      const at = from + ((i + 0.5 + (random() - 0.5) * 0.5) / count) * (to - from), height = y();
      // Doble sentido, un carril junto al otro.
      lanes.push({ alongX, at: at - 45, y: height, direction: 1 }, { alongX, at: at + 45, y: height + 30, direction: -1 });
    }
  };
  add(low, () => ground + 130 + lift + random() * (120 + lift * 0.6));
  add(high, () => ceiling + 260 + random() * 900);
  return lanes;
}

/** Coche volador: cabina baja, morro con faros y popa con pilotos. Mira a +X. */
function carGeometry(): THREE.BufferGeometry {
  const m = new MeshBuilder(), v = (x: number, y: number, z: number): Vec3 => new Vec3(x, y, z);
  const body = 0x141a24, glass = 0x2b4a58;
  const box = (x0: number, x1: number, y0: number, y1: number, w: number, color: number): void =>
    m.box((i, j, k) => v(i ? x1 : x0, j ? y1 : y0, (k - 0.5) * w), color);
  box(-34, 34, -6, 5, 30, body);
  box(-20, 14, 5, 13, 22, glass);
  box(-38, -34, -3, 3, 28, 0xff2a1a);
  box(34, 38, -4, 1, 28, 0xfff1cf);
  box(-30, 30, -9, -6, 8, 0x2fb8d0);
  return m.build();
}

/** El mismo coche de lejos: una caja. */
function distantCarGeometry(): THREE.BufferGeometry {
  const m = new MeshBuilder();
  m.box((i, j, k) => new Vec3(i ? 36 : -36, j ? 9 : -6, (k - 0.5) * 28), 0x161e29);
  return m.build();
}

/** Coches de un mismo modelo, los que tocan en cada fotograma. */
class CarBatch {
  readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.InstancedBufferGeometry;
  private readonly places: THREE.InstancedBufferAttribute;
  private readonly heading: THREE.InstancedBufferAttribute;
  private count = 0;

  constructor(model: THREE.BufferGeometry, private readonly capacity: number, material: THREE.Material) {
    this.geometry = new THREE.InstancedBufferGeometry().copy(model as THREE.InstancedBufferGeometry);
    this.places = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.heading = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('place', this.places);
    this.geometry.setAttribute('heading', this.heading);
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
  }

  clear(): void { this.count = 0; }

  add(x: number, y: number, z: number, alongX: boolean, direction: number): void {
    if (this.count >= this.capacity) return;
    this.places.setXYZ(this.count, x, y, z);
    this.heading.setXY(this.count++, alongX ? direction : 0, alongX ? 0 : direction);
  }

  upload(): void {
    this.geometry.instanceCount = this.count;
    for (const attribute of [this.places, this.heading]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.count * attribute.itemSize);
      if (this.count > 0) attribute.needsUpdate = true;
    }
  }
}

/** Las luces de todo el tráfico se mueven en la gráfica, a partir de la hora. Los coches se eligen aquí: solo los que se distinguen. */
function createTraffic(bounds: THREE.Box2, lanes: readonly Lane[]): Living {
  const count = lanes.length * CARS_PER_LANE, random = seededRandom(77);
  const start = new Float32Array(count * 3), path = new Float32Array(count * 4), points = new Float32Array(count * 3);
  lanes.forEach(({ alongX, at, y, direction }, l) => {
    const from = alongX ? bounds.min.x : bounds.min.y, length = (alongX ? bounds.max.x : bounds.max.y) - from;
    const speed = 420 + random() * 260;
    for (let c = 0; c < CARS_PER_LANE; c++) {
      const i = l * CARS_PER_LANE + c, jitter = (random() - 0.5) * 26;
      start.set(alongX ? [from, y + (random() - 0.5) * 20, at + jitter] : [at + jitter, y + (random() - 0.5) * 20, from], i * 3);
      // Van en grupos, con huecos entre ellos.
      path.set([((c + random() * 0.7) / CARS_PER_LANE + Math.floor(c / 7) * 0.004) % 1, (speed * direction) / length, length, alongX ? 1 : 0], i * 4);
    }
  });
  const time = { value: 0 };
  const move = `
    attribute vec3 start; attribute vec4 path; uniform float time;
    vec3 carPosition() {
      float along = fract( path.x + time * path.y ) * path.z;
      return start + ( path.w > 0.5 ? vec3( along, 0.0, 0.0 ) : vec3( 0.0, 0.0, along ) );
    }`;
  const body = new THREE.MeshBasicMaterial({ vertexColors: true });
  body.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 place; attribute vec2 heading;')
      .replace('#include <begin_vertex>', `
      float way = heading.x + heading.y;
      vec3 transformed = place + ( heading.x != 0.0 ? vec3( position.x * way, position.y, position.z ) : vec3( position.z, position.y, position.x * way ) );`);
  };
  const near = new CarBatch(carGeometry(), NEAR_CARS, body), far = new CarBatch(distantCarGeometry(), FAR_CARS, body);
  const ahead = new THREE.Vector3();
  const choose = (seconds: number, camera: THREE.Camera): void => {
    const { x: ex, y: ey, z: ez } = camera.position;
    camera.getWorldDirection(ahead);
    near.clear();
    far.clear();
    for (let i = 0; i < count; i++) {
      const alongX = path[i * 4 + 3] > 0.5, side = alongX ? start[i * 3 + 2] - ez : start[i * 3] - ex;
      if (Math.abs(side) > CAR_FAR) continue;
      const turn = path[i * 4] + seconds * path[i * 4 + 1], along = (turn - Math.floor(turn)) * path[i * 4 + 2];
      const x = start[i * 3] + (alongX ? along : 0), y = start[i * 3 + 1], z = start[i * 3 + 2] + (alongX ? 0 : along);
      const dx = x - ex, dy = y - ey, dz = z - ez, distance = Math.hypot(dx, dy, dz);
      if (distance > CAR_FAR || dx * ahead.x + dy * ahead.y + dz * ahead.z < -60) continue;
      (distance < CAR_NEAR ? near : far).add(x, y, z, alongX, Math.sign(path[i * 4 + 1]));
    }
    near.upload();
    far.upload();
  };
  const halos = new THREE.BufferGeometry();
  halos.setAttribute('position', new THREE.BufferAttribute(points, 3));
  halos.setAttribute('start', new THREE.BufferAttribute(start, 3));
  halos.setAttribute('path', new THREE.BufferAttribute(path, 4));
  const glow = new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false, ...LIGHT_BLENDING,
    vertexShader: `${move}
      varying vec3 tone;
      void main() {
        vec3 car = carPosition();
        vec3 heading = ( path.w > 0.5 ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 0.0, 1.0 ) ) * sign( path.y );
        float facing = dot( heading, normalize( cameraPosition - car ) );
        // De frente se ven los faros; de espaldas, los pilotos.
        car += heading * ( facing > 0.0 ? 40.0 : -40.0 );
        vec4 view = viewMatrix * vec4( car, 1.0 );
        gl_Position = projectionMatrix * view;
        float depth = -view.z;
        gl_PointSize = clamp( 120000.0 / depth, 3.0, 90.0 ) * ( 0.45 + 0.55 * abs( facing ) );
        tone = ( facing > 0.0 ? vec3( 1.0, 0.9, 0.68 ) : vec3( 1.0, 0.16, 0.08 ) ) * ( 0.25 + 0.75 * abs( facing ) ) * exp( -depth * 0.00011 );
      }`,
    fragmentShader: `
      varying vec3 tone;
      void main() {
        float d = length( gl_PointCoord - 0.5 ) * 2.0;
        float core = clamp( 1.0 - d, 0.0, 1.0 );
        gl_FragColor = vec4( tone * ( core * core * 0.7 + smoothstep( 0.35, 0.0, d ) ), 1.0 );
      }`,
  });
  const group = new THREE.Group();
  const lights = new THREE.Points(halos, glow);
  lights.frustumCulled = false;
  group.add(near.mesh, far.mesh, lights);
  return {
    group,
    animate(seconds, camera) {
      time.value = seconds;
      choose(seconds, camera);
    },
  };
}

/** Chimeneas que escupen fuego cada pocos segundos. */
export function createFlames(tops: readonly THREE.Vector3[]): Blinkers {
  const group = new THREE.Group(), map = flameTexture(), halo = glowTexture();
  const fires = tops.map((top, i) => {
    const look = { transparent: true, depthWrite: false, ...LIGHT_BLENDING, fog: false } as const;
    const tongue = new THREE.Sprite(new THREE.SpriteMaterial({ map, ...look })), light = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xff7a24, ...look }));
    tongue.center.set(0.5, 0.06);
    for (const s of [tongue, light]) { s.position.copy(top); group.add(s); }
    return { tongue, light, phase: i * 1.7, period: 5.5 + ((i * 2.3) % 4) };
  });
  return {
    group,
    animate(seconds) {
      for (const { tongue, light, phase, period } of fires) {
        const t = ((seconds + phase) % period) / 1.7, burst = t < 1 ? Math.sin(Math.PI * Math.sqrt(t)) : 0;
        const flicker = 0.88 + 0.12 * Math.sin(seconds * 31 + phase * 9), k = 0.12 + burst;
        tongue.scale.set(260 * (0.4 + 0.6 * k) * flicker, 760 * k * flicker, 1);
        light.scale.setScalar(500 + 1700 * burst * flicker);
        light.material.opacity = 0.25 + 0.6 * burst;
      }
    },
  };
}

/** Dirigible publicitario que da vueltas sobre la ciudad, con una pantalla en cada costado. */
function createAirship(center: THREE.Vector3, radius: number, ads: THREE.Texture): Living {
  const group = new THREE.Group(), ship = new THREE.Group();
  const hull = new THREE.SphereGeometry(1, 18, 12).scale(620, 170, 170);
  ship.add(new THREE.Mesh(hull, new THREE.MeshLambertMaterial({ color: 0x232a34, flatShading: true })));
  const m = new MeshBuilder(), lights = new MeshBuilder(), screens = new MeshBuilder();
  const box = (b: MeshBuilder, x: number, y: number, z: number, w: number, h: number, d: number, color: number): void =>
    b.box((i, j, k) => new Vec3(x + (i - 0.5) * w, y + (j - 0.5) * h, z + (k - 0.5) * d), color);
  box(m, 60, -190, 0, 260, 60, 80, 0x1a2028);
  for (const [y, z, h, d] of [[120, 0, 220, 14], [-120, 0, 220, 14], [0, 120, 14, 220], [0, -120, 14, 220]] as const) box(m, -560, y, z, 150, h, d, 0x2c3440);
  for (const side of [1, -1]) {
    box(m, 0, 0, side * 178, 760, 250, 16, 0x10141a);
    [1, 3].forEach((ad, i) => {
      const [u0, v0, u1, v1] = adFrame(ad), x0 = i * 370 - 365, x1 = x0 + 360, z = side * 187;
      const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const;
      const p = (x: number, y: number): Vec3 => new Vec3(x, y, z);
      if (side > 0) screens.quad(p(x0, -118), p(x1, -118), p(x1, 118), p(x0, 118), 0xffffff, uv);
      else screens.quad(p(x1, -118), p(x0, -118), p(x0, 118), p(x1, 118), 0xffffff, uv);
    });
    for (let k = -5; k <= 5; k++) box(lights, k * 72, -136, side * 176, 26, 8, 8, 0xffb35c);
  }
  box(lights, 190, -190, 0, 8, 26, 60, 0xc9f4ff);
  ship.add(
    new THREE.Mesh(m.build({ glow: lights }), mixedMaterial()),
    new THREE.Mesh(screens.build(), new THREE.MeshBasicMaterial({ map: ads })));
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff3a2a, transparent: true, depthWrite: false, ...LIGHT_BLENDING, fog: false }));
  beacon.position.set(-640, 40, 0);
  ship.add(beacon);
  group.add(ship);
  return {
    group,
    animate(seconds) {
      const a = seconds * 0.016;
      ship.position.set(center.x + Math.cos(a) * radius, center.y + Math.sin(seconds * 0.2) * 30, center.z + Math.sin(a) * radius);
      ship.rotation.y = -a - Math.PI / 2;
      beacon.scale.setScalar(seconds % 1.4 < 0.18 ? 320 : 1);
    },
  };
}

/** Holograma: un anuncio de luz suspendido sobre una plaza. */
export interface HologramSpot { readonly pos: THREE.Vector3; /** Hacia dónde mira, en planta. */ readonly facing: THREE.Vector2; readonly size: number; readonly ad: number }

function createHolograms(spots: readonly HologramSpot[], ads: THREE.Texture): Living {
  const group = new THREE.Group(), time = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { time, map: { value: ads } }, transparent: true, depthWrite: false, ...LIGHT_BLENDING, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      attribute vec3 color; varying vec2 vUv; varying vec3 tone; varying float height;
      void main() { vUv = uv; tone = color; height = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: `
      uniform sampler2D map; uniform float time; varying vec2 vUv; varying vec3 tone; varying float height;
      void main() {
        vec3 c = texture2D( map, vUv ).rgb;
        float light = dot( c, vec3( 0.35, 0.45, 0.3 ) );
        // Líneas que suben, y un fallo de señal de vez en cuando.
        float scan = 0.72 + 0.28 * sin( height * 0.32 - time * 9.0 );
        float glitch = step( 0.985, fract( sin( floor( time * 7.0 ) * 12.9 ) * 437.5 ) );
        gl_FragColor = vec4( mix( tone * light * 1.5, c, 0.35 ) * scan * ( 0.62 - 0.35 * glitch ), 1.0 );
      }`,
  });
  const m = new MeshBuilder();
  for (const { pos, facing, size, ad } of spots) {
    const [u0, v0, u1, v1] = adFrame(ad), rx = facing.y * size * 0.5, rz = -facing.x * size * 0.5;
    const p = (k: number, y: number): Vec3 => new Vec3(pos.x + rx * k, pos.y + y, pos.z + rz * k);
    m.quad(p(-1, 0), p(1, 0), p(1, size), p(-1, size), ad % 2 ? 0xff5aa8 : 0x4fe6ff, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  }
  if (!m.isEmpty) group.add(new THREE.Mesh(m.build(), material));
  return { group, animate: (seconds) => { time.value = seconds; } };
}

/** Focos que barren las nubes desde las azoteas. */
function createSearchlights(spots: readonly THREE.Vector3[]): Living {
  const group = new THREE.Group();
  const cone = new THREE.CylinderGeometry(330, 16, 5200, 16, 1, true).translate(0, 2600, 0);
  // Más denso visto de frente que en el borde: sin esto el cono parece de cartón.
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, ...LIGHT_BLENDING, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      varying float vHeight;
      varying vec3 vNormalView;
      varying vec3 vToEye;
      void main() {
        vec4 p = modelViewMatrix * vec4( position, 1.0 );
        vHeight = position.y / 5200.0;
        vNormalView = normalMatrix * normal;
        vToEye = - p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying float vHeight;
      varying vec3 vNormalView;
      varying vec3 vToEye;
      void main() {
        float facing = abs( dot( normalize( vNormalView ), normalize( vToEye ) ) );
        gl_FragColor = vec4( vec3( 0.55, 0.72, 0.8 ) * pow( facing, 2.2 ) * pow( max( 0.0, 1.0 - vHeight ), 1.6 ) * 0.2, 1.0 );
        #include <colorspace_fragment>
      }`,
  });
  const beams = spots.map((spot) => {
    const beam = new THREE.Mesh(cone, material);
    beam.position.copy(spot);
    group.add(beam);
    return beam;
  });
  return {
    group,
    animate(seconds) {
      beams.forEach((beam, i) => beam.rotation.set(0.42 * Math.sin(seconds * 0.21 + i * 2.1), 0, 0.42 * Math.cos(seconds * 0.17 + i * 1.3)));
    },
  };
}

/** Puntos de luz intermitentes, cada uno a su ritmo; `pulse` da el brillo a partir de `beat`, de 0 a 1. */
export function createBlinkers(spots: readonly THREE.Vector3[], color: string, size: number, rate: number, pulse: string): Blinkers {
  const time = { value: 0 }, points = new THREE.BufferGeometry().setFromPoints([...spots]);
  const material = new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false, ...LIGHT_BLENDING,
    vertexShader: `
      uniform float time; varying float power;
      void main() {
        vec4 view = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp( ${size.toFixed(1)} / -view.z, 4.0, 70.0 );
        float beat = fract( time * ${rate.toFixed(3)} + position.x * 0.0131 + position.z * 0.0077 );
        power = ( ${pulse} ) * exp( view.z * 0.00007 );
      }`,
    fragmentShader: `
      varying float power;
      void main() {
        float core = clamp( 1.0 - length( gl_PointCoord - 0.5 ) * 2.0, 0.0, 1.0 );
        gl_FragColor = vec4( ${color} * ( core * core * core + step( 0.82, core ) ) * power, 1.0 );
      }`,
  });
  const mesh = new THREE.Points(points, material), group = new THREE.Group();
  mesh.frustumCulled = false;
  group.add(mesh);
  return { group, animate: (seconds) => { time.value = seconds; } };
}

/** Balizas rojas de las alturas. */
export const createBeacons = (spots: readonly THREE.Vector3[]): Blinkers =>
  createBlinkers(spots, 'vec3( 1.0, 0.16, 0.08 )', 190000, 0.55, '0.12 + 0.88 * smoothstep( 0.0, 0.05, beat ) * smoothstep( 0.45, 0.1, beat )');
/** Fogonazos de las cámaras del público. */
export const createFlashes = (spots: readonly THREE.Vector3[]): Blinkers =>
  createBlinkers(spots, 'vec3( 0.86, 0.95, 1.0 )', 52000, 0.31, 'smoothstep( 0.05, 0.0, beat )');

export interface CityPlan {
  /** Textura de anuncios, compartida con las pantallas de las fachadas. */
  readonly ads: THREE.Texture;
  readonly bounds: THREE.Box2;
  readonly lanes: readonly Lane[];
  readonly stacks: readonly THREE.Vector3[];
  readonly beams: readonly THREE.Vector3[];
  readonly holograms: readonly HologramSpot[];
  readonly airship: { readonly center: THREE.Vector3; readonly radius: number };
}

export function createCityLife(plan: CityPlan): Living {
  const { ads } = plan;
  const parts = [
    createTraffic(plan.bounds, plan.lanes), createFlames(plan.stacks), createSearchlights(plan.beams),
    createHolograms(plan.holograms, ads), createAirship(plan.airship.center, plan.airship.radius, ads),
  ];
  const group = new THREE.Group();
  for (const part of parts) group.add(part.group);
  return { group, animate: (seconds, camera) => { for (const part of parts) part.animate(seconds, camera); } };
}
