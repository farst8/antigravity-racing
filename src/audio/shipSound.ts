import { clamp, lerp } from '../math/vec3';
import type { GroundKind } from '../track/track';
import type { EngineVoice } from './engineVoices';
import { ENGINE_VOICES } from './engineVoices';
import type { RecordingName } from './recordings';
import { LOOP_MARGIN, RECORDING_NAMES } from './recordings';
import type { SampleName, Stereo } from './synth';
import { SAMPLE_NAMES, SAMPLE_RATE } from './synth';

/** Lo que el sonido necesita saber de la nave. */
export interface SoundState {
  /** Motor en marcha: 0 apagado, 1 encendido del todo. */
  readonly lit: number;
  readonly kmh: number;
  readonly throttle: boolean;
  readonly boosting: boolean;
  /** Intensidad del derrape, de 0 a 1, y lado hacia el que resbala (-1 izquierda, 1 derecha). */
  readonly slide: number;
  readonly slideSide: number;
  /** Propulsor lateral que se mantiene pulsado (L o R): -1 izquierda, 1 derecha, 0 ninguno. */
  readonly strafe: number;
  /** Giro con signo, de -1 (izquierda) a 1 (derecha): el motor se esfuerza al virar. */
  readonly turn: number;
  /** Sobre la zona de energía, y energía que lleva, de 0 a 1. */
  readonly onPit: boolean;
  readonly energy: number;
  /** Suelo especial bajo la nave, o null si es asfalto o va por el aire. */
  readonly ground: GroundKind | null;
  /** Vuelo: 0 sobre la pista, 1 en pleno aire. */
  readonly flight: number;
  /** Morro respecto al horizonte: 1 en picado, -1 apuntando arriba. */
  readonly dive: number;
  /** Alabeo: hacia qué lado se inclina, de -1 (izquierda) a 1 (derecha). */
  readonly bank: number;
  /** Cuánto va cruzada, de 0 a 1: el aire le entra de costado. */
  readonly skew: number;
  /** 0 al aire libre, 1 dentro de un tubo cerrado. */
  readonly enclosure: number;
  readonly silent: boolean;
}

export type SoundName = SampleName | RecordingName;

interface Layer { source: AudioBufferSourceNode; readonly filter: BiquadFilterNode; readonly gain: GainNode; readonly pan: StereoPannerNode }

type LayerName = 'body' | 'voice' | 'burn' | 'hiss' | 'wind' | 'scrape' | 'charge' | 'jets' | 'ice' | 'mud' | 'glide' | 'whistle';

const GLIDE = 0.06;
/** Tras unos segundos a ritmo constante el motor se retira un poco para no fatigar. */
const CRUISE_DUCK = 0.6;
const CRUISE_TIME = 3;
/** Las grabaciones se guardan con margen de sobra para no saturar: aquí se llevan al nivel de la mezcla. */
const RECORDED_LOOP_GAIN = 3.2;
const RECORDED_SHOT_GAIN = 2;
/** Al encender el turbo, el resto del motor se aparta un instante para que se oiga el golpe. */
const IGNITION_DUCK = 0.45;
const IGNITION_TIME = 0.35;
/** Turbos encadenados: el encendido anterior se apaga en este tiempo, y el nuevo suena más bajo cuanto más seguido llega. */
const IGNITION_FADE = 0.12;
const IGNITION_REST = 3;
const IGNITION_CHAINED = 0.6;

/** Al recargar, el motor cede un poco para que se oiga. */
const CHARGE_DUCK = 0.35;
/** Nivel de la recarga mientras entra energía y, con la barra llena, mientras se sigue sobre la zona. */
const CHARGE_LEVEL = 0.92;
const CHARGE_FULL_LEVEL = 0.5;
/** Propulsores laterales: entran con fuerza y se asientan, para que mantenerlos toda una curva no canse. */
const JETS_LEVEL = 0.66;
const JETS_SETTLED = 0.6;
const JETS_SETTLE_TIME = 0.9;
/** Velocidad a la que dan todo su sonido, en km/h. */
const JETS_FULL_KMH = 500;
/** Hielo y barro: nivel a toda marcha y velocidad a la que se alcanza, en km/h. El barro, además, ahoga un poco el motor. */
const ICE_LEVEL = 0.55;
const MUD_LEVEL = 0.46;
const GROUND_FULL_KMH = 700;
const MUD_DUCK = 0.22;

