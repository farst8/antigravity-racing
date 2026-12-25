import { canShare, copyText, shareText } from '../game/copyText';
import type { CourseSpec } from '../game/courses';
import { findCourse } from '../game/courses';
import type { Online, OnlineStep } from '../game/online';
import { cleanRoomCode, isRoomCode } from '../game/online';
import { PHYSICS } from '../game/settings';
import type { Buttons } from '../input/inputManager';
import { clamp } from '../math/vec3';
import { ROOM_CODE_LENGTH } from '../net/meeting';
import type { NetPilot, Room, Whereabouts } from '../net/room';
import { cleanName } from '../net/room';
import { DIFFICULTIES } from '../race/difficulty';
import { shipAt } from '../shipyard/fleet';
import { CodeEntry } from './codeEntry';
import { drawModel, fitCanvas, lengthOf, modelOf } from './courseArt';
import './courses.css';
import './cup.css';
import { LineEntry } from './lineEntry';
import { Menu } from './menu';
import './online.css';
import type { Paints } from './shipCard';
import { hex } from './shipCard';
import { byTouch } from './touchMode';
import { typeBox } from './typeBox';

export interface OnlineActions {
  /** Al menú principal. */
  readonly back: () => void;
  /** De la sala, a elegir otra nave, a ajustar la que se lleva o a elegir otra pista. */
  readonly ships: () => void;
  readonly setup: () => void;
  readonly courses: () => void;
  readonly help: () => void;
  readonly sound: (sound: 'move' | 'accept') => void;
}

const TURN_RATE = 0.22;
/** Segundos que tarda en trazarse la maqueta al cambiar de pista. */
const SWEEP = 0.7;
/** Cada cuánto se pone al día lo que tarda un mensaje, en segundos. */
const PING_EVERY = 1;
/** Cuánto se nota la distancia, por lo que tarda un mensaje en llegar, en ms. */
const DISTANCES: ReadonlyArray<readonly [ms: number, text: string]> = [[45, 'very good'], [90, 'good'], [150, 'fair'], [Infinity, 'poor: the other ship will jump about']];

const TITLES: Record<OnlineStep, string> = {
  start: 'Race a friend', host: 'Your room code', seek: 'Looking for room', offer: 'Invite with a text', answer: 'Answer an invitation', room: '',
};
/** Qué hay que hacer en cada paso. */
const STEPS: Record<OnlineStep, readonly string[]> = {
  start: [
    'One of you creates a room and sends its code to the other, on WhatsApp or however you like. The other one types it, and that is all.',
  ],
  host: ['Send it to your friend, who has to choose “Join with a code”. Leave this screen open until they arrive.'],
  seek: ['Your friend’s game has to be waiting on the screen that shows the code.'],
  offer: ['Copy the invitation and send it to your friend.', 'They paste it into their game and get an answer for you.', 'Paste their answer here.'],
  answer: ['Paste the invitation you were sent.', 'Copy the answer and send it back.', 'When your friend pastes it, you are both in.'],
  room: [],
};
/** Por dónde van a hablarse, y qué se puede llegar a saber del otro. */
const DIRECTLY = 'There is no server: your two devices talk to each other directly. Because of that, each of you could find out the other one’s IP address.';
const BY_BRIDGE = 'Your two devices talk to each other directly, so each of you could find out the other one’s IP address. If your networks refuse that, a small bridge passes the race along.';
const PASTE_HELP = 'The browser will not let the game read it. Press Ctrl+V, or ⌘V on a Mac';
const PLACES: Record<Whereabouts, string> = { room: 'Not ready yet', ship: 'Choosing', race: 'Racing' };

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), { className, textContent: text });

const cleanAddress = (text: string): string => text.replace(/[^\d.]/g, '').slice(0, 15);

/** La ficha de un jugador de la sala. */
class PilotCard {
  readonly element = make('article', 'pilot');
  private readonly picture = make('div', 'picture');
  private readonly name = make('h3');
  private readonly ship = make('p', 'ship');
  private readonly state = make('p', 'state');
  private drawn = '';

  constructor(private readonly paints: Paints, private readonly portrait: (ship: number, livery: number) => HTMLCanvasElement) {
    this.element.append(this.picture, this.name, this.ship, this.state);
  }

