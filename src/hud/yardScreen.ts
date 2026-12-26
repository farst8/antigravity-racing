import { canShare, copyText, shareText } from '../game/copyText';
import type { Settings } from '../game/settings';
import type { Controller } from '../input/inputManager';
import { computeStats } from '../physics/machine';
import type { Showroom } from '../rendering/showroom';
import type { Blueprint, Rated } from '../shipyard/blueprint';
import { BALLASTS, DESIGN_LENGTH, NAME_ROOM, POINTS, cleanDesign, cleanShipName, dryWeight, hasExtra, isSound, kilosOf, readDesign, spacedDesign, spent, weightOf } from '../shipyard/blueprint';
import { CORE_KILOS, EXTRAS } from '../shipyard/catalogue';
import type { Slot } from '../shipyard/catalogue';
import { MODELS, randomName, randomPlan } from '../shipyard/drafts';
import { DRAFT, MOST_OWN_SHIPS, SAMPLE, addShip, designOfShip, dropShip, freshName, keepShip, ownShips, planFrom, planOf, pose, shipAt } from '../shipyard/fleet';
import { CodeEntry } from './codeEntry';
import './hangar.css';
import { LineEntry } from './lineEntry';
import type { Paints } from './shipCard';
import { ShipCard } from './shipCard';
import { dragToSpin } from './spin';
import type { Tab } from './yard/benchTabs';
import { benchTabs } from './yard/benchTabs';
import type { BoardLine } from './yard/pickBoard';
import { PickBoard } from './yard/pickBoard';
import './yard/yard.css';

export interface YardActions {
  /** A la pantalla de la que se venga. @param ship la nave con la que se ha estado, si es de las guardadas */
  readonly leave: (ship: number | null) => void;
  readonly tryOut: (ship: number) => void;
  /** El motor de la nave es otro, y suena distinto. */
  readonly engine: (ship: number) => void;
  /** Una nave propia ya no está. */
  readonly dropped: (ship: number) => void;
  readonly help: () => void;
  readonly sound: (sound: 'move' | 'accept') => void;
}

/** fleet: las que hay · fresh: de qué modelo sale una nueva · code: escribiendo el de otra · ship: qué hacer con una · sure: antes de borrarla · bench: montándola. */
type Page = 'fleet' | 'fresh' | 'code' | 'ship' | 'sure' | 'bench';
const TITLES: Readonly<Record<Page, string>> = { fleet: 'My Ships', fresh: 'Pick one to start from', code: 'Enter a code', ship: '', sure: 'Delete it?', bench: 'Ship Builder' };
const FULL = `There is only room for ${MOST_OWN_SHIPS} ships: delete one first`;

/** Las partes del peso, en el orden en el que se dibujan. */
const LOADS = [['core', 'Pilot and reactor'], ['nose', 'Front'], ['hull', 'Rear'], ['cockpit', 'Cockpit'], ['wings', 'Wings'], ['fins', 'Tail'], ['engines', 'Engines'], ['extras', 'Extras'], ['ballast', 'Ballast']] as const;
type Load = (typeof LOADS)[number][0];
function loadOf(plan: Blueprint, load: Load): number {
  if (load === 'core') return CORE_KILOS;
  if (load === 'extras') return EXTRAS.reduce((sum, { kilos }, i) => sum + (hasExtra(plan, i) ? kilos : 0), 0);
  if (load === 'ballast') return dryWeight(plan) * BALLASTS[plan.ballast];
  return kilosOf(plan, load satisfies Slot);
}

/** Un código, solo o con el nombre de su nave delante, que es como se comparte: «Falconet: ABCD EFGH…». */
export function readShared(text: string): { readonly name: string; readonly code: string } {
  // Copiado con el resto de un mensaje, delante puede llevar la hora y quién lo manda: el nombre es solo lo que hay entre los dos últimos cortes.
  const cut = text.lastIndexOf(':');
  return { name: cut < 0 ? '' : cleanShipName(text.slice(0, cut).split(/[:\]\n]/).at(-1) ?? '').trim(), code: cleanDesign(text.slice(cut + 1)) };
}
export const writeShared = (code: string, name: string): string => `${name}: ${spacedDesign(code)}`;

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), { className, textContent: text });
const NEVER_UNDONE = 200;
/** Las miniaturas, más de cerca que en la rejilla de elegir nave: aquí importan los detalles. */
const CLOSE = 1.42;

