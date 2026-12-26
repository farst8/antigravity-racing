import { clamp } from '../math/vec3';
import { DIFFICULTIES } from '../race/difficulty';
import { FLEET } from '../race/roster';
import { admitShip } from '../shipyard/fleet';
import type { Link, Message } from './link';

/** Quién se sienta en cada equipo y con qué corre. Una nave del astillero viaja entera: su número solo vale en su equipo. */
export interface NetPilot { readonly name: string; readonly ship: number; readonly livery: number; readonly engine: number; readonly design?: { readonly code: string; readonly name: string } }
/** Lo que decide quien ha creado la sala. */
export interface Terms { readonly course: string; readonly difficulty: number; readonly physics: number }
/** Una carrera acordada: con esto sale la misma en los dos equipos. */
export interface Match extends Terms {
  /** Las carreras de una sala se numeran, para no confundir los mensajes de una con los de la siguiente. */
  readonly round: number;
  readonly seed: number;
  /** El primero es quien ha creado la sala; `me` dice cuál es el de este equipo. */
  readonly pilots: readonly NetPilot[];
  readonly me: number;
}
/** room: en la sala · ship: cambiando de nave o de pista · race: cargando, o en la carrera. */
export type Whereabouts = 'room' | 'ship' | 'race';

export interface RoomNews {
  /** Algo de lo que se enseña en la sala es distinto. */
  readonly changed: () => void;
  /** Los dos están listos: a cargar la pista. */
  readonly start: (match: Match) => void;
  /** Los dos la tienen cargada: a correr. */
  readonly go: () => void;
  /** El otro ha dejado la carrera, pero sigue en la sala. */
  readonly quit: () => void;
  /** Se acabó la sala, y por qué. */
  readonly closed: (reason: string) => void;
}

export interface RoomRules {
  /** Los dos tienen que tener la misma versión del juego: si no, no saldría la misma carrera. */
  readonly version: string;
  readonly liveries: number;
  readonly physics: number;
  /** ¿Se puede correr en ella desde los dos equipos? */
  readonly allows: (course: string) => boolean;
}

export const NAME_LENGTH = 12;
/** Deja de un nombre solo lo que se puede escribir en el marcador. */
export const cleanName = (text: string): string => text.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').slice(0, NAME_LENGTH);

