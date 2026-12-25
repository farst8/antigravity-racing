import type { CourseSpec } from '../game/courses';
import { COURSES } from '../game/courses';
import { generatedCourse } from '../game/generatedCourses';
import type { GeneratorLog } from '../game/generatorLog';
import { marksOf } from '../game/marks';
import { originalCourses, originalIndexOf } from '../game/originalCourses';
import { ownCourses, ownIdOf, ownSpec } from '../game/ownCourses';
import type { Plan } from '../game/modes';
import { formatTime } from '../game/records';
import type { Settings } from '../game/settings';
import { GHOSTS } from '../game/settings';
import type { Buttons } from '../input/inputManager';
import { RULES } from '../physics/rules';
import { DIFFICULTIES } from '../race/difficulty';
import { drawModel, fitCanvas, modelOf } from './courseArt';
import { recordFacts } from './courseFacts';
import './courses.css';
import { courseHeading } from './crests';
import { ORIGINALS } from './originalScreen';
import { hex } from './shipCard';
import { pointAt, reveal } from './touchMode';

export interface CourseActions {
  readonly race: (course: CourseSpec) => void;
  /** A la pantalla anterior. */
  readonly back: () => void;
  readonly help: () => void;
  /** Se ha cambiado algún ajuste. */
  readonly changed: () => void;
  readonly sound: (sound: 'move' | 'accept') => void;
}
/** Al final de la lista, detrás de las pistas, están las originales, el generador y las propias. */
export interface SelectActions extends CourseActions {
  readonly originals: () => void;
  readonly generate: () => void;
  readonly own: () => void;
}

/** Entrada de la lista que lleva a otra pantalla en vez de a una pista. */
interface Door {
  readonly name: string;
  readonly neon: number;
  readonly about: string;
  readonly sign: string;
  readonly open: () => void;
  /** ¿Es de ahí la pista con la que se empieza? */
  readonly holds: (course: CourseSpec) => boolean;
  /** La que se enseña mientras se señala; nula si no hay ninguna. */
  readonly course: () => CourseSpec | null;
  readonly facts: (course: CourseSpec | null) => ReadonlyArray<readonly [string, string]>;
}

const GENERATOR = { name: 'Course Generator', neon: 0x3cffc8, about: 'A new course every time, or one the way you want it. Each has a code to share' } as const;
const OWN = { name: 'My Courses', neon: 0xffc61a, about: 'Make your own: start from a generated course and change whatever you like' } as const;

const TURN_RATE = 0.22;
/** Segundos que tarda en trazarse la maqueta al cambiar de pista. */
const SWEEP = 0.7;

/** Elección de pista: la lista, la maqueta girando de la que se señala y sus marcas. No carga ninguna hasta que se escoge. */
export class CourseSelect {
  private readonly root = document.createElement('div');
  private readonly model = document.createElement('canvas');
  private readonly entries: readonly HTMLElement[];
  private readonly list = document.createElement('div');
  /** Las pistas, que se desplazan si no caben todas. Las entradas a otras pantallas van debajo, siempre a la vista. */
  private readonly tracks = document.createElement('div');
  /** Lo que hace el botón de aceptar, en la ayuda de abajo. */
  private readonly verb: HTMLElement;
  private readonly name = document.createElement('h1');
  private readonly about = document.createElement('p');
  private readonly facts = document.createElement('dl');
  private readonly option = document.createElement('div');
  private readonly courses: readonly CourseSpec[];
  private readonly doors: readonly Door[];
  /** La última pista original que se ha corrido, o la primera. */
  private original = 0;
  private index: number;
  private plan: Plan = { mode: 'race', players: 1 };
  private since = 0;