/**
 * El astillero: las naves propias, y el banco en el que se montan combinando piezas. Todo lo que se señala se ve puesto en el acto, en la nave
 * grande y en las miniaturas, y se guarda solo.
 */
export class YardScreen {
  private readonly root = make('div', 'hangar yard');
  private readonly heading = make('h2');
  private readonly stage = make('div', 'stage');
  private readonly stand = make('section', 'stand');
  private readonly card: ShipCard;
  private readonly title = make('h2');
  private readonly about = make('p', 'about');
  private readonly tabs = make('nav', 'tabs');
  private readonly notice = make('p', 'said');
  private readonly loads = make('div', 'loads');
  private readonly weight = make('b');
  private readonly loaded = make('small');
  private readonly pips = make('div', 'pips');
  private readonly points = make('b');
  private readonly tools: Readonly<Record<'undo' | 'try' | 'done', HTMLButtonElement>>;
  private readonly leaving = make('span');
  private readonly board: PickBoard;
  private readonly sections: readonly Tab[];
  private readonly entry: CodeEntry;
  private readonly name: LineEntry;
  private page: Page = 'fleet';
  private tab = 0;
  /** La nave guardada que se mira o se monta. */
  private ship: number | null = null;
  /** Se viene de elegir nave: al terminar se vuelve allí con la nueva. */
  private picking = false;
  /** Modelo que se mira al empezar una, y la que ha salido al azar: está en la lista como las demás, y no cambia hasta que se pide otra o se usa. */
  private model = 0;
  private lucky: Blueprint = randomPlan();
  /** Lo que se está señalando en el banco sin haberlo puesto: se ve, pero la nave no cambia. */
  private trying: Partial<Blueprint> | null = null;
  /** Lo que había antes de cada cambio, y lo que se ha deshecho. */
  private past: Blueprint[] = [];
  private future: Blueprint[] = [];
  /** El nombre que venía con el código que se está escribiendo. */
  private borrowed = '';
  /** Lo que se ve en grande, para no volver a hacer lo mismo. */
  private shown = '';