const whole = (value: unknown, count: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < count;
const HERE: readonly unknown[] = ['room', 'ship', 'race'] satisfies readonly Whereabouts[];

/** Lo que dos equipos ya conectados se cuentan antes y después de cada carrera. No se da por bueno nada de lo que llega sin mirarlo. */
export class Room {
  other: NetPilot | null = null;
  /** Dónde está el otro. */
  where: Whereabouts = 'room';
  /** Lista de espera: cada uno dice con qué condiciones está listo, por el número que tenían. */
  private mineReady = -1;
  private otherReady = -1;
  private revision = 0;
  private here: Whereabouts = 'room';
  private round = 0;
  private match: Match | null = null;
  private loadedHere = false;
  private loadedThere = false;
  private ended = false;

  constructor(readonly link: Link, readonly host: boolean, private pilot: NetPilot, private agreed: Terms, private readonly rules: RoomRules, private readonly news: RoomNews) {
    link.onMessage = (message) => { if (!this.ended) this.take(message); };
    link.onClose = () => this.finish('The connection was lost');
    link.send({ type: 'hello', version: rules.version });
    this.tellPilot();
    if (host) this.tellTerms();
  }

  get me(): NetPilot { return this.pilot; }
  get terms(): Terms { return this.agreed; }
  get ready(): boolean { return this.mineReady === this.revision; }
  get otherIsReady(): boolean { return this.other !== null && this.otherReady === this.revision; }
  /** Cómo se llama al otro. */
  get otherName(): string { return this.other?.name || `Player ${this.host ? 2 : 1}`; }
  /** Lo que tarda un mensaje en llegar, en ms. */
  get delay(): number { return this.link.delay / 2; }

  setPilot(pilot: NetPilot): void {
    this.pilot = pilot;
    this.tellPilot();
  }

  /** Solo quien ha creado la sala. El otro tiene que volver a decir que está listo. */
  setTerms(terms: Terms): void {
    if (!this.host) return;
    this.agreed = terms;
    this.revision++;
    this.tellTerms();
    this.news.changed();
  }

  setReady(ready: boolean): void {
    this.mineReady = ready ? this.revision : -1;
    this.tellPilot();
    this.news.changed();
    this.tryStart();
  }

  /** Dice dónde se está. Fuera de la sala no se puede estar listo. */
  goTo(here: Whereabouts): void {
    if (here !== 'room') this.mineReady = -1;
    this.here = here;
    this.tellPilot();
  }

  /** La pista de la carrera acordada ya está cargada aquí. */
  loaded(): void {
    if (!this.match) return;
    this.loadedHere = true;
    this.link.send({ type: 'loaded', round: this.round });
    this.tryGo();
  }

  /** Se deja la carrera, y se vuelve a la sala. */
  quit(): void {
    if (this.match) this.link.send({ type: 'quit', round: this.round });
    this.match = null;
    this.goTo('room');
  }

  /** Se deja la sala. */
  leave(): void {
    if (this.ended) return;
    this.ended = true;
    this.link.send({ type: 'bye' });
    // El adiós tiene que salir antes de que se cierre la puerta.
    setTimeout(() => this.link.close(), 200);
  }

  private tellPilot(): void { this.link.send({ type: 'pilot', ...this.pilot, ready: this.mineReady, where: this.here }); }
  private tellTerms(): void { this.link.send({ type: 'terms', ...this.agreed, revision: this.revision }); }

  private finish(reason: string): void {
    if (this.ended) return;
    this.ended = true;
    this.link.close();
    this.news.closed(reason);
  }

  private take(message: Message): void {
    switch (message.type) {
      case 'hello':
        if (message.version !== this.rules.version) this.finish('Different versions of the game: copy the whole game folder from one computer to the other');
        break;
      case 'pilot': {
        const pilot = this.pilotFrom(message), { where, ready } = message;
        if (!pilot || !HERE.includes(where) || typeof ready !== 'number') break;
        this.other = pilot;
        this.where = where as Whereabouts;
        this.otherReady = ready;
        this.news.changed();
        this.tryStart();
        break;
      }
      case 'terms': {
        const terms = this.termsFrom(message);
        if (this.host || !terms || typeof message.revision !== 'number') break;
        this.agreed = terms;
        this.revision = message.revision;
        this.news.changed();
        break;
      }
      case 'start': {
        const terms = this.termsFrom(message), { round, seed, pilots } = message, all = Array.isArray(pilots) && pilots.length === 2 ? pilots.map((pilot) => this.pilotFrom(pilot)) : [];
        if (this.host || !terms || !whole(round, 2 ** 31) || !whole(seed, 2 ** 31) || all.length !== 2 || !all.every((pilot) => pilot !== null)) break;
        this.begin({ ...terms, round, seed, pilots: all, me: 1 });
        break;
      }
      case 'loaded':
        if (message.round !== this.round || !this.match) break;
        this.loadedThere = true;
        this.tryGo();
        break;
      case 'go': if (!this.host && message.round === this.round && this.match) this.news.go(); break;
      case 'quit':
        this.where = 'room';
        if (message.round === this.round && this.match) this.news.quit();
        break;
      case 'bye': this.finish(`${this.otherName} has left the room`); break;
      default: break;
    }
  }

  /** Quien ha creado la sala da la salida en cuanto ve que los dos están listos con lo mismo. */
  private tryStart(): void {
    const { host, other, agreed, pilot } = this;
    if (!host || !other || !this.ready || !this.otherIsReady || this.match || this.where !== 'room') return;
    const match: Match = { ...agreed, round: this.round + 1, seed: Math.floor(Math.random() * 2 ** 31), pilots: [pilot, other], me: 0 };
    this.link.send({ type: 'start', ...agreed, round: match.round, seed: match.seed, pilots: match.pilots });
    this.begin(match);
  }

  private begin(match: Match): void {
    this.match = match;
    this.round = match.round;
    this.loadedHere = this.loadedThere = false;
    this.otherReady = -1;
    this.goTo('race');
    this.news.start(match);
  }

  /** Con la pista cargada en los dos, se sale a la vez: quien avisa espera lo que tarda el aviso en llegar. */
  private tryGo(): void {
    const { match } = this;
    if (!this.host || !match || !this.loadedHere || !this.loadedThere) return;
    this.link.send({ type: 'go', round: this.round });
    setTimeout(() => { if (this.match === match && !this.ended) this.news.go(); }, this.delay);
  }

  private pilotFrom(value: unknown): NetPilot | null {
    if (typeof value !== 'object' || value === null) return null;
    const { name, ship, livery, engine, design } = value as Record<string, unknown>;
    if (typeof name !== 'string' || !whole(livery, this.rules.liveries) || typeof engine !== 'number' || !Number.isFinite(engine)) return null;
    const pilot = { name: cleanName(name), livery, engine: clamp(engine, 0, 1) };
    if (design === undefined) return typeof ship === 'number' && FLEET.includes(ship) ? { ...pilot, ship } : null;
    // Sus características salen del código, que no admite una nave que se salte el reparto de puntos.
    const own = this.designFrom(design), here = own && admitShip(own.code, own.name);
    return own && here !== null ? { ...pilot, ship: here, design: own } : null;
  }

  private designFrom(value: unknown): NonNullable<NetPilot['design']> | null {
    if (typeof value !== 'object' || value === null) return null;
    const { code, name } = value as Record<string, unknown>;
    return typeof code === 'string' && typeof name === 'string' ? { code, name } : null;
  }

  private termsFrom({ course, difficulty, physics }: Message): Terms | null {
    if (typeof course !== 'string' || !this.rules.allows(course) || !whole(difficulty, DIFFICULTIES.length) || !whole(physics, this.rules.physics)) return null;
    return { course, difficulty, physics };
  }
}
