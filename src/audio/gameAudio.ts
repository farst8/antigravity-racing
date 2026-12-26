import type { Vec3 } from '../math/vec3';
import { clamp } from '../math/vec3';
import type { Vehicle } from '../physics/vehicle';
import type { RaceView } from '../race/race';
import type { Landmark } from '../track/landmarks';
import type { RaceTheme, SceneTheme, VoiceName } from './localAudio';
import { LocalAudio } from './localAudio';
import { PilotAudio } from './pilotAudio';
import { SampleBank } from './sampleBank';
import type { SoundSet } from './shipSound';
import { soundSet } from './shipSound';
import type { Channel, Volumes } from './volumes';
import { DEFAULT_VOLUMES, volumeGain } from './volumes';

const MASTER_VOLUME = 0.55;
/** La nave destruida se oye sola: la música de abandono y el locutor esperan a que termine de caer. */
const RETIRE_MUSIC_MS = 1900;
const RETIRE_VOICE_MS = 1500;
/** Tenue: se nota por encima del motor en crucero, sin taparlo. */
const ALARM_VOLUME = 0.3;
/** Distancia a partir de la que una explosión suena a lejos. */
const DISTANT = 900;
/** Distancia hasta la que se oye encender el motor a los rivales. */
const WAKE_DISTANCE = 700;
/** A dos, cada nave se oye hacia el lado de su mitad de pantalla, y algo más baja: suenan a la vez. */
const SIDE_PAN = 0.5;
const SHARED_VOLUME = 0.8;
const COUNT_VOICES: readonly VoiceName[] = ['go', 'one', 'two', 'three'];

