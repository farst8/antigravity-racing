import type { Vec3 } from '../math/vec3';
import type { Racer } from '../race/racer';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import type { Hitch } from '../game/frameLog';

const SIZE = 190;
const PADDING = 14;
const POINTS = 260;
/** Se mira un poco de lado: así se ven los loopings y qué tramo pasa por encima en un cruce. */
const TILT = 0.8;
/** Color de cada jugador en el mapa y en la clasificación. */
export const PLAYER_COLORS = ['#5df2ff', '#ff7ad9'] as const;

/** El del fantasma: violeta, como en la pista. */
export const GHOST_COLOR = '#a98bff';

/** El de los que quedan por destruir en Death Race. */
const TARGET_COLOR = '#ff7a5a';

/** El del rival más cercano en la general del campeonato. */
const NEMESIS_COLOR = '#ff5a4a';

/** Trazado visto desde lo alto con todas las naves; el jugador destaca y el líder lleva color propio. */
export class Minimap {
  readonly canvas = document.createElement('canvas');
  private readonly context: CanvasRenderingContext2D | null;
  private readonly road = document.createElement('canvas');
  private readonly scale: number;
  private readonly minX: number;
  private readonly minZ: number;
  private readonly frame = createFrame();
  private readonly ratio = Math.min(2, window.devicePixelRatio || 1);

  /** Tirones que se marcan sobre el trazado; vacío si el medidor está apagado. */
  hitches: readonly Hitch[] = [];
  /** Participante que se distingue de los demás, o -1. */
  nemesis = -1;
  /** Death Race: nadie va en cabeza, y todos los rivales importan lo mismo. */
  hunt = false;

  /** @param own el jugador que lo mira */
  constructor(private readonly track: Track, private readonly own: number) {
    const { frame } = this;
    const points = Array.from({ length: POINTS }, (_, i) => {
      const { pos } = track.sample((i / POINTS) * track.length, frame);
      return [pos.x, pos.z - pos.y * TILT] as const;
    });
    const xs = points.map(([x]) => x), zs = points.map(([, z]) => z);
    this.minX = Math.min(...xs);
    this.minZ = Math.min(...zs);
    const width = Math.max(...xs) - this.minX, height = Math.max(...zs) - this.minZ;
    this.scale = (SIZE - 2 * PADDING) / Math.max(width, height);
    for (const canvas of [this.canvas, this.road]) {
      canvas.width = (width * this.scale + 2 * PADDING) * this.ratio;
      canvas.height = (height * this.scale + 2 * PADDING) * this.ratio;
    }
    this.canvas.style.width = `${this.canvas.width / this.ratio}px`;
    this.context = this.canvas.getContext('2d');
    this.drawRoad(points);
  }

  /** @param players cuántos de los primeros participantes son personas; @param ghost por dónde va el fantasma, si lo hay */
  draw(order: readonly Racer[], players: number, ghost: Vec3 | null): void {
    const { context: c } = this;
    if (!c) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.drawImage(this.road, 0, 0);
    c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    for (const { at } of this.hitches) {
      const { pos } = this.track.sample(at * this.track.length, this.frame);
      this.dot(c, pos, 4.5, '#ff4d3d');
    }
    for (let i = order.length - 1; i >= 0; i--) {
      const r = order[i];
      if (r.id < players || !r.vehicle.present) continue;
      if (this.hunt) {
        if (r.vehicle.status === 'racing') this.dot(c, r.vehicle.pos, 3, TARGET_COLOR);
        continue;
      }
      const marked = r.id === this.nemesis;
      this.dot(c, r.vehicle.pos, marked || i === 0 ? 3.6 : 2.4, marked ? NEMESIS_COLOR : i === 0 ? '#ffc61a' : '#c6cde0');
    }
    if (ghost) this.dot(c, ghost, 3.8, GHOST_COLOR);
    // El propio, encima de todo.
    for (const { id, vehicle } of order.filter((r) => r.id < players).sort((a, b) => Number(a.id === this.own) - Number(b.id === this.own))) {
      if (!vehicle.present) continue;
      this.dot(c, vehicle.pos, 6, '#0b0f1e');
      this.dot(c, vehicle.pos, 4.4, PLAYER_COLORS[id]);
    }
  }

  private dot(c: CanvasRenderingContext2D, { x, y, z }: Vec3, radius: number, color: string): void {
    c.fillStyle = color;
    c.beginPath();
    c.arc(this.x(x), this.z(z - y * TILT), radius, 0, Math.PI * 2);
    c.fill();
  }

  private drawRoad(points: ReadonlyArray<readonly [number, number]>): void {
    const c = this.road.getContext('2d');
    if (!c) return;
    c.scale(this.ratio, this.ratio);
    c.lineJoin = 'round';
    for (const [width, color] of [[7, 'rgba(8,11,26,0.75)'], [3, '#8d97bd']] as const) {
      c.beginPath();
      points.forEach(([x, z], i) => (i === 0 ? c.moveTo(this.x(x), this.z(z)) : c.lineTo(this.x(x), this.z(z))));
      c.closePath();
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    }
    // Línea de meta, cruzada sobre el trazado.
    const [ax, az] = points[0], [bx, bz] = points[1], n = Math.hypot(bx - ax, bz - az);
    const dx = (-(bz - az) / n) * 7, dz = ((bx - ax) / n) * 7;
    c.beginPath();
    c.moveTo(this.x(ax) - dx, this.z(az) - dz);
    c.lineTo(this.x(ax) + dx, this.z(az) + dz);
    c.lineWidth = 2.5;
    c.strokeStyle = '#ffffff';
    c.stroke();
  }

  private x(x: number): number { return PADDING + (x - this.minX) * this.scale; }
  private z(z: number): number { return PADDING + (z - this.minZ) * this.scale; }
}
