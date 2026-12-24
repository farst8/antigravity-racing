import { SPARES, markOf } from '../game/championship';
import type { CourseSpec } from '../game/courses';
import { findCourse } from '../game/courses';
import type { Cup, CupKind } from '../game/cups';
import { cupKinds, describeCup, labelOf, needsCartridge, newCup, previewCup } from '../game/cups';
import type { Settings } from '../game/settings';
import type { Buttons } from '../input/inputManager';
import { DIFFICULTIES } from '../race/difficulty';
import { drawModel, fitCanvas, lengthOf, modelOf } from './courseArt';
import './courses.css';
import { courseHeading, paintCrest } from './crests';
import './cup.css';
import type { MenuRow } from './menu';
import { Menu } from './menu';
import { hex } from './shipCard';
import { shipIcons } from './shipIcon';
import { ordinal } from './signs';
import { pointAt } from './touchMode';

export interface CupSelectActions {
  /** A por ella: la copa, con sus pistas ya sorteadas si van al azar. */
  readonly start: (cup: Cup) => void;
  /** Es del original y falta el archivo del cartucho. */
  readonly cartridge: () => void;
  readonly back: () => void;
  readonly help: () => void;
  /** Se ha cambiado el nivel de los rivales. */
  readonly changed: () => void;
  readonly sound: (sound: 'move' | 'accept') => void;
}

const TURN_RATE = 0.3;
/** Segundos que tarda en trazarse cada maqueta, y lo que espera cada una a la anterior. */
const SWEEP = 0.7;
const STAGGER = 0.09;
/** Maquetas que se giran en cada fotograma: son pequeñas y van despacio, así que basta con turnarse. */
const DRAWN_AT_ONCE = 2;
/** Color de una copa de la que aún no se conocen las pistas. */
const UNKNOWN = 0x9aa6c8;

interface Card { readonly root: HTMLElement; readonly model: HTMLCanvasElement; readonly name: HTMLElement; readonly length: HTMLElement; course: CourseSpec | null }

/** Elección de copa, como en el original (course_select.c): los escudos en fila y, debajo, las seis pistas de la que se señala. */
export class CupSelect {
  private readonly root = document.createElement('div');
  private readonly row = document.createElement('div');
  private readonly name = document.createElement('h1');
  private readonly about = document.createElement('p');
  private readonly facts = document.createElement('dl');
  private readonly cards: readonly Card[];
  private readonly menu: Menu;
  private kinds: readonly CupKind[] = [];
  private crests: readonly HTMLElement[] = [];
  private kind: CupKind = 'titan';
  private players: 1 | 2 = 1;
  private since = 0;
  /** Siguiente maqueta que toca mover. */
  private turn = 0;

  constructor(container: HTMLElement, private readonly settings: Settings, private readonly actions: CupSelectActions) {
    const make = (tag: string, className: string): HTMLElement => Object.assign(document.createElement(tag), { className });
    this.root.className = 'courses cups';
    this.root.hidden = true;
    this.row.className = 'crests';
    this.cards = Array.from({ length: 6 }, (_, i): Card => {
      const root = make('li', 'course'), model = document.createElement('canvas'), name = document.createElement('b'), length = document.createElement('span');
      root.append(Object.assign(document.createElement('i'), { textContent: String(i + 1) }), model, name, length);
      return { root, model, name, length, course: null };
    });
    const rivals: MenuRow = {
      label: 'Rivals', value: () => DIFFICULTIES[settings.difficulty].name,
      change: (d) => {
        settings.difficulty = (settings.difficulty + d + DIFFICULTIES.length) % DIFFICULTIES.length;
        actions.changed();
        this.refresh(false);
      },
    };
    this.menu = new Menu([{ label: 'Start this cup', accept: () => this.start() }, rivals], actions.sound, () => this.start());
    const list = make('ol', 'six'), sheet = make('section', 'sheet'), title = make('div', 'about');
    list.append(...this.cards.map(({ root }) => root));
    title.append(this.name, this.about, this.facts);
    sheet.append(title, this.menu.element, Object.assign(make('p', 'hint'), { innerHTML: '<kbd class="key">◂ ▸</kbd> Cup <kbd>A</kbd> Start <kbd class="b">B</kbd> Ship' }));
    this.root.append(courseHeading(), this.row, list, sheet);
    container.append(this.root);
  }