/**
 * Vuelo. En el original la nave en el aire tiene su propio sonido continuo (racer.c, RACER_SE_FLAGS_AIRBORNE); aquí responde además
 * a cómo se pilota. El aire por el casco crece con la velocidad y se va al lado bajo; el silbido sube de tono al picar, baja al
 * levantar el morro y se tensa al girar.
 */
const GLIDE_LEVEL = 0.44;
const WHISTLE_LEVEL = 0.28;
/** Velocidad a la que dan todo su sonido, en km/h. */
const FLIGHT_FULL_KMH = 1100;
/** Lo que cambia el tono entre volar nivelado y apuntar del todo arriba o abajo, en octavas. */
const DIVE_PITCH = 0.55;
/** Girando en el aire, el casco sacude: golpes por segundo y profundidad. */
const BUFFET_RATE = 7.5;
const BUFFET_DEPTH = 0.45;
/** Sin asfalto que devuelva el ruido, el motor se oye más lejos. */
const FLIGHT_DUCK = 0.3;

const isRecording = (name: SoundName): name is RecordingName => (RECORDING_NAMES as readonly string[]).includes(name);

/** Todos los sonidos, listos para sonar. Los comparten las naves de los dos jugadores. */
export type SoundSet = ReadonlyMap<SoundName, AudioBuffer>;

export function soundSet(context: BaseAudioContext, synthetic: ReadonlyMap<SampleName, Stereo>, recorded: ReadonlyMap<RecordingName, AudioBuffer>): SoundSet {
  const set = new Map<SoundName, AudioBuffer>();
  for (const name of SAMPLE_NAMES) {
    const channels = synthetic.get(name);
    if (!channels) throw new Error(`Missing sample ${name}`);
    const buffer = context.createBuffer(2, channels[0].length, SAMPLE_RATE);
    buffer.getChannelData(0).set(channels[0]);
    buffer.getChannelData(1).set(channels[1]);
    set.set(name, buffer);
  }
  for (const name of RECORDING_NAMES) {
    const buffer = recorded.get(name);
    if (!buffer) throw new Error(`Missing recording ${name}`);
    set.set(name, buffer);
  }
  return set;
}

/**
 * Mezcla por capas. El motor son grabaciones: masa grave, timbre propio de cada nave y fuego del turbo,
 * con filtros que se abren al acelerar y una sala que crece dentro de los tubos.
 */
export class ShipSound {
  private readonly dry: GainNode;
  private readonly send: GainNode;
  /** Motor y turbo por un lado y todo lo demás por otro: cada uno tiene su mando de volumen. */
  private readonly engineBus: GainNode;
  private readonly effectsBus: GainNode;
  private readonly layers: Record<LayerName, Layer>;
  private engine: EngineVoice = ENGINE_VOICES[0];
  /** Régimen del motor: sigue a la velocidad con inercia propia. */
  private rev = 0;
  private load = 0;
  private effort = 1;
  private strain = 0;
  private fire = 0;
  private duck = 0;
  private ignition: GainNode | null = null;
  private ignitedAt = -Infinity;
  private charge = 0;
  /** Barra llena: 0 cargando, 1 llena. */
  private brim = 0;
  /** Propulsores laterales: cuánto suenan, cuánto les queda del empujón inicial y hacia qué lado. */
  private jets = 0;
  private jetsPush = 1;
  private jetsSide = 0;
  /** Cuánto suena cada suelo. */
  private ice = 0;
  private mud = 0;
  /** Vuelo: cuánto suena, y actitud de la nave tal como la va siguiendo el aire. */
  private flight = 0;
  private dive = 0;
  private bank = 0;
  private swerve = 0;
  private buffet = 0;
  private lastKmh = 0;

