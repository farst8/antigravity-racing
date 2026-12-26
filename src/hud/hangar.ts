import type { CourseSpec } from '../game/courses';
import type { Pilot, Settings } from '../game/settings';
import type { Hands } from '../input/hands';
import type { Controller, InputManager } from '../input/inputManager';
import { clamp } from '../math/vec3';
import { computeStats } from '../physics/machine';
import { FLEET, SHIPS } from '../race/roster';
import type { Showroom, Slot } from '../rendering/showroom';
import { designOfShip, isKept, ownShips, shipAt } from '../shipyard/fleet';
import { drawModel, fitCanvas, lengthOf, modelOf } from './courseArt';
import type { Fact } from './courseFacts';
import './hangar.css';
import { Menu } from './menu';
import type { Paints } from './shipCard';
import { ShipCard, hex } from './shipCard';
import { dragToSpin } from './spin';
import { byTouch, isSmall, pointAt, reveal } from './touchMode';

export interface HangarActions {
  /** Todos han elegido nave. */
  readonly chosen: () => void;
  /** Todas están a punto: a correr. */
  readonly ready: () => void;
  /** De elegir nave, a donde se estuviera: casi siempre, el menú principal. */
  readonly leave: () => void;
  /** De prepararla, a la pantalla de la que se venga. */
  readonly back: () => void;
  /** Al astillero, a hacer una nave o a cambiar una propia. */
  readonly build: (ship: number | null) => void;
  readonly help: () => void;
  /** Un jugador ha cambiado algo; `ship` dice si es otra nave. */
  readonly changed: (player: number, ship: boolean) => void;
  readonly sound: (sound: 'move' | 'accept') => void;
}

/** La carrera para la que se prepara la nave. */
export interface Venue {
  readonly course: CourseSpec;
  /** Qué carrera es, si es de una copa. */
  readonly round: string;
  readonly facts: readonly Fact[];
}

/** choose: se elige nave · setup: con la pista ya elegida, se prepara para ella. */
type Purpose = 'choose' | 'setup';
/** grid: eligiendo en la rejilla · tune: preparando la elegida · ready: a la espera del otro jugador. */
type Step = 'grid' | 'tune' | 'ready';
interface Stand {
  readonly pilot: Pilot;
  readonly root: HTMLElement;
  readonly card: ShipCard;
  readonly tune: Menu;
  readonly call: HTMLElement;
  readonly hint: HTMLElement;
  /** Hueco que ocupa su nave. */
  readonly stage: HTMLElement;
  step: Step;
}

/** Columnas de la rejilla, para uno y para dos jugadores, y hasta cuántas casillas valen: si no caben, se estrechan. */
const COLUMNS = [[[30, 5], [60, 6], [Infinity, 7]], [[30, 11], [52, 13], [60, 15], [Infinity, 17]]] as const;
/** En un teléfono, para uno: menos y mayores, que se tocan con el dedo, y la rejilla se desplaza. */
const SMALL_COLUMNS = 4;
/** Con más letras que estas, el nombre va más pequeño para que quepa en la casilla. */
const LONG_NAME = 13;
/** Alto de una nave respecto al lado menor de su hueco. */
const FILL = 1.08;

/** Giro de la maqueta de la pista, y segundos que tarda en trazarse. */
const TURN_RATE = 0.22;
const SWEEP = 0.7;

/** Lo mismo, con una nave propia señalada. */
const EDITABLE = '<kbd class="y gap">Y</kbd> Change it';
const HINTS: Record<Step, string> = {
  grid: '<kbd>A</kbd> Choose <kbd class="b">B</kbd> Back <kbd class="key">LB</kbd><kbd class="key">RB</kbd> Colour <kbd class="key gap">RS</kbd> Rotate <kbd class="key gap">Start</kbd> Controls',
  tune: '<kbd>A</kbd> Ready <kbd class="b">B</kbd> Back <kbd class="key">LB</kbd><kbd class="key">RB</kbd> Colour <kbd class="key gap">RS</kbd> Rotate',
  ready: 'Waiting for the other player <kbd class="b">B</kbd> Change something',
};

/**
 * Las dos pantallas de la nave. En la primera se elige: están todas en una rejilla y, en grande, la que señala cada jugador. La
 * segunda sale antes de cada carrera, con la pista ya elegida, para ajustarle el motor (machine.c, MachineSettings_Update) y el
 * color. No hay ninguna pista cargada detrás, así que aparecen al instante.
 */
