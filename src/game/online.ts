import { cleanCode } from '../generator/courseCode';
import { findInvite, isAddress } from '../net/invite';
import type { Link } from '../net/link';
import { PeerLink } from '../net/link';
import type { Meeting, Places, Trouble } from '../net/meeting';
import { ROOM_CODE_LENGTH, meet, newRoomCode } from '../net/meeting';
import type { Outlook } from '../net/outlook';
import { REASONS, lookOut } from '../net/outlook';
import type { Match, NetPilot, RoomRules, Terms } from '../net/room';
import { Room, cleanName } from '../net/room';
import { designOfShip } from '../shipyard/fleet';
import type { Pilot } from './settings';

/**
 * start: cómo se quiere quedar · host: con el código puesto, esperando al otro · seek: buscando la sala del otro · offer: invitación escrita, a la espera
 * de la respuesta · answer: respuesta a una invitación escrita · room: conectados.
 */
export type OnlineStep = 'start' | 'host' | 'seek' | 'offer' | 'answer' | 'room';

export interface OnlineNews {
  /** Algo de lo que se enseña es distinto. */
  readonly changed: () => void;
  readonly start: (match: Match) => void;
  readonly go: () => void;
  readonly quit: () => void;
  readonly closed: (reason: string) => void;
}

const NAME_KEY = 'apodo', ADDRESS_KEY = 'direccion-privada';
/** Lo que se espera a los repetidores, y a que aparezca el otro, antes de sugerir otra cosa. */
const RELAYS_MS = 9000;
const NOBODY_MS = 25_000;
/** Una respuesta escrita se puede quedar un buen rato sin leer. */
const LETTER_MS = 15 * 60_000;

/** El código de una sala, tal como se haya escrito. */
export const cleanRoomCode = (text: string): string => cleanCode(text).slice(0, ROOM_CODE_LENGTH);
export const isRoomCode = (text: string): boolean => text.length === ROOM_CODE_LENGTH && cleanRoomCode(text) === text;

/** Quedar con otro jugador y estar con él en una sala. No hay servidor: se encuentran con un código o copiándose un texto, y después hablan directamente. */
export class Online {
  step: OnlineStep = 'start';
  code = '';
  /** El texto que hay que hacer llegar al otro. */
  letter = '';
  /** Lo que va mal, o conviene saber. */
  notice = '';
  room: Room | null = null;
  name = '';
  /**
   * La de este equipo en una red privada (Tailscale y parecidas), para cuando las de casa no se dejan llamar. El navegador no la dice por su cuenta.
   * Solo va en las invitaciones por escrito: con un código, los dos equipos tienen que poder llamarse ya por las direcciones de casa.
   */
  address = '';
  private meeting: Meeting | null = null;
  private link: PeerLink | null = null;
  private since = 0;
  /** Cómo es la red de este equipo, para saber de quién es la culpa si no hay manera de conectar. */
  private outlook: Outlook = 'unknown';
  /** Cambia cada vez que se empieza otra cosa: lo que llegue tarde de la anterior no cuenta. */
  private turn = 0;

  /** @param pilot el jugador de este equipo; @param terms con qué se abre una sala; @param places dónde se queda, si no es en los repetidores públicos */
  constructor(private readonly pilot: Pilot, private readonly terms: () => Terms, private readonly rules: RoomRules, private readonly news: OnlineNews, private readonly places: Places) {
    try {
      this.name = cleanName(localStorage.getItem(NAME_KEY) ?? '');
      this.address = localStorage.getItem(ADDRESS_KEY) ?? '';
    } catch { /* Sin almacenamiento, el nombre y la dirección duran la sesión. */ }
  }

  get version(): string { return this.rules.version; }

  rename(name: string): void {
    this.name = cleanName(name).trim();
    try { localStorage.setItem(NAME_KEY, this.name); } catch { /* Sin almacenamiento, el nombre dura la sesión. */ }
    this.refreshPilot();
    this.news.changed();
  }

  /** @param address vacía, para dejar de usarla */
  setAddress(address: string): void {
    if (address && !isAddress(address)) {
      this.say('That is not an address: it is four numbers, like 100.64.0.5');
      return;
    }
    this.address = address;
    try { localStorage.setItem(ADDRESS_KEY, address); } catch { /* Sin almacenamiento, dura la sesión. */ }
    this.say('');
  }

  /** Cuenta al otro con qué se va a correr aquí. */
  refreshPilot(): void { this.room?.setPilot(this.me); }

  private get me(): NetPilot { const { name, pilot: { ship, livery, engines } } = this; return { name, ship, livery, engine: engines[ship], design: designOfShip(ship) ?? undefined }; }

  create(): void { this.meetAt(newRoomCode(), true); }
  join(code: string): void { this.meetAt(code, false); }

