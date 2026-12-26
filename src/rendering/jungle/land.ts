import type { StoneTone } from './masonry';

/** Colores del suelo, de lo llano y húmedo a lo que cae a plomo. */
export interface Soil {
  /** Orilla y fondo de las charcas. */
  readonly mud: number;
  readonly moss: number;
  readonly grass: number;
  readonly rock: number;
  readonly rockLight: number;
}

export type Species = 'giant' | 'broad' | 'dome' | 'bush' | 'palm' | 'fern' | 'mushroom' | 'boulder';

/** Cómo se reparte una especie. */
export interface Stand {
  readonly species: Species;
  /** Un pie cada tantas unidades, y qué parte de esos sitios se llena. */
  readonly spacing: number;
  readonly fill: number;
  /** Entre qué distancias del borde de la pista crece. */
  readonly near: number;
  readonly far: number;
  /** Tamaños, el menor y el mayor. */
  readonly scale: readonly [number, number];
}

/** Hojas o flores y setas: oscuro, claro y lo que brilla. */
export interface Foliage {
  readonly shade: number;
  readonly light: number;
  /** Tono al que tiran algunos árboles, para que no sean todos iguales. */
  readonly other: number;
  readonly bark: number;
  readonly barkLight: number;
  readonly glow: number;
  readonly glowOther: number;
}

/** Tramo en el que la selva se cierra por encima de la pista: por dónde va, en fracción de la vuelta en planta, y de qué es el techo. */
export interface Roof { readonly from: number; readonly to: number; readonly weave: 'leaves' | 'roots' }

/** La selva que rodea una pista. Las alturas, en unidades: 10 son un metro. */
export interface JungleLand {
  readonly seed: number;
  /** Lo que queda el suelo por debajo de la calzada. */
  readonly drop: number;
  /** Ondulación del suelo. */
  readonly relief: number;
  /** Laderas: a qué distancia del borde empiezan, su pendiente y lo que llegan a subir. */
  readonly slopes: { readonly from: number; readonly steep: number; readonly top: number };
  /** Retoque a mano del relieve: recibe la altura que saldría sola y a cuánto queda el borde de la pista. */
  shape?(x: number, z: number, height: number, room: number): number;
  /** ¿Se puede plantar ahí algo de ese radio? Aparta la selva de lo que se construye a mano. */
  clear?(x: number, z: number, radius: number): boolean;
  readonly soil: Soil;
  readonly foliage: Foliage;
  readonly flora: readonly Stand[];
  /** Con qué se sostiene la pista. */
  readonly stilts: 'wood' | 'stone';
  /** Si aquí hubo una ciudad, los pórticos son de su piedra. */
  readonly ruins?: StoneTone;
  /** Tramos por los que las naves pasan volando, en fracción de la vuelta: ahí los pórticos son mucho más altos. */
  readonly flights?: ReadonlyArray<readonly [from: number, to: number]>;
  /** Por dónde va la pista dentro de un túnel de selva (holloway.ts). */
  readonly roofs?: readonly Roof[];
  /** Tramos con hojas caídas en el asfalto, en fracción de la vuelta, y sus colores. */
  readonly litter: { readonly spans: ReadonlyArray<readonly [from: number, to: number]>; readonly colors: readonly number[] };
  /** Luciérnagas: cuántas y de qué colores. */
  readonly fireflies: { readonly count: number; readonly colors: readonly number[] };
  /** Bandadas que dan vueltas por encima, y su color. */
  readonly birds: { readonly flocks: number; readonly color: number };
}
