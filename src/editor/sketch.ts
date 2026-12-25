import type { RaceTheme } from '../audio/localAudio';
import type { Place } from '../generator/traits';
import { LEAP_PAD_LENGTH } from '../physics/constants';
import type { GroundKind } from '../track/track';

/**
 * Sitio de la vuelta: de la esquina `corner` a la siguiente, de 0 a 1, contando desde la mitad de sus curvas. Así, al mover una
 * esquina, lo que hay en el resto de la pista se queda donde estaba.
 */
export interface Spot { corner: number; along: number }

/** Esquina del trazado, en planta. `radius` es el que se le quiere dar; si no cabe, se queda en lo que quepa. */
export interface Bend { x: number; z: number; radius: number; /** Peralte máximo, en radianes; nulo si es el de toda la pista. */ bank: number | null }
/** Altura de la calzada en un sitio, y ancho a cada lado. Entre dos puntos se pasa de uno a otro con suavidad. */
export interface Rise extends Spot { y: number }
export interface Breadth extends Spot { half: number }

/** Lo que cambia la forma de la pista. En un salto, el sitio es el filo; en lo demás, el principio. */
export type Piece =
  | (Spot & { kind: 'loop'; radius: number; /** Cuánto se aparta la salida, a la izquierda de la entrada. */ shift: number })
  | (Spot & { kind: 'jump'; rise: number; drop: number })
  | (Spot & { kind: 'tube' | 'cylinder' | 'half pipe'; length: number; half: number })
  | (Spot & { kind: 'tunnel' | 'open'; length: number });
export type PieceKind = Piece['kind'];

/** Lo que va pintado en la calzada. En la recarga, el sitio y el largo son los de la franja. */
export interface Item extends Spot { kind: 'boost' | 'leap' | 'energy' | GroundKind; length: number; lateral: number; half: number }
export type ItemKind = Item['kind'];

/** Una pista mientras se edita: pocos datos, fáciles de cambiar y de guardar. compile.ts la convierte en un circuito. */
export interface Sketch {
  name: string;
  place: Place;
  music: RaceTheme;
  neon: number;
  /** Peralte máximo de las curvas, en radianes. */
  bank: number;
  /** Línea de salida. */
  start: Spot;
  corners: Bend[];
  heights: Rise[];
  widths: Breadth[];
  pieces: Piece[];
  items: Item[];
}

export const PIECE_KINDS: readonly PieceKind[] = ['jump', 'loop', 'tube', 'cylinder', 'half pipe', 'tunnel', 'open'];
export const ITEM_KINDS: readonly ItemKind[] = ['boost', 'leap', 'energy', 'ice', 'mud'];

export type Range = readonly [least: number, most: number];
/** Entre qué valores se puede mover cada cosa. Lo leen el editor y quien abre un archivo de fuera. */
export const LIMITS = {
  /** Vértices a esta distancia del centro, como mucho: 9 km. */
  reach: [-90000, 90000], corners: [3, 40], radius: [860, 9000], bank: [0, 0.8], y: [-3000, 9000], half: [150, 800],
  loop: [900, 2400], shift: [-1700, 1700], rise: [40, 420], drop: [0, 1500],
  tube: [6200, 16000], tunnel: [800, 14000], open: [600, 14000],
  boost: [170, 170], leap: [LEAP_PAD_LENGTH, LEAP_PAD_LENGTH], energy: [900, 7000], ground: [400, 5000], lateral: [-800, 800], spot: [40, 800],
  points: [0, 200], things: [0, 200],
} as const satisfies Record<string, Range>;
/** Semiancho de una sección redonda: lo que mide su arco. */
export const ROUND_HALF = { tube: [700, 1100], cylinder: [600, 1100], 'half pipe': [420, 800] } as const satisfies Record<string, Range>;

type RoundKind = keyof typeof ROUND_HALF;
export const roundRange = (kind: RoundKind): Range => ROUND_HALF[kind];
export const isRound = (piece: Piece): piece is Extract<Piece, { kind: 'tube' | 'cylinder' | 'half pipe' }> => piece.kind in ROUND_HALF;

/** Entre qué largos puede ir una pieza que se estira; las demás no tienen. */
export function lengthRange(kind: PieceKind | ItemKind): Range | null {
  if (kind === 'loop' || kind === 'jump') return null;
  if (kind === 'ice' || kind === 'mud') return LIMITS.ground;
  return kind === 'tube' || kind === 'cylinder' || kind === 'half pipe' ? LIMITS.tube : LIMITS[kind];
}