export class Hangar {
  private readonly root = document.createElement('div');
  private readonly rack = document.createElement('div');
  /** Las casillas: una por nave, por su número, y la de hacer una nueva. */
  private readonly cells = new Map<number, HTMLButtonElement>();
  private readonly fresh = document.createElement('button');
  /** Las naves de la rejilla, por orden: las de serie y, detrás, las propias. */
  private fleet: readonly number[] = FLEET;
  /** Cambiar la nave propia que se ha señalado. */
  private readonly modify = document.createElement('button');
  /** Se señala la casilla de hacer una nueva. */
  private building = false;
  private readonly stands: readonly Stand[];
  private readonly heading = document.createElement('h2');
  /** La pista para la que se prepara la nave: su maqueta, su nombre y sus datos. */
  private readonly place = document.createElement('section');
  private readonly model = document.createElement('canvas');
  private readonly name = document.createElement('h3');
  private readonly facts = document.createElement('dl');
  private purpose: Purpose = 'choose';
  private venue: Venue | null = null;
  private since = 0;
  private players = 1;
  /** Con qué aspecto está dibujado el retrato de cada nave: el de una propia cambia. */
  private readonly drawn = new Map<number, string>();

  constructor(container: HTMLElement, private readonly showroom: Showroom, settings: Settings, private readonly paints: Paints, private readonly hands: Hands, private readonly actions: HangarActions) {
    this.root.className = 'hangar';
    this.root.hidden = true;
    this.rack.className = 'rack';
    this.modify.className = 'modify';
    this.modify.textContent = 'Change this ship';
    this.modify.tabIndex = -1;
    this.modify.addEventListener('click', () => { if (this.choosing) this.build(this.stands[0].pilot.ship); });
    this.fresh.className = 'cell fresh';
    this.fresh.tabIndex = -1;
    this.fresh.append(Object.assign(document.createElement('i'), { textContent: '+' }), Object.assign(document.createElement('span'), { textContent: 'New ship' }));
    pointAt(this.fresh, { pointed: () => this.building, point: () => { if (this.choosing) this.aim(true); }, choose: () => { if (this.choosing) this.build(null); } });
    this.stock();
    this.stands = settings.pilots.map((pilot, i) => this.stand(pilot, i));
    this.place.className = 'venue';
    this.place.append(this.model, this.name, this.facts);
    this.root.append(showroom.canvas, this.heading, ...this.stands.map(({ root }) => root), this.rack, this.place);
    container.append(this.root);
  }

  private stand(pilot: Pilot, i: number): Stand {
    const { actions, paints } = this, make = (tag: string, className: string): HTMLElement => Object.assign(document.createElement(tag), { className });
    const root = make('section', 'stand'), stage = make('div', 'stage'), bench = make('div', 'bench'), call = make('div', 'call'), hint = make('p', 'hint');
    const card = new ShipCard(paints), who = Object.assign(make('p', 'who'), { textContent: `Player ${i + 1}` });
    const tune = new Menu([
      {
        label: 'Engine', level: () => pilot.engines[pilot.ship], ends: ['Acceleration', 'Top speed'],
        change: (d) => {
          pilot.engines[pilot.ship] = clamp(Math.round((pilot.engines[pilot.ship] + d * 0.1) * 10) / 10, 0, 1);
          this.refresh(i, false);
        },
      },
      {
        label: 'Colour', value: () => paints.names[pilot.livery], change: (d) => this.repaint(i, d),
        chip: () => {
          const { hull, hullLight, accent } = paints.of(pilot);
          return `linear-gradient(100deg, ${hex(hull)} 46%, ${hex(hullLight)} 46% 70%, ${hex(accent)} 70%)`;
        },
      },
      { label: 'Race', accept: () => this.advance(i), hidden: () => this.players > 1 },
      { label: 'Ready', accept: () => this.advance(i), hidden: () => this.players === 1 },
    ], actions.sound, () => this.advance(i));
    bench.append(tune.element);
    dragToSpin(stage, this.showroom, i);
    root.append(stage, who, card.element, bench, hint, call);
    if (i === 0) root.append(this.modify);
    return { pilot, root, card, tune, call, hint, stage, step: 'grid' };
  }

  /** El ratón solo elige cuando juega uno: a dos no se sabría de quién es. */
  private get choosing(): boolean { return this.players === 1 && this.purpose === 'choose' && this.stands[0].step === 'grid'; }