  constructor(private readonly context: BaseAudioContext, output: AudioNode, private readonly buffers: SoundSet) {
    this.dry = context.createGain();
    this.dry.connect(output);
    this.engineBus = context.createGain();
    this.engineBus.connect(this.dry);
    this.effectsBus = context.createGain();
    this.effectsBus.connect(this.dry);
    const reverb = context.createConvolver();
    reverb.buffer = this.atContextRate(this.buffer('room'));
    this.send = context.createGain();
    this.send.gain.value = 0.05;
    this.dry.connect(this.send).connect(reverb).connect(output);
    const { body, voice, burn } = this.engine;
    this.layers = {
      body: this.layer(body.loop, 'lowpass', this.engineBus), voice: this.layer(voice.loop, 'lowpass', this.engineBus),
      burn: this.layer(burn.loop, 'lowpass', this.engineBus), hiss: this.layer('siseo', 'highpass', this.engineBus),
      wind: this.layer('wind', 'highpass', this.effectsBus), scrape: this.layer('scrape', 'bandpass', this.effectsBus),
      charge: this.layer('recarga', 'lowpass', this.effectsBus), jets: this.layer('chorro', 'lowpass', this.effectsBus),
      ice: this.layer('hielo', 'highpass', this.effectsBus), mud: this.layer('barro', 'lowpass', this.effectsBus),
      glide: this.layer('planeo', 'lowpass', this.effectsBus), whistle: this.layer('silbido', 'lowpass', this.effectsBus),
    };
  }

  /** Ganancias del motor y de los demás efectos respecto a la mezcla de fábrica. */
  setVolumes(engine: number, effects: number, at: number): void {
    this.engineBus.gain.setTargetAtTime(engine, at, 0.02);
    this.effectsBus.gain.setTargetAtTime(effects, at, 0.02);
  }

  /** Cambia el motor por el de otra nave. @param ship posición en SHIPS */
  setEngine(ship: number): void {
    const next = ENGINE_VOICES[ship] ?? ENGINE_VOICES[0];
    if (next === this.engine) return;
    this.engine = next;
    for (const name of ['body', 'voice', 'burn'] as const) {
      const layer = this.layers[name];
      layer.source.stop();
      layer.source.disconnect();
      layer.source = this.loop(next[name].loop);
      layer.source.connect(layer.filter);
    }
  }