  constructor(container: HTMLElement, private readonly showroom: Showroom, private readonly settings: Settings, paints: Paints, private readonly actions: YardActions) {
    this.root.hidden = true;
    this.root.dataset.players = '1';
    this.card = new ShipCard(paints);
    this.board = new PickBoard(actions.sound);
    dragToSpin(this.stage, showroom, 0);
    this.sections = benchTabs({
      plan: () => this.plan, change: (next) => this.apply({ ...this.plan, ...next }), tryOn: (next) => this.tryOn(next), refuse: (trait, grade) => this.refuse(trait, grade),
      name: () => (this.name.editing ? this.name.shown : this.plan.name), nameNote: () => (this.name.editing ? 'Enter to finish. With a controller, \u2191\u2193 change the letter and \u2192 adds one' : `Up to ${NAME_ROOM} letters`),
      rename: () => this.name.open(this.plan.name), suggest: () => this.apply({ ...this.plan, name: freshName(randomName()) }), shuffle: (what) => this.shuffle(what),
    });
    this.name = new LineEntry({ title: 'Name of the ship', clean: cleanShipName, done: (name) => this.apply({ ...this.plan, name }), changed: () => this.board.refresh() });
    this.entry = new CodeEntry({ done: (code) => this.receive(code), cancel: () => this.turnTo(this.picking ? 'fresh' : 'fleet'), wrong: () => this.say('That code is not right: one of its letters is different'), sound: actions.sound }, {
      length: DESIGN_LENGTH, whole: (code) => readDesign(code) !== null,
      clean: (text) => {
        const { name, code } = readShared(text);
        if (name) this.borrowed = name;
        return code;
      },
    });
    this.sections.forEach(({ name }, i) => {
      const tab = make('button', '', name);
      tab.tabIndex = -1;
      tab.addEventListener('click', () => { if (i !== this.tab) this.turnTab(i); });
      this.tabs.append(tab);
    });
    this.tools = { undo: this.tool('X', 'x', 'Undo', () => this.undo()), try: this.tool('Y', 'y', 'Test drive', () => this.tryOut()), done: this.tool('B', 'b', '', () => this.back()) };
    this.tools.done.append(this.leaving);
    this.loads.append(...LOADS.map(([load]) => Object.assign(make('i'), { className: load })));
    this.pips.append(...Array.from({ length: POINTS }, () => make('i')));
    const panel = make('section', 'panel'), foot = make('footer'), weigh = make('div', 'measure'), score = make('div', 'measure'), buttons = make('div', 'tools');
    weigh.append(make('span', '', 'Weight'), this.loads, this.weight, this.loaded);
    score.append(make('span', '', 'Points'), this.pips, this.points);
    buttons.append(this.tools.undo, this.tools.try, this.tools.done);
    foot.append(this.notice, weigh, score, buttons);
    panel.append(this.tabs, this.title, this.about, this.entry.element, this.board.element, foot);
    this.stand.append(this.stage, this.card.element, Object.assign(make('p', 'hint'), { innerHTML: '<span><kbd class="key">LB</kbd><kbd class="key">RB</kbd> Section <kbd class="key gap">A</kbd> Fit </span><kbd class="key gap">RS</kbd> Rotate <kbd class="key gap">Start</kbd> Controls' }));
    this.root.append(this.heading, this.stand, panel);
    container.append(this.root);
  }

  private tool(key: string, look: string, text: string, act: () => void): HTMLButtonElement {
    const button = make('button');
    button.tabIndex = -1;
    button.append(make('kbd', look, key), text);
    button.addEventListener('click', act);
    return button;
  }

  /** @param picking se viene de elegir nave: a hacer una nueva o, si se dice cuál, a cambiarla */
  open(picking: boolean, ship: number | null = null): void {
    this.picking = picking;
    this.ship = ship;
    this.model = 0;
    this.show();
    if (picking) this.turnTo(ship === null ? 'fresh' : 'bench');
    else this.turnTo(ownShips().length === 0 ? 'fresh' : 'fleet');
  }

  /** De vuelta de la prueba en pista, donde se estaba. */
  resume(): void {
    this.show();
    this.look(true);
    this.refresh();
  }

  private show(): void {
    // El lienzo de las naves lo comparte con el hangar y con el podio.
    this.root.prepend(this.showroom.canvas);
    this.root.hidden = false;
    this.shown = '';
  }

  close(): void {
    this.root.hidden = true;
    if (this.name.editing) this.name.close();
  }

  /** El plano de lo que se está viendo. */
  private get plan(): Blueprint {
    const own = this.page !== 'fresh' && this.page !== 'code' && this.ship !== null ? planOf(this.ship) : null;
    return own ?? (this.model < MODELS.length ? MODELS[this.model] : this.lucky);
  }

  /** El que se enseña: con la pieza que se esté señalando. */
  private get seen(): Blueprint { return this.trying ? { ...this.plan, ...this.trying } : this.plan; }

  private tryOn(next: Partial<Blueprint> | null): void {
    this.trying = next;
    this.look(false);
    this.refresh();
  }

  private turnTo(page: Page): void {
    this.page = page;
    this.trying = null;
    this.root.dataset.page = page;
    this.say('');
    if (page === 'fleet' && (this.ship === null || !planOf(this.ship))) this.ship = ownShips()[0] ?? null;
    if (page === 'bench') {
      this.past = [];
      this.future = [];
      this.turnTab(0);
    } else {
      this.root.removeAttribute('data-toggles');
      this.showroom.face(0, false);
      this.board.show(this.linesOf(page));
    }
    if (page === 'code') {
      this.borrowed = '';
      this.entry.show('');
      this.entry.open();
    }
    this.look(false);
    this.refresh();
  }

