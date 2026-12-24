import * as THREE from 'three';
import { lensOf } from '../camera/lens';
import { clamp } from '../math/vec3';
import { BOOST_MIN_ENERGY } from '../physics/constants';
import type { RaceView } from '../race/race';
import { packGeometry } from './packGeometry';
import { TONES } from './overcharge';
import { PALETTE } from './palette';
import type { ShipLook } from './shipModel';
import { liveryOf } from './shipModel';
import { HULL_MATERIAL } from './shipView';

/**
 * La cabina se diseña en coordenadas de pantalla (u y v de -1 a 1) a una profundidad dada, para esta apertura y una
 * imagen 16:9. Después se escala con la apertura y la proporción reales, así que el encuadre es siempre el mismo.
 */
const REFERENCE_FOV = 98;
const REACH_X = Math.tan((REFERENCE_FOV * Math.PI) / 360) * Math.sqrt(16 / 9 / (4 / 3));
const REACH_Y = REACH_X / (16 / 9);

/** Instrumentos: tamaño de la textura y fotogramas entre dos dibujos. */
const PANEL_WIDTH = 1024;
const PANEL_HEIGHT = 256;
const PANEL_REFRESH = 4;
const TOP_KMH = 1200;
/** Las pantallas son más anchas que su trozo de textura: se dibuja en su anchura real y se comprime. */
const SIDE_WIDTH = 445;
const CENTER_WIDTH = 812;

/** Cuánto se desplaza la cabina al girar, frenar y vibrar, en unidades. */
const SWAY = 0.42;
const SURGE = 0.5;
const RATTLE = 0.035;

/**
 * El interior se dibuja lo último, encima de luces y chispas: si no, cada farola que se cruza velaría los instrumentos.
 * Para eso cuenta como transparente, aunque tapa del todo.
 */
const ON_TOP = { transparent: true, blending: THREE.NoBlending } as const;
const LAST = 20;
/** Interior mate, sin reflejos que distraigan; las piezas con el cuarto componente a cero brillan solas. */
const INTERIOR_MATERIAL = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, forceSinglePass: true, ...ON_TOP });
INTERIOR_MATERIAL.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * ( 1.0 - vColor.a );')
    .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = 1.0;');
};
INTERIOR_MATERIAL.customProgramCacheKey = () => 'cockpit';

type Point = readonly [number, number, number];
type Color = readonly [number, number, number];

const rgb = (hex: number, k = 1): Color => {
  const c = new THREE.Color(hex);
  return [c.r * k, c.g * k, c.b * k];
};
/** Punto de la pantalla a cierta distancia, en ejes de cámara. */
const at = (u: number, v: number, depth: number): Point => [u * depth * REACH_X, v * depth * REACH_Y, -depth];

class Builder {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly uvs: number[] = [];

  /** Cuatro esquinas seguidas. @param glow luz propia, de 0 a 1 */
  quad(a: Point, b: Point, c: Point, d: Point, color: Color, glow = 0): void {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 14, h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / 14;
    const uv = [[0, 0], [w, 0], [w, h], [0, h]], corners = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.positions.push(...corners[i]);
      this.colors.push(...color, 1 - glow);
      this.uvs.push(...uv[i]);
    }
  }

  /** Banda entre dos líneas con el mismo número de puntos. */
  strip(top: readonly Point[], bottom: readonly Point[], color: (i: number) => Color, glow = 0): void {
    for (let i = 0; i + 1 < top.length; i++) this.quad(bottom[i], bottom[i + 1], top[i + 1], top[i], color(i), glow);
  }

  build(): THREE.BufferGeometry { return packGeometry(this); }
}

/** Perfil del salpicadero visto desde el asiento: [u, v] del borde lejano. */
const COWL: ReadonlyArray<readonly [number, number]> = [
  [-1.3, -0.3], [-0.86, -0.46], [-0.52, -0.58], [-0.27, -0.55], [0.27, -0.55], [0.52, -0.58], [0.86, -0.46], [1.3, -0.3],
];