  open(players: 1 | 2): void {
    this.players = players;
    this.kinds = cupKinds();
    if (!this.kinds.includes(this.kind)) this.kind = 'titan';
    this.crests = this.kinds.map((kind) => {
      const button = document.createElement('button'), canvas = document.createElement('canvas');
      button.tabIndex = -1;
      button.ariaLabel = labelOf(kind).name;
      paintCrest(canvas, kind);
      button.append(canvas);
      button.classList.toggle('locked', needsCartridge(kind));
      pointAt(button, { pointed: () => this.kind === kind, point: () => this.select(kind), choose: () => { this.actions.sound('accept'); this.start(); } });
      return button;
    });
    this.row.replaceChildren(...this.crests);
    this.root.hidden = false;
    this.menu.reset();
    this.refresh();
  }

  close(): void { this.root.hidden = true; }

  step(input: Buttons): void {
    const { actions, menu } = this, across = Number(input.wasPressed('menuRight')) - Number(input.wasPressed('menuLeft'));
    if (input.wasPressed('cancel')) {
      actions.sound('move');
      actions.back();
    } else if (input.wasPressed('pause')) actions.help();
    // En la primera fila, izquierda y derecha cambian de copa; en la de los rivales, su nivel.
    else if (across !== 0 && menu.focus === 0) this.select(this.kinds[(this.kinds.indexOf(this.kind) + across + this.kinds.length) % this.kinds.length]);
    else menu.handle(input);
  }

  private start(): void {
    if (needsCartridge(this.kind)) this.actions.cartridge();
    else this.actions.start(newCup(this.kind, Math.random));
  }

  private select(kind: CupKind): void {
    if (kind === this.kind) return;
    this.kind = kind;
    this.actions.sound('move');
    this.refresh();
  }

  /** @param fresh es otra copa: sus maquetas se trazan desde el principio */
  private refresh(fresh = true): void {
    const { kind, settings: { difficulty } } = this, best = this.players === 1 ? markOf(labelOf(kind), difficulty) : null;
    this.crests.forEach((crest, i) => crest.classList.toggle('lit', this.kinds[i] === kind));
    this.name.textContent = labelOf(kind).name;
    this.about.textContent = describeCup(kind);
    const ids = previewCup(kind);
    this.cards.forEach((card, i) => {
      const id = ids[i], course = card.course = id === null ? null : findCourse(id);
      card.root.classList.toggle('unknown', course === null);
      card.root.style.setProperty('--neon', hex(course?.neon ?? UNKNOWN));
      card.name.textContent = course?.name ?? '';
      // Medirla obliga a construirla: se sabe cuando le toca dibujarse.
      card.length.textContent = '';
    });
    const first = this.cards.find(({ course }) => course)?.course ?? null;
    this.root.style.setProperty('--neon', hex(first?.neon ?? UNKNOWN));
    this.root.style.setProperty('--sky', hex(first?.theme.skyHorizon ?? 0x10203a));
    const pair = (label: string, value: string): string => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    this.facts.innerHTML = pair('Players', String(this.players)) + (this.players === 1 ? pair('Your best', best ? `${ordinal(best.rank)}, ${best.points} points` : 'Not finished yet') : '')
      + `<div class="spares"><dt>Spare ships</dt><dd>${shipIcons(SPARES[difficulty])}</dd></div>`;
    this.menu.refresh();
    if (!fresh) return;
    this.since = performance.now() / 1000;
    this.turn = 0;
    for (const { model } of this.cards) model.getContext('2d')?.clearRect(0, 0, model.width, model.height);
  }

  /** Una llamada por fotograma. */
  draw(seconds: number): void {
    const { cards } = this, age = seconds - this.since;
    // Mientras se trazan se mueven todas las que ya han empezado; después se turnan.
    const tracing = age < SWEEP + STAGGER * cards.length, count = tracing ? cards.length : DRAWN_AT_ONCE;
    for (let k = 0; k < count; k++) {
      const i = tracing ? k : this.turn++ % cards.length, { course, model, length } = cards[i], shown = Math.min(1, (age - i * STAGGER) / SWEEP);
      if (!course || shown <= 0) continue;
      const known = length.textContent !== '';
      fitCanvas(model);
      drawModel(model, modelOf(course), 0.5 + i + seconds * TURN_RATE, course.neon, 1 - (1 - shown) ** 2);
      if (known) continue;
      length.textContent = lengthOf(course);
      // La primera vez se construye la pista: de una en una, para que no se note.
      if (tracing) break;
    }
  }
}
