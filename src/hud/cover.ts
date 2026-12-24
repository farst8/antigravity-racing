import { clamp } from '../math/vec3';
import { pack } from '../pack/pack';
import './front.css';
import { spellings } from './signs';

/**
 * Fondo de la portada y del menú: la ilustración que el jugador tenga en la carpeta `Rotulos` de su pack, con rayos y brasas por encima.
 * Se lee al jugar: no se incluye en el juego. Si falta, detrás se ve la pista en 3D.
 */
const FILE = 'inicio-menu';
const FORMATS = ['jpeg', 'jpg', 'png', 'webp'];

/** Lienzo de la tormenta: pequeño, porque todo en él es difuso. */
const WIDTH = 960;
const HEIGHT = 540;
const BOLT_MS = 380;
/** Espera entre rayo y rayo. */
const CALM_MS: readonly [number, number] = [700, 2600];
const EMBERS = 34;
/** Un fogonazo de pantalla entera no se repite antes de esto. */
const FLASH_REST_MS = 3000;

interface Bolt { readonly paths: ReadonlyArray<ReadonlyArray<readonly [number, number]>>; readonly born: number }
interface Ember { x: number; y: number; readonly rise: number; readonly sway: number; readonly size: number }

const between = (a: number, b: number): number => a + Math.random() * (b - a);

/** Parte un segmento en dos varias veces, cada una con menos desvío: así se quiebra un rayo. */
function crack(from: readonly [number, number], to: readonly [number, number], jag: number): Array<readonly [number, number]> {
  let path: Array<readonly [number, number]> = [from, to];
  for (let k = 0; k < 5; k++, jag *= 0.55) {
    path = path.flatMap((p, i) => (i === 0 ? [p] : [[(path[i - 1][0] + p[0]) / 2 + between(-jag, jag), (path[i - 1][1] + p[1]) / 2 + between(-jag, jag) * 0.6] as const, p]));
  }
  return path;
}

export type CoverScene = 'title' | 'menu';

export class Cover {
  /** Hay ilustración: tapa la pantalla entera y no hace falta dibujar la pista detrás. */
  hasArt = false;
  /** Se cumple cuando se sabe si hay ilustración. */
  readonly ready: Promise<void>;
  private readonly root = document.createElement('div');
  private readonly art = document.createElement('div');
  private readonly glare = document.createElement('div');
  private readonly storm = document.createElement('canvas');
  private readonly paint = this.storm.getContext('2d');
  private readonly bolts: Bolt[] = [];
  private readonly embers: Ember[];
  private nextBolt = 0;
  private lastFlash = -Infinity;
  private last = 0;

  constructor(container: HTMLElement) {
    this.root.className = 'cover';
    this.root.hidden = true;
    this.art.className = 'art';
    this.glare.className = 'glare';
    this.storm.width = WIDTH;
    this.storm.height = HEIGHT;
    this.root.append(this.art, this.storm, this.glare);
    container.append(this.root);
    this.embers = Array.from({ length: EMBERS }, () => ({ x: between(0, WIDTH), y: between(0, HEIGHT), rise: between(28, 90), sway: between(0, 6.3), size: between(1, 2.6) }));
    this.ready = this.find();
  }

  /** @param scene portada a plena luz, menú en penumbra, o nada */
  show(scene: CoverScene | null): void {
    this.root.hidden = scene === null;
    if (scene) this.root.dataset.scene = scene;
  }

  /** La portada espera a oscuras hasta que suena la música. */
  set dark(dark: boolean) { this.root.classList.toggle('dark', dark); }

  /** Rayo grande que cruza por arriba, con fogonazo: al arrancar la música y al pulsar. */
  strike(): void {
    const now = performance.now(), left = Math.random() < 0.5, y = between(20, 80);
    this.bolts.push(this.bolt([left ? -10 : WIDTH + 10, y], [left ? WIDTH * 0.76 : WIDTH * 0.24, between(90, 190)], 70, now), this.bolt([left ? WIDTH + 10 : -10, y * 0.6], [WIDTH / 2, between(40, 120)], 60, now));
    if (now - this.lastFlash < FLASH_REST_MS) return;
    this.lastFlash = now;
    this.glare.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 620, easing: 'cubic-bezier(0.1, 0.6, 0.3, 1)' });
  }

  /** Una llamada por fotograma. */
  draw(now: number): void {
    const { paint: c } = this;
    if (this.root.hidden || !c) return;
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    if (now > this.nextBolt) {
      this.nextBolt = now + between(...CALM_MS);
      const side = Math.random() < 0.5 ? 0 : 1, x = (at: number): number => (side ? WIDTH - at : at);
      this.bolts.push(this.bolt([x(between(10, 210)), -8], [x(between(-20, 110)), between(170, 330)], 46, now));
    }
    c.clearRect(0, 0, WIDTH, HEIGHT);
    c.globalCompositeOperation = 'lighter';
    for (const e of this.embers) {
      e.y -= e.rise * dt;
      if (e.y < -6) { e.y = HEIGHT + 6; e.x = between(0, WIDTH); }
      const glow = 0.35 + 0.65 * Math.abs(Math.sin(now / 420 + e.sway));
      c.fillStyle = `rgba(255, ${Math.round(110 + 90 * glow)}, 40, ${(glow * clamp(e.y / 220, 0.1, 1)).toFixed(2)})`;
      c.fillRect(e.x + Math.sin(now / 900 + e.sway) * 16, e.y, e.size, e.size * 1.6);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) if (now - this.bolts[i].born > BOLT_MS) this.bolts.splice(i, 1);
    c.lineJoin = 'round';
    for (const { paths, born } of this.bolts) {
      const t = (now - born) / BOLT_MS, light = (1 - t) * (Math.floor(t * 9) % 3 === 1 ? 0.35 : 1);
      paths.forEach((path, i) => {
        c.beginPath();
        for (const [px, py] of path) c.lineTo(px, py);
        for (const [size, color, alpha] of [[17, '70, 190, 255', 0.13], [7, '110, 220, 255', 0.34], [2, '235, 252, 255', 1]] as const) {
          c.strokeStyle = `rgba(${color}, ${(alpha * light).toFixed(3)})`;
          c.lineWidth = i === 0 ? size : size * 0.55;
          c.stroke();
        }
      });
    }
    c.globalCompositeOperation = 'source-over';
  }

  private bolt(from: readonly [number, number], to: readonly [number, number], jag: number, now: number): Bolt {
    const trunk = crack(from, to, jag), twigs = Array.from({ length: 3 }, () => {
      const root = trunk[Math.floor(between(6, trunk.length - 4))];
      return crack(root, [root[0] + between(-90, 90), root[1] + between(30, 110)], jag * 0.5);
    });
    return { paths: [trunk, ...twigs], born: now };
  }

  private async find(): Promise<void> {
    // «Inicio menu» es como la guardó el jugador; las demás formas de escribirlo se prueban después.
    const names = [...new Set(['Inicio menu', ...spellings(FILE)])];
    for (const name of names) for (const format of FORMATS) {
      const image = new Image(), url = pack.url(`Rotulos/${name}.${format}`);
      if (!url) continue;
      image.src = url;
      try { await image.decode(); } catch { continue; }
      this.art.append(image);
      this.hasArt = true;
      return;
    }
  }
}