  /** @param chosen pista en la que se empieza; puede ser una que no está en la lista, generada o propia */
  constructor(container: HTMLElement, chosen: CourseSpec, private readonly log: GeneratorLog, private readonly settings: Settings, private readonly actions: SelectActions) {
    this.doors = [
      {
        ...ORIGINALS, sign: '◆', open: () => this.actions.originals(), holds: ({ id }) => originalIndexOf(id) !== null, course: () => originalCourses()[this.original] ?? null,
        facts: () => [['Courses', String(originalCourses().length)]],
      },
      { ...GENERATOR, sign: '★', open: () => this.actions.generate(), holds: ({ code }) => code !== undefined, course: () => generatedCourse(this.log.code), facts: (last) => [['Last course', last?.name ?? ''], ['Code', last?.code ?? '']] },
      {
        ...OWN, sign: '✎', open: () => this.actions.own(), holds: ({ id }) => ownIdOf(id) !== null, course: () => { const [own] = ownCourses(); return own ? ownSpec(own) : null; },
        facts: (last) => [['Courses', String(ownCourses().length)], ...(last ? [['Last one', last.name] as const] : [])],
      },
    ];
    const behind = this.doors.findIndex((door) => door.holds(chosen));
    this.courses = COURSES.some(({ id }) => id === chosen.id) || behind >= 0 ? COURSES : [...COURSES, chosen];
    this.index = behind >= 0 ? this.courses.length + behind : this.courses.findIndex(({ id }) => id === chosen.id);
    this.original = originalIndexOf(chosen.id) ?? 0;
    const make = (tag: string, className: string): HTMLElement => Object.assign(document.createElement(tag), { className });
    this.root.className = 'courses';
    this.root.hidden = true;
    const { list, tracks } = this, doors = make('div', 'doors'), sheet = make('section', 'sheet'), hint = make('p', 'hint');
    list.className = 'list';
    tracks.className = 'tracks';
    tracks.addEventListener('scroll', () => this.fade(), { passive: true });
    list.append(courseHeading(), tracks, doors);
    this.entries = [...this.courses, ...this.doors].map(({ name, neon }, i) => {
      const entry = document.createElement('button');
      entry.className = 'entry';
      entry.tabIndex = -1;
      entry.style.setProperty('--neon', hex(neon));
      entry.append(Object.assign(document.createElement('i'), { textContent: this.doors[i - this.courses.length]?.sign ?? String(i + 1) }), Object.assign(document.createElement('span'), { textContent: name }));
      pointAt(entry, { pointed: () => this.index === i, point: () => this.select(i), choose: () => this.accept() });
      (i < this.courses.length ? tracks : doors).append(entry);
      return entry;
    });
    this.option.className = 'option';
    const arrow = (text: string, name: string, d: number): HTMLElement => {
      const button = Object.assign(document.createElement('button'), { className: 'arrow', textContent: text, ariaLabel: name });
      button.tabIndex = -1;
      button.addEventListener('click', () => this.adjust(d));
      return button;
    };
    this.option.append(document.createElement('span'), arrow('‹', 'Previous', -1), document.createElement('b'), arrow('›', 'Next', 1));
    hint.innerHTML = '<kbd>A</kbd> <span></span> <kbd class="b">B</kbd> Ship <kbd class="key">Start</kbd> Controls';
    this.verb = hint.querySelector('span') ?? hint;
    sheet.append(this.name, this.about, this.facts, this.option, hint);
    this.model.className = 'model';
    this.root.append(this.model, list, sheet);
    container.append(this.root);
  }

  /** @param last la última pista en la que se ha estado, si se viene de alguna */
  open(plan: Plan, last: string | null = null): void {
    this.plan = plan;
    this.original = originalIndexOf(last ?? '') ?? this.original;
    this.root.hidden = false;
    this.refresh();
    this.expose();
  }

  close(): void { this.root.hidden = true; }

  step(input: Buttons): void {
    if (input.wasPressed('cancel')) {
      this.actions.sound('move');
      this.actions.back();
      return;
    }
    if (input.wasPressed('pause')) {
      this.actions.help();
      return;
    }
    const down = Number(input.wasPressed('menuDown')) - Number(input.wasPressed('menuUp')), across = Number(input.wasPressed('menuRight')) - Number(input.wasPressed('menuLeft'));
    if (down !== 0) this.select((this.index + down + this.entries.length) % this.entries.length);
    if (across !== 0) this.adjust(across);
    if (input.wasPressed('accept')) this.accept();
  }