function buildInterior(look: ShipLook): THREE.BufferGeometry {
  const { hull, accent } = liveryOf(look), b = new Builder();
  const dark = rgb(0x232a3c), darker = rgb(0x141926), edge = rgb(0x4a5470), paint = rgb(hull), trim = rgb(accent);

  // Salpicadero: visera que mira al parabrisas, canto claro y cara hacia el piloto.
  const far = COWL.map(([u, v]) => at(u, v, 14)), near = COWL.map(([u, v]) => at(u, v - 0.1, 9.5));
  const lip = COWL.map(([u, v]) => at(u, v - 0.125, 9.3)), low = COWL.map(([u]) => at(u, -1.25, 8));
  b.strip(far, near, (i) => (i % 2 ? dark : darker));
  b.strip(near, lip, () => edge);
  b.strip(lip, low, (i) => (i % 2 ? darker : dark));

  // Montantes de la cúpula y arco superior: un canto claro por dentro separa el marco del cielo.
  for (const side of [-1, 1]) {
    const post = (inner: number, outer: number, depth: number, color: Color): void => {
      const base = [at(side * inner * 0.9, -0.44, depth + 5), at(side * outer * 0.9, -0.4, depth + 5)] as const;
      const mid = [at(side * inner, 0.35, depth + 1), at(side * outer, 0.38, depth + 1)] as const;
      const top = [at(side * (inner - 0.02), 1.3, depth - 1), at(side * (outer + 0.02), 1.3, depth - 1)] as const;
      b.quad(base[0], base[1], mid[1], mid[0], color);
      b.quad(mid[0], mid[1], top[1], top[0], color);
    };
    post(0.925, 0.94, 8.4, edge);
    post(0.94, 1.02, 8.5, dark);
    post(1.02, 1.6, 8.8, darker);
    // Consola lateral con pilotos encendidos.
    for (let i = 0; i < 3; i++) {
      const u = side * (0.6 + i * 0.05) - 0.013, lamp = [rgb(0x19d3e6), trim, rgb(0xff4d3d)][i];
      b.quad(at(u, -0.77, 8.9), at(u + 0.026, -0.77, 8.9), at(u + 0.026, -0.745, 8.95), at(u, -0.745, 8.95), lamp, 0.9);
      b.quad(at(u - 0.008, -0.86, 8.7), at(u + 0.034, -0.86, 8.7), at(u + 0.034, -0.795, 8.85), at(u - 0.008, -0.795, 8.85), edge);
    }
    // Canto pintado sobre la visera.
    b.quad(at(side * 0.55, -0.562, 13.4), at(side * 0.84, -0.459, 13.4), at(side * 0.84, -0.478, 12.6), at(side * 0.55, -0.584, 12.6), paint);
  }
  const arch = [-1.1, -0.6, -0.2, 0.2, 0.6, 1.1];
  b.strip(arch.map((u) => at(u, 1.35, 8)), arch.map((u) => at(u, 1.0 - 0.1 * u * u, 8)), () => dark);
  b.strip(arch.map((u) => at(u, 1.0 - 0.1 * u * u, 8)), arch.map((u) => at(u, 0.98 - 0.1 * u * u, 8.1)), () => edge);

  // Marcos de los tres instrumentos.
  for (const [left, right] of SCREENS) {
    b.quad(at(left - 0.018, -0.945, 8.1), at(right + 0.018, -0.945, 8.1), at(right + 0.018, -0.685, 8.9), at(left - 0.018, -0.685, 8.9), edge);
  }

  return b.build();
}

/** Morro de la nave, más allá del parabrisas, con la chapa y el brillo del casco. */
function buildNose(look: ShipLook): THREE.BufferGeometry {
  const { hull, hullLight, accent } = liveryOf(look), b = new Builder(), paint = rgb(hull), trim = rgb(accent), light = rgb(hullLight);
  const spine: readonly Point[] = [[0, -6.3, -15], [0, -6.6, -34], [0, -8.6, -58]];
  for (const side of [-1, 1]) {
    const shoulder: readonly Point[] = [[side * 6.4, -9.2, -15], [side * 4.4, -9.3, -34], [side * 0.7, -9.4, -60]];
    const stripe = spine.map(([, y, z]): Point => [side * 0.85, y - 0.25, z]);
    b.strip(spine, stripe, () => trim);
    b.strip(stripe, shoulder, (i) => (i ? paint : light));
  }
  return b.build();
}

