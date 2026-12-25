import { copyText } from '../game/copyText';
import type { CourseSpec } from '../game/courses';
import { TRAIT_NAMES, generatedCourse, wishNames } from '../game/generatedCourses';
import type { GeneratorLog } from '../game/generatorLog';
import { WISHES } from '../game/generatorLog';
import { marksOf } from '../game/marks';
import type { Plan } from '../game/modes';
import { formatTime } from '../game/records';
import type { Settings } from '../game/settings';
import { GHOSTS } from '../game/settings';
import type { TraitKey } from '../generator/traits';
import { TRAITS, TRAIT_ROWS } from '../generator/traits';
import type { Buttons } from '../input/inputManager';
import { RULES } from '../physics/rules';
import { CodeEntry } from './codeEntry';
import { drawModel, fitCanvas, lengthOf, modelOf } from './courseArt';
import { recordFacts } from './courseFacts';
import './courses.css';
import type { CourseActions } from './courseSelect';
import './generator.css';
import type { MenuRow } from './menu';
import { Menu } from './menu';
import { rivalsRow } from './rivalsRow';
import { hex } from './shipCard';

const TURN_RATE = 0.22;
/** Segundos que tarda en trazarse la maqueta de una pista nueva. */
const SWEEP = 0.9;
/** Segundos que se espera, tras cambiar un parámetro, para sacar otra pista: así se pasa por varios valores sin tirones. */
const PAUSE = 0.28;

/** Y, desde el generador, seguir con la pista en el editor. */
export interface GeneratorActions extends CourseActions {
  readonly edit: (course: CourseSpec) => void;
  /** Se ha cambiado con quién se corre (rivalsRow.ts). */
  readonly planned: (plan: Plan) => void;
}

/** Taller de pistas: saca una nueva cada vez, o la de un código, y la enseña girando antes de correrla. */
export class GeneratorScreen {
  private readonly root = document.createElement('div');
  private readonly model = document.createElement('canvas');
  private readonly name = document.createElement('h1');
  private readonly about = document.createElement('p');
  private readonly facts = document.createElement('dl');
  private readonly title = document.createElement('h2');
  private readonly menu: Menu;
  /** Los parámetros, en otra página. */
  private readonly wishes: Menu;
  private choosing = false;
  /** Cuándo se ha cambiado un parámetro por última vez; 0 si la pista que se ve ya cuenta con él. */
  private changedAt = 0;
  private readonly entry: CodeEntry;
  private plan: Plan = { mode: 'race', players: 1 };
  private since = 0;
  /** Lo que se dice bajo «Copy the code» tras copiarlo. */
  private copied = '';

  constructor(container: HTMLElement, private readonly log: GeneratorLog, private readonly settings: Settings, private readonly actions: GeneratorActions) {
    const race = (): void => { this.settle(); actions.race(this.course); }, renew = (): void => { log.draw(); this.refresh(); };
    const wish = (key: TraitKey): MenuRow => ({
      label: TRAIT_NAMES[key].label, accept: renew,
      value: () => { const want = WISHES[key][log.wants[key]], at = (TRAITS[key] as readonly unknown[]).indexOf(want); return at >= 0 ? TRAIT_NAMES[key].values[at] : 'Any'; },
      change: (d) => {
        const count = WISHES[key].length;
        log.wants[key] = (log.wants[key] + d + count) % count;
        this.changedAt = performance.now() / 1000;
      },
    });
    const rivals = rivalsRow(settings, () => this.plan, (plan) => {
      this.plan = plan;
      actions.planned(plan);
      this.refresh(false);
    }, race);
    this.menu = new Menu([
      { label: 'Race this course', accept: race },
      { label: 'New course', accept: renew },
      { label: 'Edit this course', accept: () => { this.settle(); actions.edit(this.course); }, note: () => 'Makes it yours, to change it as you like' },
      { label: 'Settings', accept: () => this.turnTo(true), note: () => (log.asked === 0 ? 'Layout, length, jumps, leap bands, boosts, energy…' : wishNames(log.wish)) },
      { label: 'Enter a code', accept: () => this.edit(), note: () => 'Every code is a course, always the same one' },
      { label: 'Copy the code', accept: () => void this.copy(), note: () => this.copied },
      {
        label: 'Raced before', hidden: () => log.raced.length === 0,
        value: () => { const at = log.raced.indexOf(log.code), total = log.raced.length; return at < 0 ? `${total} ${total === 1 ? 'course' : 'courses'}` : `${at + 1} of ${total}`; },
        change: (d) => {
          const { raced } = log, at = raced.indexOf(log.code);
          this.show(raced[at < 0 ? (d > 0 ? 0 : raced.length - 1) : (at + d + raced.length) % raced.length]);
        },
        accept: race,
      },
      rivals,
      {
        label: 'Ghost', value: () => (settings.ghost === 0 ? formatTime(this.ghostSteps) : GHOSTS[1]), hidden: () => this.plan.mode !== 'trial' || this.plan.making === true || this.ghostSteps === 0, accept: race,
        change: () => {
          settings.ghost = 1 - settings.ghost;
          actions.changed();
          this.refresh(false);
        },
      },
      { label: 'Back', accept: actions.back },
    ], actions.sound);
    this.wishes = new Menu([
      { label: 'Done', accept: () => this.turnTo(false) },
      ...TRAIT_ROWS.map(wish),
      { label: 'Another one like this', accept: renew },
      { label: 'Forget all settings', accept: () => { log.forget(); this.changedAt = performance.now() / 1000; this.wishes.refresh(); }, hidden: () => log.asked === 0 },
    ], actions.sound);
    this.wishes.element.classList.add('wishes');
    this.entry = new CodeEntry({ done: (code) => this.show(code), cancel: () => this.refresh(false), wrong: () => { this.about.textContent = 'That code is not a course: check its last two letters'; }, sound: actions.sound });
    this.entry.element.addEventListener('click', () => { if (!this.entry.editing) this.edit(); });
    this.root.className = 'courses generator';
    this.root.hidden = true;
    this.model.className = 'model';
    const list = Object.assign(document.createElement('div'), { className: 'list' }), sheet = Object.assign(document.createElement('section'), { className: 'sheet' });
    list.append(this.title, this.menu.element, this.wishes.element);
    const hint = Object.assign(document.createElement('p'), { className: 'hint', innerHTML: '<span><kbd>A</kbd> Select <kbd class="b">B</kbd> Back <kbd class="key">Start</kbd> Controls</span><span>Type the eight or ten letters, or turn each one with up and down. <kbd>A</kbd> Done <kbd class="b">B</kbd> Cancel</span>' });
    sheet.append(this.name, this.about, this.facts, this.entry.element, hint);
    this.root.append(this.model, list, sheet);
    container.append(this.root);
  }