  private linesOf(page: Page): BoardLine[] {
    const { actions } = this, code: BoardLine = { kind: 'action', label: 'Enter a code', note: () => 'Somebody else\u2019s ship, or one of yours from another device', accept: () => this.turnTo('code') };
    switch (page) {
      case 'fleet': {
        const ships = ownShips(), full = ships.length >= MOST_OWN_SHIPS;
        return [
          {
            kind: 'grid', label: 'ship', sign: '+', choices: () => [...ships.map((ship) => ({ label: shipAt(ship).name, detail: `${shipAt(ship).weight} kg` })), ...(full ? [] : [{ label: 'New ship' }])],
            value: () => (this.ship === null ? ships.length : ships.indexOf(this.ship)), choose: (i) => { this.ship = ships[i] ?? null; this.look(true); },
            sample: (i) => (ships[i] === undefined ? null : planOf(ships[i])), accept: () => this.turnTo(this.ship === null ? 'fresh' : 'ship'),
          },
          ...(full ? [] : [code]),
        ];
      }
      case 'fresh': return [
        {
          kind: 'grid', label: 'model', choices: () => [...MODELS.map(({ name }) => ({ label: name })), { label: 'Surprise me' }], value: () => this.model,
          choose: (i) => { this.model = i; this.look(true); this.refresh(); },
          sample: (i) => MODELS[i] ?? this.lucky, accept: () => this.begin(this.plan),
        },
        { kind: 'action', label: 'Another surprise', hidden: () => this.model !== MODELS.length, accept: () => { this.lucky = randomPlan(); this.look(true); this.board.refresh(); } },
        ...(this.picking ? [code] : []),
      ];
      case 'ship': return [
        { kind: 'action', label: 'Change it', accept: () => this.turnTo('bench') },
        { kind: 'action', label: 'Test drive', note: () => 'On your own, with boost from the start', accept: () => this.tryOut() },
        { kind: 'action', label: canShare() ? 'Share its code' : 'Copy its code', note: () => { const own = this.own; return own ? spacedDesign(own.code) : ''; }, accept: () => this.share() },
        { kind: 'action', label: 'Make a copy', accept: () => this.begin(this.plan) },
        { kind: 'action', label: 'Delete', accept: () => this.turnTo('sure') },
      ];
      case 'sure': return [
        { kind: 'action', label: 'Keep it', accept: () => this.turnTo('ship') },
        {
          kind: 'action', label: 'Delete it', note: () => 'It cannot be undone, but its code would bring it back', accept: () => {
            const { ship } = this;
            if (ship === null) return;
            dropShip(ship);
            this.ship = null;
            actions.dropped(ship);
            this.turnTo('fleet');
          },
        },
      ];
      default: return [];
    }
  }

  private get own(): { readonly code: string; readonly name: string } | null { return this.ship === null ? null : designOfShip(this.ship); }

  /** Una nave nueva a partir de un plano, y al banco con ella. */
  private begin(plan: Blueprint): void {
    const ship = addShip({ ...plan, name: freshName(plan.name) });
    if (ship === null) {
      this.say(FULL);
      return;
    }
    if (plan === this.lucky) this.lucky = randomPlan();
    this.ship = ship;
    this.turnTo('bench');
  }

  /** Ha llegado una nave por su código. */
  private receive(code: string): void {
    const plan = planFrom(code, this.borrowed || randomName()), ship = plan && addShip({ ...plan, name: freshName(plan.name) });
    if (ship === null) {
      this.turnTo(this.picking ? 'fresh' : 'fleet');
      this.say(FULL);
      return;
    }
    this.ship = ship;
    this.turnTo(this.picking ? 'bench' : 'ship');
  }