/** Gestiona el permiso del navegador, el silencio y los sonidos puntuales de la carrera. */
export class GameAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private sounds: SoundSet | null = null;
  /** Jugadores que hay, y lo que suena en la nave de cada uno. */
  private players = 1;
  private readonly pilots: readonly PilotAudio[];
  private readonly bank = new SampleBank();
  private muted = false;
  private volumes: Readonly<Volumes> = DEFAULT_VOLUMES;
  /** Motivo por el que no hay efectos de sonido, si han fallado. */
  failure = '';
  private nextRetry = 0;
  private lastFrame = performance.now();
  private readonly pending: Array<{ readonly at: number; readonly run: () => void }> = [];
  /** Música y voces de la carpeta del jugador, si existe. */
  readonly local: LocalAudio;

  /** El navegador solo permite sonido tras una tecla o un clic; el mando no cuenta. */
  get blocked(): boolean { return this.context?.state !== 'running'; }

  constructor(target: Window) {
    this.local = new LocalAudio();
    this.pilots = [0, 1].map((id) => new PilotAudio(id, this.local));
    const unlock = (): void => { this.start(); };
    for (const gesture of ['keydown', 'pointerdown', 'pointerup', 'click'] as const) target.addEventListener(gesture, unlock);
  }

  /** La pista que se va a correr: su música, los pórticos por los que se pasa y las cascadas que se cruzan. */
  setCourse(landmarks: readonly Landmark[], veils: readonly number[], music: RaceTheme): void {
    this.local.setRace(music);
    for (const pilot of this.pilots) Object.assign(pilot, { landmarks, veils });
  }

  start(): void {
    this.context ??= new AudioContext({ latencyHint: 'interactive' });
    this.build();
    // Un iPhone la deja «interrumpida» tras una llamada, que tampoco es sonar.
    if (this.context.state !== 'running' && this.context.state !== 'closed') void this.context.resume().catch(() => undefined);
  }

  /** El juego se ha quedado detrás de otra cosa, en un teléfono: allí no se espera que siga sonando. */
  rest(hidden: boolean): void {
    if (hidden) {
      this.local.hush();
      void this.context?.suspend().catch(() => undefined);
    } else if (this.context) this.start();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.local.setMuted(this.muted);
    this.mix();
    return this.muted;
  }

  /** Posición de los mandos de volumen. */
  setVolumes(volumes: Readonly<Volumes>): void {
    this.volumes = { ...volumes };
    this.mix();
  }

  /** Suena algo del mando que se está moviendo, para ajustarlo de oído. La música y el general ya se oyen solos. */
  preview(channel: Channel): void {
    const [first] = this.pilots;
    if (channel === 'effects') first.play('golpe', 0.5, 0, 1, true);
    else if (channel === 'voices' && !this.local.talking) this.local.say('boost');
    else if (channel === 'engine') first.rev();
  }

  /** Uno o dos jugadores. */
  setPlayers(count: number): void {
    this.players = count;
    this.build();
    this.pilots.forEach((pilot, i) => pilot.sitAt(count === 1 ? 0 : (i * 2 - 1) * SIDE_PAN));
    this.mix();
  }

  /** Pone el motor de la nave de un jugador. @param rev da un acelerón para oírlo, si es distinta de la anterior */
  setShip(player: number, ship: number, rev: boolean): void { this.pilots[player].setShip(ship, rev); }

  /**
   * Capas continuas; una llamada por fotograma.
   * @param ships naves de los jugadores, si hay alguna en la pista; @param racing falso en los menús, donde el motor calla; @param mixing se están ajustando los volúmenes: la música suena aunque haya pausa
   */
  update(ships: readonly Vehicle[], paused: boolean, racing: boolean, mixing: boolean): void {
    const now = performance.now();
    const dt = clamp((now - this.lastFrame) / 1000, 0.001, 0.1);
    this.lastFrame = now;
    this.bank.update();
    this.build();
    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (now >= this.pending[i].at) this.pending.splice(i, 1)[0].run();
    }
    this.local.setBackground(racing && ships.some((v) => v.onPit && v.present));
    this.local.update(paused && !mixing, dt);
    if (!this.sounds || this.blocked) {
      // Algunos navegadores lo permiten más tarde sin otro gesto: se reintenta con calma.
      if (now > this.nextRetry && navigator.userActivation?.hasBeenActive) {
        this.nextRetry = now + 1000;
        this.start();
      }
      return;
    }
    this.pilots.forEach((pilot, i) => pilot.update(ships[i] ?? null, paused || !racing, dt));
  }

  /** Sonidos puntuales de la nave de un jugador; una llamada por paso de simulación. */
  step(race: RaceView, player: number, previousS: number): void { this.pilots[player].step(race, previousS); }

  /** Golpes, explosiones y rivales destruidos: los oye el jugador que los tiene más cerca, por el lado por el que ocurren. */
  playEvents({ events, ships }: RaceView): void {
    const { players } = this;
    for (const e of events) {
      if (e.type === 'ko' && e.player < players) this.pilots[e.player].play('energia', 0.5, 0, 0.94, true);
      else if (e.type === 'count') this.playCount(e.value);
      else if (e.type === 'lead' && e.player < players) this.local.say('lead');
      else if (e.type === 'wake') this.playWake(e.ship, e.pos, ships.slice(0, players));
      else if (e.type === 'contact' || e.type === 'blast' || e.type === 'explosion') {
        const ears = this.pilots.slice(0, players).map((pilot, i) => ({ pilot, i, ...pilot.hear(e.pos, ships[i]) }));
        const { pilot, i, distance, pan } = ears.reduce((best, ear) => (ear.distance < best.distance ? ear : best));
        const own = e.type === 'contact' ? e.ships.includes(i) : e.ship === i;
        // Las explosiones se oyen de lejos; los roces, solo al lado.
        const far = own ? 1 : 1 / (1 + distance / 1100), near = 1 / (1 + distance / 500);
        // El aire se come los agudos: de cerca restalla y de lejos es un trueno.
        const cutoff = own ? Infinity : 22_000 / (1 + (distance / 650) ** 1.4);
        if (e.type === 'explosion') {
          pilot.play(own || distance < DISTANT ? 'explosion' : 'explosionLejos', (own ? 0.84 : 0.8) * far, pan * 0.7, e.fallen ? 0.82 : 1, false, cutoff);
          pilot.sound?.yield(0.6 * far);
        } else if (e.type === 'blast') {
          const volume = (own ? 0.42 + 0.3 * e.stage : 0.4) * far;
          pilot.play(Math.random() < 0.5 ? 'reventon' : 'reventonMetal', volume, pan || (Math.random() - 0.5) * 0.7, 1.18 - 0.32 * e.stage, false, cutoff);
        }
        else pilot.play('golpe', (e.attack ? 0.6 : 0.28) * (0.5 + 0.5 * e.strength) * near, pan, e.attack ? 0.85 : 1.35);
      }
    }
  }

  /** Un motor que se enciende en la parrilla: el propio a plena voz y los de alrededor, según lo cerca que estén. */
  private playWake(ship: number, at: Vec3, players: readonly Vehicle[]): void {
    if (ship < players.length) {
      this.pilots[ship].wake();
      return;
    }
    const [pilot] = this.pilots, { distance, pan } = pilot.hear(at, players[0]);
    if (distance < WAKE_DISTANCE) pilot.play('rafaga', 0.3 * (1 - distance / WAKE_DISTANCE), pan, 0.5, false, 5200);
  }

  /** Siempre el mismo tono y volumen: la urgencia la marca el ritmo con que se llama. */
  playAlarm(player: number): void { this.pilots[player].play('alarm', ALARM_VOLUME, 0, 1, true); }

  playMenu(sound: 'move' | 'accept'): void { this.pilots[0].play(sound, sound === 'move' ? 0.22 : 0.35); }

  /** Pantalla de inicio, menú principal o elección de nave. */
  playScene(scene: Exclude<SceneTheme, 'results'>): void {
    this.reset();
    this.local.playScene(scene);
  }

  /** Presentación de la parrilla, o silencio hasta la salida si se repite la carrera. */
  playGrid(intro: boolean): void {
    this.reset();
    if (intro) this.local.play('start');
  }

  /** Al pasar por meta suena un solo aviso: vuelta final, boost recién abierto o mejor vuelta, por ese orden. */
  playLap(player: number, best: boolean, unlocked: boolean, final: boolean): void {
    // A dos, el locutor no se pisa a sí mismo si pasan casi juntos.
    const busy = this.players > 1 && this.local.talking;
    const spoken = !busy && (final ? this.local.say('finalLap') : unlocked ? this.local.say('boost') : best && this.local.say('record'));
    if (final && best && !busy) this.later(2600, () => this.local.say('record'));
    if (spoken) this.pilots[player].play('lap', 0.32);
    else this.pilots[player].play(unlocked ? 'unlock' : best ? 'record' : 'lap', unlocked ? 0.4 : 0.32);
  }

  /** @param position puesto, o nulo si se corría a solas; @param last ya no queda ningún jugador en la pista: la música cambia */
  playFinish(player: number, position: number | null, record: boolean, last: boolean): void {
    this.pilots[player].play('finish', 0.5);
    if (last) {
      if (position === null ? record : position <= 3) this.local.play('fanfare');
      else this.local.playScene('results');
    }
    this.local.say('finish');
    if (position === 1) this.later(1900, () => this.local.say(Math.random() < 0.5 ? 'first' : 'firstAgain'));
    if (record) this.later(position === null ? 1900 : 4600, () => this.local.say('newRecord'));
  }

  /** Un jugador se queda fuera. @param music la que sigue cuando no queda ninguno en la pista, o nada si el otro sigue corriendo */
  playRetire(music: 'retire' | 'results' | null): void {
    if (music) {
      this.local.silence();
      this.later(RETIRE_MUSIC_MS, () => (music === 'retire' ? this.local.play('retire') : this.local.playScene('results')));
    }
    this.later(RETIRE_VOICE_MS, () => this.local.say('lost'));
  }

  /** Fin del campeonato: en el podio, o por quedarse sin naves. */
  playCupEnd(won: boolean): void {
    this.reset();
    this.local.play(won ? 'ending' : 'gameOver');
    if (!won) this.later(1200, () => this.local.say('again'));
  }

  /** La pantalla voladora de la salida: pasa por encima al llegar y acelera al marcharse. */
  playStartScreen(arriving: boolean): void {
    this.pilots[0].play('rafaga', arriving ? 0.5 : 0.36, arriving ? 0.25 : -0.3, arriving ? 0.42 : 0.62);
  }

  private playCount(value: number): void {
    const spoken = this.local.say(COUNT_VOICES[value]);
    this.pilots[0].play(value > 0 ? 'count' : 'go', spoken ? 0.28 : 0.5);
    if (value === 0) this.local.playRace();
  }

  private reset(): void {
    this.pending.length = 0;
    this.local.silence();
    for (const pilot of this.pilots) pilot.reset();
  }

  private later(delay: number, run: () => void): void { this.pending.push({ at: performance.now() + delay, run }); }

  /** Lleva los mandos y el silencio a la mezcla de efectos y a la de los archivos del jugador. */
  private mix(): void {
    const { volumes, context } = this;
    const general = volumeGain(volumes, 'general');
    this.local.setVolumes(general * volumeGain(volumes, 'music'), general * volumeGain(volumes, 'voices'));
    if (!context || !this.master) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER_VOLUME * general * (this.players > 1 ? SHARED_VOLUME : 1), context.currentTime, 0.02);
    for (const { sound } of this.pilots) sound?.setVolumes(volumeGain(volumes, 'engine'), volumeGain(volumes, 'effects'), context.currentTime);
  }

  /** Monta la mezcla en cuanto hay permiso para sonar y están calculadas las muestras. La del segundo jugador, cuando lo hay. */
  private build(): void {
    const { context } = this;
    if (!context || this.failure) return;
    this.failure = this.bank.failure;
    const { recordings, computed } = this.bank;
    if (!recordings || !computed) return;
    try {
      if (!this.master) {
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -8;
        limiter.knee.value = 10;
        limiter.ratio.value = 6;
        this.master = context.createGain();
        this.master.connect(limiter).connect(context.destination);
      }
      this.sounds ??= soundSet(context, this.bank.samples, recordings);
      const fresh = this.pilots.slice(0, this.players).filter((pilot) => !pilot.sound);
      if (fresh.length === 0) return;
      for (const pilot of fresh) pilot.build(context, this.master, this.sounds);
      this.setPlayers(this.players);
    } catch (error) {
      // Un fallo aquí deja el juego sin efectos: se muestra en pantalla en vez de callarlo.
      this.failure = error instanceof Error ? error.message : String(error);
      console.error('The sound effects could not be prepared:', error);
    }
  }
}
