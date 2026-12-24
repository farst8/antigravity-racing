import { Vec3, clamp, lerp } from '../math/vec3';
import type { Vehicle } from '../physics/vehicle';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import type { CameraPose, WreckView } from './chaseCamera';
import { createPose } from './chaseCamera';

const smooth = (t: number): number => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

/** Vuelta lenta alrededor de la nave que ha llegado. */
const TURN_RATE = 0.0042;

/** Presentación: recorre la parrilla desde la salida hasta el jugador, que sale el último (racer.c, gRaceIntroTimer de 460 a 220). */
export const INTRO_STEPS = 240;
const INTRO_HANDOVER = 0.72;

/** Tras la meta gira hasta mirar la nave de frente. */
const FINISH_TURN = 150;

/** Planos fuera de la conducción: presentación de la parrilla y llegada. */
export class ShowCamera {
  readonly pose = createPose();
  private angle = 0;
  private steps = 0;
  private readonly frame = createFrame();
  private readonly spot = new Vec3();
  private readonly aim = new Vec3();

  constructor(private readonly track: Track) {}

  /** Empieza un plano nuevo; el giro arranca por detrás de la nave. */
  begin(): void { this.steps = this.angle = 0; }

  /** @param chase cámara de persecución a la que entrega el plano al terminar */
  stepIntro(player: Vehicle, chase: CameraPose): void {
    this.steps++;
    const t = this.steps / INTRO_STEPS, travel = smooth(t / INTRO_HANDOVER);
    // Baja de una vista aérea por delante de la primera fila hasta la cola, a ras de las naves.
    const s = lerp(this.track.length + 520, player.s - 150, travel);
    this.track.sample(s, this.frame);
    const { pos, basis } = this.frame;
    this.spot.copy(pos).addScaled(basis.up, lerp(260, 70, travel)).addScaled(basis.left, Math.sin(travel * Math.PI) * 190 - 40);
    this.track.sample(lerp(this.track.length - 900, player.s + 120, travel), this.frame);
    this.aim.copy(this.frame.pos).addScaled(this.frame.basis.up, 20);
    const handover = smooth((t - INTRO_HANDOVER) / (1 - INTRO_HANDOVER));
    this.pose.eye.lerpVectors(this.spot, chase.eye, handover);
    this.pose.target.lerpVectors(this.aim, chase.target, handover);
    this.pose.up.lerpVectors(basis.up, chase.up, handover).normalize();
    this.pose.fov = lerp(92, chase.fov, handover);
  }

  /** @param wreck lo que queda de la nave, si explotó en la misma meta */
  stepFinish(v: Vehicle, wreck: WreckView | null = null): void {
    this.steps++;
    const t = smooth(this.steps / FINISH_TURN);
    this.angle += TURN_RATE * t;
    this.orbit(v, wreck, this.angle + t * 2.5, lerp(164, 138, t), lerp(80, 28, t));
    this.pose.fov = lerp(this.pose.fov, 84, 0.05);
  }

  private orbit(v: Vehicle, wreck: WreckView | null, angle: number, distance: number, height: number): void {
    const { forward, up } = wreck ?? v.surface.basis, { pos } = wreck ?? v, left = this.spot.crossVectors(up, forward);
    this.pose.eye.copy(pos).addScaled(forward, -Math.cos(angle) * distance).addScaled(left, Math.sin(angle) * distance).addScaled(up, height);
    this.pose.target.copy(pos).addScaled(up, 4);
    this.pose.up.copy(up);
  }
}
