import { Vec3, clamp } from '../math/vec3';
import { flightOf } from '../physics/flight';
import type { AttackKind, Vehicle } from '../physics/vehicle';
import type { RaceView } from '../race/race';
import type { Landmark } from '../track/landmarks';
import { voiceOf } from './engineVoices';
import type { LocalAudio } from './localAudio';
import type { SoundName, SoundSet, SoundState } from './shipSound';
import { ShipSound } from './shipSound';

const HIT_INTERVAL_MS = 90;
/** Pasos seguidos en sentido contrario antes de avisar, y pausa entre avisos. */
const WRONG_WAY_STEPS = 40;
const WRONG_WAY_REPEAT_MS = 7000;
const WATCH_BACK_REPEAT_MS = 45_000;
/** Un rival «pasa» si cruza la línea del jugador a menos de esta distancia y con esta diferencia de velocidad. */
const FLYBY_DISTANCE = 280;
const FLYBY_SPEED = 2;
const FLYBY_INTERVAL_MS = 140;
/** Al caer se apaga el motor y solo se oye al piloto (racer.c, func_80090AFC). */
const SCREAM_VOLUME = 1.15;
/** Acelerón de muestra al cambiar de nave en el menú. */
const REV_MS = 1500;
const REV_TOP_KMH = 760;
/** Si se sigue moviendo el volumen del motor, el acelerón se mantiene en este punto en vez de volver a empezar. */
const REV_HOLD = 0.32;
const IGNITE_VOLUME = 1.25;
const WAKE_VOLUME = 0.62;

/** Inclinación del morro que da todo el tono, en radianes: algo más de lo que permite la palanca planeando. */
const STEEP_NOSE = 0.6;
/** Arranque del vuelo: a partir de aquí se oye el aire abrirse. */
const TAKE_OFF_KMH = 350;

/** Traduce el estado de la nave a lo que necesita la mezcla. */
export const soundState = (v: Vehicle, silent: boolean): SoundState => ({
  lit: v.lit,
  kmh: v.kmh,
  throttle: v.thrust > 0,
  boosting: v.boosting,
  slide: v.gripping || v.airborne ? 0 : clamp((Math.abs(v.localLateral) - 1) / 11, 0, 1),
  slideSide: -Math.sign(v.localLateral),
  strafe: v.attack === 'none' ? -v.strafeDir : 0,
  turn: v.turnLoad,
  onPit: v.onPit,
  energy: v.energy / v.stats.maxEnergy,
  ground: v.ground,
  flight: flightOf(v),
  dive: -Math.asin(clamp(v.basis.forward.dot(v.gravityUp), -1, 1)) / STEEP_NOSE,
  bank: v.leanTarget(v.turnLoad),
  skew: clamp((Math.abs(v.localLateral) - 1) / 14, 0, 1),
  enclosure: v.covered ? 1 : clamp(v.surface.bend / (Math.PI * 2), 0, 1),
  silent,
});

/** Acelerón en parado: sube, suelta gas y se desinfla. @param t avance, de 0 a 1 */
const revState = (t: number): SoundState => ({
  lit: 1, kmh: REV_TOP_KMH * Math.sin(Math.PI * Math.min(1, t * 1.1) ** 0.7), throttle: t < 0.45, boosting: false,
  slide: 0, slideSide: 0, strafe: 0, turn: 0, onPit: false, energy: 0, ground: null, flight: 0, dive: 0, bank: 0, skew: 0, enclosure: 0.25, silent: t >= 0.92,
});

/** Lo que suena en la nave de un jugador: su motor, lo que le pasa y quién le ronda. */
export class PilotAudio {
  /** Su parte de la mezcla, cuando ya se puede sonar. */
  sound: ShipSound | null = null;
  /** Pórticos de la pista: el aire que cortan suena al pasar. */
  landmarks: readonly Landmark[] = [];
  /** Dónde cruza la pista una cascada. */
  veils: readonly number[] = [];
  private context: BaseAudioContext | null = null;
  private place: StereoPannerNode | null = null;
  /** Nave cuyo motor suena, y qué motor es: el de una propia se puede cambiar. */
  private ship = 0;
  private voice = voiceOf(0);
  private revStart = -Infinity;
  private lastHit = 0;
  private lastFlyby = 0;
  private wasBoosting = false;
  private lastPad = 0;
  private wasLaunching = false;
  private wasFlying = false;
  private lastAttack: AttackKind = 'none';
  private wasOnPit = false;
  private wasFull = true;
  private wasDoomed = false;
  private wrongWaySteps = 0;
  private nextWrongWay = 0;
  private nextWatchBack = 0;
  private readonly gaps: number[] = [];
  private readonly offset = new Vec3();

