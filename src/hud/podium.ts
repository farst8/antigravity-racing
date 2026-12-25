import type { Championship, CupMark, Row } from '../game/championship';
import type { Settings } from '../game/settings';
import type { Buttons } from '../input/inputManager';
import { computeStats } from '../physics/machine';
import { DIFFICULTIES } from '../race/difficulty';
import { RIVALS, pilotName } from '../race/roster';
import type { ShipLook } from '../rendering/shipModel';
import type { Showroom, Slot } from '../rendering/showroom';
import { shipAt } from '../shipyard/fleet';
import { Confetti } from './confetti';
import './cup.css';
import { portrait } from './portraits';
import type { Paints } from './shipCard';
import { hex } from './shipCard';
import { ordinal } from './signs';
import { trophy } from './trophy';

/** Quién va en cada panel, de izquierda a derecha: segundo, primero y tercero. */
const PANELS = [2, 1, 3] as const;
/** Pasos hasta que entra cada uno, por su puesto: primero el tercero y al final el ganador. */
const ENTERS: Record<number, number> = { 3: 30, 2: 80, 1: 140 };
/** Desde aquí se puede salir. */
const LEAVE_AT = 200;

interface Panel { readonly root: HTMLElement; readonly stage: HTMLElement; readonly face: HTMLElement; readonly name: HTMLElement; readonly points: HTMLElement }

/** Final del campeonato: los tres primeros con su nave, y cómo ha quedado cada jugador. */
export class Podium {
  private readonly root = document.createElement('div');
  private readonly title = document.createElement('h1');
  private readonly prize = document.createElement('div');
  private readonly summary = document.createElement('div');
  private readonly panels: readonly Panel[];
  private readonly confetti = new Confetti();
  private top: readonly Row[] = [];
  private players = 1;
  private cheering = false;
  private steps = 0;

  constructor(container: HTMLElement, private readonly showroom: Showroom, private readonly settings: Settings, private readonly paints: Paints, private readonly done: () => void, private readonly sound: (sound: 'move' | 'accept') => void) {
    const make = (tag: string, className: string): HTMLElement => Object.assign(document.createElement(tag), { className });
    this.root.className = 'podium';
    this.root.hidden = true;
    this.panels = PANELS.map((rank) => {
      const root = make('section', `step step${rank}`), stage = make('div', 'stage'), face = make('span', 'face'), name = make('h3', ''), points = make('p', 'points'), plate = make('div', 'plate');
      plate.append(Object.assign(make('b', 'rank'), { textContent: String(rank) }), face, name, points);
      root.append(stage, plate);
      return { root, stage, face, name, points };
    });
    this.prize.className = 'prize';
    this.summary.className = 'summary';
    const head = document.createElement('header'), hint = Object.assign(make('p', 'hint'), { innerHTML: '<kbd>A</kbd> Main menu' });
    head.append(this.prize, this.title, this.summary);
    this.root.append(...this.panels.map(({ root }) => root), this.confetti.canvas, head, hint);
    this.root.addEventListener('click', () => this.leave());
    container.append(this.root);
  }

  /** @param before la mejor copa que había antes de esta, si la había */
  open(cup: Championship, before: CupMark | null): void {
    const { players, difficulty, cup: { name } } = cup, table = cup.table(), mine = table.filter(({ id }) => id < players), [best] = mine;
    this.top = table.slice(0, PANELS.length);
    this.players = players;
    this.title.textContent = best.rank === 1 ? (players > 1 ? `${pilotName(best.id, players)} wins the ${name}` : `You win the ${name}!`) : players > 1 ? `${name}, final standings` : `${ordinal(best.rank)} in the ${name}`;
    this.prize.innerHTML = best.rank <= PANELS.length ? trophy(best.rank) : '';
    const record = players === 1 && (!before || before.rank > best.rank || (before.rank === best.rank && before.points < best.points));
    this.summary.replaceChildren(
      ...mine.map(({ id, rank, points }) => {
        const line = document.createElement('p');
        const places = cup.history.map((round) => (round[id] > 0 ? ordinal(round[id]) : 'out')).join(', ');
        line.textContent = `${players > 1 ? `${pilotName(id, players)}: ${ordinal(rank)}, ` : ''}${points} points. Races: ${places}`;
        return line;
      }),
      Object.assign(document.createElement('p'), { textContent: `${DIFFICULTIES[difficulty].name} rivals${record ? '. Your best cup so far' : ''}` }),
    );
    this.panels.forEach((panel, i) => {
      const row = this.top[PANELS[i] - 1], look = this.look(row.id);
      panel.root.style.setProperty('--tint', hex(this.paints.of(look).accent));
      panel.root.classList.toggle('you', row.id < players);
      panel.root.classList.remove('in');
      panel.face.innerHTML = portrait(row.id, this.settings.pilots.slice(0, players), this.paints);
      panel.name.textContent = pilotName(row.id, players);
      panel.points.textContent = `${row.points} points`;
      this.showroom.show(i, look, computeStats(shipAt(look.ship), shipAt(look.ship).engine), true);
    });
    this.cheering = best.rank <= PANELS.length;
    this.steps = 0;
    this.confetti.clear();
    // El lienzo de las naves lo comparte con el hangar.
    this.root.prepend(this.showroom.canvas);
    this.root.hidden = false;
  }

  close(): void {
    this.root.hidden = true;
    this.confetti.clear();
  }

  /** Nave y pintura de un participante. */
  private look(id: number): ShipLook {
    const { ship, livery } = id < this.players ? this.settings.pilots[id] : RIVALS[id - 1];
    return { ship, livery };
  }

  /** Una llamada por paso. */
  step(input: Buttons): void {
    this.steps++;
    this.showroom.step();
    PANELS.forEach((rank, i) => {
      if (this.steps !== ENTERS[rank]) return;
      const look = this.look(this.top[rank - 1].id);
      this.panels[i].root.classList.add('in');
      this.showroom.show(i, look, computeStats(shipAt(look.ship), shipAt(look.ship).engine), true);
      this.showroom.ignite(i);
      this.sound('accept');
      if (rank === 1 && this.cheering) this.confetti.burst();
    });
    if (input.wasPressed('accept') || input.wasPressed('pause')) this.leave();
  }

  private leave(): void {
    if (this.steps < LEAVE_AT) return;
    this.sound('accept');
    this.done();
  }

  /** Una llamada por fotograma. @param t fracción entre el paso anterior (0) y el actual (1) */
  draw(t: number, seconds: number): void {
    const width = window.innerWidth, height = window.innerHeight;
    this.showroom.resize(width, height);
    this.showroom.draw(this.panels.map(({ root, stage }): Slot => {
      const area = root.getBoundingClientRect(), box = stage.getBoundingClientRect();
      return { left: area.left, top: 0, width: area.width, height, x: box.left + box.width / 2, y: box.top + box.height / 2, size: Math.min(box.width * 0.62, box.height) };
    }), t, seconds);
    this.confetti.draw(seconds);
  }
}