/** Posición de cada pantalla, de izquierda a derecha, en la coordenada u. */
const SCREENS: ReadonlyArray<readonly [number, number]> = [[-0.475, -0.25], [-0.205, 0.205], [0.25, 0.475]];
/** Trozo de la textura que ocupa cada una. */
const SCREEN_X = [0, 256, 768, 1024] as const;

function buildScreens(): THREE.BufferGeometry {
  const positions: number[] = [], uvs: number[] = [], index: number[] = [];
  SCREENS.forEach(([left, right], i) => {
    const u0 = SCREEN_X[i] / PANEL_WIDTH, u1 = SCREEN_X[i + 1] / PANEL_WIDTH;
    positions.push(...at(left, -0.93, 8), ...at(right, -0.93, 8), ...at(right, -0.7, 8.75), ...at(left, -0.7, 8.75));
    uvs.push(u0, 0, u1, 0, u1, 1, u0, 1);
    index.push(...[0, 1, 2, 0, 2, 3].map((k) => k + i * 4));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  return g;
}

/** Tira de luz en el canto del salpicadero: es el testigo de energía, de recarga y de turbo. */
function buildStrip(): THREE.BufferGeometry {
  const b = new Builder();
  const top = COWL.map(([u, v]) => at(u, v - 0.094, 9.45)), bottom = COWL.map(([u, v]) => at(u, v - 0.106, 9.4));
  b.strip(top, bottom, () => [1, 1, 1]);
  return b.build();
}

/** Interior de la nave para la vista en primera persona: va unido a la cámara y cabecea con ella. */
export class Cockpit {
  readonly group = new THREE.Group();
  private readonly interior: THREE.Mesh;
  private readonly nose: THREE.Mesh;
  private readonly light = new THREE.MeshBasicMaterial({ color: 0x19d3e6, fog: false, ...ON_TOP });
  private readonly panel: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly offset = new THREE.Vector3();
  private readonly neon = new THREE.Color();
  private tick = 0;
  private sway = 0;
  private surge = 0;
  private lastSpeed = 0;
  private seconds = 0;

  constructor(look: ShipLook) {
    const canvas = document.createElement('canvas'), context = canvas.getContext('2d');
    if (!context) throw new Error('The browser cannot draw the instruments');
    canvas.width = PANEL_WIDTH;
    canvas.height = PANEL_HEIGHT;
    this.panel = context;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.interior = new THREE.Mesh(buildInterior(look), INTERIOR_MATERIAL);
    this.nose = new THREE.Mesh(buildNose(look), HULL_MATERIAL);
    this.group.add(this.interior, this.nose, new THREE.Mesh(buildScreens(), new THREE.MeshBasicMaterial({ map: this.texture, fog: false, ...ON_TOP })), new THREE.Mesh(buildStrip(), this.light));
    this.group.traverse((o) => {
      o.frustumCulled = false;
      if (o !== this.nose) o.renderOrder = LAST;
    });
    this.group.visible = false;
  }

  setLook(look: ShipLook): void {
    this.interior.geometry.dispose();
    this.nose.geometry.dispose();
    this.interior.geometry = buildInterior(look);
    this.nose.geometry = buildNose(look);
  }

  /** @param fov apertura que se usa en este fotograma; @param seconds reloj de la animación */
  draw(camera: THREE.PerspectiveCamera, race: RaceView, fov: number, seconds: number): void {
    const [v] = race.ships, dt = clamp(seconds - this.seconds, 0, 0.1), ease = 1 - Math.exp(-dt * 9);
    this.seconds = seconds;
    const push = dt > 0 ? clamp((v.speed - this.lastSpeed) / (dt * 60) / 0.35, -1, 1) : 0;
    this.lastSpeed = v.speed;
    this.sway += (-v.turnLoad - this.sway) * ease;
    this.surge += (push + (v.boosting ? 0.7 : 0) - this.surge) * ease * 0.6;
    const pace = Math.min(1.4, v.kmh / 900), rattle = RATTLE * (pace * pace + (v.boosting ? 1.6 : 0));

    const { tanX: reachX, tanY: reachY } = lensOf(fov, camera.aspect, { cockpit: true });
    const { group } = this;
    group.scale.set(reachX / REACH_X, reachY / REACH_Y, 1);
    this.offset.set(this.sway * SWAY + Math.sin(seconds * 61) * rattle, Math.sin(seconds * 73 + 1) * rattle - Math.max(0, this.surge) * 0.12, this.surge * SURGE);
    group.position.copy(this.offset).applyQuaternion(camera.quaternion).add(camera.position);
    group.quaternion.copy(camera.quaternion);
    group.updateMatrixWorld();

    const level = v.energy / v.stats.maxEnergy;
    if (v.onPit) this.neon.set(PALETTE.pit);
    else if (level < 0.32) this.neon.set(PALETTE.arrow).multiplyScalar(0.55 + 0.45 * Math.sin(seconds * 9));
    else this.neon.set(v.boostKind ? TONES[v.boostKind].hex : PALETTE.edgeRight).multiplyScalar(v.boosting ? 1 : 0.55);
    this.light.color.copy(this.neon);
    if (this.tick++ % PANEL_REFRESH === 0) this.drawPanel(race, level);
  }

  /** Energía y boost, velocidad, y puesto y vuelta. */
  private drawPanel(race: RaceView, level: number): void {
    const { ships: [v], racers, standings, endless, hunt } = race;
    const [you] = racers;
    const c = this.panel, h = PANEL_HEIGHT;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#04080f';
    c.fillRect(0, 0, PANEL_WIDTH, h);
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    const small = '700 34px system-ui, sans-serif', surge = v.boostKind ? `#${TONES[v.boostKind].hex.toString(16).padStart(6, '0')}` : '', boost = surge || '#ffc61a';
    /** Prepara una pantalla: el origen queda en su centro, arriba. */
    const screen = (i: number, width: number): void => {
      const left = SCREEN_X[i], size = SCREEN_X[i + 1] - left;
      c.setTransform(size / width, 0, 0, 1, left + size / 2, 0);
    };

    // Izquierda: barras de energía; las que se gastarían en un boost quedan marcadas.
    screen(0, SIDE_WIDTH);
    const low = level < 0.32, tone = v.recharging ? '#ff8cc4' : low ? '#ff4d3d' : '#7dffb2', bars = 14, cost = BOOST_MIN_ENERGY / v.stats.maxEnergy;
    for (let i = 0; i < bars; i++) {
      c.fillStyle = level > i / bars + 0.01 ? tone : i / bars < cost ? '#3a1c22' : '#15243a';
      c.fillRect(-178 + i * 25.6, 146 - i * 5.5, 18, 34 + i * 5.5);
    }
    c.font = small;
    c.fillStyle = tone;
    c.fillText(v.recharging ? 'CHARGE' : low ? 'ENERGY' : `${Math.round(level * 100)}%`, -90, 44);
    c.fillStyle = surge || (v.boostUnlocked ? '#ffd98a' : '#3f4c6b');
    c.fillText('BOOST', 0, 222);

    // Centro: velocidad, con una escala de segmentos que se abre hacia la derecha.
    screen(1, CENTER_WIDTH);
    const steps = 32, pace = clamp(v.kmh / TOP_KMH, 0, 1);
    for (let i = 0; i < steps; i++) {
      const tall = 16 + 62 * (i / steps) ** 1.6;
      c.fillStyle = pace > i / steps + 0.005 ? boost : '#15243a';
      c.fillRect(-372 + i * 23.4, 92 - tall, 16, tall);
    }
    c.fillStyle = '#ffffff';
    c.font = '800 142px system-ui, sans-serif';
    c.fillText(String(Math.round(v.kmh)), -40, 180);
    c.font = small;
    c.textAlign = 'left';
    c.fillStyle = '#8fa3cc';
    c.fillText('km/h', 110, 212);
    c.textAlign = 'center';

    // Derecha: puesto y vuelta, o los que quedan en Death Race.
    screen(2, SIDE_WIDTH);
    c.fillStyle = '#ffffff';
    c.font = '800 132px system-ui, sans-serif';
    c.fillText(String(hunt ? race.left : you.position), -60, 96);
    c.font = small;
    c.fillStyle = '#8fa3cc';
    if (!hunt) c.fillText(`/${racers.length}`, 76, 122);
    c.fillStyle = '#5df2ff';
    c.fillText(hunt ? 'LEFT' : endless ? `LAP ${you.lap}` : `LAP ${Math.min(you.lap, standings.laps)}/${standings.laps}`, 0, 212);
    this.texture.needsUpdate = true;
  }
}