  /** Pone en la rejilla las naves que haya ahora: las propias van y vienen. */
  private stock(): void {
    this.fleet = [...FLEET, ...ownShips()];
    for (const [ship, cell] of this.cells) {
      if (this.fleet.includes(ship)) continue;
      cell.remove();
      this.cells.delete(ship);
      this.drawn.delete(ship);
    }
    for (const ship of this.fleet) {
      const cell = this.cells.get(ship) ?? this.cellOf(ship);
      cell.style.setProperty('--tint', hex(this.paints.of({ ship, livery: 0 }).accent));
      const label = cell.lastElementChild as HTMLElement, { name } = shipAt(ship);
      label.textContent = name;
      label.classList.toggle('long', name.length > LONG_NAME);
    }
    this.rack.replaceChildren(...[...this.cells].sort(([a], [b]) => a - b).map(([, cell]) => cell), this.fresh);
  }

  private cellOf(ship: number): HTMLButtonElement {
    const cell = document.createElement('button');
    cell.className = SHIPS[ship] ? 'cell' : 'cell own';
    cell.tabIndex = -1;
    cell.append(document.createElement('span'));
    pointAt(cell, { pointed: () => !this.building && this.stands[0].pilot.ship === ship, point: () => { if (this.choosing) this.pick(0, ship); }, choose: () => { if (this.choosing) this.advance(0); } });
    this.cells.set(ship, cell);
    return cell;
  }

  /** Pantalla de elegir nave. @param players cuántos eligen */
  choose(players: number): void {
    this.venue = null;
    this.open('choose', players);
  }

  /** Pantalla de preparar la nave para una carrera. @param players cuántos corren */
  prepare(players: number, venue: Venue): void {
    const { course: { name, neon }, round, facts } = venue;
    this.venue = venue;
    this.since = performance.now() / 1000;
    this.root.style.setProperty('--neon', hex(neon));
    this.name.textContent = name;
    this.facts.replaceChildren(...[...(round ? [['Race', round] as const] : []), ['Length', lengthOf(venue.course)] as const, ...facts].map(([label, value]) => {
      const pair = document.createElement('div');
      pair.append(Object.assign(document.createElement('dt'), { textContent: label }), Object.assign(document.createElement('dd'), { textContent: value }));
      return pair;
    }));
    this.open('setup', players);
  }

  private open(purpose: Purpose, players: number): void {
    this.purpose = purpose;
    this.players = players;
    this.building = false;
    this.stock();
    // El lienzo de las naves lo comparte con el podio.
    this.root.prepend(this.showroom.canvas);
    this.root.hidden = false;
    this.root.dataset.players = String(players);
    this.root.dataset.purpose = purpose;
    this.heading.textContent = purpose === 'choose' ? 'Choose your ship' : 'Set up your ship';
    this.rack.style.setProperty('--columns', String(this.columns));
    this.stands.forEach((stand, i) => {
      stand.root.hidden = i >= players;
      if (i >= players) return;
      this.enter(i, this.first);
      this.refresh(i, true);
    });
    this.layout();
    // En un teléfono la rejilla no cabe entera: se abre por donde está la nave que ya se llevaba.
    if (purpose === 'choose' && players === 1) this.expose(this.cells.get(this.stands[0].pilot.ship));
    this.seat(0);
  }

  close(): void { this.root.hidden = true; }

  /** Lo que hace el botón de seguir, en una pantalla táctil. */
  get verbNow(): string { return this.players > 1 || this.purpose === 'setup' ? '' : this.building ? 'Build' : 'Choose'; }

  /** Paso con el que empieza cada jugador en la pantalla que está puesta. */
  private get first(): Step { return this.purpose === 'choose' ? 'grid' : 'tune'; }
  /** Casillas que se recorren: a dos no se hacen naves, que haría falta la pantalla entera. */
  private get count(): number { return this.fleet.length + (this.players === 1 ? 1 : 0); }
  private get columns(): number {
    if (this.players === 1 && isSmall()) return SMALL_COLUMNS;
    const { count } = this, steps = COLUMNS[this.players - 1];
    return (steps.find(([most]) => count <= most) ?? steps[steps.length - 1])[1];
  }
  private get playing(): readonly Stand[] { return this.stands.slice(0, this.players); }

