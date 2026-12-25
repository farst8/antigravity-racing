/**
 * race: carrera suelta contra rivales · cup: una de las de un campeonato (championship.ts) · trial: contrarreloj, sin nadie más en la
 * pista · practice: vueltas sin fin entre rivales, sin que cuenten las marcas · death: Death Race, a destruirlos a todos.
 */
export type Mode = 'race' | 'cup' | 'trial' | 'practice' | 'death';

/** A qué se va a jugar, y cuántos delante de esta pantalla. Dos jugadores van siempre a pantalla partida. */
export interface Plan {
  readonly mode: Mode;
  readonly players: 1 | 2;
  /** Hay además otro jugador en otro equipo (net/room.ts). */
  readonly online?: true;
  /** Vuelta de prueba desde el editor: a solas, sin cuenta atrás y ya en marcha desde esta distancia a la salida. */
  readonly from?: number;
  /** Se está haciendo una pista en Course Editor, y se corre para probarla: al acabar se quiere volver a ella. */
  readonly making?: true;
}

/** Las dos maneras de probar una pista que se está haciendo: a solas, que es lo normal, o contra los rivales si se piden. */
export const TRY_ALONE: Plan = { mode: 'trial', players: 1, making: true };
export const TRY_RACE: Plan = { mode: 'race', players: 1, making: true };
