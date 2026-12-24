import type { CameraPose } from '../camera/chaseCamera';
import { ChaseCamera } from '../camera/chaseCamera';
import { ShowCamera } from '../camera/showCamera';
import type { Hud } from '../hud/hud';
import type { Controller } from '../input/inputManager';
import type { Vec3 } from '../math/vec3';
import { clamp } from '../math/vec3';
import { STEPS_PER_SECOND } from '../physics/constants';
import type { Vehicle } from '../physics/vehicle';
import type { RaceEvent, RaceView } from '../race/race';
import type { Racer } from '../race/racer';
import type { GameRenderer } from '../rendering/gameRenderer';
import { Autopilot } from '../track/autopilot';
import type { Track } from '../track/track';
import { EnergyAlarm } from './energyAlarm';
import { Haptics } from './haptics';
import { formatTime } from './records';

/** Tras la meta: primero el aviso de llegada, luego el puesto y, si lo hay, el récord. El locutor los sigue. */
const PLACE_AT = Math.round(1.7 * STEPS_PER_SECOND);
const RECORD_AT = Math.round(4.5 * STEPS_PER_SECOND);
/** Espera antes de la clasificación: tras la meta, tras un récord y tras quedarse fuera. */
const FINISH_WAIT = 4.6 * STEPS_PER_SECOND;
const RECORD_WAIT = 2.6 * STEPS_PER_SECOND;
const RETIRE_WAIT = 3.6 * STEPS_PER_SECOND;

/** El puesto de un jugador: su mando, sus cámaras, sus marcadores y cómo le va. */
export class Seat {
  readonly chase = new ChaseCamera();
  readonly show: ShowCamera;
  /** Conduce por él en las demostraciones. */
  readonly robot: Autopilot;
  /** Cámara que se dibuja. */
  pose: CameraPose;
  /** Su carrera ha terminado: en la meta, o fuera de ella. */
  over = false;
  /** Ha batido el récord de la pista. */
  record = false;
  private readonly alarm = new EnergyAlarm();
  private readonly haptics = new Haptics();
  private overSteps = 0;
  private wasBoosting = false;
  /** A quién sigue la cámara cuando ya no corre y el otro jugador sí. */
  private watched: Racer | null = null;

  /** @param id su puesto en la lista de la carrera; @param hand lo que tiene en las manos, si ya ha elegido */
  constructor(readonly id: number, track: Track, readonly hud: Hud, private readonly renderer: GameRenderer, readonly hand: () => Controller | null) {
    this.show = new ShowCamera(track);
    this.robot = new Autopilot(track);
    this.pose = this.show.pose;
  }

  /** Vuelta a empezar, en cualquier fase. */
  reset(): void {
    this.over = this.record = this.wasBoosting = false;
    this.overSteps = 0;
    this.watched = null;
    this.alarm.reset();
    this.haptics.reset();
    this.hud.clear();
  }

  /** Cambio de plano: sin interpolar desde la cámara anterior. */
  cut(pose: CameraPose): void {
    this.pose = pose;
    this.renderer.captureView(this.id, pose);
  }

  /** Coloca la cámara en un paso de carrera. */
  follow(race: RaceView): void {
    const { chase, show, watched } = this, me = race.racers[this.id], v = me.vehicle;
    const wreck = v.present ? null : this.renderer.wreckOf(this.id);
    if (this.over && me.finishSteps > 0) show.stepFinish(v, wreck);
    else {
      if (watched) chase.step(watched.vehicle);
      else chase.step(v, wreck);
      if (chase.pose !== this.pose) this.cut(chase.pose);
    }
  }

  /** Sacudidas y vibración de lo que le ha pasado a su nave en este paso. @param energyBefore la que tenía antes de él */
  feel(v: Vehicle, energyBefore: number): void {
    const { chase } = this, hand = this.hand();
    if (v.wallHit > 0.8) chase.shake(6 * clamp(v.wallHit / 10, 0.2, 1));
    if (v.boosting && !this.wasBoosting) chase.shake(6);
    if (hand) this.haptics.step(v, energyBefore, hand.rumble);
    this.wasBoosting = v.boosting;
  }