  /** Un paso: cada uno mueve lo suyo, y a dos, quien aún no tiene sitio lo coge pulsando un botón. */
  step(input: InputManager): void {
    this.showroom.step();
    if (this.players === 1) {
      this.handle(0, input.all);
      return;
    }
    const { hands, actions } = this, eager = input.devices.filter((d) => !hands.holds(d) && (d.wasPressed('accept') || d.wasPressed('pause')));
    for (let i = 0; i < this.players; i++) {
      const device = hands.of(i);
      if (device) this.handle(i, device);
      // Ya se ha pasado a otra pantalla.
      if (this.root.hidden) return;
    }
    if (!hands.of(0) && input.devices.some((d) => !hands.holds(d) && d.wasPressed('cancel'))) {
      this.leave();
      return;
    }
    for (const device of eager) {
      const place = this.playing.findIndex((_, i) => !hands.of(i));
      if (place < 0) break;
      hands.give(place, device);
      actions.sound('accept');
    }
    this.seat(input.unknownPads);
  }

  private handle(player: number, buttons: Controller): void {
    const { actions, stands } = this, { step, tune, pilot } = stands[player];
    this.showroom.turn(player, buttons.look.x, buttons.look.y);
    if (buttons.wasPressed('cancel')) {
      actions.sound('move');
      if (step === 'ready') this.enter(player, this.first);
      // Al elegir, el segundo solo deja su sitio; con la pista delante, cualquiera de los dos vuelve atrás.
      else if (player === 0 || step === 'tune') this.leave();
      else this.hands.give(player, null);
      return;
    }
    if (buttons.wasPressed('pause')) {
      actions.help();
      return;
    }
    if (step === 'ready') return;
    const paint = Number(buttons.wasPressed('strafeRight')) - Number(buttons.wasPressed('strafeLeft'));
    if (paint !== 0) {
      this.repaint(player, paint);
      actions.sound('move');
    }
    if (step === 'tune') {
      tune.handle(buttons);
      return;
    }
    const { columns, count, fleet } = this, at = this.building ? fleet.length : Math.max(0, fleet.indexOf(pilot.ship)), rows = Math.ceil(count / columns), row = Math.floor(at / columns), column = at % columns;
    const across = Number(buttons.wasPressed('menuRight')) - Number(buttons.wasPressed('menuLeft'));
    const down = Number(buttons.wasPressed('menuDown')) - Number(buttons.wasPressed('menuUp'));
    const next = across !== 0 ? (at + across + count) % count : down !== 0 ? Math.min(count - 1, ((row + down + rows) % rows) * columns + column) : at;
    if (next === fleet.length) this.aim(true);
    else if (next !== at) this.pick(player, fleet[next]);
    if (this.players === 1 && buttons.wasPressed('tryOut') && !this.building && designOfShip(pilot.ship)) this.build(pilot.ship);
    else if (buttons.wasPressed('accept')) {
      if (this.building) this.build(null);
      else this.advance(player);
    }
  }

  private pick(player: number, ship: number): void {
    const { pilot } = this.stands[player], returning = this.building;
    this.aim(false);
    if (ship === pilot.ship) {
      if (returning) this.actions.sound('move');
      return;
    }
    pilot.ship = ship;
    pilot.livery = 0; // Cada nave se estrena con su pintura de fábrica.
    this.actions.sound('move');
    this.refresh(player, true);
    this.expose(this.cells.get(ship));
  }

  private expose(cell: HTMLElement | undefined): void { if (cell) reveal(cell); }

  /** Señala la casilla de hacer una nave, o deja de señalarla. */
  private aim(building: boolean): void {
    if (building === this.building) return;
    this.building = building;
    if (building) {
      this.actions.sound('move');
      this.expose(this.fresh);
    }
    this.point();
  }

  private build(ship: number | null): void {
    this.actions.sound('accept');
    this.actions.build(ship);
  }

  private repaint(player: number, direction: number): void {
    const { pilot } = this.stands[player], { names } = this.paints;
    pilot.livery = (pilot.livery + direction + names.length) % names.length;
    this.refresh(player, false);
  }

  private leave(): void {
    if (this.purpose === 'choose') this.actions.leave();
    else this.actions.back();
  }