  /** @param id puesto del jugador en la carrera */
  constructor(private readonly id: number, private readonly local: LocalAudio) {}

  build(context: BaseAudioContext, output: AudioNode, sounds: SoundSet): void {
    this.context = context;
    this.place = context.createStereoPanner();
    this.place.connect(output);
    this.sound = new ShipSound(context, this.place, sounds);
    this.sound.setEngine(this.ship);
  }

  /** @param pan de qué lado se oye, de -1 a 1 */
  sitAt(pan: number): void { if (this.place) this.place.pan.value = pan; }

  /** @param rev da un acelerón para oírlo, si es distinta de la anterior */
  setShip(ship: number, rev: boolean): void {
    const voice = voiceOf(ship);
    if (ship === this.ship && voice === this.voice) return;
    this.ship = ship;
    this.voice = voice;
    this.sound?.setEngine(ship);
    if (rev) this.revStart = performance.now();
  }

  /** Acelerón de muestra. Si aún dura el anterior, lo mantiene en su punto más alto en vez de volver a empezar. */
  rev(): void {
    const now = performance.now(), elapsed = now - this.revStart;
    this.revStart = elapsed < REV_MS ? now - Math.min(elapsed, REV_HOLD * REV_MS) : now;
  }

  reset(): void {
    this.wasFull = true;
    this.wasOnPit = this.wasDoomed = this.wasBoosting = this.wasFlying = false;
    this.wrongWaySteps = this.gaps.length = 0;
    this.nextWatchBack = performance.now() + 20_000;
  }

  /** Capas continuas; una llamada por fotograma. @param v su nave, si está en la pista; @param idle el motor calla: menús y pausa */
  update(v: Vehicle | null, idle: boolean, dt: number): void {
    if (!this.sound || !this.context) return;
    const revved = (performance.now() - this.revStart) / REV_MS, silent = idle || !v || !v.present || v.status === 'falling';
    this.sound.update((idle || !v) && revved < 1 ? revState(revved) : v ? soundState(v, silent) : revState(1), this.context.currentTime, dt);
  }

  /** Sonidos puntuales de su nave y de quien le pasa cerca; una llamada por paso de simulación. */
  step(race: RaceView, previousS: number): void {
    const { vehicle: v, position } = race.racers[this.id], now = performance.now();
    const falling = v.status === 'falling', doomed = falling || v.status === 'spinningOut';
    if (doomed && !this.wasDoomed) {
      // Quien corre solo se queda sin música; a dos, el otro sigue con la suya.
      if (race.players === 1) this.local.silence();
      if (falling && !this.local.say('fall')) this.play('scream', SCREAM_VOLUME);
    }
    this.wasDoomed = doomed;
    this.wrongWaySteps = v.wrongWay && v.status === 'racing' && v.kmh > 60 ? this.wrongWaySteps + 1 : 0;
    if (this.wrongWaySteps > WRONG_WAY_STEPS && now > this.nextWrongWay && this.local.say('wrongWay')) {
      this.nextWrongWay = now + WRONG_WAY_REPEAT_MS;
    }

    if (v.padTimer > this.lastPad) {
      if (this.lastPad < 85) this.ignite();
    } else if (v.boosting && !this.wasBoosting) {
      this.ignite();
    }
    this.lastPad = v.padTimer;
    this.wasBoosting = v.boosting;

    // Banda de salto: el chasquido del muelle y el aire que se abre.
    if (v.launching && !this.wasLaunching) {
      this.play('latigazo', 0.7, 0, 0.55);
      this.play('panel', 0.32, 0, 1.4);
      this.play('rafaga', 0.4, 0, 0.6);
    }
    // Despegue: la pista se queda abajo y entra el aire. Los saltos de banda ya llevan su propio golpe.
    const flying = flightOf(v) > 0.3;
    if (flying && !this.wasFlying && !v.launching && v.kmh > TAKE_OFF_KMH) this.play('rafaga', 0.34, 0, 0.55);
    this.wasFlying = flying;
    this.wasLaunching = v.launching;

    if (v.attack !== 'none' && this.lastAttack === 'none') this.play('latigazo', 0.75, -v.attackDir * 0.4, v.attack === 'spin' ? 0.8 : 1.1);
    this.lastAttack = v.attack;

    if (v.wallHit > 0.8 && now - this.lastHit > HIT_INTERVAL_MS) {
      this.lastHit = now;
      const strength = clamp(v.wallHit / 12, 0.15, 1);
      this.play('golpe', 0.2 + 0.55 * strength, -v.wallSide * 0.5, 1.25 - 0.35 * strength);
    }
    // Aire que corta cada pórtico: suena más cuanto más rápido se pasa.
    if (v.kmh > 200 && this.landmarks.some(({ s }) => previousS < s && v.s >= s && v.s - s < 300)) {
      const pace = clamp(v.kmh / 900, 0, 1.4);
      this.play('rafaga', 0.2 * pace, (Math.random() - 0.5) * 0.5, 0.75 + 0.45 * pace);
    }
    if (this.veils.some((s) => previousS < s && v.s >= s && v.s - s < 300)) this.play('cascada', 0.5 + 0.3 * clamp(v.kmh / 900, 0, 1), 0, 0.92 + 0.16 * Math.random(), true);
    // Zona de energía: aviso al entrar y otro, más agudo, al llenarse la barra.
    const full = v.energy >= v.stats.maxEnergy;
    if (v.onPit && full && !this.wasFull) this.play('energia', 0.5, 0, 1.12, true);
    else if (v.onPit && !this.wasOnPit && !full) this.play('energia', 0.32, 0, 0.75, true);
    this.wasOnPit = v.onPit;
    this.wasFull = full;
    this.listenToRivals(race, v, position === 1, now);
  }