  show(name: string, pilot: NetPilot | null, state: string, ready: boolean): void {
    this.name.textContent = name;
    this.state.textContent = state;
    this.element.classList.toggle('ready', ready);
    if (!pilot) return;
    const { ship, livery, engine } = pilot, key = `${ship}.${livery}`;
    this.ship.textContent = `${shipAt(ship).name}, engine ${Math.round(engine * 100)}% top speed`;
    this.element.style.setProperty('--paint', hex(this.paints.of({ ship, livery }).accent));
    if (key === this.drawn) return;
    this.drawn = key;
    this.picture.replaceChildren(this.portrait(ship, livery));
  }
}

/** Quedar con alguien para correr a distancia, y la sala en la que se está con él. */
export class OnlineScreen {
  private readonly root = make('div', 'courses cup online');
  private readonly heading = make('h2', '', 'Online');
  private readonly menus: Record<OnlineStep, Menu>;
  private readonly version = make('p', 'version');
  /** Antes de encontrarse: qué hay que hacer, y el código o el texto que hay que pasar. */
  private readonly meeting = make('section', 'meeting');
  private readonly title = make('h1');
  private readonly steps = make('ol', 'steps');
  private readonly code = make('p', 'room-code');
  private readonly letter = make('p', 'letter');
  private readonly notice = make('p', 'news');
  /** Ya en la sala. */
  private readonly lounge = make('section', 'lounge');
  private readonly cards: readonly [PilotCard, PilotCard];
  private readonly link = make('p', 'link');
  private readonly model = make('canvas', 'model');
  private readonly course = make('h1');
  private readonly facts = make('dl');
  private readonly entry: CodeEntry;
  /** Lo que se escribe a mano: el nombre y la dirección privada. */
  private readonly name: LineEntry;
  private readonly address: LineEntry;
  private shown = '';
  private since = 0;
  private nextPing = 0;

