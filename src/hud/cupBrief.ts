import type { Championship } from '../game/championship';
import type { CourseSpec } from '../game/courses';
import { findCourse } from '../game/courses';
import { kindOf } from '../game/cups';
import type { Settings } from '../game/settings';
import type { Buttons } from '../input/inputManager';
import { clamp } from '../math/vec3';
import { pilotName } from '../race/roster';
import { drawModel, fitCanvas, lengthOf, modelOf } from './courseArt';
import { recordFacts } from './courseFacts';
import './courses.css';
import { paintCrest } from './crests';
import './cup.css';
import { Menu } from './menu';
import { hex } from './shipCard';
import { shipIcons } from './shipIcon';
import { ordinal } from './signs';

export interface CupActions {
  /** A preparar la nave para la carrera que toca. */
  readonly race: () => void;
  /** Al menú principal: la copa queda guardada. */
  readonly back: () => void;
  readonly help: () => void;
  readonly sound: (sound: 'move' | 'accept') => void;
}

const TURN_RATE = 0.22;
/** Segundos que tarda en trazarse la maqueta al abrir la pantalla. */
const SWEEP = 0.9;

/** Entre carrera y carrera del campeonato: las seis pistas con lo hecho hasta ahora y, en grande, la que toca. */
export class CupBrief {
  private readonly root = document.createElement('div');
  private readonly model = document.createElement('canvas');
  private readonly crest = document.createElement('canvas');
  private readonly heading = document.createElement('h2');
  private readonly rounds = document.createElement('ol');
  private readonly name = document.createElement('h1');
  private readonly about = document.createElement('p');
  private readonly facts = document.createElement('dl');
  private readonly menu: Menu;
  private cup: Championship | null = null;
  private since = 0;

  constructor(container: HTMLElement, private readonly settings: Settings, private readonly actions: CupActions) {
    this.menu = new Menu([
      { label: 'Next race', accept: actions.race },
      { label: 'Main menu', accept: actions.back, note: () => 'Your cup is saved: carry on from this race' },
    ], actions.sound);
    this.root.className = 'courses cup';
    this.root.hidden = true;
    this.model.className = 'model';
    const list = Object.assign(document.createElement('div'), { className: 'list' }), sheet = Object.assign(document.createElement('section'), { className: 'sheet' });
    const hint = Object.assign(document.createElement('p'), { className: 'hint', innerHTML: '<kbd>A</kbd> Set up your ship <kbd class="b">B</kbd> Menu <kbd class="key">Start</kbd> Controls' });
    const head = document.createElement('header');
    head.append(this.crest, this.heading);
    list.append(head, this.rounds);
    sheet.append(this.name, this.about, this.facts, this.menu.element, hint);
    this.root.append(this.model, list, sheet);
    container.append(this.root);
  }

  /** @param cup el campeonato, que va por la carrera que se anuncia */
  open(cup: Championship): void {
    this.cup = cup;
    this.root.hidden = false;
    this.since = performance.now() / 1000;
    const { course, settings } = this, { players, round, history, spares } = cup;
    this.root.style.setProperty('--neon', hex(course.neon));
    this.root.style.setProperty('--sky', hex(course.theme.skyHorizon));
    this.heading.textContent = cup.cup.name;
    paintCrest(this.crest, kindOf(cup.cup));
    this.rounds.replaceChildren(...cup.cup.courses.map((id, i) => {
      const spec = findCourse(id), entry = document.createElement('li');
      entry.className = i === round ? 'entry lit' : i < round ? 'entry run' : 'entry';
      entry.style.setProperty('--neon', hex(spec.neon));
      const places = (history[i] ?? []).map((place, player) => {
        const text = place > 0 ? ordinal(place) : 'Out';
        return Object.assign(document.createElement('b'), { textContent: text, className: `p${player + 1}${place > 0 && place <= 3 ? ` medal${place}` : ''}` });
      });
      entry.append(Object.assign(document.createElement('i'), { textContent: String(i + 1) }), Object.assign(document.createElement('span'), { textContent: spec.name }), ...places);
      return entry;
    }));
    this.name.textContent = course.name;
    this.about.textContent = course.about;
    const facts: Array<readonly [string, string]> = [['Length', lengthOf(course)], ...recordFacts(course, settings, null)];
    if (round > 0) for (const { id, rank, points } of cup.table().filter((row) => row.id < players)) facts.push([players > 1 ? pilotName(id, players) : 'Overall', `${ordinal(rank)}, ${points} points`]);
    this.facts.replaceChildren(...facts.map(([label, value]) => {
      const pair = document.createElement('div');
      pair.append(Object.assign(document.createElement('dt'), { textContent: label }), Object.assign(document.createElement('dd'), { textContent: value }));
      return pair;
    }), Object.assign(document.createElement('div'), { className: 'spares', innerHTML: `<dt>Spare ships</dt><dd>${shipIcons(spares)}</dd>` }));
    this.menu.reset();
  }

  close(): void { this.root.hidden = true; }

  step(input: Buttons): void {
    const { actions } = this;
    if (input.wasPressed('cancel')) {
      actions.sound('move');
      actions.back();
    } else if (input.wasPressed('pause')) actions.help();
    else this.menu.handle(input);
  }

  private get course(): CourseSpec { return findCourse(this.cup?.course ?? null); }

  /** Una llamada por fotograma. */
  draw(seconds: number): void {
    fitCanvas(this.model);
    const { course } = this, shown = clamp((seconds - this.since) / SWEEP, 0, 1);
    drawModel(this.model, modelOf(course), 0.5 + seconds * TURN_RATE, course.neon, 1 - (1 - shown) ** 2);
  }
}