  /** Un jugador ha terminado; cuando no falta ninguno, se pasa de pantalla. */
  private advance(player: number): void {
    const { actions, purpose } = this, { step } = this.stands[player];
    if (step === 'ready') return;
    this.enter(player, 'ready');
    this.showroom.ignite(player);
    // Las filas del menú ya suenan por su cuenta.
    if (step === 'grid') actions.sound('accept');
    if (!this.playing.every((stand) => stand.step === 'ready')) return;
    if (purpose === 'choose') actions.chosen();
    else actions.ready();
  }

  private enter(player: number, step: Step): void {
    const stand = this.stands[player];
    stand.step = step;
    stand.root.dataset.step = step;
    stand.hint.innerHTML = HINTS[step];
    if (step === 'tune') stand.tune.reset(0);
  }

  /** Lleva a la pantalla lo elegido por un jugador. @param ship es otra nave */
  private refresh(player: number, ship: boolean): void {
    const { pilot, card, tune } = this.stands[player];
    this.showroom.show(player, { ship: pilot.ship, livery: pilot.livery }, computeStats(shipAt(pilot.ship), pilot.engines[pilot.ship]), ship);
    card.show(pilot);
    tune.refresh();
    if (ship) this.point();
    this.actions.changed(player, ship);
  }

  /** Marca en la rejilla la nave de cada jugador que está eligiendo. */
  private point(): void {
    for (const [ship, cell] of this.cells) this.stands.forEach(({ pilot }, i) => {
      cell.classList.toggle(`p${i + 1}`, i < this.players && !this.building && pilot.ship === ship && (this.players === 1 || this.hands.of(i) !== null));
    });
    this.fresh.classList.toggle('p1', this.building);
    const [{ pilot, step, hint }] = this.stands, own = this.choosing && !this.building && designOfShip(pilot.ship) !== null;
    this.modify.hidden = !own;
    if (step === 'grid') hint.innerHTML = HINTS.grid + (own ? EDITABLE : '');
  }

  /** Quién tiene ya su sitio, y la llamada a quien no. @param unknown mandos enchufados que el navegador no entiende */
  private seat(unknown: number): void {
    let moved = false;
    this.playing.forEach(({ root, call }, i) => {
      const seated = this.players === 1 || this.hands.of(i) !== null;
      moved ||= call.hidden !== seated;
      call.hidden = seated;
      root.classList.toggle('empty', !seated);
      if (seated) return;
      const plea = byTouch() ? `<b>Player ${i + 1}</b><span>Connect a controller to this device</span><small>Each player needs one</small>` : `<b>Player ${i + 1}</b><span>Press <kbd>A</kbd> on your controller</span><small>${unknown > 0 ? 'The browser does not recognise one of the controllers' : 'or Enter, to play with the keyboard'}</small>`;
      if (call.dataset.plea !== plea) call.innerHTML = call.dataset.plea = plea;
    });
    if (moved) this.point();
  }

  /** Dibuja un retrato que falte. Van de uno en uno para no notarse, también mientras se ve la portada. @returns falso si no quedaba ninguno */
  drawPortrait(): boolean {
    for (const ship of this.fleet) {
      const own = designOfShip(ship), look = own ? `${own.code} ${own.name}` : 'stock', cell = this.cells.get(ship);
      if (!cell || !isKept(ship) || this.drawn.get(ship) === look) continue;
      cell.querySelector('canvas')?.remove();
      cell.prepend(this.showroom.portrait(ship));
      this.drawn.set(ship, look);
      return true;
    }
    return false;
  }

  /** Coloca la nave de cada jugador en el hueco que le deja la página. */
  private layout(): readonly Slot[] {
    const width = window.innerWidth, height = window.innerHeight;
    this.showroom.resize(width, height);
    return this.playing.map(({ stage }, i) => {
      const box = stage.getBoundingClientRect(), half = width / this.players;
      return { left: half * i, top: 0, width: half, height, x: box.left + box.width / 2, y: box.top + box.height / 2, size: Math.min(box.width * 0.62, box.height) * FILL };
    });
  }

  /** Una llamada por fotograma. @param t fracción entre el paso anterior (0) y el actual (1) */
  draw(t: number, seconds: number): void {
    this.drawPortrait();
    this.showroom.draw(this.layout(), t, seconds);
    const { venue, model } = this;
    if (!venue) return;
    fitCanvas(model);
    const shown = clamp((seconds - this.since) / SWEEP, 0, 1);
    drawModel(model, modelOf(venue.course), 0.5 + seconds * TURN_RATE, venue.course.neon, 1 - (1 - shown) ** 2);
  }
}
