import type { Buttons } from '../input/inputManager';
import type { BoardArt, BoardName, MenuArt } from './boardArt';
import { BOARD, GLOW_ROOM, loadMenuArt } from './boardArt';
import { lettering } from './lettering';
import { neonWord } from './neon';
import type { Livery } from './pilotArt';
import { signHolder } from './pilotArt';

export type Choice = 'race' | 'trial' | 'death' | 'duel' | 'online' | 'practice' | 'editor' | 'yard' | 'options';

interface Board {
  /** Con él se busca el dibujo del jugador, si los hay de ese cartel. */
  readonly name: BoardName;
  readonly choice: Choice;
  /** Una o dos palabras, cada una con su color; la primera es la grande. Se usan si falta el dibujo del jugador. */
  readonly words: ReadonlyArray<readonly [string, string]>;
  readonly livery: Livery;
  readonly about: string;
}

/** Carteles por filas, como en el original (main_menu.c): cada uno, con la figura que lo levanta. */
const ROWS: ReadonlyArray<readonly Board[]> = [
  [
    {
      name: 'race', choice: 'race', words: [['GP', '#3dff74'], ['Race', '#ffd83a']], about: 'Six-race cups for one or two players, the four original ones included, or just one race',
      livery: { shell: '#e8322c', stripe: '#ffd640', suit: '#b51f3a', visor: '#54ff7c' },
    },
    {
      name: 'trial', choice: 'trial', words: [['Time', '#37e8ff'], ['Attack', '#ff58dc']], about: 'The course all to yourself, against your best times',
      livery: { shell: '#7a3cff', stripe: '#3df0ff', suit: '#4a2a9c', visor: '#ff6be0' },
    },
    {
      name: 'death', choice: 'death', words: [['Death', '#ff3b2a'], ['Race', '#ff3b2a']], about: 'Destroy all 29 rivals inside the Kill Box, as fast as you can',
      livery: { shell: '#23262f', stripe: '#ff3b2a', suit: '#3a1018', visor: '#ff5b3a' },
    },
    {
      name: 'duel', choice: 'duel', words: [['VS', '#ff5b3a'], ['Battle', '#3dff4a']], about: 'Two players on a split screen, each with a controller, and 28 rivals',
      livery: { shell: '#f2f5ff', stripe: '#ff5b3a', suit: '#1f5fb5', visor: '#ffc93a' },
    },
  ],
  [
    {
      name: 'online', choice: 'online', words: [['Online', '#3cffc8'], ['Race', '#ff58dc']], about: 'Race a friend on another device. One of you makes a room, and sends its code to the other',
      livery: { shell: '#1b2f8f', stripe: '#3cffc8', suit: '#13205f', visor: '#ff8ae2' },
    },
    {
      name: 'practice', choice: 'practice', words: [['Practice', '#ffd86a']], about: 'As many laps as you like, with boost from the start. Records do not count',
      livery: { shell: '#2fae5f', stripe: '#fff3c4', suit: '#176b3c', visor: '#ffd86a' },
    },
    {
      name: 'editor', choice: 'editor', words: [['Course', '#ff9d3a'], ['Editor', '#37e8ff']], about: 'Make your own courses, starting from a generated one, and race on them',
      livery: { shell: '#1f9db5', stripe: '#ff9d3a', suit: '#12606f', visor: '#ffe08a' },
    },
    {
      name: 'yard', choice: 'yard', words: [['Ship', '#ffe14a'], ['Builder', '#ff5b3a']], about: 'Build your own ships out of parts, paint them, and race them in any mode',
      livery: { shell: '#d9441f', stripe: '#ffe14a', suit: '#5a2314', visor: '#7df0ff' },
    },
    {
      name: 'options', choice: 'options', words: [['Options', '#6f8cff']], about: 'Volume, camera, frame rate and controls',
      livery: { shell: '#ffb01f', stripe: '#1f2740', suit: '#d9680f', visor: '#6f8cff' },
    },
  ],
];

const lettersOf = (words: Board['words']): string => (words.length === 1
  ? neonWord(...words[0], { x: 120, y: 54, width: 146, height: 66 })
  : neonWord(...words[0], { x: 120, y: 32, width: 142, height: 56 }) + neonWord(...words[1], { x: 120, y: 108, width: 118, height: 36 }));

