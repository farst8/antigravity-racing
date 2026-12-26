import type { Volumes } from '../audio/volumes';
import { readVolumes } from '../audio/volumes';
import { VIEW_NAMES } from '../camera/chaseCamera';
import { clamp } from '../math/vec3';
import { asksForMotion } from '../input/knock';
import { canBuzz } from '../input/rumble';
import { DIFFICULTIES } from '../race/difficulty';
import { SHIPS } from '../race/roster';
import { SHIP_NUMBERS, isKept } from '../shipyard/fleet';

/** Lo que elige cada jugador. Cada nave, de serie o propia, recuerda su ajuste de motor por su número (shipyard/fleet.ts). */
export interface Pilot { ship: number; livery: number; view: number; engines: number[] }
/** Lo que se elige antes de correr. */
export interface Settings { readonly pilots: readonly [Pilot, Pilot]; difficulty: number; ghost: number; split: number; reflections: number; pace: number; rumble: number; throttle: number; knock: number; graphics: number; fullscreen: number; scenery: number; physics: number; volumes: Volumes }

/** Correr contra el fantasma de la pista, o a solas. */
export const GHOSTS = ['On', 'Off'] as const;
/** Cómo se reparten la pantalla dos jugadores: el primero a la izquierda, o arriba. */
export const SPLITS = ['Side by side', 'Top and bottom'] as const;
/** Reflejos del asfalto: lo que se ve en pantalla, o solo el resplandor de la ciudad. */
export const REFLECTIONS = ['Full', 'Soft'] as const;
/** Ritmo de imagen: a 60 FPS cada fotograma dura lo mismo aunque la pantalla vaya a más. */
export const PACES = ['60 FPS', 'Unlimited'] as const;

/** Vibración de los mandos, y la fuerza de cada opción. */
export const RUMBLES = ['Full', 'Soft', 'Off'] as const;
export const RUMBLE_GAINS: readonly number[] = [1, 0.5, 0];

/** En un teléfono: el gas se pone solo, o tiene su botón. */
export const THROTTLES = ['On its own', 'Gas button'] as const;
export const THROTTLE_NOTES = ['Brake to let go of it', 'Hold it down with your right thumb'] as const;
/** Y el turbo, con un golpecito en el propio teléfono, según lo fuerte que haya que darlo: los tres primeros van en el orden de KNOCK_LIMITS (input/knock.ts). */
export const KNOCKS = ['Light tap', 'Medium tap', 'Firm tap', 'Off'] as const;
export const KNOCK_OFF = KNOCKS.length - 1;
/** Cuánto se le pide a la tarjeta gráfica de un teléfono, en el orden de rendering/quality.ts. */
export const GRAPHICS = ['Automatic', 'High', 'Medium', 'Low'] as const;
export const GRAPHICS_NOTES = ['Keeps to 60 FPS on its own', 'Sharp, and it uses the most battery', 'Softer reflections', 'For older phones'] as const;
/** Pantalla completa en cuanto se toca algo. */
export const FULLSCREENS = ['On', 'Off'] as const;

/** Aspecto de las pistas del cartucho: el del original, o con nuestro decorado de noche. */
export const SCENERIES = ['Faithful', 'Our own'] as const;
export const SCENERY_NOTES = ['Original colours, drawn anew', 'With our own night scenery'] as const;

/** Con qué físicas se corre, en el orden de RULES (physics/rules.ts). Cada una tiene sus propios récords y fantasmas. */
export const PHYSICS = ['Our own', 'Original'] as const;
export const PHYSICS_NOTES = ['Steadier ships, kinder edges', 'Its handling and ship size'] as const;

const KEY = 'eleccion';
const index = (value: unknown, count: number, fallback: number): number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < count ? value : fallback;

const readPilot = (saved: Partial<Pilot>, liveries: number, ship: number): Pilot => ({
  ship: typeof saved.ship === 'number' && isKept(saved.ship) ? saved.ship : ship,
  livery: index(saved.livery, liveries, 0),
  view: index(saved.view, VIEW_NAMES.length, 0),
  engines: Array.from({ length: SHIP_NUMBERS }, (_, i) => (typeof saved.engines?.[i] === 'number' ? clamp(saved.engines[i], 0, 1) : SHIPS[i]?.engine ?? 0.5)),
});

export function loadSettings(liveries: number): Settings {
  // Antes de que hubiera dos jugadores, lo del único que había se guardaba suelto.
  let saved: Partial<Settings & Pilot> = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings & Pilot>; } catch { /* Dato ilegible: se empieza de cero. */ }
  return {
    pilots: [readPilot(saved.pilots?.[0] ?? saved, liveries, 0), readPilot(saved.pilots?.[1] ?? {}, liveries, 1)],
    difficulty: index(saved.difficulty, DIFFICULTIES.length, 1),
    ghost: index(saved.ghost, GHOSTS.length, 0),
    split: index(saved.split, SPLITS.length, 0),
    reflections: index(saved.reflections, REFLECTIONS.length, 0),
    pace: index(saved.pace, PACES.length, 0),
    rumble: index(saved.rumble, RUMBLES.length, 0),
    throttle: index(saved.throttle, THROTTLES.length, 0),
    // Un iPhone, que es el que ni vibra ni da el sensor sin preguntar, interrumpiría para pedirlo: allí se enciende a mano.
    knock: index(saved.knock, KNOCKS.length, asksForMotion() && !canBuzz() ? KNOCK_OFF : 1),
    graphics: index(saved.graphics, GRAPHICS.length, 0),
    fullscreen: index(saved.fullscreen, FULLSCREENS.length, 0),
    scenery: index(saved.scenery, SCENERIES.length, 0),
    physics: index(saved.physics, PHYSICS.length, 0),
    volumes: readVolumes(saved.volumes),
  };
}

export function saveSettings(settings: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* Sin almacenamiento, la elección dura la sesión. */ }
}
