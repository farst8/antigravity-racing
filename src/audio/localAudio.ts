import { clamp } from '../math/vec3';
import { pack } from '../pack/pack';
import type { LoopTheme } from './loopPlayer';
import { LoopPlayer, Persistence, begin, load, seek, setLoudness } from './loopPlayer';

/**
 * Música y voces que el jugador tiene en su equipo, en la carpeta `Audio` de su pack (pack/pack).
 * Se leen como archivos sueltos: no se incluyen en el juego. Si faltan, se juega sin ellas.
 * Van fuera del grafo de WebAudio porque el navegador silencia ahí los archivos abiertos desde el disco.
 */
const fileUrl = (folder: string, name: string): string | null => pack.url(`Audio/${folder}/${name}.mp3`);

const VOICES = {
  three: '03. Three',
  two: '04. Two',
  one: '05. One',
  go: '06. GO',
  finalLap: '07. Final lap',
  newRecord: '08. Way to go! New record!',
  boost: '09. You got boost power!',
  lost: '11. Too bad! You lost your machine',
  record: '12. Record lap',
  watchBack: '13. Watch your back',
  lead: "14. Right on! You're right out in front",
  wrongWay: "15. You're going the wrong way!",
  finish: '16. Finish!',
  again: '10. See you again',
  /** No viene con el juego original: es el sitio para un grito propio, y suena en vez del sintetizado. */
  fall: 'Caida',
  first: '17. Alright! First place!',
  firstAgain: '18. Yeah! First place!',
} as const;
export type VoiceName = keyof typeof VOICES;
/** Los nombres de sus archivos, sin el final. */
export const VOICE_FILES: readonly string[] = Object.values(VOICES);

/** Temas de carrera. */
const RACES = {
  muteCity: { file: '08. Mute City', from: 0.3, loopEnd: 140, period: 92.5015 },
  deathRace: { file: '06. Death Race', from: 0.3, loopEnd: 97, period: 61.0565 },
  bigBlue: { file: '05. Big Blue', from: 0.35, loopEnd: 190, period: 121.0661 },
  redCanyon: { file: '10. Red Canyon and Space Plant', from: 0.317, loopEnd: 138, period: 87.5239 },
  portTown: { file: '09. Port Town', from: 0.33, loopEnd: 96, period: 51.8646 },
  silence: { file: '13. Silence', from: 0.38, loopEnd: 198, period: 132.4042 },
  devilsForest: { file: "07. Devil's Forest", from: 0.33, loopEnd: 120, period: 80.8401 },
  sandOcean: { file: '11. Sand Ocean and Fire Field', from: 0.32, loopEnd: 124, period: 83.0529 },
  sector: { file: '12. Sector α, Sector β, and Rainbow Road', from: 0.32, loopEnd: 138, period: 87.4541 },
  whiteLand: { file: '14. White Land and Big Hand', from: 0.35, loopEnd: 148, period: 97.2119 },
} as const satisfies Record<string, LoopTheme>;
export type RaceTheme = keyof typeof RACES;
export const RACE_THEMES = Object.keys(RACES) as readonly RaceTheme[];

/** Temas de los menús. */
const SCENES = {
  title: { file: '01. Title', from: 0.3, loopEnd: 150, period: 74.6558 },
  menu: { file: '02. Menu', from: 0.33, loopEnd: 43, period: 31.9924 },
  select: { file: '03. Machine Select', from: 0.34, loopEnd: 60, period: 39.6864 },
  results: { file: '16. Finish', from: 0.35, loopEnd: 58, period: 43.6694 },
} as const satisfies Record<string, LoopTheme>;
export type SceneTheme = keyof typeof SCENES;

interface Cue { readonly file: string; readonly from: number; readonly to: number; /** Lo que suena después, si no es silencio. */ readonly then?: SceneTheme }
/** Temas cortos: tramo útil de cada archivo, medido por sus silencios. */
const CUES = {
  start: { file: '04. Start', from: 0.33, to: 6.6 },
  fanfare: { file: '15. Fanfare', from: 0.34, to: 6.2, then: 'results' },
  retire: { file: '19. Retire', from: 0.3, to: 9.2 },
  gameOver: { file: '20. Game Over', from: 0.43, to: 14.5 },
  ending: { file: '17. Ending', from: 0.34, to: 81.1, then: 'results' },
} as const satisfies Record<string, Cue>;
export type CueName = keyof typeof CUES;
const cue = (name: CueName): Cue => CUES[name];
const loop = (spec: LoopTheme): LoopPlayer => new LoopPlayer(spec, fileUrl('Music', spec.file));

const MUSIC_VOLUME = 0.5;
const VOICE_VOLUME = 0.9;
/** Volumen relativo de la música mientras habla el locutor. */
const DUCKED = 0.45;
/** Y mientras se recarga energía, para que se oiga. */
const BACKGROUND = 0.65;
const STORAGE_KEY = 'musica';

const readPreference = (): boolean => {
  try { return localStorage.getItem(STORAGE_KEY) !== 'no'; } catch { return true; }
};