  private meetAt(code: string, host: boolean): void {
    this.drop();
    this.code = code;
    this.go(host ? 'host' : 'seek');
    const { turn } = this;
    this.look();
    try {
      this.meeting = meet(code, host, (what) => { if (turn === this.turn) this.say(this.explain(what)); }, this.places);
    } catch (error) {
      console.error('The room could not be opened:', error);
      this.say('This browser cannot use room codes. Invite with a text message instead');
      return;
    }
    this.meeting.link.then((link) => this.enter(link, host, turn), (error: unknown) => {
      if (turn !== this.turn) return;
      console.error('No connection:', error);
      this.back(this.explain('refused'));
    });
  }

  /** Hay un puente por el que correr aunque las dos redes no se dejen llamar. */
  get bridge(): boolean { return Boolean(this.places.bridge); }

  /** Mira cómo es la red de este equipo, sin esperar a que haga falta. */
  private look(): void { void lookOut().then((outlook) => { this.outlook = outlook; }); }

  private explain(what: Trouble): string {
    const { outlook } = this;
    if (what === 'full') return 'There are already two players in that room. Create another one';
    // Desde una red así no va a salir: se dice cuanto antes, aunque se siga probando.
    if (what === 'searching' && (this.bridge || outlook === 'open' || outlook === 'unknown')) return 'You found each other. Trying to connect…';
    return `You found each other, but you cannot connect. ${REASONS[outlook]}`;
  }

  /** Quien invita por escrito. */
  async offer(): Promise<void> {
    const link = this.open('offer'), { turn } = this;
    await this.write(turn, () => link.invite());
    link.ready.then(() => this.enter(link, true, turn), () => this.failed(turn));
  }

  /** Quien ha recibido una invitación por escrito. Sin ella todavía, solo abre la pantalla donde se pega. */
  async answer(invite: string | null): Promise<void> {
    const link = this.open('answer'), { turn } = this;
    if (!invite) return;
    await this.write(turn, () => link.reply(invite, LETTER_MS));
    link.ready.then(() => this.enter(link, false, turn), () => this.failed(turn));
  }

  private open(step: 'offer' | 'answer'): PeerLink {
    this.drop();
    this.go(step);
    this.look();
    return this.link = new PeerLink(this.address);
  }

  private async write(turn: number, ask: () => Promise<string>): Promise<void> {
    this.say('One moment…');
    try {
      const letter = await ask();
      if (turn !== this.turn) return;
      this.letter = letter;
      this.say('');
    } catch (error) {
      if (turn !== this.turn) return;
      console.error('The text could not be prepared:', error);
      this.back('That text did not work. Start again with a new invitation');
    }
  }

  private failed(turn: number): void { if (turn === this.turn) this.back(`The connection could not be made. ${REASONS[this.outlook]}`); }

  /** Algo pegado: una invitación, una respuesta o un código, cada cosa donde toca. @returns falso si no sirve para nada aquí */
  paste(text: string): boolean {
    const { step, link, letter } = this, invite = findInvite('offer', text), reply = findInvite('answer', text), code = cleanRoomCode(text);
    if (invite && (step === 'start' || (step === 'answer' && !letter))) void this.answer(invite);
    else if (reply && step === 'offer' && link && letter) {
      const { turn } = this;
      this.say('Connecting…');
      link.accept(reply).catch((error: unknown) => {
        console.error('The answer was not accepted:', error);
        if (turn === this.turn) this.say('That answer is not for this invitation');
      });
    } else if (step === 'start' && text.trim().length === ROOM_CODE_LENGTH && isRoomCode(code)) this.join(code);
    else return false;
    return true;
  }

  /** Una llamada por fotograma mientras se espera. */
  watch(): void {
    if (this.notice || (this.step !== 'host' && this.step !== 'seek')) return;
    const waited = performance.now() - this.since;
    if (waited > RELAYS_MS && !this.meeting?.reachable) this.say('The public relays do not answer from here. Go back and invite with a text message');
    else if (waited > NOBODY_MS && this.step === 'seek') this.say('Nobody there yet. Check the code, and that the other game is still waiting');
  }

  /** Se deja lo que se estuviera haciendo, sala incluida. */
  back(notice = ''): void {
    this.drop();
    this.go('start');
    if (notice) this.say(notice);
  }

  private enter(link: Link, host: boolean, turn: number): void {
    if (turn !== this.turn) {
      link.close();
      return;
    }
    // La conexión ya es de la sala: no hay que cortarla al dejar de buscar.
    this.meeting = null;
    this.link = null;
    this.go('room');
    const { news } = this;
    this.room = new Room(link, host, this.me, this.terms(), this.rules, {
      ...news,
      closed: (reason) => {
        this.room = null;
        this.back(reason);
        news.closed(reason);
      },
    });
    news.changed();
  }

  private drop(): void {
    this.meeting?.cancel();
    this.link?.close();
    this.room?.leave();
    this.meeting = this.link = this.room = null;
  }

  private go(step: OnlineStep): void {
    this.turn++;
    this.step = step;
    this.letter = this.notice = '';
    this.since = performance.now();
    this.news.changed();
  }

  private say(notice: string): void {
    this.notice = notice;
    this.news.changed();
  }
}
