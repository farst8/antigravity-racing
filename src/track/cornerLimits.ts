import type { Track } from './track';
import { createFrame, isSteep } from './track';

const SPACING = 100;
/** Aceleración lateral que una nave sostiene en curva sin irse al muro, en unidades por paso al cuadrado. */
const HOLD = 1.12;
/** Lo mismo en una cresta con la pista de canto, donde quien se pasa sale despedido: con el morro abajo se aguanta más que el peso. */
const CREST_HOLD = 1.35;
/** Y si por encima de los muros la nave vuela libre, quien despega en una de esas ya no vuelve: hay que pasarla casi pegado. */
const FREE_CREST_HOLD = 0.8;
/** En las pistas del cartucho hay curvas que desembocan en un tramo sin muros, a veces estrecho: allí la deriva con la que se sale no la para nadie. Parte del agarre con la que se cuenta, y cuánto antes. */
const EDGE_CARE = 0.72;
const EDGE_SIGHT = 1500;
/** Y hay crestas en tramos tan estrechos que quien despega ya no cae en la pista: por ahí se pasa pegado al suelo, salvo antes de un hueco, donde hay que volar. */
const THIN = 120;
const THIN_CREST_HOLD = 0.55;
const THIN_RUN_UP = 3500;
/** Frenada disponible con solo levantar el pie, y la que queda como poco cuando la cuesta abajo empuja. */
const COAST = 0.09;
const LEAST_COAST = 0.012;

/**
 * Velocidad máxima razonable en cada punto de la vuelta. El original la trae escrita a mano para cada
 * medio tramo de pista (cpu.c, D_i3_8013DBE8); aquí se deduce de la curvatura, contando con la frenada previa.
 */
export class CornerLimits {
  private readonly limits: Float32Array;
  /** Lo que se frena por paso en cada punto, contando con la cuesta. */
  private readonly brakes: Float32Array;
  private readonly spacing: number;

  /** @param freeFlight si la pista no sujeta a quien vuela por encima de los muros (physics/rules.ts) */
  constructor(private readonly track: Track, freeFlight = false) {
    const count = Math.round(track.length / SPACING);
    this.spacing = track.length / count;
    this.limits = new Float32Array(count);
    this.brakes = new Float32Array(count);
    const f = createFrame(), wary = track.zones.rails.length > 0;
    /** Pasos seguidos que quedan de ir con cuidado: se recorre al revés, así que se empieza a contar al salir del tramo abierto. */
    let care = 0;
    for (let i = count - 1; i >= 0; i--) {
      const { curvature, rise, basis, halfWidth } = track.sample(i * this.spacing, f);
      care = wary && track.isOpen(i * this.spacing) ? Math.ceil(EDGE_SIGHT / this.spacing) : Math.max(0, care - 1);
      this.limits[i] = Math.sqrt((care > 0 ? HOLD * EDGE_CARE : HOLD) / Math.max(1e-6, Math.abs(curvature)));
      this.brakes[i] = Math.max(LEAST_COAST, COAST + track.pull * basis.forward.y);
      if (wary && halfWidth < THIN && rise < 0 && !track.gapAhead(i * this.spacing, THIN_RUN_UP)) this.limits[i] = Math.min(this.limits[i], Math.sqrt((THIN_CREST_HOLD * Math.max(0.3, basis.up.y)) / Math.max(1e-6, -rise)));
      if (isSteep(basis.up) && rise < 0) this.limits[i] = Math.min(this.limits[i], Math.sqrt((freeFlight ? FREE_CREST_HOLD : CREST_HOLD) / Math.max(1e-6, -rise)));
    }
    // Hacia atrás, dos vueltas: cada punto permite lo que se pueda perder antes del siguiente.
    for (let k = 2 * count - 1; k >= 0; k--) {
      const next = this.limits[(k + 1) % count];
      this.limits[k % count] = Math.min(this.limits[k % count], Math.sqrt(next * next + 2 * this.brakes[k % count] * this.spacing));
    }
  }

  /** En unidades por paso. */
  at(s: number): number { return this.limits[Math.floor(this.track.wrap(s) / this.spacing) % this.limits.length]; }
}
