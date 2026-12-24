import type { Championship, Row } from '../game/championship';
import { kindOf } from '../game/cups';
import type { Settings } from '../game/settings';
import type { Buttons } from '../input/inputManager';
import { clamp } from '../math/vec3';
import { pilotName } from '../race/roster';
import { paintCrest } from './crests';
import './cup.css';
import { portrait } from './portraits';
import type { Paints } from './shipCard';

/** Pasos de la animación: se ve la tabla de antes, se suman los puntos y cada uno se va a su nuevo puesto. */
const COUNT_FROM = 45;
const COUNT_STEPS = 55;
const MOVE_AT = COUNT_FROM + COUNT_STEPS + 15;
/** Desde aquí está todo en su sitio. */
const DONE_AT = MOVE_AT + 60;
const PER_COLUMN = 10;

interface Line { readonly row: Row; readonly element: HTMLElement; readonly points: HTMLElement; readonly rank: HTMLElement }

/** La clasificación general del campeonato después de cada carrera, con la cara de cada piloto. */
export class Standing {
  private readonly root = document.createElement('div');
  private readonly crest = document.createElement('canvas');
  private readonly title = document.createElement('h1');
  private readonly round = document.createElement('p');
  private readonly list = document.createElement('ol');
  private lines: readonly Line[] = [];
  private steps = 0;

  constructor(container: HTMLElement, private readonly settings: Settings, private readonly paints: Paints, private readonly done: () => void, private readonly sound: (sound: 'move' | 'accept') => void) {
    this.root.className = 'standing';
    this.root.hidden = true;
    const head = document.createElement('header'), hint = Object.assign(document.createElement('p'), { className: 'hint', innerHTML: '<kbd>A</kbd> Continue' });
    head.append(this.crest, this.title, this.round, hint);
    this.root.append(head, this.list);
    // Quien juega con ratón también puede seguir.
    this.root.addEventListener('click', () => this.advance());
    container.append(this.root);
  }

  open({ cup, players, round, table }: { readonly cup: Championship['cup']; readonly players: number; readonly round: number; readonly table: readonly Row[] }): void {
    const { pilots } = this.settings;
    paintCrest(this.crest, kindOf(cup));
    this.title.textContent = cup.name;
    this.round.textContent = round < cup.courses.length ? `Overall after race ${round} of ${cup.courses.length}` : 'Final standings';
    this.list.style.setProperty('--columns', String(Math.ceil(table.length / PER_COLUMN)));
    this.lines = table.map((row) => {
      const element = document.createElement('li'), [rank, points] = ['rank', 'points'].map((className) => Object.assign(document.createElement('b'), { className }));
      const move = Object.assign(document.createElement('span'), { className: `move ${row.climbed > 0 ? 'up' : row.climbed < 0 ? 'down' : ''}`, textContent: row.climbed === 0 ? '' : String(Math.abs(row.climbed)) });
      const face = Object.assign(document.createElement('span'), { className: 'face', innerHTML: portrait(row.id, pilots.slice(0, players), this.paints) });
      element.append(rank, face, Object.assign(document.createElement('span'), { className: 'name', textContent: pilotName(row.id, players) }), move, points,
        Object.assign(document.createElement('span'), { className: 'gained', textContent: row.gained > 0 ? `+${row.gained}` : '' }));
      if (row.id < players) element.className = players > 1 ? `you p${row.id + 1}` : 'you';
      return { row, element, points, rank };
    });
    this.steps = 0;
    this.root.classList.remove('settled');
    this.place(({ rank, climbed }) => rank + climbed);
    this.count(0);
    this.list.replaceChildren(...this.lines.map(({ element }) => element));
    this.root.hidden = false;
  }

  close(): void {
    this.root.hidden = true;
    this.list.replaceChildren();
  }

  /** Lleva cada fila a un puesto; la hoja de estilo anima el viaje. */
  private place(rank: (row: Row) => number): void {
    for (const line of this.lines) {
      const at = rank(line.row) - 1;
      line.element.style.setProperty('--column', String(Math.floor(at / PER_COLUMN)));
      line.element.style.setProperty('--row', String(at % PER_COLUMN));
      line.rank.textContent = String(at + 1);
    }
  }

  /** @param done parte ya sumada de los puntos de la carrera, de 0 a 1 */
  private count(done: number): void { for (const { row, points } of this.lines) points.textContent = String(row.points - Math.round(row.gained * (1 - done))); }

  /** Una llamada por paso. */
  step(input: Buttons): void {
    this.steps++;
    const { steps } = this;
    if (steps > COUNT_FROM && steps <= COUNT_FROM + COUNT_STEPS) {
      this.count(clamp((steps - COUNT_FROM) / COUNT_STEPS, 0, 1));
      if (steps % 6 === 0) this.sound('move');
    }
    if (steps === MOVE_AT) this.settle();
    if (input.wasPressed('accept') || input.wasPressed('pause')) this.advance();
  }

  private settle(): void {
    this.root.classList.add('settled');
    this.place(({ rank }) => rank);
  }

  /** Con la animación a medias, la termina; si no, pasa de pantalla. */
  private advance(): void {
    if (this.steps < COUNT_FROM / 2) return;
    if (this.steps < MOVE_AT) {
      this.count(1);
      this.settle();
      this.steps = MOVE_AT;
      return;
    }
    if (this.steps < Math.min(DONE_AT, MOVE_AT + 20)) return;
    this.sound('accept');
    this.done();
  }
}