  open(plan: Plan): void {
    this.plan = plan;
    this.copied = '';
    this.root.hidden = false;
    this.refresh();
    this.turnTo(false);
    this.menu.reset();
  }

  /** Pasa a la página de los parámetros, o vuelve. */
  private turnTo(choosing: boolean): void {
    this.settle();
    this.choosing = choosing;
    this.title.textContent = choosing ? 'Course Settings' : 'Course Generator';
    this.menu.element.hidden = choosing;
    this.wishes.element.hidden = !choosing;
    this.root.classList.toggle('choosing', choosing);
    if (choosing) this.wishes.reset(1);
    else this.menu.refresh();
  }

  /** Si se ha cambiado algún parámetro y la pista que se está viendo no es así, la cambia o saca otra. */
  private settle(): void {
    if (this.changedAt === 0) return;
    this.changedAt = 0;
    const { log } = this, { code } = log;
    log.adapt();
    this.refresh(code !== log.code);
  }

  close(): void {
    if (this.entry.editing) this.entry.show(this.log.code);
    this.settle();
    this.root.hidden = true;
  }

  step(input: Buttons): void {
    const { actions, entry } = this;
    if (entry.editing) entry.step(input);
    else if (input.wasPressed('cancel')) {
      actions.sound('move');
      if (this.choosing) this.turnTo(false);
      else actions.back();
    } else if (input.wasPressed('pause')) actions.help();
    else (this.choosing ? this.wishes : this.menu).handle(input);
  }

  private get course(): CourseSpec { return generatedCourse(this.log.code); }
  private get ghostSteps(): number { return marksOf(this.course, RULES[this.settings.physics]).ghosts.best?.steps ?? 0; }

  private edit(): void {
    this.root.classList.add('typing');
    this.entry.open();
  }

  private async copy(): Promise<void> {
    const { code } = this.log, done = await copyText(code);
    this.copied = done ? `${code} copied: paste it anywhere` : 'The browser does not allow copying';
    this.menu.refresh();
  }

  /** Va a la pista de un código. */
  private show(code: string): void {
    this.log.code = code;
    this.log.save();
    this.refresh();
  }

  /** @param fresh es otra pista: su maqueta se traza desde el principio */
  private refresh(fresh = true): void {
    const { course, plan, settings, log } = this;
    if (fresh) this.copied = '';
    this.root.classList.remove('typing');
    this.root.style.setProperty('--neon', hex(course.neon));
    this.root.style.setProperty('--sky', hex(course.theme.skyHorizon));
    this.name.textContent = course.name;
    this.about.textContent = course.about;
    this.entry.show(log.code);
    const facts: Array<readonly [string, string]> = [['Length', lengthOf(course)], ...recordFacts(course, settings, plan.mode)];
    this.facts.replaceChildren(...facts.map(([label, value]) => {
      const pair = document.createElement('div');
      pair.append(Object.assign(document.createElement('dt'), { textContent: label }), Object.assign(document.createElement('dd'), { textContent: value }));
      return pair;
    }));
    this.menu.refresh();
    this.wishes.refresh();
    if (fresh) this.since = performance.now() / 1000;
  }

  /** Una llamada por fotograma. */
  draw(seconds: number): void {
    if (this.changedAt > 0 && seconds - this.changedAt > PAUSE) this.settle();
    fitCanvas(this.model);
    const { course } = this, shown = Math.min(1, (seconds - this.since) / SWEEP);
    drawModel(this.model, modelOf(course), 0.5 + seconds * TURN_RATE, course.neon, 1 - (1 - shown) ** 2);
  }
}
