import { writeSketch } from '../editor/sketchFile';
import type { CourseSpec } from '../game/courses';
import { chooseFiles, readFile, saveFile } from '../game/files';
import type { OwnCourse } from '../game/ownCourses';
import { addOwn, dropOwn, duplicateOwn, findOwn, openOwn, ownCourses, ownSpec, plainOval } from '../game/ownCourses';
import { marksOf } from '../game/marks';
import type { Plan } from '../game/modes';
import { formatTime } from '../game/records';
import type { Settings } from '../game/settings';
import { GHOSTS } from '../game/settings';
import type { Buttons } from '../input/inputManager';
import { RULES } from '../physics/rules';
import { DIFFICULTIES } from '../race/difficulty';
import { drawModel, fitCanvas, lengthOf, modelOf } from './courseArt';
import { recordFacts } from './courseFacts';
import './courses.css';
import type { CourseActions } from './courseSelect';
import './generator.css';
import type { MenuRow } from './menu';
import { Menu } from './menu';
import { hex } from './shipCard';

/** Terminación de los archivos de pista. Por dentro son JSON. */
const EXTENSION = '.course.json';
const TURN_RATE = 0.22;
const SWEEP = 0.7;
const EMPTY = { name: 'My Courses', neon: 0x3cffc8, about: 'Courses you make yourself: start from a generated one and change whatever you like' } as const;

export interface OwnActions extends CourseActions {
  readonly edit: (id: string) => void;
  /** Al generador, para sacar de él una pista nueva. */
  readonly generate: () => void;
}

/** list: las pistas · course: qué hacer con una · fresh: de dónde sale una nueva · sure: antes de borrar */
type Page = 'list' | 'course' | 'fresh' | 'sure';
const TITLES: Readonly<Record<Page, string>> = { list: 'My Courses', course: '', fresh: 'New Course', sure: 'Delete it?' };

/** Las pistas propias: correrlas, editarlas, copiarlas y pasarlas a un archivo. */
export class OwnScreen {
  private readonly root = document.createElement('div');
  private readonly model = document.createElement('canvas');
  private readonly name = document.createElement('h1');
  private readonly about = document.createElement('p');
  private readonly facts = document.createElement('dl');
  private readonly title = document.createElement('h2');
  private readonly notice = document.createElement('p');
  private readonly holder = document.createElement('div');
  private menu: Menu;
  private page: Page = 'list';
  /** Las de la lista, por el orden en el que salen, y la que se está mirando. */
  private courses: readonly OwnCourse[] = [];
  private chosen: string | null = null;
  private plan: Plan = { mode: 'race', players: 1 };
  private since = 0;

  constructor(container: HTMLElement, private readonly settings: Settings, private readonly actions: OwnActions) {
    this.menu = new Menu([], actions.sound);
    this.root.className = 'courses generator own';
    this.root.hidden = true;
    this.model.className = 'model';
    this.notice.className = 'said';
    const list = Object.assign(document.createElement('div'), { className: 'list' }), sheet = Object.assign(document.createElement('section'), { className: 'sheet' });
    list.append(this.title, this.holder, this.notice);
    sheet.append(this.name, this.about, this.facts, Object.assign(document.createElement('p'), { className: 'hint', innerHTML: '<span><kbd>A</kbd> Select <kbd class="b">B</kbd> Back <kbd class="key">Start</kbd> Controls</span>' }));
    this.root.append(this.model, list, sheet);
    container.append(this.root);
    // Un archivo de pista también se puede soltar encima.
    this.root.addEventListener('dragover', (event) => event.preventDefault());
    this.root.addEventListener('drop', (event) => {
      event.preventDefault();
      void this.take([...event.dataTransfer?.files ?? []]);
    });
  }

