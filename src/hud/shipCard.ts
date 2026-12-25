import type { Pilot } from '../game/settings';
import { clamp } from '../math/vec3';
import type { Grade } from '../physics/machine';
import { computeStats, sprint, topSpeed } from '../physics/machine';
import { shipAt } from '../shipyard/fleet';

const gradeLevel = (g: Grade): number => 1 - 'ABCDE'.indexOf(g) * 0.2;
const WEIGHT_RANGE = [780, 2490] as const;
/** Hasta esta velocidad se mide la salida, en km/h, y lo que se considera lento, en segundos. */
const LAUNCH_KMH = 700;
const SLOW_LAUNCH = 7;
export const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
/** Canal más vivo que necesita un color para leerse como texto sobre el fondo oscuro. */
const READABLE = 0x9c;
/** El mismo tono, aclarado si hace falta para que el nombre de una nave negra se lea. */
const readable = (color: number): number => {
  const rgb = [color >> 16, (color >> 8) & 255, color & 255], k = Math.max(1, READABLE / Math.max(...rgb, 1));
  return rgb.reduce((sum, channel) => sum * 256 + Math.min(255, Math.round(channel * k)), 0);
};

/** Colores de una pintura. */
export interface Paint { readonly hull: number; readonly hullLight: number; readonly accent: number }
/** Pinturas que se ofrecen, y los colores de la elegida en una nave. */
export interface Paints {
  readonly names: readonly string[];
  of(look: { readonly ship: number; readonly livery: number }): Paint;
}

/** Ficha de la nave elegida: nombre, carácter y barras, con los colores de su pintura. */
export class ShipCard {
  readonly element = document.createElement('div');
  private readonly name = document.createElement('h1');
  private readonly role = document.createElement('p');
  private readonly about = document.createElement('p');
  private readonly stats = document.createElement('dl');

  constructor(private readonly paints: Paints) {
    this.element.className = 'card';
    this.role.className = 'role';
    this.about.className = 'about';
    this.element.append(this.name, this.role, this.about, this.stats);
  }

  show(pilot: Pilot): void {
    const ship = shipAt(pilot.ship), stats = computeStats(ship, pilot.engines[pilot.ship]), top = topSpeed(stats), launch = sprint(stats, LAUNCH_KMH);
    this.name.textContent = ship.name;
    this.role.textContent = ship.role;
    this.about.textContent = ship.description;
    const bars: Array<[string, string, number]> = [
      ['Body', ship.body, gradeLevel(ship.body)],
      ['Boost', ship.boost, gradeLevel(ship.boost)],
      ['Grip', ship.grip, gradeLevel(ship.grip)],
      ['Weight', `${ship.weight} kg`, 0.15 + (0.85 * (ship.weight - WEIGHT_RANGE[0])) / (WEIGHT_RANGE[1] - WEIGHT_RANGE[0])],
      ['Top speed', `${Math.round(top)} km/h`, clamp((top - 640) / 320, 0.05, 1)],
      [`To ${LAUNCH_KMH} km/h`, `${launch.toFixed(1)} s`, clamp(1 - Math.log(launch / 0.5) / Math.log(SLOW_LAUNCH / 0.5), 0.05, 1)],
    ];
    this.stats.innerHTML = bars.map(([label, value, level]) =>
      `<div><dt>${label}</dt><dd><i style="--level:${level.toFixed(2)}"></i></dd><dd>${value}</dd></div>`).join('');
    const { hull, accent } = this.paints.of(pilot);
    this.element.style.setProperty('--paint', hex(readable(hull)));
    this.element.style.setProperty('--trim', hex(accent));
  }
}
