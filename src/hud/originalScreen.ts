import type { CourseSpec } from '../game/courses';
import { chooseFiles } from '../game/files';
import { marksOf } from '../game/marks';
import type { CupKind } from '../game/cups';
import type { Plan } from '../game/modes';
import { CUP_NAMES, PER_CUP, forgetOriginals, importCartridge, originalCourses, originalIndexOf } from '../game/originalCourses';
import { formatTime } from '../game/records';
import type { Settings } from '../game/settings';
import { GHOSTS, SCENERIES, SCENERY_NOTES } from '../game/settings';
import type { Buttons } from '../input/inputManager';
import { RULES } from '../physics/rules';
import { DIFFICULTIES } from '../race/difficulty';
import { drawModel, fitCanvas, lengthOf, modelOf } from './courseArt';
import { recordFacts } from './courseFacts';
import './courses.css';
import { courseHeading, paintCrest } from './crests';
import type { CourseActions } from './courseSelect';
import './generator.css';
import type { MenuRow } from './menu';
import { Menu } from './menu';
import { hex } from './shipCard';

/** Terminaciones con las que se guardan los cartuchos. */
const EXTENSIONS = '.z64,.n64,.v64';
const TURN_RATE = 0.22;
const SWEEP = 0.7;
export const ORIGINALS = { name: 'Original Courses', neon: 0xff5a5a, about: 'The 24 courses of the original, read from your own cartridge file' } as const;
const HOW = 'Choose the F-Zero X file you copied from your cartridge. Only the course layouts are read, and they stay in this browser';

/** empty: aún no hay cartucho · list: las pistas de una copa · sure: antes de olvidarlas */
type Page = 'empty' | 'list' | 'sure';
const TITLES: Readonly<Record<Exclude<Page, 'list'>, string>> = { empty: ORIGINALS.name, sure: 'Forget them?' };
/** Sus copas, por orden. */
const KINDS: readonly CupKind[] = ['jack', 'queen', 'king', 'joker'];

/** Las pistas del cartucho de quien juega: se elige el archivo una vez y, desde entonces, se escogen por copas. */
export class OriginalScreen {
  private readonly root = document.createElement('div');
  private readonly model = document.createElement('canvas');
  private readonly name = document.createElement('h1');
  private readonly about = document.createElement('p');
  private readonly facts = document.createElement('dl');
  private readonly title = document.createElement('h2');
  private readonly heading = courseHeading();
  /** Los escudos de las cuatro copas, encima de las pistas de la elegida. */
  private readonly row = document.createElement('div');
  private readonly crests: readonly HTMLElement[];
  private readonly notice = document.createElement('p');
  private readonly holder = document.createElement('div');
  private menu: Menu;
  private page: Page = 'empty';
  /** La pista que se mira, contando las 24. */
  private index = 0;
  private plan: Plan = { mode: 'race', players: 1 };
  private then: (() => void) | null = null;
  private since = 0;
  /** Se está leyendo un archivo. */
  private reading = false;

  constructor(container: HTMLElement, private readonly settings: Settings, private readonly actions: CourseActions) {
    this.menu = new Menu([], actions.sound);
    this.root.className = 'courses generator original';
    this.root.hidden = true;
    this.model.className = 'model';
    this.notice.className = 'said';
    const list = Object.assign(document.createElement('div'), { className: 'list' }), sheet = Object.assign(document.createElement('section'), { className: 'sheet' });
    this.crests = KINDS.map((kind, cup) => {
      const button = document.createElement('button'), canvas = document.createElement('canvas');
      button.tabIndex = -1;
      button.ariaLabel = CUP_NAMES[cup];
      paintCrest(canvas, kind);
      button.append(canvas);
      button.addEventListener('click', () => { actions.sound('move'); this.turnCup(cup - this.cup); });
      return button;
    });
    this.row.className = 'crests';
    this.row.append(...this.crests);
    list.append(this.heading, this.title, this.row, this.holder, this.notice);
    sheet.append(this.name, this.about, this.facts, Object.assign(document.createElement('p'), { className: 'hint', innerHTML: '<span><kbd>A</kbd> Select <kbd class="key">◂ ▸</kbd> Cup <kbd class="b">B</kbd> Back <kbd class="key">Start</kbd> Controls</span>' }));
    this.root.append(this.model, list, sheet);
    container.append(this.root);
    // El archivo también se puede soltar encima.
    this.root.addEventListener('dragover', (event) => event.preventDefault());
    this.root.addEventListener('drop', (event) => {
      event.preventDefault();
      void this.take([...event.dataTransfer?.files ?? []]);
    });
  }