  /** @param portrait retrato de una nave pintada; @param change cambia lo que decide quien ha creado la sala: el nivel de los rivales o las físicas */
  constructor(container: HTMLElement, private readonly online: Online, paints: Paints, portrait: (ship: number, livery: number) => HTMLCanvasElement, change: (key: 'difficulty' | 'physics', to: number) => void, private readonly actions: OnlineActions) {
    const { sound } = actions, guest = (): boolean => !this.online.room?.host, ready = (): boolean => this.online.room?.ready ?? false;
    const back = { label: 'Cancel', accept: () => this.leave() }, term = (key: 'difficulty' | 'physics'): number => this.online.room?.terms[key] ?? 0;
    this.entry = new CodeEntry({ done: (code) => online.join(code), cancel: () => this.refresh(), sound }, { length: ROOM_CODE_LENGTH, clean: cleanRoomCode, whole: isRoomCode });
    this.name = new LineEntry({ title: 'Your name', clean: cleanName, done: (name) => online.rename(name), changed: () => this.refresh() });
    this.address = new LineEntry({ title: 'Private address', clean: cleanAddress, done: (address) => online.setAddress(address), changed: () => this.refresh(), blank: true });
    this.menus = {
      start: new Menu([
        { label: 'Create a room', accept: () => online.create(), note: () => 'You get a code to send' },
        { label: 'Join with a code', accept: () => { this.entry.open(); this.refresh(); }, note: () => 'Type the one you were sent' },
        { label: 'Invite with a text', accept: () => void online.offer(), note: () => 'Slower, for when codes do not work' },
        { label: 'Answer an invitation', accept: () => void online.answer(null), note: () => 'You were sent a text that starts with AGR' },
        { label: 'Your name', accept: () => this.name.open(online.name), note: () => (this.name.editing ? this.name.shown : online.name || 'Not set') },
        { label: 'Private address', accept: () => this.address.open(online.address), note: () => (this.address.editing ? this.address.shown : online.address || 'Only if you both use Tailscale or similar') },
        { label: 'Back', accept: () => this.leave() },
      ], sound),
      host: new Menu([{ label: 'Send the code', accept: () => void shareText(online.code), hidden: () => !canShare() }, { label: 'Copy the code', accept: () => this.copy(online.code) }, back], sound),
      seek: new Menu([back], sound),
      offer: new Menu([
        { label: 'Send the invitation', accept: () => void shareText(online.letter), hidden: () => !online.letter || !canShare() },
        { label: 'Copy the invitation', accept: () => this.copy(online.letter), hidden: () => !online.letter },
        { label: 'Paste their answer', accept: () => void this.paste(), hidden: () => !online.letter },
        back,
      ], sound),
      answer: new Menu([
        { label: 'Paste the invitation', accept: () => void this.paste(), hidden: () => online.letter !== '' },
        { label: 'Send the answer', accept: () => void shareText(online.letter), hidden: () => !online.letter || !canShare() },
        { label: 'Copy the answer', accept: () => this.copy(online.letter), hidden: () => !online.letter },
        back,
      ], sound),
      room: new Menu([
        { label: 'Ready to race', accept: () => online.room?.setReady(true), hidden: ready, note: () => 'It starts when you both are' },
        { label: 'Wait, not ready', accept: () => online.room?.setReady(false), hidden: () => !ready() },
        { label: 'Change ship', accept: actions.ships },
        { label: 'Set up your ship', accept: actions.setup },
        { label: 'Change course', accept: actions.courses, hidden: guest },
        { label: 'Rivals', value: () => DIFFICULTIES[term('difficulty')].name, change: (d) => change('difficulty', (term('difficulty') + d + DIFFICULTIES.length) % DIFFICULTIES.length), hidden: guest },
        { label: 'Physics', value: () => PHYSICS[term('physics')], change: (d) => change('physics', (term('physics') + d + PHYSICS.length) % PHYSICS.length), hidden: guest },
        { label: 'Leave the room', accept: () => this.leave() },
      ], sound),
    };
    this.cards = [new PilotCard(paints, portrait), new PilotCard(paints, portrait)];
    this.root.hidden = true;
    const list = make('div', 'list'), pilots = make('div', 'pilots'), sheet = make('div', 'terms');
    list.append(this.heading, ...Object.values(this.menus).map(({ element }) => element), this.version);
    this.meeting.append(this.title, this.code, this.entry.element, this.steps, this.letter, this.notice);
    pilots.append(...this.cards.map(({ element }) => element));
    sheet.append(this.course, this.facts);
    this.lounge.append(pilots, this.link, sheet);
    this.root.append(this.model, list, this.meeting, this.lounge);
    container.append(this.root);
    window.addEventListener('paste', (event) => {
      const text = event.clipboardData?.getData('text') ?? '';
      if (this.root.hidden || this.entry.editing) return;
      if (this.address.editing) this.address.open(cleanAddress(text));
      else if (this.name.editing || !online.paste(text)) return;
      event.preventDefault();
      sound('accept');
    });
  }

  open(): void {
    this.root.hidden = false;
    this.shown = '';
    this.refresh();
    this.menus[this.online.step].reset();
  }

  close(): void {
    for (const line of [this.name, this.address]) if (line.editing) line.close();
    this.root.hidden = true;
  }

  step(input: Buttons): void {
    const { online, entry, actions } = this, line = [this.name, this.address].find(({ editing }) => editing);
    online.watch();
    if (entry.editing) entry.step(input);
    else if (line) line.step(input);
    else if (input.wasPressed('cancel')) {
      actions.sound('move');
      this.leave();
    } else if (input.wasPressed('pause')) actions.help();
    else this.menus[online.step].handle(input);
  }

  /** Un paso atrás: de la sala o de la espera, al principio; del principio, al menú. */
  private leave(): void {
    if (this.online.step === 'start') this.actions.back();
    else this.online.back();
  }

  private copy(text: string): void {
    void copyText(text).then((copied) => { this.notice.textContent = copied ? 'Copied: now paste it in a message' : 'The browser does not allow copying: write it down'; });
  }

  /** Lee el portapapeles, si el navegador deja. */
  private async paste(): Promise<void> {
    try {
      if (!this.online.paste(await navigator.clipboard.readText())) this.notice.textContent = 'There is nothing useful in what you copied';
    } catch {
      if (byTouch()) this.pasteByHand();
      else this.notice.textContent = PASTE_HELP;
    }
  }