  /** @param chosen la pista de la que se viene, si se viene de alguna: se abre por ella */
  open(plan: Plan, chosen: string | null = null): void {
    this.plan = plan;
    this.root.hidden = false;
    this.notice.textContent = '';
    if (chosen !== null) this.chosen = findOwn(chosen) ? chosen : null;
    this.turnTo(chosen !== null && this.chosen !== null ? 'course' : 'list');
  }
  close(): void { this.root.hidden = true; }

  step(input: Buttons): void {
    const { actions, menu, page } = this;
    if (input.wasPressed('cancel')) {
      actions.sound('move');
      if (page === 'list') actions.back();
      else this.turnTo(page === 'sure' ? 'course' : 'list');
      return;
    }
    if (input.wasPressed('pause')) {
      actions.help();
      return;
    }
    const { focus } = menu;
    menu.handle(input);
    if (this.menu === menu && menu.focus !== focus) this.look();
  }

  private get own(): OwnCourse | null { return this.chosen === null ? null : findOwn(this.chosen); }
  private get ghostSteps(): number { return this.spec ? marksOf(this.spec, RULES[this.settings.physics]).ghosts.best?.steps ?? 0 : 0; }
  private get spec(): CourseSpec | null { return this.own && ownSpec(this.own); }

  private turnTo(page: Page): void {
    this.page = page;
    this.courses = ownCourses();
    this.menu = new Menu(this.rowsOf(page), this.actions.sound);
    this.menu.element.addEventListener('pointermove', () => this.look());
    this.holder.replaceChildren(this.menu.element);
    // Al volver a la lista, en la que se estaba.
    if (page === 'list') this.menu.reset(Math.max(0, this.courses.findIndex(({ id }) => id === this.chosen)));
    this.look();
    this.refresh();
  }

  /** En la lista, la pista que se señala es la que se ve. */
  private look(): void {
    if (this.page !== 'list') return;
    const id = this.courses[this.menu.focus]?.id ?? this.chosen ?? this.courses[0]?.id ?? null;
    if (id === this.chosen) return;
    this.chosen = id;
    this.refresh();
  }

  private rowsOf(page: Page): MenuRow[] {
    const { settings, actions } = this, back = (to: Page): MenuRow => ({ label: 'Back', accept: () => this.turnTo(to) });
    switch (page) {
      case 'course': return [
        { label: 'Race this course', accept: () => { const { spec } = this; if (spec) actions.race(spec); } },
        { label: 'Edit', accept: () => { if (this.chosen) actions.edit(this.chosen); } },
        {
          label: 'Rivals', value: () => DIFFICULTIES[settings.difficulty].name, hidden: () => this.plan.mode === 'trial',
          change: (d) => {
            settings.difficulty = (settings.difficulty + d + DIFFICULTIES.length) % DIFFICULTIES.length;
            actions.changed();
            this.refresh();
          },
        },
        {
          label: 'Ghost', value: () => (settings.ghost === 0 ? formatTime(this.ghostSteps) : GHOSTS[1]), hidden: () => this.plan.mode !== 'trial' || this.ghostSteps === 0,
          change: () => {
            settings.ghost = 1 - settings.ghost;
            actions.changed();
          },
        },
        { label: 'Make a copy', accept: () => this.copy() },
        { label: 'Save to a file', accept: () => this.store(), note: () => 'To keep it safe, or to share it' },
        { label: 'Delete', accept: () => this.turnTo('sure') },
        back('list'),
      ];
      case 'sure': return [
        { label: 'Keep it', accept: () => this.turnTo('course') },
        { label: 'Delete it', accept: () => this.drop(), note: () => 'With its records. It cannot be undone' },
      ];
      case 'fresh': return [
        { label: 'From the generator', accept: actions.generate, note: () => 'Ask for what you want and press Edit this course' },
        { label: 'From a plain oval', accept: () => this.begin(), note: () => 'Four corners and nothing else' },
        back('list'),
      ];
      default: return [
        ...this.courses.map(({ id, sketch }): MenuRow => ({ label: sketch.name, accept: () => { this.chosen = id; this.turnTo('course'); } })),
        { label: 'New course', accept: () => this.turnTo('fresh') },
        { label: 'Open a file', accept: () => this.browse(), note: () => 'Or drop it here' },
        { label: 'Back', accept: actions.back },
      ];
    }
  }