  /** @param at instante del contexto en el que se aplica; @param dt segundos desde la llamada anterior */
  update(s: SoundState, at: number, dt: number): void {
    const speed = clamp(s.kmh / 900, 0, 1.7);
    const follow = (current: number, target: number, seconds: number): number =>
      current + (target - current) * (1 - Math.exp(-dt / seconds));
    this.load = follow(this.load, s.throttle ? 1 : 0, s.throttle ? 0.08 : 0.22);
    this.strain = follow(this.strain, Math.abs(s.turn), 0.12);
    const target = s.lit * (0.1 + 0.8 * speed + 0.12 * this.load + (s.boosting ? 0.28 : 0) - 0.09 * this.strain);
    // Sube deprisa y se desinfla despacio, como una turbina que pierde vueltas.
    this.rev = follow(this.rev, target, target > this.rev ? 0.12 : 0.32);
    this.fire = follow(this.fire, s.boosting ? 1 : 0, s.boosting ? 0.05 : 0.28);
    this.duck = follow(this.duck, 0, IGNITION_TIME);

    // El esfuerzo baja en crucero y vuelve en cuanto cambia el ritmo.
    const change = Math.abs(s.kmh - this.lastKmh) / Math.max(dt, 1e-3);
    this.lastKmh = s.kmh;
    const busy = s.boosting || s.slide > 0.1 || Math.abs(s.turn) > 0.35 || !s.throttle || change > 45;
    this.effort = follow(this.effort, busy ? 1 : CRUISE_DUCK, busy ? 0.25 : CRUISE_TIME);

    const { rev, load, effort, strain, fire, engine } = this;
    const { body, voice, burn } = engine;
    this.charge = follow(this.charge, s.onPit && !s.silent ? 1 : 0, s.onPit ? 0.05 : 0.18);
    this.ice = follow(this.ice, s.ground === 'ice' && !s.silent ? 1 : 0, 0.07);
    this.mud = follow(this.mud, s.ground === 'mud' && !s.silent ? 1 : 0, 0.05);
    this.flight = follow(this.flight, s.silent ? 0 : s.flight, s.flight > this.flight ? 0.12 : 0.09);
    const on = (s.silent ? 0 : Math.min(1, 1.4 * s.lit)) * (1 - this.duck) * (1 - CHARGE_DUCK * this.charge) * (1 - MUD_DUCK * this.mud) * (1 - FLIGHT_DUCK * this.flight), engineLevel = on * RECORDED_LOOP_GAIN * effort;
    this.set('body', at, engineLevel * body.volume * (0.2 + 0.2 * load + 0.14 * Math.min(1, speed)),
      body.rate * lerp(0.72, 1.28, rev), 220 + 1500 * rev * (0.35 + 0.65 * load));
    this.set('voice', at, engineLevel * voice.volume * (0.1 + 0.24 * load + 0.1 * strain + 0.08 * Math.min(1, speed)),
      voice.rate * lerp(0.58, 1.5, rev), 420 + 5200 * rev * (0.25 + 0.75 * load) + 900 * strain, 0.25 * s.turn);
    this.set('burn', at, on * RECORDED_LOOP_GAIN * burn.volume * 0.62 * fire, burn.rate * lerp(0.8, 1.15, fire), 700 + 9000 * fire);
    // Aire caliente: solo se nota muy deprisa y con el turbo.
    this.set('hiss', at, on * RECORDED_LOOP_GAIN * (0.05 * Math.max(0, speed - 0.5) * load + 0.12 * fire), lerp(0.55, 0.85, speed), 1500);
    this.set('wind', at, (s.silent ? 0 : 1) * 0.22 * Math.min(1.3, speed) ** 2.2, lerp(0.8, 1.25, speed), 250 + 350 * speed);
    this.set('scrape', at, (s.silent ? 0 : 1) * 0.6 * s.slide, 0.85 + 0.35 * s.slide, 1200 + 900 * s.slide, 0.55 * s.slideSide);
    // El tono sube con la barra. Se llena en menos de lo que se tarda en cruzar la zona: a partir de ahí sigue sonando, más calmado.
    this.brim = follow(this.brim, s.energy < 1 ? 0 : 1, 0.25);
    this.set('charge', at, RECORDED_LOOP_GAIN * this.charge * lerp(CHARGE_LEVEL, CHARGE_FULL_LEVEL, this.brim), lerp(0.75, 1.3, s.energy), 11_000);
    // El roce del hielo se afila cuando la nave va cruzada; el barro golpea más grave cuanto más despacio.
    const roll = clamp(s.kmh / GROUND_FULL_KMH, 0, 1);
    this.set('ice', at, RECORDED_LOOP_GAIN * ICE_LEVEL * this.ice * roll * lerp(0.65, 1, s.slide), lerp(0.8, 1.1, roll) + 0.12 * s.slide, 380, 0.4 * s.slideSide);
    this.set('mud', at, RECORDED_LOOP_GAIN * MUD_LEVEL * this.mud * roll, lerp(0.7, 1.12, roll), 900 + 3600 * roll);
    this.updateJets(s, at, follow);
    this.updateFlight(s, at, dt, follow);
    this.send.gain.setTargetAtTime(lerp(0.05, 0.55, s.enclosure), at, 0.12);
  }