  /** Lo que ve y nota de un suceso de la carrera. */
  react(e: RaceEvent, race: RaceView): void {
    const { chase, hud, id } = this, rumble = this.hand()?.rumble;
    switch (e.type) {
      case 'count':
        // Los números van en la pantalla voladora; aquí solo se grita la salida.
        if (e.value > 0) break;
        hud.shoutGo();
        rumble?.hit(0.6, 0.5, 240);
        break;
      case 'wake':
        if (e.ship !== id) break;
        chase.shake(1.2);
        rumble?.hit(0.3, 0.55, 380);
        break;
      case 'lead': if (e.player === id) hud.proclaim({ text: 'In the lead!', tone: 'gold', sign: 'in-the-lead' }); break;
      case 'ko':
        if (e.player !== id) break;
        rumble?.hit(0.5, 0.8, 260);
        hud.proclaim({ text: 'Rival destroyed!', tone: 'fire', sign: 'rival-destroyed', detail: race.hunt ? leftToGo(race.left) : 'Energy +12%' });
        break;
      case 'explosion':
        chase.shake(e.ship === id ? 14 : 5 / (1 + separation(e.pos, race.ships[id].pos) / 400));
        if (e.ship === id) rumble?.hit(1, 1, 950);
        break;
      case 'blast':
        if (e.ship !== id) break;
        chase.shake(4 + 5 * e.stage);
        rumble?.hit(0.5 + 0.4 * e.stage, 0.5, 170);
        break;
      case 'contact':
        if (!e.ships.includes(id)) break;
        chase.shake(e.attack ? 6 : 1.5 + 2 * e.strength);
        rumble?.hit(e.attack ? 0.85 : 0.25 + 0.4 * e.strength, e.attack ? 0.6 : 0.3, e.attack ? 180 : 130);
        break;
      default: break;
    }
  }

  /** @returns si toca un pitido de energía baja */
  warn({ vehicle: v, finishSteps }: Racer): boolean {
    const beep = this.alarm.step(v.energy / v.stats.maxEnergy, v.status === 'racing' && finishSteps === 0);
    if (beep) this.hand()?.rumble.hit(0.22, 0.35, 90);
    return beep;
  }

  updateHud(race: RaceView, bestLap: number): void { this.hud.update(race, bestLap, this.alarm.pulse); }

  /** Acaba su carrera. */
  end({ vehicle: v, finishSteps }: Racer): void {
    this.over = true;
    this.overSteps = 0;
    if (finishSteps > 0) {
      this.hand()?.rumble.hit(0.5, 0.5, 420);
      this.show.begin();
      this.show.stepFinish(v, v.present ? null : this.renderer.wreckOf(this.id));
      this.cut(this.show.pose);
      this.hud.showEnding({ text: 'Finish!', tone: 'gold', sign: 'finish' });
    } else {
      this.hud.showEnding(v.status === 'lost' ? { text: 'Off track', tone: 'fire', sign: 'off-track' } : { text: 'Destroyed', tone: 'fire', sign: 'destroyed' });
    }
    this.hud.setRacing(false);
  }

  /** Un paso después de terminar: rótulos por su orden y, si el otro jugador sigue, a quién mirar mientras tanto. */
  stepOver(race: RaceView): void {
    const me = race.racers[this.id], step = ++this.overSteps;
    if (me.finishSteps > 0) {
      if (step === PLACE_AT) {
        if (race.racers.length === 1 || race.hunt) this.hud.showEnding({ text: formatTime(me.finishSteps), tone: 'steel' });
        else this.hud.showPlace(me.position);
      }
      if (this.record && step === RECORD_AT) this.hud.showEnding({ text: 'New record!', tone: 'gold', sign: 'new-record', detail: formatTime(me.finishSteps) });
    } else if (race.players > 1 && step > RETIRE_WAIT) this.watch(race);
  }

  /** Ya se ha visto todo lo de su final. */
  settled({ finishSteps }: Racer): boolean {
    return this.overSteps >= (finishSteps === 0 ? RETIRE_WAIT : this.record ? RECORD_AT + RECORD_WAIT : FINISH_WAIT);
  }

  /** La cámara de quien se ha quedado fuera pasa al mejor clasificado que siga corriendo, sin contar al otro jugador: ese ya se ve al lado. */
  private watch(race: RaceView): void {
    const { standings: { order }, players } = race;
    const running = (r: Racer): boolean => r.finishSteps === 0 && r.retiredAt === 0;
    if (this.watched && running(this.watched)) return;
    const next = order.find((r) => r.id >= players && running(r)) ?? null;
    if (!next) return;
    this.watched = next;
    this.hud.showEnding(null);
    this.hud.watching = `Out of the race. Watching ${race.nameOf(next.id)}`;
    this.chase.reset(next.vehicle);
    this.cut(this.chase.pose);
  }
}

/** Lo que falta para ganar en Death Race. */
const leftToGo = (left: number): string => (left > 1 ? `${left} left` : left === 1 ? 'One left' : 'None left');
const separation = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