  private say(text: string): void { this.notice.textContent = text; }

  private begin(): void {
    const taken = new Set(ownCourses().map(({ sketch }) => sketch.name));
    let n = 1;
    while (taken.has(`Course ${n}`)) n++;
    this.enter(addOwn(plainOval(`Course ${n}`), null));
  }
  /** A editar una pista recién creada. */
  private enter(id: string | null): void {
    if (id) this.actions.edit(id);
    else this.say('There is no room for more courses: delete one first');
  }

  private copy(): void {
    const { own } = this, id = own && duplicateOwn(own);
    if (!id) {
      this.say('There is no room for more courses: delete one first');
      return;
    }
    this.chosen = id;
    this.turnTo('course');
    this.say('This is the copy');
  }

  private store(): void {
    const { own } = this;
    if (!own) return;
    const file = `${own.sketch.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'course'}${EXTENSION}`;
    saveFile(file, writeSketch(own.sketch));
    this.say(`Saved as ${file}, in your downloads`);
  }

  private drop(): void {
    if (this.chosen) dropOwn(this.chosen);
    this.chosen = null;
    this.turnTo('list');
    this.say('Deleted');
  }

  private browse(): void {
    if (!chooseFiles('.json', (files) => void this.take(files))) this.say('The browser only opens files with the mouse or the keyboard');
  }

  /** Guarda con las demás las pistas de unos archivos. */
  private async take(files: readonly File[]): Promise<void> {
    let last: string | null = null, problem = '';
    for (const file of files) {
      const text = await readFile(file), opened = text === null ? { problem: 'That file is not a course' } : openOwn(text);
      if ('id' in opened) last = opened.id;
      else problem = files.length > 1 ? `${file.name}: ${opened.problem}` : opened.problem;
    }
    if (this.root.hidden) return;
    if (last) {
      this.chosen = last;
      this.turnTo('course');
    }
    this.say(problem || (files.length > 1 ? `${files.length} courses added` : 'Added to your courses'));
  }

  private refresh(): void {
    const { page, plan, settings, own } = this, course = page === 'fresh' ? null : this.spec, { name, about, neon } = course ?? EMPTY;
    this.title.textContent = page === 'course' ? name : TITLES[page];
    this.title.classList.toggle('long', this.title.textContent.length > 16);
    this.root.style.setProperty('--neon', hex(neon));
    this.root.style.setProperty('--sky', hex(course?.theme.skyHorizon ?? 0x10203a));
    this.name.textContent = name;
    this.about.textContent = about;
    const facts: Array<readonly [string, string]> = [];
    if (course && own) {
      facts.push(['Length', lengthOf(course)], ...recordFacts(course, settings, plan.mode));
      facts.push(['Test pilots', own.kmh === null ? 'Did not finish' : `${Math.round(own.kmh)} km/h`]);
    }
    this.facts.replaceChildren(...facts.map(([label, value]) => {
      const pair = document.createElement('div');
      pair.append(Object.assign(document.createElement('dt'), { textContent: label }), Object.assign(document.createElement('dd'), { textContent: value }));
      return pair;
    }));
    this.model.hidden = course === null;
    this.menu.refresh();
    this.since = performance.now() / 1000;
  }

  /** Una llamada por fotograma. */
  draw(seconds: number): void {
    const { spec, model } = this;
    if (!spec || model.hidden) return;
    fitCanvas(model);
    const shown = Math.min(1, (seconds - this.since) / SWEEP);
    drawModel(model, modelOf(spec), 0.5 + seconds * TURN_RATE, spec.neon, 1 - (1 - shown) ** 2);
  }
}