  /**
   * @param chosen la pista de la que se viene, si se viene de alguna
   * @param then qué hacer en cuanto haya pistas, si se ha venido solo a elegir el archivo
   */
  open(plan: Plan, chosen: string | null = null, then: (() => void) | null = null): void {
    this.plan = plan;
    this.then = then;
    this.root.hidden = false;
    this.notice.textContent = '';
    this.index = originalIndexOf(chosen ?? '') ?? this.index;
    this.turnTo(originalCourses().length > 0 ? 'list' : 'empty');
  }
  close(): void { this.root.hidden = true; }

  step(input: Buttons): void {
    const { actions, menu, page } = this;
    if (input.wasPressed('cancel')) {
      actions.sound('move');
      if (page === 'sure') this.turnTo('list');
      else actions.back();
      return;
    }
    if (input.wasPressed('pause')) {
      actions.help();
      return;
    }
    const { focus } = menu, across = Number(input.wasPressed('menuRight')) - Number(input.wasPressed('menuLeft'));
    // En cualquiera de las pistas, izquierda y derecha cambian de copa.
    if (page === 'list' && across !== 0 && this.pointed(focus) !== null) {
      actions.sound('move');
      this.turnCup(across);
      return;
    }
    menu.handle(input);
    if (this.menu === menu && menu.focus !== focus) this.look();
  }

  /** Lo que se hace con lo señalado, si es una pista. */
  get verbNow(): string { return this.page === 'list' && this.pointed(this.menu.focus) !== null ? 'Race' : ''; }

  private get spec(): CourseSpec | null { return this.page === 'empty' ? null : originalCourses()[this.index] ?? null; }
  private get cup(): number { return Math.floor(this.index / PER_CUP); }
  private get ghostSteps(): number { return this.spec ? marksOf(this.spec, RULES[this.settings.physics]).ghosts.best?.steps ?? 0 : 0; }

  /** La pista de una fila de la lista, o nulo si esa fila es otra cosa: primero van las seis. */
  private pointed(row: number): number | null { return row < PER_CUP ? this.cup * PER_CUP + row : null; }

  private turnTo(page: Page, row = this.index % PER_CUP): void {
    this.page = page;
    this.menu = new Menu(this.rowsOf(page), this.actions.sound);
    for (const type of ['pointermove', 'click']) this.menu.element.addEventListener(type, () => this.look());
    this.holder.replaceChildren(this.menu.element);
    if (page === 'list') this.menu.reset(row);
    this.refresh();
  }

  private turnCup(direction: number): void {
    const { focus } = this.menu, many = CUP_NAMES.length;
    this.index = ((this.cup + direction + many) % many) * PER_CUP + (this.index % PER_CUP);
    this.turnTo('list', focus);
  }

  /** La pista que se señala es la que se ve. */
  private look(): void {
    const index = this.page === 'list' ? this.pointed(this.menu.focus) : null;
    if (index === null || index === this.index) return;
    this.index = index;
    this.refresh();
  }