/** Las medidas del dibujo, para colocar sus dos lienzos en el cartel desde la hoja de estilo. */
const SHAPE = { wide: BOARD.left + BOARD.right, tall: BOARD.top + BOARD.bottom } as const;

interface Placed { readonly board: Board; readonly element: HTMLButtonElement }

/** Menú principal: rejilla de carteles de neón, con el elegido encendido y los demás a media luz. */
export class ModeMenu {
  private readonly root = document.createElement('div');
  private readonly heading = document.createElement('div');
  private readonly about = document.createElement('p');
  private readonly boards: ReadonlyArray<readonly Placed[]>;
  private row = 0;
  private column = 0;
  private loading = false;

  constructor(container: HTMLElement, private readonly choose: (choice: Choice) => void, private readonly onSound: (sound: 'move' | 'accept') => void) {
    this.root.className = 'modes waiting';
    this.root.hidden = true;
    this.root.style.setProperty('--shape', String(SHAPE.wide / SHAPE.tall));
    this.root.style.setProperty('--room-x', `${(-GLOW_ROOM / SHAPE.wide) * 100}%`);
    this.root.style.setProperty('--room-y', `${(-GLOW_ROOM / SHAPE.tall) * 100}%`);
    this.heading.className = 'heading';
    this.root.append(this.heading);
    this.boards = ROWS.map((row, r) => {
      const line = document.createElement('div');
      line.className = 'boards';
      this.root.append(line);
      return row.map((board, c) => {
        const element = document.createElement('button');
        element.className = 'board';
        element.ariaLabel = board.words.map(([word]) => word).join(' ');
        element.addEventListener('pointermove', () => this.select(r, c));
        element.addEventListener('click', () => { this.select(r, c); this.accept(); });
        line.append(element);
        return { board, element };
      });
    });
    this.about.className = 'about';
    this.root.append(this.about);
    container.append(this.root);
    this.refresh();
  }

  /** Monta los carteles la primera vez que se pide, con los dibujos del jugador; los que falten se dibujan aquí. La letra de los rótulos ya tiene que estar cargada. */
  async load(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    const { boards, heading } = await loadMenuArt().catch((error: unknown): MenuArt => {
      console.error('The menu boards could not be prepared:', error);
      return { boards: new Map(), heading: null };
    });
    this.heading.append(heading ?? lettering('Select mode', 'gold'));
    this.heading.classList.toggle('drawn', heading !== null);
    for (const { board, element } of this.boards.flat()) this.fit(element, board, boards.get(board.name));
    this.root.classList.remove('waiting');
  }

  private fit(element: HTMLButtonElement, board: Board, art: BoardArt | undefined): void {
    if (art) {
      art.figure.className = 'figure';
      art.light.className = 'light';
      element.classList.add('drawn');
      element.append(art.figure, art.light);
    } else element.innerHTML = signHolder(board.livery, lettersOf(board.words), `sign-${board.name}`);
  }

  set visible(visible: boolean) { this.root.hidden = !visible; }

  handle(input: Buttons): void {
    const across = Number(input.wasPressed('menuRight')) - Number(input.wasPressed('menuLeft'));
    const down = Number(input.wasPressed('menuDown')) - Number(input.wasPressed('menuUp'));
    if (across !== 0) this.select(this.row, (this.column + across + this.boards[this.row].length) % this.boards[this.row].length);
    if (down !== 0) {
      const row = (this.row + down + this.boards.length) % this.boards.length, from = this.boards[this.row].length, to = this.boards[row].length;
      // Al cartel que queda debajo: las filas van centradas.
      this.select(row, Math.min(to - 1, Math.max(0, Math.round(this.column + (to - from) / 2))));
    }
    if (input.wasPressed('accept') || input.wasPressed('pause')) this.accept();
  }

  private accept(): void {
    this.onSound('accept');
    this.choose(this.boards[this.row][this.column].board.choice);
  }

  private select(row: number, column: number): void {
    if (row === this.row && column === this.column) return;
    this.row = row;
    this.column = column;
    this.onSound('move');
    this.refresh();
  }

  private refresh(): void {
    this.boards.forEach((line, r) => line.forEach(({ element }, c) => element.classList.toggle('lit', r === this.row && c === this.column)));
    this.about.textContent = this.boards[this.row][this.column].board.about;
  }
}