  /** Chorro continuo de los propulsores laterales: suena del lado del botón y se endurece cuando la nave derrapa. */
  private updateJets(s: SoundState, at: number, follow: (current: number, target: number, seconds: number) => number): void {
    const held = s.strafe !== 0 && !s.silent;
    this.jets = follow(this.jets, held ? 1 : 0, held ? 0.06 : 0.14);
    this.jetsPush = held ? follow(this.jetsPush, 0, JETS_SETTLE_TIME) : follow(this.jetsPush, 1, 0.2);
    if (held) this.jetsSide = follow(this.jetsSide, s.strafe, 0.08);
    const pace = clamp(s.kmh / JETS_FULL_KMH, 0, 1), slide = clamp(s.slide, 0, 1);
    this.set('jets', at, RECORDED_LOOP_GAIN * JETS_LEVEL * this.jets * pace * lerp(JETS_SETTLED, 1, Math.max(this.jetsPush, 0.6 * slide)),
      lerp(0.82, 1.02, pace) + 0.14 * slide + 0.1 * this.jetsPush, 2600 + 3200 * pace + 2500 * slide, 0.45 * this.jetsSide);
  }

  /** En el aire se oye cómo se pilota: velocidad, cabeceo, alabeo y guiñada mueven cada uno su parte. */
  private updateFlight(s: SoundState, at: number, dt: number, follow: (current: number, target: number, seconds: number) => number): void {
    this.dive = follow(this.dive, clamp(s.dive, -1, 1), 0.1);
    this.bank = follow(this.bank, clamp(s.bank, -1, 1), 0.1);
    this.swerve = follow(this.swerve, clamp(Math.abs(s.turn) + 0.6 * s.skew, 0, 1), 0.09);
    this.buffet = (this.buffet + dt * BUFFET_RATE * (1 + 0.6 * this.swerve)) % 1;
    const { flight, dive, bank, swerve } = this, pace = clamp(s.kmh / FLIGHT_FULL_KMH, 0, 1.25), tone = 2 ** (DIVE_PITCH * dive);
    const shake = 1 - BUFFET_DEPTH * swerve * (0.5 + 0.5 * Math.sin(2 * Math.PI * this.buffet));
    // Morro arriba el aire pega en la panza y suena más ancho; en picado se afila.
    const belly = 1 + 0.35 * Math.max(0, -dive) + 0.2 * Math.abs(bank) + 0.3 * swerve;
    this.set('glide', at, RECORDED_LOOP_GAIN * GLIDE_LEVEL * flight * (0.12 + 0.88 * Math.min(1, pace) ** 1.4) * belly * shake,
      lerp(0.68, 1.22, pace) * 2 ** (0.5 * DIVE_PITCH * dive), 700 + 4600 * pace + 2600 * Math.max(0, dive), 0.6 * bank);
    this.set('whistle', at, RECORDED_LOOP_GAIN * WHISTLE_LEVEL * flight * pace ** 1.8 * (0.35 + 0.75 * Math.max(0, dive) + 0.3 * Math.abs(bank) + 0.5 * swerve),
      lerp(0.7, 1.12, pace) * tone * (1 + 0.1 * swerve), 5200, clamp(0.35 * bank + 0.45 * s.turn, -0.8, 0.8));
  }

  /** Encendido del turbo, propio de cada nave. */
  ignite(at: number, volume: number): void {
    const rested = clamp((at - this.ignitedAt) / IGNITION_REST, 0, 1), level = lerp(IGNITION_CHAINED, 1, rested);
    this.ignition?.gain.setTargetAtTime(0, at, IGNITION_FADE);
    this.duck = IGNITION_DUCK * level;
    this.ignition = this.shoot(this.engineBus, this.engine.ignite, at, volume * level, 0, this.engine.igniteRate);
    this.ignitedAt = at;
  }

  /** Arranque en la parrilla: el encendido de su turbo, grave y a media voz, y el aire que la levanta. */
  wake(at: number, volume: number): void {
    this.shoot(this.engineBus, this.engine.ignite, at, volume, 0, this.engine.igniteRate * 0.55, true);
    this.play('rafaga', at, 0.6 * volume, 0, 0.42, true);
  }