  private rowsOf(page: Page): MenuRow[] {
    const { settings, actions } = this;
    switch (page) {
      case 'empty': return [
        { label: 'Choose the file', accept: () => this.browse(), note: () => 'A .z64, .n64 or .v64 file. Or drop it here' },
        { label: 'Back', accept: actions.back },
      ];
      case 'sure': return [
        { label: 'Keep them', accept: () => this.turnTo('list') },
        { label: 'Forget them', accept: () => this.forget(), note: () => 'Your records stay. Choose the file again to get them back' },
      ];
      default: return [
        ...originalCourses().slice(this.cup * PER_CUP, (this.cup + 1) * PER_CUP).map((course): MenuRow => ({ label: course.name, preview: true, accept: () => actions.race(course) })),
        {
          label: 'Rivals', value: () => DIFFICULTIES[settings.difficulty].name, hidden: () => this.plan.mode === 'trial',
          change: (d) => {
            settings.difficulty = (settings.difficulty + d + DIFFICULTIES.length) % DIFFICULTIES.length;
            actions.changed();
            this.refresh(false);
          },
        },
        {
          label: 'Ghost', value: () => (settings.ghost === 0 ? formatTime(this.ghostSteps) : GHOSTS[1]), hidden: () => this.plan.mode !== 'trial' || this.ghostSteps === 0,
          change: () => {
            settings.ghost = 1 - settings.ghost;
            actions.changed();
          },
        },
        {
          label: 'Look', value: () => SCENERIES[settings.scenery], note: () => SCENERY_NOTES[settings.scenery],
          change: () => {
            settings.scenery = (settings.scenery + 1) % SCENERIES.length;
            actions.changed();
            this.menu.refresh();
          },
        },
        { label: 'Forget these courses', accept: () => this.turnTo('sure') },
        { label: 'Back', accept: actions.back },
      ];
    }
  }

  private say(text: string): void { this.notice.textContent = text; }

  private forget(): void {
    forgetOriginals();
    this.index = 0;
    this.turnTo('empty');
    this.say('Forgotten');
  }

  private browse(): void {
    if (!chooseFiles(EXTENSIONS, (files) => void this.take(files))) this.say('The browser only opens files with the mouse or the keyboard');
  }

  private async take([file]: readonly File[]): Promise<void> {
    if (!file || this.reading) return;
    this.reading = true;
    this.say('Reading…');
    const result = await importCartridge(file);
    this.reading = false;
    if (this.root.hidden) return;
    if ('problem' in result) {
      this.say(result.problem);
      return;
    }
    this.index = 0;
    if (this.then) {
      this.then();
      return;
    }
    this.turnTo('list');
    this.say(result.kept ? 'All 24 courses are ready' : 'All 24 courses are ready, but this browser cannot keep them: next time you will need the file again');
  }

  /** @param fresh es otra pista: su maqueta se traza desde el principio */
  private refresh(fresh = true): void {
    const { page, plan, settings, spec } = this, { name, about, neon } = spec ?? { ...ORIGINALS, about: HOW };
    this.title.textContent = page === 'list' ? CUP_NAMES[this.cup] : TITLES[page];
    this.heading.hidden = this.row.hidden = page !== 'list';
    this.root.classList.toggle('listing', page === 'list');
    this.crests.forEach((crest, i) => crest.classList.toggle('lit', i === this.cup));
    this.root.style.setProperty('--neon', hex(neon));
    this.root.style.setProperty('--sky', hex(spec?.theme.skyHorizon ?? 0x10203a));
    this.name.textContent = name;
    this.about.textContent = about;
    const facts: Array<readonly [string, string]> = [];
    if (spec) facts.push(['Length', lengthOf(spec)], ...recordFacts(spec, settings, plan.mode));
    this.facts.replaceChildren(...facts.map(([label, value]) => {
      const pair = document.createElement('div');
      pair.append(Object.assign(document.createElement('dt'), { textContent: label }), Object.assign(document.createElement('dd'), { textContent: value }));
      return pair;
    }));
    this.model.hidden = spec === null;
    this.menu.refresh();
    if (fresh) this.since = performance.now() / 1000;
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
