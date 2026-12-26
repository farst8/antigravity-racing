import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { Vec3, clamp } from '../math/vec3';

const CAPACITY = 3200;
const CELL = 256;
const COLUMNS = 4;
const ROWS = 4;

/** Dibujos del atlas, por celda. En las alargadas, la coordenada vertical va de la base a la punta. */
export const SPRITE = { glow: 0, spark: 1, ring: 2, plume: 3, smoke: 4, slash: 5, flare: 6, beam: 7, bar: 8, streak: 9, ion: 10, flame: 11, blaze: 12, billow: 13, sheet: 14 } as const;
export type SpriteKind = (typeof SPRITE)[keyof typeof SPRITE];

/** Fuego y humo con volumen: se deshacen por jirones en vez de volverse transparentes. */
const BLAZES: readonly number[] = [SPRITE.blaze, SPRITE.billow];
/** Media anchura de la lámina de fuego en su celda, donde nace; hacia la punta se estrecha un poco. */
export const SHEET_HALF = 0.88;
const SHEET_TAPER = 0.24;

/** Color en 0..1, tal cual se ve en pantalla. */
export type Tint = readonly [number, number, number];
export const tint = (hex: number): Tint => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Ruido de valor suave para humo y fuego. */
function noise(seed: number): (x: number, y: number) => number {
  const random = seededRandom(seed);
  const grid = Float32Array.from({ length: 1024 }, () => random());
  const at = (x: number, y: number): number => grid[(x & 31) + (y & 31) * 32];
  const octave = (x: number, y: number): number => {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
  return (x, y) => octave(x, y) * 0.55 + octave(x * 2.1, y * 2.1) * 0.3 + octave(x * 4.3, y * 4.3) * 0.15;
}

/** Relieve de una bocanada: altura, pendiente en x y en y, y cuánto se hunde entre bulto y bulto. */
type Relief = readonly [height: number, slopeX: number, slopeY: number, seam: number];

/**
 * Bocanada de fuego o de humo: un montón de bolas apretadas, como una coliflor, con el borde deshilachado.
 * El relieve sirve para iluminarla desde arriba esté como esté girada.
 */
function billow(seed: number): (x: number, y: number) => Relief {
  const random = seededRandom(seed), warp = noise(seed + 1), n = CELL + 2;
  const balls = Array.from({ length: 58 }, () => {
    const angle = random() * Math.PI * 2, out = Math.sqrt(random()) * 0.68, r = (0.4 - 0.36 * out) * (0.7 + 0.6 * random());
    return { x: Math.cos(angle) * out, y: Math.sin(angle) * out, z: 0.5 * Math.sqrt(1 - out * out) - 0.32 + random() * 0.1, r };
  });
  const heights = new Float32Array(n * n), seams = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const px = ((i - 0.5) / CELL) * 2 - 1, py = ((j - 0.5) / CELL) * 2 - 1;
    const x = px + (warp(px * 4 + 7, py * 4 + 3) - 0.5) * 0.16, y = py + (warp(px * 4 + 19, py * 4 + 13) - 0.5) * 0.16;
    let first = 0, second = 0;
    for (const b of balls) {
      const d = b.r * b.r - (x - b.x) ** 2 - (y - b.y) ** 2;
      if (d <= 0) continue;
      const h = b.z + Math.sqrt(d);
      if (h > first) { second = first; first = h; } else if (h > second) second = h;
    }
    heights[j * n + i] = Math.max(0, first + (warp(px * 9 + 3, py * 9 + 5) - 0.5) * 0.06) * smooth(1, 0.84, Math.hypot(px, py));
    seams[j * n + i] = Math.exp(-(first - second) / 0.05);
  }
  return (x, y) => {
    const k = (Math.round(((y + 1) / 2) * CELL + 0.5)) * n + Math.round(((x + 1) / 2) * CELL + 0.5), scale = CELL / 4;
    return [heights[k], (heights[k + 1] - heights[k - 1]) * scale, (heights[k + n] - heights[k - n]) * scale, seams[k]];
  };
}

/**
 * Atlas en blanco y negro: el canal rojo es la forma y el verde, cuánto vira al blanco (el corazón
 * incandescente). El color lo pone cada sprite, así que todos los efectos comparten textura.
 * En el fuego con volumen, el rojo es la densidad, el verde y el alfa la pendiente y el azul, la temperatura.
 */
