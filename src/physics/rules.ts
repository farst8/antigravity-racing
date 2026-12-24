import * as C from './constants';

/**
 * Lo que cambia entre nuestras físicas y las del original; todo lo demás es común. Las nuestras perdonan más: guardan una reserva de
 * energía, sujetan a la nave en los muros y en los loopings y recogen a quien cae rozando el borde.
 */
export interface Rules {
  readonly id: 'own' | 'original';
  /** Con L o R mantenido se gira entre lo que da el agarre (0) y lo que da el derrape (1). */
  readonly strafeTurn: number;
  /** Mientras dura un golpe o un giro la nave no agarra, y gira a medias. */
  readonly attackSlips: boolean;
  /** Pierde el agarre en el paso en que otra nave la toca o pisa una mina. */
  readonly contactSlips: boolean;
  /** Energía que el boost nunca llega a gastar. */
  readonly reserve: number;
  /** Un panel apaga el boost manual que hubiera y ocupa su sitio, y acelera aunque no se pida gas. */
  readonly padTakesOver: boolean;
  /** Velocidad a partir de la cual el motor deja de empujar, en unidades por paso. */
  readonly thrustCeiling: number;
  /** Parte de la pendiente propia de cada pista que se nota. */
  readonly slope: number;
  /** Peso en la caída, y lo que conserva cada paso de su velocidad horizontal. */
  readonly fallGravity: number;
  readonly fallDrag: number;
  /** Pasos en trompo antes de explotar: los de quien juega y los de los rivales. */
  readonly spinOut: number;
  readonly rivalSpinOut: number;
  /** Margen al caer en el borde de un tramo sin muros, y lo que se puede estar por debajo del asfalto sin haberlo perdido. */
  readonly openMargin: number;
  readonly landingDepth: number;
  /** Lo que hay que hundirse bajo el borde para darse por caído. */
  readonly fallDepth: number;
  /**
   * Por encima de los muros la nave vuela libre: puede salirse, caer en otro tramo o soltarse del techo de un looping. Si no, la pista la
   * sujeta siempre.
   */
  readonly freeFlight: boolean;
  /** El golpe de un jugador hace diez veces más daño a cualquiera, aunque jueguen dos. */
  readonly strongAttacks: boolean;
  /** La palanca gira a tope antes de llegar al final, sin suavizar. */
  readonly directSteering: boolean;
  /** Tamaño de las naves respecto al nuestro. */
  readonly shipSize: number;
}

export const OWN_RULES: Rules = {
  id: 'own', strafeTurn: 1, attackSlips: true, contactSlips: false, reserve: C.BOOST_MIN_ENERGY, padTakesOver: false, thrustCeiling: Infinity, slope: 1,
  fallGravity: C.FALL_GRAVITY, fallDrag: 1, spinOut: C.SPIN_OUT_STEPS, rivalSpinOut: C.RIVAL_SPIN_OUT_STEPS,
  openMargin: C.LANDING_MARGIN, landingDepth: C.LANDING_DEPTH, fallDepth: C.FALL_DEPTH, freeFlight: false, strongAttacks: true, directSteering: false, shipSize: 1,
};

/**
 * Las del original, medidas en racer.c: Racer_UpdateFromControls (palanca partida por 63, giro 0.4 con L o R, agarre, boost y paneles, unk_1EC a 2000 km/h, caída
 * con 0.94, trompo de 150 pasos), func_8008E54C y func_80090568 (márgenes, altura de los muros y vuelo libre) y Racer_Update (el golpe
 * multiplicado por diez solo cuando juega uno). Las naves miden allí unas 37 unidades de ancho y las nuestras, 43.
 */
export const ORIGINAL_RULES: Rules = {
  id: 'original', strafeTurn: 0.4, attackSlips: false, contactSlips: true, reserve: 0, padTakesOver: true, thrustCeiling: 2000 / C.KMH_PER_UNIT, slope: 0,
  fallGravity: C.GRAVITY, fallDrag: 0.94, spinOut: 150, rivalSpinOut: 150,
  openMargin: 0, landingDepth: 100, fallDepth: 100, freeFlight: true, strongAttacks: false, directSteering: true, shipSize: 0.86,
};

/** En el orden en que se eligen (game/settings.ts, PHYSICS). */
export const RULES: readonly Rules[] = [OWN_RULES, ORIGINAL_RULES];