  /** Aparta el motor un instante ante un sonido mayor. @param amount de 0 a 1 */
  yield(amount: number): void { this.duck = Math.max(this.duck, amount); }

  /**
   * Sonido puntual. Varía un poco de tono para que no se repita idéntico, salvo si es `steady`.
   * @param cutoff agudos que llegan, en Hz: lo lejano suena apagado
   */
  play(name: SoundName, at: number, volume: number, pan = 0, rate = 1, steady = false, cutoff = Infinity): void {
    this.shoot(this.effectsBus, name, at, volume, pan, rate, steady, cutoff);
  }

  private shoot(bus: AudioNode, name: SoundName, at: number, volume: number, pan: number, rate: number, steady = false, cutoff = Infinity): GainNode {
    const source = this.context.createBufferSource();
    source.buffer = this.buffer(name);
    source.playbackRate.value = steady ? rate : rate * (0.95 + Math.random() * 0.1);
    const gain = this.context.createGain();
    gain.gain.value = isRecording(name) ? volume * RECORDED_SHOT_GAIN : volume;
    const panner = this.context.createStereoPanner();
    panner.pan.value = pan;
    if (cutoff < 18_000) {
      const air = this.context.createBiquadFilter();
      air.type = 'lowpass';
      air.Q.value = 0.4;
      air.frequency.value = cutoff;
      source.connect(air).connect(gain);
    } else {
      source.connect(gain);
    }
    gain.connect(panner).connect(bus);
    source.start(at);
    return gain;
  }

  /** La reverberación solo admite muestras a la frecuencia de la tarjeta de sonido (44,1, 48, 96 kHz…). */
  private atContextRate(source: AudioBuffer): AudioBuffer {
    const { sampleRate } = this.context;
    if (source.sampleRate === sampleRate) return source;
    const step = source.sampleRate / sampleRate;
    const length = Math.floor(source.length / step);
    const target = this.context.createBuffer(source.numberOfChannels, length, sampleRate);
    for (let c = 0; c < source.numberOfChannels; c++) {
      const from = source.getChannelData(c), to = target.getChannelData(c);
      for (let i = 0; i < length; i++) {
        const x = i * step, k = Math.floor(x);
        to[i] = lerp(from[k], from[Math.min(k + 1, from.length - 1)], x - k);
      }
    }
    return target;
  }

  private buffer(name: SoundName): AudioBuffer { return this.buffers.get(name) as AudioBuffer; }

  /** Fuente que se repite sin costura. Las grabaciones duran un número entero de segundos más sus márgenes. */
  private loop(name: SoundName): AudioBufferSourceNode {
    const source = this.context.createBufferSource(), buffer = this.buffer(name);
    source.buffer = buffer;
    source.loop = true;
    if (isRecording(name)) {
      source.loopStart = LOOP_MARGIN;
      source.loopEnd = LOOP_MARGIN + Math.round(buffer.duration - 2 * LOOP_MARGIN);
    }
    source.start();
    return source;
  }

  private layer(name: SoundName, type: BiquadFilterType, bus: AudioNode): Layer {
    const source = this.loop(name);
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = 0.5;
    const gain = this.context.createGain();
    gain.gain.value = 0;
    const pan = this.context.createStereoPanner();
    source.connect(filter).connect(gain).connect(pan).connect(bus);
    return { source, filter, gain, pan };
  }

  private set(name: LayerName, at: number, volume: number, rate: number, cutoff: number, pan = 0): void {
    const l = this.layers[name];
    l.gain.gain.setTargetAtTime(volume, at, GLIDE);
    l.source.playbackRate.setTargetAtTime(rate, at, GLIDE);
    l.filter.frequency.setTargetAtTime(cutoff, at, GLIDE);
    l.pan.pan.setTargetAtTime(pan, at, GLIDE);
  }
}