  /** Lo que se hace con lo señalado. */
  get verbNow(): string { return this.door ? 'Open' : 'Race'; }

  private get door(): Door | null { return this.doors[this.index - this.courses.length] ?? null; }
  /** La señalada; con la entrada a otra pantalla, una de las de allí, si hay alguna. */
  private get course(): CourseSpec | null { return this.door ? this.door.course() : this.courses[this.index]; }

  private select(i: number): void {
    if (i === this.index) return;
    this.index = i;
    this.actions.sound('move');
    this.refresh();
    this.expose();
  }

  /** Deja a la vista la señalada y las de al lado, que se vea que la lista sigue. En un teléfono se desplaza la lista entera. */
  private expose(): void {
    const entry = this.entries[this.index];
    if (!this.door) reveal(entry, entry.offsetHeight, this.tracks);
    reveal(entry, 0, this.list);
    this.fade();
  }

  /** Difumina el borde por el que quedan pistas sin ver. */
  private fade(): void {
    const { tracks } = this, { scrollTop, scrollHeight, clientHeight } = tracks;
    tracks.classList.toggle('above', scrollTop > 2);
    tracks.classList.toggle('below', scrollTop + clientHeight < scrollHeight - 2);
  }

  private accept(): void {
    this.actions.sound('accept');
    const { door, course } = this;
    if (door) door.open();
    else if (course) this.actions.race(course);
  }

  /** Lo que se elige con izquierda y derecha: los rivales o, a solas, si se corre contra el fantasma. */
  private get choice(): { readonly label: string; readonly key: 'difficulty' | 'ghost'; readonly values: readonly string[] } | null {
    const { door, course } = this;
    if (door || !course) return null;
    if (this.plan.mode !== 'trial') return { label: 'Rivals', key: 'difficulty', values: DIFFICULTIES.map(({ name }) => name) };
    const { best } = marksOf(course, RULES[this.settings.physics]).ghosts;
    return best ? { label: 'Ghost', key: 'ghost', values: [formatTime(best.steps), GHOSTS[1]] } : null;
  }

  private adjust(direction: number): void {
    const { choice, settings } = this;
    if (!choice) return;
    settings[choice.key] = (settings[choice.key] + direction + choice.values.length) % choice.values.length;
    this.actions.sound('move');
    this.actions.changed();
    this.refresh(false);
  }

  /** @param fresh es otra pista: su maqueta se traza desde el principio */
  private refresh(fresh = true): void {
    const { door, course, plan, choice, settings } = this, { name, about, neon } = door ?? course ?? OWN;
    this.entries.forEach((entry, i) => entry.classList.toggle('lit', i === this.index));
    this.root.style.setProperty('--neon', hex(neon));
    this.root.style.setProperty('--sky', hex(course?.theme.skyHorizon ?? 0x10203a));
    this.name.textContent = name;
    this.about.textContent = about;
    const facts: Array<readonly [string, string]> = [...door?.facts(course) ?? []];
    if (!door && course) facts.push(['Length', `${modelOf(course).kilometres.toFixed(1)} km`], ...recordFacts(course, settings, plan.mode));
    this.model.hidden = course === null;
    this.facts.replaceChildren(...facts.map(([label, value]) => {
      const pair = document.createElement('div');
      pair.append(Object.assign(document.createElement('dt'), { textContent: label }), Object.assign(document.createElement('dd'), { textContent: value }));
      return pair;
    }));
    this.verb.textContent = this.verbNow;
    this.option.hidden = choice === null;
    if (choice) {
      const [label, , value] = this.option.children;
      label.textContent = choice.label;
      value.textContent = choice.values[settings[choice.key]];
    }
    if (fresh) this.since = performance.now() / 1000;
  }

  /** Una llamada por fotograma. */
  draw(seconds: number): void {
    const { course, door } = this;
    if (!course) return;
    fitCanvas(this.model);
    const shown = Math.min(1, (seconds - this.since) / SWEEP);
    drawModel(this.model, modelOf(course), 0.5 + seconds * TURN_RATE, (door ?? course).neon, 1 - (1 - shown) ** 2);
  }
}