  private share(): void {
    const { own } = this;
    if (!own) return;
    const text = writeShared(own.code, own.name);
    if (canShare()) void shareText(text);
    else void copyText(text).then((copied) => this.say(copied ? 'Copied: paste it wherever you like' : `This browser does not allow copying. Its code is ${spacedDesign(own.code)}`));
  }

  private say(text: string): void { this.notice.textContent = text; }

  /** Abre una sección del banco. */
  private turnTab(tab: number): void {
    this.tab = tab;
    if (this.trying) this.tryOn(null);
    const { rear = false, lines } = this.sections[tab];
    if (this.name.editing) this.name.close();
    this.say('');
    this.root.dataset.tab = this.sections[tab].name;
    this.root.toggleAttribute('data-toggles', this.sections[tab].slot === 'extras');
    this.board.show(lines);
    this.showroom.face(0, rear);
    this.refresh();
    this.tabs.children[tab].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /** Cambia la nave que hay en el banco, y la guarda. */
  private apply(next: Blueprint, trace = true): void {
    const { plan, ship } = this;
    if (ship === null || !isSound(next)) return;
    this.trying = null;
    if (trace) {
      this.past = [...this.past.slice(1 - NEVER_UNDONE), plan];
      this.future = [];
    }
    if (!keepShip(ship, next)) this.say('This browser cannot save your ships: copy its code before you leave');
    else this.say('');
    if (next.engines !== plan.engines || next.engineSize !== plan.engineSize) this.actions.engine(ship);
    this.look(false);
    this.refresh();
  }

  private undo(): void { this.rewind(this.past, this.future); }
  private rewind(from: Blueprint[], to: Blueprint[]): void {
    const back = this.page === 'bench' ? from.pop() : undefined;
    if (!back) return;
    to.push(this.plan);
    this.actions.sound('move');
    this.apply(back, false);
    this.board.home();
    this.board.refresh();
  }

  /** El azar cambia solo lo que se le pide; las características no las toca. */
  private shuffle(what: 'parts' | 'paint' | 'all'): void {
    const { plan } = this, fresh = randomPlan(), { pattern, paint, second, trim, glass, finish, flame, body, boost, grip } = fresh, { number, name } = plan;
    if (what === 'paint') this.apply({ ...plan, pattern, paint, second, trim, glass, finish, flame });
    else if (what === 'all') this.apply({ ...fresh, number, name, body, boost, grip });
    else this.apply({ ...fresh, number, name, body: plan.body, boost: plan.boost, grip: plan.grip, ballast: plan.ballast, pattern: plan.pattern, paint: plan.paint, second: plan.second, trim: plan.trim, glass: plan.glass, finish: plan.finish, emblem: plan.emblem, flame: plan.flame });
  }

  /** No llegan los puntos para esa letra. */
  private refuse(trait: Rated, grade: number): void {
    const missing = spent({ ...this.plan, [trait]: grade }) - POINTS;
    this.say(`Not enough points: that takes ${missing} more. Lower something else first`);
  }

  private tryOut(): void {
    if (this.ship === null || (this.page !== 'bench' && this.page !== 'ship')) return;
    if (this.trying) this.tryOn(null);
    this.board.home();
    this.actions.tryOut(this.ship);
  }

  private back(): void {
    const { page, picking, actions } = this;
    actions.sound('move');
    if (page === 'bench' && !picking) this.turnTo('ship');
    else if (page === 'bench') actions.leave(this.ship);
    else if (page === 'sure') this.turnTo('ship');
    else if (page === 'ship' || (page === 'fresh' && !picking && ownShips().length > 0)) this.turnTo('fleet');
    else actions.leave(null);
  }

  step(input: Controller): void {
    const { showroom, entry, name, page } = this;
    showroom.turn(0, input.look.x, input.look.y);
    showroom.step();
    if (name.editing) {
      name.step(input);
      return;
    }
    if (entry.editing) {
      entry.step(input);
      return;
    }
    // Con el dedo, el código se escribe en su propia casilla; al dejarla, se vuelve.
    if (input.wasPressed('cancel')) this.back();
    else if (input.wasPressed('pause')) this.actions.help();
    else if (page === 'bench') {
      const turn = Number(input.wasPressed('next')) - Number(input.wasPressed('previous')), { length } = this.sections;
      if (turn !== 0) {
        this.actions.sound('move');
        this.turnTab((this.tab + turn + length) % length);
      } else if (input.wasPressed('undo')) this.undo();
      else if (input.wasPressed('redo')) this.rewind(this.future, this.past);
      else if (input.wasPressed('tryOut')) this.tryOut();
      else this.board.handle(input);
    } else if (input.wasPressed('tryOut')) this.tryOut();
    else this.board.handle(input);
  }

  /** Lleva a la vista grande la nave que toca. @param entrance es otra: entra como en el hangar */
  private look(entrance: boolean): void {
    const { seen } = this, saved = this.page !== 'fresh' && this.page !== 'code' && this.ship !== null && !this.trying;
    if (!saved) pose(seen, DRAFT);
    const ship = saved && this.ship !== null ? this.ship : DRAFT, { code, name } = designOfShip(ship) ?? { code: '', name: '' }, key = `${ship} ${code} ${name}`;
    if (key === this.shown) return;
    const first = this.shown === '';
    this.shown = key;
    const { engines } = this.settings.pilots[0];
    this.showroom.show(0, { ship, livery: 0 }, computeStats(shipAt(ship), engines[ship]), entrance || first);
    this.card.show({ ship, livery: 0, view: 0, engines });
  }

  private refresh(): void {
    const { page, seen: plan } = this, bench = page === 'bench', section = this.sections[this.tab], fresh = page === 'fresh' ? (this.model < MODELS.length ? MODELS[this.model].about : 'Put together at random. Ask for another if it is not your style') : '';
    this.heading.textContent = 'Ship Builder';
    this.title.textContent = bench ? '' : page === 'ship' ? plan.name : TITLES[page];
    this.about.textContent = bench ? section.about(plan) : page === 'fleet' ? 'They wait for you with the rest, wherever you choose a ship' : page === 'code' ? `${DESIGN_LENGTH} letters and numbers. You can paste the whole message` : fresh;
    [...this.tabs.children].forEach((tab, i) => tab.classList.toggle('lit', i === this.tab));
    const weight = weightOf(plan), used = spent(plan), lit = section.slot;
    [...this.loads.children].forEach((bar, i) => {
      const [load, name] = LOADS[i], kilos = loadOf(plan, load);
      // Aligerada, el lastre no ocupa: encoge lo demás.
      (bar as HTMLElement).style.flexGrow = String(Math.max(0, kilos));
      bar.classList.toggle('lit', bench && load === lit);
      if (load === lit) this.loaded.textContent = bench ? `${name}: ${kilos < 0 ? '\u2212' : ''}${Math.abs(Math.round(kilos))} kg` : '';
    });
    if (!lit) this.loaded.textContent = '';
    this.loads.style.setProperty('--full', String(weight));
    this.weight.textContent = `${weight} kg`;
    [...this.pips.children].forEach((pip, i) => pip.classList.toggle('on', i < used));
    this.points.textContent = `${used} of ${POINTS}`;
    this.tools.undo.disabled = this.past.length === 0;
    this.leaving.textContent = bench ? 'Done' : 'Back';
    this.board.refresh();
  }

  /** Una llamada por fotograma. @param t fracción entre el paso anterior (0) y el actual (1) */
  draw(t: number, seconds: number): void {
    const { showroom, stage, board } = this, width = window.innerWidth, height = window.innerHeight;
    showroom.resize(width, height);
    board.drawNext((plan, shot) => {
      pose(plan, SAMPLE);
      return showroom.portrait(SAMPLE, 0, { zoom: CLOSE, ...shot });
    });
    const box = stage.getBoundingClientRect();
    showroom.draw([{ left: 0, top: 0, width, height, x: box.left + box.width / 2, y: box.top + box.height / 2, size: Math.min(box.width * 0.62, box.height) * 1.08 }], t, seconds);
  }
}