  /** Distancia hasta un punto, y lado por el que queda, de -1 a 1. */
  hear(at: Vec3, v: Vehicle): { readonly distance: number; readonly pan: number } {
    this.offset.subVectors(at, v.pos);
    const distance = this.offset.length();
    return { distance, pan: distance > 1 ? clamp((-this.offset.dot(v.basis.left) / distance) * 0.8, -1, 1) : 0 };
  }

  play(name: SoundName, volume: number, pan = 0, rate = 1, steady = false, cutoff = Infinity): void {
    if (this.context?.state === 'running') this.sound?.play(name, this.context.currentTime, volume, pan, rate, steady, cutoff);
  }

  /** Enciende el motor en la parrilla. */
  wake(): void { if (this.context?.state === 'running') this.sound?.wake(this.context.currentTime, WAKE_VOLUME); }

  private ignite(): void { if (this.context?.state === 'running') this.sound?.ignite(this.context.currentTime, IGNITE_VOLUME); }

  /** Rivales que adelantan o son adelantados, y aviso si alguien aprieta por detrás yendo en cabeza. */
  private listenToRivals(race: RaceView, v: Vehicle, leading: boolean, now: number): void {
    const { ships } = race;
    let pressing = false;
    for (let i = 0; i < ships.length; i++) {
      if (i === this.id) continue;
      const rival = ships[i], gap = rival.present ? race.gap(v, rival) : NaN, before = this.gaps[i];
      this.gaps[i] = gap;
      if (gap < 0 && gap > -260 && rival.speed > v.speed) pressing = true;
      const rush = Math.abs(rival.speed - v.speed);
      if (!(before * gap < 0) || Math.abs(gap) > 150 || rush < FLYBY_SPEED || now - this.lastFlyby < FLYBY_INTERVAL_MS) continue;
      this.offset.subVectors(rival.pos, v.pos);
      const distance = this.offset.length();
      if (distance > FLYBY_DISTANCE) continue;
      this.lastFlyby = now;
      const side = clamp(-this.offset.dot(v.basis.left) / 90, -1, 1);
      this.play('pasada', clamp(0.15 + rush * 0.045, 0, 0.7) * (1 - distance / (FLYBY_DISTANCE * 1.4)), side * 0.85, clamp(0.85 + rush * 0.02, 0.85, 1.4));
    }
    if (pressing && leading && v.status === 'racing' && now > this.nextWatchBack && this.local.say('watchBack')) this.nextWatchBack = now + WATCH_BACK_REPEAT_MS;
  }
}