export class LocalAudio {
  /** Los temas de carrera se cargan según se va a cada pista. */
  private readonly races = new Map<RaceTheme, LoopPlayer>();
  private race: LoopPlayer | null = null;
  private readonly scenes = new Map<SceneTheme, LoopPlayer>();
  private readonly cues = new Map<CueName, HTMLAudioElement>();
  private readonly voices = new Map<VoiceName, HTMLAudioElement>();
  private readonly persistence = new Persistence();
  /** Lo que suena ahora: un tema que se repite, uno corto o nada. */
  private loop: LoopPlayer | null = null;
  private cue: CueName | null = null;
  private enabled = readPreference();
  private muted = false;
  /** Ganancias elegidas en el menú, respecto a la mezcla de fábrica. */
  private musicGain = 1;
  private voiceGain = 1;
  private duck = 1;
  private background = false;
  private speaking: HTMLAudioElement | null = null;

  constructor() {
    for (const name of Object.keys(SCENES) as SceneTheme[]) this.scenes.set(name, loop(SCENES[name]));
    for (const name of Object.keys(CUES) as CueName[]) this.cues.set(name, load(fileUrl('Music', CUES[name].file)));
    for (const name of Object.keys(VOICES) as VoiceName[]) this.voices.set(name, load(fileUrl('Voice', VOICES[name])));
  }

  /** El tema de la pista a la que se va. */
  setRace(theme: RaceTheme): void {
    const player = this.races.get(theme) ?? loop(RACES[theme]);
    this.races.set(theme, player);
    this.race = player;
  }

  /** Falso si no se ha encontrado la carpeta con la música. */
  get available(): boolean { return !this.scenes.get('menu')?.missing; }
  get musicOn(): boolean { return this.enabled; }

  /** Segundos que lleva oyéndose el tema de esta pantalla; nulo si no va a sonar, porque falta o está quitado. */
  get heard(): number | null { return this.loop && !this.loop.missing && this.enabled ? this.loop.heard : null; }

  toggleMusic(): boolean {
    this.enabled = !this.enabled;
    try { localStorage.setItem(STORAGE_KEY, this.enabled ? 'si' : 'no'); } catch { /* sin almacenamiento, dura la sesión */ }
    return this.enabled;
  }

  setMuted(muted: boolean): void { this.muted = muted; }

  setVolumes(music: number, voices: number): void {
    this.musicGain = music;
    this.voiceGain = voices;
  }

  /** Verdadero mientras se oye una voz. */
  get talking(): boolean { return this.speaking !== null; }

  /** Corta la música y las voces. */
  silence(): void {
    this.stopMusic();
    this.speaking?.pause();
    this.speaking = null;
  }

  /** Calla lo que suene hasta la próxima llamada a `update`, sin perder por dónde iba. */
  hush(): void {
    this.loop?.pause();
    if (this.cue) this.element(this.cue).pause();
    this.speaking?.pause();
  }

  /** Tema de carrera desde el principio. */
  playRace(): void { if (this.race) this.repeat(this.race); }

  /** Tema de una pantalla, desde el principio. */
  playScene(name: SceneTheme): void { this.repeat(this.scenes.get(name) as LoopPlayer); }

  play(name: CueName): void {
    this.stopMusic();
    this.cue = name;
    seek(this.element(name), CUES[name].from);
    this.persistence.reset();
  }

  /** @returns false si esa voz no está disponible y conviene usar el aviso propio */
  say(name: VoiceName): boolean {
    const voice = this.voices.get(name);
    if (!voice || voice.error || voice.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return false;
    this.speaking?.pause();
    this.speaking = voice;
    seek(voice, 0);
    begin(voice);
    return true;
  }

  /** La música cede un poco mientras se recarga energía. */
  setBackground(on: boolean): void { this.background = on; }

  /** Una llamada por fotograma. */
  update(paused: boolean, dt: number): void {
    if (this.speaking && (this.speaking.paused || this.speaking.ended)) this.speaking = null;
    if (this.speaking) setLoudness(this.speaking, this.muted ? 0 : clamp(VOICE_VOLUME * this.voiceGain, 0, 1));
    this.duck += ((this.speaking ? DUCKED : this.background ? BACKGROUND : 1) - this.duck) * Math.min(1, dt * 8);
    if (paused || !this.enabled) {
      this.loop?.pause();
      if (this.cue) this.element(this.cue).pause();
      return;
    }
    const volume = this.muted ? 0 : clamp(MUSIC_VOLUME * this.musicGain * this.duck, 0, 1);
    if (this.cue) this.updateCue(this.cue, volume);
    else if (this.loop && !this.loop.missing) this.loop.update(volume);
  }

  private updateCue(name: CueName, volume: number): void {
    const element = this.element(name), { to, then } = cue(name);
    if (element.currentTime >= to || element.ended) {
      this.stopMusic();
      if (then) this.playScene(then);
      return;
    }
    setLoudness(element, volume);
    if (element.paused && !element.error) this.persistence.try(element);
  }

  private repeat(loop: LoopPlayer): void {
    this.stopMusic();
    this.loop = loop;
    loop.rewind();
  }

  private element(name: CueName): HTMLAudioElement { return this.cues.get(name) as HTMLAudioElement; }

  private stopMusic(): void {
    this.loop?.pause();
    if (this.cue) this.element(this.cue).pause();
    this.loop = this.cue = null;
  }
}