  /** En un teléfono no hay Ctrl+V: se pega en una casilla. */
  private pasteByHand(): void {
    typeBox({ title: 'Paste it here', value: '', clean: (text) => text, valid: (text) => text !== '', cancel: () => undefined, done: (text) => { if (!this.online.paste(text)) this.notice.textContent = 'There is nothing useful in what you copied'; } });
  }

  /** Lleva a la pantalla cómo está todo. */
  refresh(): void {
    if (this.root.hidden) return;
    const { online, menus } = this, { step, room } = online, typing = this.entry.editing;
    // Con el texto ya hecho salen filas nuevas: se empieza por la primera.
    const now = online.letter ? `${step}.ready` : step;
    if (this.root.dataset.step !== now) {
      this.root.dataset.step = now;
      if (step !== 'start') this.entry.show('');
      menus[step].reset();
    }
    for (const [key, { element }] of Object.entries(menus)) element.hidden = key !== step;
    menus[step].refresh();
    this.version.textContent = `Version ${online.version}. You both need the same one`;
    this.meeting.hidden = room !== null;
    this.lounge.hidden = room === null;
    this.model.hidden = room === null;
    if (room) {
      this.showRoom(room);
      return;
    }
    this.root.style.setProperty('--neon', '#3cffc8');
    this.root.style.setProperty('--sky', '#10203a');
    this.title.textContent = typing ? 'Type the room code' : TITLES[step];
    this.steps.replaceChildren(...(typing ? ['Six letters and numbers. You can also paste it.'] : step === 'start' ? [...STEPS.start, online.bridge ? BY_BRIDGE : DIRECTLY] : STEPS[step]).map((text) => make('li', '', text)));
    this.steps.classList.toggle('numbered', step === 'offer' || step === 'answer');
    this.entry.element.hidden = !typing;
    this.code.hidden = step !== 'host' && step !== 'seek';
    this.code.textContent = online.code;
    this.letter.hidden = !online.letter;
    this.letter.textContent = online.letter;
    this.notice.textContent = online.notice || (step === 'host' ? 'Waiting for your friend…' : step === 'seek' ? 'Looking for them…' : '');
  }

  private showRoom(room: Room): void {
    const { me, other, terms, host, ready, otherIsReady, otherName, where } = room, course = this.courseOf(room), [mine, theirs] = this.cards;
    this.root.style.setProperty('--neon', hex(course.neon));
    this.root.style.setProperty('--sky', hex(course.theme.skyHorizon));
    mine.show(me.name ? `${me.name} (you)` : 'You', me, ready ? 'Ready' : PLACES.room, ready);
    theirs.show(otherName, other, otherIsReady ? 'Ready' : PLACES[where], otherIsReady);
    this.course.textContent = course.name;
    const facts: ReadonlyArray<readonly [string, string]> = [
      ['Length', lengthOf(course)], ['Rivals', DIFFICULTIES[terms.difficulty].name], ['Physics', PHYSICS[terms.physics]], ...(course.code ? [['Course code', course.code] as const] : []), ...(host ? [] : [['Chosen by', otherName] as const]),
    ];
    this.facts.replaceChildren(...facts.map(([label, value]) => {
      const pair = make('div');
      pair.append(make('dt', '', label), make('dd', '', value));
      return pair;
    }));
    if (course.id === this.shown) return;
    this.shown = course.id;
    this.since = performance.now() / 1000;
  }

  private courseOf(room: Room): CourseSpec { return findCourse(room.terms.course); }

  /** Una llamada por fotograma. */
  draw(seconds: number): void {
    const { model, online: { room } } = this;
    if (!room) return;
    if (seconds > this.nextPing) {
      this.nextPing = seconds + PING_EVERY;
      const { delay } = room, [, text] = DISTANCES.find(([ms]) => delay < ms) ?? DISTANCES[DISTANCES.length - 1];
      const how = room.link.bridged ? 'Connected through the bridge' : 'Connected directly';
      this.link.textContent = delay > 0 ? `${how}. ${Math.max(1, Math.round(delay))} ms away, ${text}` : how;
    }
    fitCanvas(model);
    const course = this.courseOf(room), shown = clamp((seconds - this.since) / SWEEP, 0, 1);
    drawModel(model, modelOf(course), 0.5 + seconds * TURN_RATE, course.neon, 1 - (1 - shown) ** 2);
  }
}