function atlas(): THREE.DataTexture {
  const width = CELL * COLUMNS, height = CELL * ROWS;
  const data = new Uint8Array(width * height * 4);
  const cloud = noise(3);
  const puff = (seed: number): ((x: number, y: number) => [number, number, number, number]) => {
    const relief = billow(seed), embers = noise(seed + 9);
    return (x, y) => {
      const [height, slopeX, slopeY, seam] = relief(x, y), k = 0.5 / Math.hypot(1, slopeX, slopeY);
      return [height * 1.35, 0.5 - slopeX * k, 0.62 * embers(x * 3.4 + 4, y * 3.4 + 4) + 0.38 * seam, 0.5 - slopeY * k];
    };
  };
  /** `x` e `y` de -1 a 1; devuelve [forma, blanco] y, en el fuego, temperatura y segunda pendiente. */
  const paint: Record<SpriteKind, (x: number, y: number) => [number, number, number?, number?]> = {
    [SPRITE.blaze]: puff(5),
    [SPRITE.billow]: puff(17),
    [SPRITE.glow]: (x, y) => {
      const r = Math.hypot(x, y);
      return [Math.exp(-r * r * 5) * smooth(1, 0.7, r), Math.exp(-r * r * 26)];
    },
    [SPRITE.spark]: (x, y) => {
      // Más gruesa en cabeza (y = 1) y afilada hacia la cola.
      const body = 0.12 + 0.42 * smooth(-1, 0.8, y);
      const k = Math.exp(-((x / body) ** 2) * 2.5) * smooth(-1, 0.2, y) * smooth(1, 0.82, y) * smooth(1, 0.8, Math.abs(x));
      return [k, Math.exp(-((x / (body * 0.55)) ** 2) * 3) * smooth(-0.5, 0.6, y)];
    },
    [SPRITE.ring]: (x, y) => {
      const r = Math.hypot(x, y);
      const rim = Math.exp(-(((r - 0.84) / 0.045) ** 2));
      return [Math.min(1, rim + 0.16 * smooth(0.45, 0.84, r) * smooth(0.9, 0.84, r)) * smooth(1, 0.94, r), rim * 0.75];
    },
    [SPRITE.plume]: (x, y) => {
      // Chorro: nace estrecho, se hincha y se deshilacha; dentro, rombos de choque.
      const t = (y + 1) / 2;
      const half = (0.34 + 0.5 * smooth(0, 0.22, t)) * (1 - 0.86 * smooth(0.2, 1, t));
      const ragged = half * (0.8 + 0.42 * cloud(x * 3 + 5, t * 9));
      const across = Math.abs(x) / Math.max(0.02, ragged);
      const body = Math.exp(-across * across * 2.1) * smooth(1, 0.45, t) * smooth(0, 0.03, t);
      const diamonds = Math.max(0, Math.cos(t * 34)) ** 3 * smooth(0.6, 0.1, t);
      return [body * smooth(1, 0.85, Math.abs(x)), clamp(Math.exp(-((across * 1.9) ** 2)) * (smooth(0.55, 0, t) + 0.6 * diamonds), 0, 1)];
    },
    [SPRITE.smoke]: (x, y) => {
      const r = Math.hypot(x, y);
      const n = cloud(x * 3.2 + 11, y * 3.2 + 7);
      return [smooth(1, 0.35, r + (n - 0.5) * 0.9) * smooth(1, 0.82, r) * (0.55 + 0.45 * n), smooth(0.62, 0.95, n) * 0.35];
    },
    [SPRITE.slash]: (x, y) => {
      // Media luna abierta hacia -x: el borde de fuera es el filo.
      const outer = Math.hypot(x + 0.05, y), inner = Math.hypot(x + 0.42, y * 0.92);
      const angle = Math.abs(Math.atan2(y, x + 0.05));
      const blade = smooth(0.93, 0.86, outer) * smooth(0.68, 1.02, inner) * smooth(1.75, 0.7, angle);
      return [blade, blade * smooth(0.72, 0.88, outer)];
    },
    [SPRITE.flare]: (x, y) => {
      const r = Math.hypot(x, y);
      const ray = (a: number, b: number): number => Math.exp(-Math.abs(a) * 34) * Math.exp(-Math.abs(b) * 3.2);
      const k = ray(y, x) + 0.6 * ray(x, y) + Math.exp(-r * r * 40) + 0.22 * Math.exp(-r * r * 7);
      return [clamp(k, 0, 1) * smooth(1, 0.75, r), clamp(k - 0.35, 0, 1)];
    },
    [SPRITE.bar]: (x, y) => {
      // Banda de motor: núcleo blanco continuo de punta a punta y resplandor que lo envuelve.
      const across = Math.max(0, Math.abs(x) - 0.62) / 0.38, r = Math.hypot(across, y);
      return [clamp(Math.exp(-r * r * 6) * 0.75 + Math.exp(-((y / 0.2) ** 2)) * smooth(0.95, 0.7, Math.abs(x)), 0, 1) * smooth(1, 0.75, r),
        Math.exp(-((y / 0.17) ** 2)) * smooth(0.9, 0.66, Math.abs(x))];
    },
    [SPRITE.streak]: (x, y) => {
      // Destello anamórfico: una línea horizontal muy fina que se apaga hacia los lados.
      const k = Math.exp(-((y / 0.07) ** 2)) * (1 - Math.abs(x)) ** 2.2 + 0.25 * Math.exp(-((y / 0.24) ** 2)) * (1 - Math.abs(x)) ** 3;
      return [clamp(k, 0, 1), Math.exp(-((y / 0.045) ** 2)) * (1 - Math.abs(x)) ** 5];
    },
    [SPRITE.ion]: (x, y) => {
      // Chorro iónico: cono limpio de luz, sin llama; se estrecha y se desvanece hacia la punta.
      const t = (y + 1) / 2, half = 0.62 * (1 - 0.72 * t);
      const body = Math.exp(-((x / half) ** 2) * 2.4) * (1 - t) ** 1.5 * smooth(0, 0.03, t);
      return [body * smooth(1, 0.85, Math.abs(x)), Math.exp(-((x / (half * 0.42)) ** 2) * 2) * (1 - t) ** 2.4];
    },
    [SPRITE.flame]: (x, y) => {
      // Llama con punta: conserva el brillo casi hasta el final, para que se lea de un vistazo lo larga que es.
      const t = (y + 1) / 2, half = 0.86 * (1 - t) ** 0.7 * (0.72 + 0.28 * smooth(0, 0.16, t)), across = Math.abs(x) / Math.max(0.01, half);
      const body = smooth(1, 0.25, across) * (1 - 0.3 * t) * smooth(0, 0.02, t) * smooth(1, 0.94, t);
      return [body, smooth(0.62, 0, across) * smooth(0.86, 0.12, t)];
    },
    [SPRITE.sheet]: (x, y) => {
      // Lámina: el fuego de un motor en barra. Sale con todo el ancho de la barra, igual de intenso de lado a lado, y se deshilacha en la punta.
      const t = (y + 1) / 2, across = Math.abs(x) / (SHEET_HALF * (1 - SHEET_TAPER * t)), fringe = 0.1 * cloud(x * 5 + 9, 3);
      const body = smooth(1.06, 0.84, across) * smooth(0, 0.02, t) * smooth(1, 0.76 - fringe, t + fringe * 0.4) * (0.84 - 0.18 * t);
      return [body, smooth(1, 0.7, across) * (0.75 * smooth(0.4, 0, t) + 0.25 * smooth(0.95, 0.3, t))];
    },
    [SPRITE.beam]: (x) => [Math.exp(-x * x * 9) * smooth(1, 0.8, Math.abs(x)), Math.exp(-x * x * 60) * 0.8],
  };
  for (const kind of Object.values(SPRITE)) {
    const cx = (kind % COLUMNS) * CELL, cy = Math.floor(kind / COLUMNS) * CELL;
    for (let j = 0; j < CELL; j++) {
      for (let i = 0; i < CELL; i++) {
        // Leído por su índice: al repartirlo en variables, el motor de Safari se equivoca en cuanto optimiza el bucle, y el juego no arranca.
        const dot = paint[kind](((i + 0.5) / CELL) * 2 - 1, ((j + 0.5) / CELL) * 2 - 1), shape = dot[0], white = dot[1], warmth = dot[2] ?? 0, slope = dot[3] ?? 1;
        const o = ((cy + j) * width + cx + i) * 4;
        data[o] = Math.round(clamp(shape, 0, 1) * 255);
        data[o + 1] = Math.round(clamp(white, 0, 1) * 255);
        data[o + 2] = Math.round(clamp(warmth, 0, 1) * 255);
        data[o + 3] = Math.round(clamp(slope, 0, 1) * 255);
      }
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Valores por sprite: centro y dibujo, semieje a y opacidad, semieje b y brillo, color y alfa. */
const STRIDE = 16;

const VERTEX = /* glsl */ `
attribute vec4 centerKind; attribute vec4 axisOpaque; attribute vec4 axisHeat; attribute vec4 tint;
varying vec2 vUv; varying vec4 vTint; varying vec2 vLook; varying float vBlaze; varying vec3 vSky;
void main() {
  vBlaze = step(${BLAZES[0]}.0 - 0.5, centerKind.w) * step(centerKind.w, ${BLAZES[BLAZES.length - 1]}.0 + 0.5);
  vec2 cell = vec2(mod(centerKind.w, ${COLUMNS}.0), floor(centerKind.w / ${COLUMNS}.0));
  vUv = (cell + 0.5 + position.xy * 0.496) / vec2(${COLUMNS}.0, ${ROWS}.0);
  vTint = tint; vLook = vec2(axisOpaque.w, axisHeat.w);
  vec4 eye = viewMatrix * vec4(centerKind.xyz, 1.0);
  // Dentro de la cabina no entra nada: las luces a un palmo de la cámara se apagan.
  vTint.a *= smoothstep(12.0, 42.0, -eye.z);
  if (vBlaze > 0.5) {
    // La luz viene de arriba aunque la bocanada esté girada; y al rozar la cámara se aparta, en vez de taparlo todo.
    float size = length(axisHeat.xyz);
    vSky = vec3(axisOpaque.y / size, axisHeat.y / size, 0.45);
    vTint.a *= smoothstep(0.7, 2.4, -eye.z / size);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(centerKind.xyz + axisOpaque.xyz * position.x + axisHeat.xyz * position.y, 1.0);
}`;
/** Alfa premultiplicado: `vLook.x` = 0 suma luz y 1 tapa lo de detrás; `vLook.y` gradúa el corazón blanco. */
const FRAGMENT = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv; varying vec4 vTint; varying vec2 vLook; varying float vBlaze; varying vec3 vSky;
/* De metal apagado a blanco: 0 es hollín y 1, el corazón de la explosión. */
vec3 burning(float t) {
  vec3 c = mix(vec3(0.16, 0.02, 0.01), vec3(0.82, 0.14, 0.02), smoothstep(0.05, 0.3, t));
  c = mix(c, vec3(1.0, 0.5, 0.08), smoothstep(0.25, 0.52, t));
  c = mix(c, vec3(1.0, 0.86, 0.45), smoothstep(0.5, 0.78, t));
  return mix(c, vec3(1.0, 0.99, 0.92), smoothstep(0.76, 1.0, t));
}
void main() {
  if (vBlaze > 0.5) {
    // vTint.a es cuánto queda: al bajar, la bocanada se rompe primero por donde es más fina.
    vec4 p = texture2D(map, vUv);
    vec2 lean = p.ga * 2.0 - 1.0;
    float light = max(0.0, dot(vec3(lean, sqrt(max(0.0, 1.0 - dot(lean, lean)))), normalize(vSky)));
    // El fuego tiene el borde nítido; el humo, difuso.
    float edge = 1.0 - vTint.a, soft = mix(0.85, 0.32, smoothstep(0.0, 0.45, vLook.y));
    float cover = smoothstep(edge * 0.95, edge * 0.95 + soft, p.r) * min(1.0, vTint.a * 4.0);
    float heat = vLook.y * 1.18 + (p.b - 0.5) * 0.75 * min(1.0, vLook.y * 3.0) - (1.0 - p.r) * 0.34;
    vec3 soot = vTint.rgb * (0.3 + 1.15 * light) + vec3(0.42, 0.1, 0.02) * (1.0 - light) * smoothstep(0.02, 0.3, vLook.y);
    gl_FragColor = vec4(mix(soot, burning(heat), smoothstep(0.02, 0.24, heat)) * cover, cover * vLook.x);
    return;
  }
  vec2 t = texture2D(map, vUv).rg;
  float a = t.r * vTint.a;
  gl_FragColor = vec4(mix(vTint.rgb, vec3(1.0), t.g * vLook.y) * a, a * vLook.x);
}`;

/**
 * Lote de sprites en modo inmediato: cada fotograma se vuelcan todas las luces, llamas, chispas,
 * estelas y humo, y salen en una sola llamada de dibujo con un shader mínimo.
 *
 * Son cientos por fotograma, así que se escriben con números sueltos sobre un único bloque de memoria:
 * pasar por vectores intermedios generaba basura, y recogerla se nota como un tirón.
 */
export class SpriteBatch {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly data = new Float32Array(CAPACITY * STRIDE);
  private readonly buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE);
  private count = 0;
  /** Cámara: posición y ejes derecho y vertical de la imagen. */
  private readonly eye = new Vec3();
  private readonly right = new Vec3();
  private readonly up = new Vec3();

  constructor() {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    ['centerKind', 'axisOpaque', 'axisHeat', 'tint'].forEach((name, i) => {
      this.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4));
    });
    this.mesh = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas() } }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  begin(camera: THREE.Camera): void {
    this.count = 0;
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    this.right.set(e[0], e[1], e[2]);
    this.up.set(e[4], e[5], e[6]);
    this.eye.set(e[12], e[13], e[14]);
  }

  end(): void {
    this.geometry.instanceCount = this.count;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.count * STRIDE);
    this.buffer.needsUpdate = true;
  }

  /** Cuadro orientado a mano: `a` y `b` son sus semiejes. */
  quad(kind: SpriteKind, pos: Vec3, a: Vec3, b: Vec3, color: Tint, alpha: number, heat = 1, opaque = 0): void {
    const o = this.claim(kind, color, alpha, heat, opaque);
    if (o < 0) return;
    const { data } = this;
    data[o] = pos.x; data[o + 1] = pos.y; data[o + 2] = pos.z;
    data[o + 4] = a.x; data[o + 5] = a.y; data[o + 6] = a.z;
    data[o + 8] = b.x; data[o + 9] = b.y; data[o + 10] = b.z;
  }

  /** Sprite de cara a la cámara, adelantado un poco para que el suelo no lo corte. */
  billboard(kind: SpriteKind, pos: Vec3, size: number, color: Tint, alpha: number, heat = 1, opaque = 0, turn = 0): void {
    const o = this.claim(kind, color, alpha, heat, opaque);
    if (o < 0) return;
    const { data, eye, right, up } = this;
    const x = eye.x - pos.x, y = eye.y - pos.y, z = eye.z - pos.z, distance = Math.sqrt(x * x + y * y + z * z);
    const near = Math.min(size * 0.35, distance * 0.5) / Math.max(distance, 1);
    const c = Math.cos(turn) * size, s = Math.sin(turn) * size;
    data[o] = pos.x + x * near; data[o + 1] = pos.y + y * near; data[o + 2] = pos.z + z * near;
    data[o + 4] = right.x * c + up.x * s; data[o + 5] = right.y * c + up.y * s; data[o + 6] = right.z * c + up.z * s;
    data[o + 8] = up.x * c - right.x * s; data[o + 9] = up.y * c - right.y * s; data[o + 10] = up.z * c - right.z * s;
  }

  /** Destello alargado en horizontal de la pantalla. */
  horizontal(kind: SpriteKind, pos: Vec3, halfWidth: number, halfHeight: number, color: Tint, alpha: number, heat = 1): void {
    const o = this.claim(kind, color, alpha, heat, 0);
    if (o < 0) return;
    const { data, eye, right, up } = this;
    const x = eye.x - pos.x, y = eye.y - pos.y, z = eye.z - pos.z, near = 8 / Math.max(1, Math.sqrt(x * x + y * y + z * z));
    data[o] = pos.x + x * near; data[o + 1] = pos.y + y * near; data[o + 2] = pos.z + z * near;
    data[o + 4] = right.x * halfWidth; data[o + 5] = right.y * halfWidth; data[o + 6] = right.z * halfWidth;
    data[o + 8] = up.x * halfHeight; data[o + 9] = up.y * halfHeight; data[o + 10] = up.z * halfHeight;
  }

  /** Tira entre dos puntos que gira sobre su eje para mirar a la cámara. */
  strip(kind: SpriteKind, from: Vec3, to: Vec3, halfWidth: number, color: Tint, alpha: number, heat = 1): void {
    const o = this.claim(kind, color, alpha, heat, 0);
    if (o < 0) return;
    const { data, eye } = this;
    const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2, mz = (from.z + to.z) / 2;
    const ax = to.x - mx, ay = to.y - my, az = to.z - mz;
    const ex = eye.x - mx, ey = eye.y - my, ez = eye.z - mz;
    // Perpendicular a la tira y a la mirada.
    const sx = ay * ez - az * ey, sy = az * ex - ax * ez, sz = ax * ey - ay * ex;
    const k = halfWidth / Math.max(1e-9, Math.sqrt(sx * sx + sy * sy + sz * sz));
    data[o] = mx; data[o + 1] = my; data[o + 2] = mz;
    data[o + 4] = sx * k; data[o + 5] = sy * k; data[o + 6] = sz * k;
    data[o + 8] = ax; data[o + 9] = ay; data[o + 10] = az;
  }

  /** Reserva un sprite y escribe su aspecto. @returns dónde va su geometría, o -1 si no cabe o no se vería */
  private claim(kind: SpriteKind, color: Tint, alpha: number, heat: number, opaque: number): number {
    if (this.count >= CAPACITY || alpha <= 0.004) return -1;
    const { data } = this, o = this.count++ * STRIDE;
    data[o + 3] = kind;
    data[o + 7] = opaque;
    data[o + 11] = heat;
    data[o + 12] = color[0]; data[o + 13] = color[1]; data[o + 14] = color[2]; data[o + 15] = alpha;
    return o;
  }
}
