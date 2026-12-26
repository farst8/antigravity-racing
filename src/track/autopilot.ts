import * as exact from '../math/exact';
import { clamp } from '../math/vec3';
import type { DriveInput } from '../input/driveInput';
import { neutralInput } from '../input/driveInput';
import type { Vehicle } from '../physics/vehicle';
import type { Track } from './track';
import { glide } from './leapPilot';
import { createFrame, isClosedSection, isSteep } from './track';

/** Pasos que se adelanta la vista para trazar, y los que se proyecta la deriva lateral. */
const LOOK_AHEAD = 9;
const DRIFT_AHEAD = 9;
const HEADING_GAIN = 5;
const LANE_GAIN = 0.0022;
/** Distancia a la que se aparta de una banda de salto que no va a usar, y hueco que le deja. */
const LEAP_SIGHT = 3400;
const LEAP_ROOM = 90;
/** En las pistas del cartucho hay curvas largas sin muros: con esta antelación, en pasos, se empieza a sujetar la nave con más firmeza, y también con L/R. */
const EDGE_AHEAD = 45;
const EDGE_URGENCY = 3;
const EDGE_SLIDING = 4;
/** Y en ellas también en las curvas con muro a partir de esta curvatura: son más bruscas que las nuestras. */
const FIRM_CURVATURE = 1 / 3500;
/** Hasta dónde se mira, ya en el aire, si viene un hueco, y dónde se quiere caer después de él. */
const GAP_SIGHT = 900;
const TOUCHDOWN = 420;
/** Deriva hacia fuera de la curva, en unidades por paso, a partir de la cual se da por roto el agarre. */
const SLIDING = 6;

/** Lleva una nave por un carril: lo usan los rivales, la demostración (?auto=1) y el jugador tras la meta. */
export class Autopilot {
  private readonly ahead = createFrame();
  private readonly beyond = createFrame();
  private readonly input = neutralInput();

  constructor(private readonly track: Track) {}

  /**
   * @param lane desplazamiento lateral deseado; @param limit velocidad a la que deja de acelerar, en km/h
   * @param leaping va a por una banda de salto; si no, las rodea cuando dejan sitio @param urgency prisa por llegar al carril
   */
  drive(v: Vehicle, lane = 0, limit = Infinity, leaping = false, urgency = 1): DriveInput {
    const { surface } = v;
    const band = leaping ? null : this.track.leapAhead(surface.s, LEAP_SIGHT);
    if (band && band.lateral !== 0) {
      const free = band.lateral - Math.sign(band.lateral) * (band.halfWidth + LEAP_ROOM);
      lane = band.lateral > 0 ? Math.min(lane, free) : Math.max(lane, free);
    }
    this.track.sample(v.s + v.speed * LOOK_AHEAD, this.ahead);
    const edge = this.track.zones.rails.length > 0 && (Math.abs(this.ahead.curvature) > FIRM_CURVATURE || this.track.isOpen(v.s) || this.track.isOpen(v.s + v.speed * EDGE_AHEAD));
    if (edge) urgency = Math.max(urgency, EDGE_URGENCY);
    // Combina el error de dirección con el desplazamiento respecto al carril (cpu.c, Cpu_GenerateInputs).
    // Se mide sobre la superficie que pisa la nave: dentro de un tubo «izquierda» cambia al subir por la pared.
    const { left } = surface.basis;
    const heading = v.basis.forward.dot(left) - this.ahead.basis.forward.dot(left);
    let aside = surface.lateral - lane;
    if (isClosedSection(surface.bend) && Math.abs(aside) > surface.halfWidth) aside -= Math.sign(aside) * 2 * surface.halfWidth;
    aside += v.localLateral * DRIFT_AHEAD;
    this.input.steer = clamp(heading * HEADING_GAIN + clamp(aside, -260, 260) * LANE_GAIN * urgency, -1, 1);
    // En las curvas cerradas se ayuda del derrape con L/R, como haría un jugador.
    const hairpin = Math.abs(this.ahead.curvature) > 1 / 1300, tight = hairpin && Math.abs(this.input.steer) > 0.8;
    // Y si aun así el agarre se rompe y la nave se va hacia fuera, L/R del lado de dentro: es lo que la sujeta.
    const sliding = (hairpin || edge || this.track.pull > 0) && v.localLateral * this.ahead.curvature < 0 && Math.abs(v.localLateral) > (edge ? EDGE_SLIDING : SLIDING);
    this.input.strafeLeft = (tight && this.input.steer < 0) || (sliding && this.ahead.curvature > 0);
    this.input.strafeRight = (tight && this.input.steer > 0) || (sliding && this.ahead.curvature < 0);
    this.input.accelerate = v.kmh < limit;
    // Con la pista de canto o boca abajo, despegarse es perderse: morro abajo a tope.
    // Y tras una banda de salto, cuanto antes se vuelva al asfalto, mejor.
    this.input.pitch = this.overGap(v) ?? this.toTouchdown(v) ?? (v.leaping || (v.airborne && isSteep(surface.basis.up)) ? -1 : 0);
    return this.input;
  }

  /** Volando sobre un hueco, o hacia él, el morro se lleva a caer justo donde sigue la pista. */
  private overGap(v: Vehicle): number | null {
    const gap = v.airborne ? this.track.gapAhead(v.s, GAP_SIGHT) : null;
    if (!gap) return null;
    const { pos } = this.track.sample(gap.start + gap.length + TOUCHDOWN, this.beyond);
    return glide(v, exact.hypot(pos.x - v.pos.x, pos.z - v.pos.z), pos.y - v.pos.y);
  }

  /** En un salto que dice dónde caer, el morro se lleva allí. */
  private toTouchdown(v: Vehicle): number | null {
    const aim = v.airborne ? this.track.aimAt(v.s) : null;
    if (aim === null) return null;
    const { pos } = this.track.sample(this.track.wrap(aim), this.beyond);
    return glide(v, exact.hypot(pos.x - v.pos.x, pos.z - v.pos.z), pos.y - v.pos.y);
  }
}
