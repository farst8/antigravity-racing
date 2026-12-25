import type { Item, ItemKind, PieceKind, Range, Sketch } from '../editor/sketch';
import { ITEM_KINDS, LIMITS, PIECE_KINDS, isRound, lengthRange, roundRange } from '../editor/sketch';
import { cleanName } from '../editor/sketchFile';
import { Workbench } from '../editor/workbench';
import { NEONS, SETTINGS, TRAIT_NAMES, nameFor } from '../game/generatedCourses';
import { MUSIC_NAMES, findOwn, keepOwn, ownSpec, sweepMarks } from '../game/ownCourses';
import type { TraitKey, Traits } from '../generator/traits';
import { PLACES, TRAITS } from '../generator/traits';
import type { Controller } from '../input/inputManager';
import type { RaceTheme } from '../audio/localAudio';
import type { Model } from './courseArt';
import { UNITS_PER_KM, buildModel, drawModel, fitCanvas } from './courseArt';
import './courses.css';
import './editor.css';
import { HeightStrip } from './heightStrip';
import { LineEntry } from './lineEntry';
import type { MenuRow } from './menu';
import { Menu } from './menu';
import type { Tool } from './planView';
import { NAMES, PlanView } from './planView';
import { hex } from './shipCard';

export interface EditorActions {
  /** A dar una vuelta de prueba. @param from desde dónde, sobre la pista */
  readonly tryOut: (id: string, from: number) => void;
  readonly back: () => void;
  /** La nave con la que se prueba: cómo se llama, la siguiente o la anterior, y elegirla en la rejilla. */
  readonly ship: { readonly name: () => string; readonly step: (direction: number) => void; readonly pick: () => void };
  readonly sound: (sound: 'move' | 'accept') => void;
}

const TOOLS: ReadonlyArray<{ readonly tool: Tool; readonly name: string; readonly one: string; readonly hint: string }> = [
  { tool: 'corners', name: 'Corners', one: 'Corner', hint: 'Drag a corner to move it, or double-click the road to add one' },
  { tool: 'heights', name: 'Heights', one: 'Point', hint: 'Drag the points of the strip below: up and down, or along the lap' },
  { tool: 'widths', name: 'Width', one: 'Point', hint: 'Drag the points of the strip below: up and down, or along the lap' },
  { tool: 'pieces', name: 'Pieces', one: 'Piece', hint: 'Drag a piece along the road, or double-click where you want a new one' },
  { tool: 'items', name: 'Boosts and leaps', one: 'Item', hint: 'Drag along and across the road, or double-click where you want a new one' },
  { tool: 'course', name: 'The whole course', one: '', hint: 'Drag the diamond to move the start line' },
];
/** Lo que se avanza por la pista con cada toque, en unidades. */
const STRIDE = 200;
/** Los loopings que se apartan menos que esto se chocan consigo mismos. */
const LEAST_SHIFT = 800;
/** Píxeles por paso a los que va lo que se mueve con la palanca, y con las flechas. */
const STICK_SPEED = 6;
const ARROW_SPEED = 3;
/** Lo que cambian una altura y un semiancho por cada uno de esos píxeles. */
const CLIMB = 2.4, WIDEN = 0.7;
const ZOOM_STEP = 1.025, WHEEL_STEP = 1.0016;
const TURN_RATE = 0.22;
/** Desde dónde se sale a probar: con sitio para llegar lanzado a lo que se está tocando. */
const RUN_UP = 3200;
const DEGREE = Math.PI / 180, BANK_STEP = 3 * DEGREE;

const metres = (units: number): string => `${Math.round(units / 10)} m`;
const kilometres = (units: number): string => `${(units / UNITS_PER_KM).toFixed(2)} km`;
const degrees = (angle: number): string => `${Math.round(angle / DEGREE)}°`;
const nameOf = (key: TraitKey, value: unknown): string => TRAIT_NAMES[key].values[(TRAITS[key] as readonly unknown[]).indexOf(value)];
const cycled = <T>(list: readonly T[], now: T, direction: number): T => list[(list.indexOf(now) + direction + list.length) % list.length];

/** El editor de pistas: la planta y el perfil, donde todo se coge y se arrastra, y a la izquierda los valores de lo que hay cogido. Guarda solo. */
export class EditorScreen {
  private readonly root = document.createElement('div');
  private readonly plan = new PlanView();
  private readonly strip = new HeightStrip();
  private readonly model = document.createElement('canvas');
  private readonly title = document.createElement('h2');
  private readonly state = document.createElement('div');
  private readonly hint = document.createElement('p');
  private readonly list = document.createElement('div');
  /**
   * Uno por herramienta. Se montan al abrir la primera pista: sus filas hablan de ella y de lo que hay cogido, que es siempre de la
   * herramienta que se tiene. Las de las demás están escondidas, y a las escondidas no se les pregunta nada.
   */
  private menus!: Readonly<Record<Tool, Menu>>;
  private readonly entry: LineEntry;
  private bench!: Workbench;
  private id = '';
  private tool: Tool = 'corners';
  private newPiece: PieceKind = 'jump';
  private newItem: ItemKind = 'boost';
  private shape: Model = { ribs: [], tall: 1, kilometres: 0 };
  /** Lo que se está arrastrando: algo de la planta o de la tira, o la vista entera. */
  private drag: { readonly from: 'plan' | 'strip' | 'view'; x: number; y: number } | null = null;
  private unsaved = false;
  /** El navegador no deja guardar. */
  private failed = false;
  /** Se ha buscado otro atajo para la banda de salto y no lo hay. */
  private lost = -1;
  /** Cómo se han repartido los turbos y la energía por toda la vuelta; nulo si están puestos a mano. */
  private spread: { pads: Traits['pads'] | null; chain: Traits['chain']; width: Traits['pitWidth'] | null } = { pads: null, chain: 'mixed', width: null };

  constructor(container: HTMLElement, private readonly actions: EditorActions) {
    this.entry = new LineEntry({ title: 'Name of the course', clean: cleanName, done: (name) => this.set('', (sketch) => { sketch.name = name; }), changed: () => { if (!this.root.hidden) this.refresh(); } });
    this.root.className = 'courses editor';
    this.root.hidden = true;
    this.model.className = 'model';
    this.state.className = 'state';
    this.hint.className = 'hint';
    this.list.className = 'list';
    this.list.append(this.title);
    this.root.append(this.plan.canvas, this.strip.canvas, this.model, this.state, this.list, this.hint);
    container.append(this.root);
    this.listen();
  }

  /** Abre una pista propia. */
  open(id: string): boolean {
    const own = findOwn(id);
    if (!own) return false;
    this.id = id;
    this.bench = new Workbench(own.sketch);
    this.unsaved = this.failed = false;
    this.spread = { pads: null, chain: 'mixed', width: null };
    if (!this.menus) {
      this.menus = Object.fromEntries(TOOLS.map(({ tool }) => [tool, new Menu(this.rowsOf(tool).map((row): MenuRow => ({ ...row, hidden: () => this.tool !== tool || (row.hidden?.() ?? false) })), this.actions.sound)])) as Record<Tool, Menu>;
      this.list.append(...Object.values(this.menus).map(({ element }) => element));
    }
    this.root.hidden = false;
    this.shape = buildModel(this.bench.track);
    this.plan.fit(this.bench);
    this.turnTo('corners');
    return true;
  }

  /** Vuelve de otra pantalla, tal como estaba. */
  reopen(): void {
    this.root.hidden = false;
    this.show();
  }

  /** El número de la pista abierta. */
  get course(): string { return this.id; }

  /** Vuelve de la prueba, y coge lo que haya más cerca de donde se dejó la nave. */
  resume(s: number): void {
    if (this.tool !== 'course') this.bench.turnTo(this.tool, this.bench.markAt(s).d);
    this.reopen();
  }

  close(): void {
    if (this.root.hidden) return;
    this.entry.close();
    this.drag = null;
    this.save();
    this.root.hidden = true;
  }

  // Órdenes.

  step(input: Controller): void {
    const { entry, bench, actions, plan } = this, menu = this.menus[this.tool];
    if (entry.editing) {
      entry.step(input);
      return;
    }
    if (input.wasPressed('cancel')) {
      actions.sound('move');
      this.leave();
      return;
    }
    if (input.wasPressed('tryOut')) {
      actions.sound('accept');
      this.tryOut();
      return;
    }
    const other = Number(input.wasPressed('next')) - Number(input.wasPressed('previous'));
    if (other !== 0) this.pass(other);
    if (input.wasPressed('undo')) this.travel(-1);
    if (input.wasPressed('redo')) this.travel(1);
    if (input.wasPressed('remove')) this.remove();
    if (input.wasPressed('view')) plan.fit(bench);
    const zoom = Number(input.isDown('zoomIn')) - Number(input.isDown('zoomOut'));
    if (zoom !== 0) plan.zoom(ZOOM_STEP ** zoom);
    const { look } = input;
    if (look.x !== 0 || look.y !== 0) this.push(look.x * Math.abs(look.x) * STICK_SPEED, look.y * Math.abs(look.y) * STICK_SPEED);
    if (input.isDown('grab')) {
      // Con las mayúsculas apretadas, las flechas mueven lo que hay cogido.
      const x = Number(input.isDown('menuRight')) - Number(input.isDown('menuLeft')), y = Number(input.isDown('menuDown')) - Number(input.isDown('menuUp'));
      if (x !== 0 || y !== 0) this.push(x * ARROW_SPEED, y * ARROW_SPEED);
    } else menu.handle(input);
  }

  private leave(): void {
    this.save();
    const own = findOwn(this.id);
    if (own) sweepMarks(this.id, ownSpec(own));
    this.actions.back();
  }

  private tryOut(): void {
    const { bench, tool } = this;
    bench.test();
    this.save();
    this.actions.tryOut(this.id, this.launchFrom(tool === 'course' ? 0 : bench.place));
  }

  /** Un poco antes de un sitio, en una parte de la pista en la que se pueda aparecer: ni en un looping, ni en un salto, ni dentro de un tubo. */
  private launchFrom(place: number): number {
    const { bench: { track }, bench } = this;
    for (let back = RUN_UP; back < RUN_UP + bench.compiled.route.total * 0.6; back += STRIDE) {
      const { s, bend } = bench.nearest(place - back);
      if (Math.abs(bend) < 0.01 && !track.isLoop(s) && !track.zones.jumps.some(({ start, end }) => track.wrap(s - start + 200) < end - start + 4200)) return s;
    }
    return bench.nearest(place - RUN_UP).s;
  }

  /** Cambia de herramienta sin moverse del sitio. */
  private turnTo(tool: Tool): void {
    this.tool = tool;
    this.drag = null;
    if (tool !== 'course') this.bench.turnTo(tool);
    for (const { tool: one } of TOOLS) this.menus[one].element.hidden = one !== tool;
    this.menus[tool].reset(0);
    this.show();
  }

  private pass(direction: number): void {
    if (this.tool === 'course') return;
    this.bench.step(direction);
    this.actions.sound('move');
    this.show();
  }

  /** Mueve lo que hay cogido lo que se empuja, en píxeles. */
  private push(dx: number, dy: number): void {
    const { bench, tool, plan } = this;
    if (tool !== 'course' && bench.index < 0) return;
    if (tool === 'corners') {
      const { x, z } = bench.sketch.corners[bench.index];
      bench.moveCorner(x + dx / plan.scale, z + dy / plan.scale);
    } else if (tool === 'heights' || tool === 'widths') this.shift(dx / plan.scale, -dy * (tool === 'heights' ? CLIMB : WIDEN));
    else {
      // A lo largo y a lo ancho de la pista, según hacia dónde vaya por ahí.
      const at = tool === 'course' ? 0 : bench.place, { left } = bench.nearest(at), along = (-dx * left.z + dy * left.x) / plan.scale, aside = (dx * left.x + dy * left.z) / plan.scale;
      if (tool === 'course') bench.moveStart(along);
      else bench.moveTo(at + along, tool === 'items' ? ({ items }) => { this.across(items[bench.index], items[bench.index].lateral + aside); } : undefined);
    }
    this.show();
  }

  /** Coloca algo a lo ancho, sin que se salga de la calzada. */
  private across(item: Item, lateral: number): void {
    const room = Math.max(0, this.bench.nearest(this.bench.place).halfWidth - item.half);
    item.lateral = Math.max(-room, Math.min(room, lateral));
  }

  /** Lleva un punto del perfil a otro sitio de la vuelta y le cambia el valor. */
  private shift(along: number, more: number): void {
    const { bench, tool } = this, { index } = bench;
    bench.moveTo(bench.place + along, (sketch) => {
      if (tool === 'heights') sketch.heights[index].y += more;
      else sketch.widths[index].half += more;
    });
  }

  private add(d?: number): void {
    const { bench, tool } = this;
    if (tool === 'course') return;
    bench.add(tool === 'pieces' ? this.newPiece : tool === 'items' ? this.newItem : null, d);
    this.show();
  }
  private remove(): void {
    if (this.tool === 'course') return;
    this.drag = null;
    this.bench.remove();
    this.actions.sound('move');
    this.refresh();
  }
  private travel(direction: number): void {
    if (!(direction < 0 ? this.bench.undo() : this.bench.redo())) return;
    this.unsaved = true;
    this.spread = { pads: null, chain: 'mixed', width: null };
    this.shape = buildModel(this.bench.track);
    this.actions.sound('move');
    this.refresh();
  }

  private set(label: string, change: (sketch: Sketch) => void): void {
    this.bench.edit(label, change);
    this.refresh();
  }

  // Ratón y dedos.

  private listen(): void {
    const { plan, strip } = this, at = (event: MouseEvent, canvas: HTMLCanvasElement): readonly [number, number] => { const { left, top } = canvas.getBoundingClientRect(); return [event.clientX - left, event.clientY - top]; };
    /** Los dedos que hay sobre el plano: con dos se acerca, se aleja y se corre. */
    const fingers = new Map<number, readonly [number, number]>();
    const spread = (): { readonly x: number; readonly y: number; readonly gap: number } => { const [[ax, ay], [bx, by]] = [...fingers.values()]; return { x: (ax + bx) / 2, y: (ay + by) / 2, gap: Math.max(12, Math.hypot(ax - bx, ay - by)) }; };
    const grab = (event: PointerEvent, from: 'plan' | 'strip'): void => {
      if (this.entry.editing) this.entry.close();
      const canvas = from === 'plan' ? plan.canvas : strip.canvas, { bench, tool } = this, point = at(event, canvas), index = event.button === 0 ? (from === 'plan' ? plan.gripAt(bench, tool, point, event.pointerType === 'touch') : strip.gripAt(bench, tool, point, event.pointerType === 'touch')) : -1;
      canvas.setPointerCapture(event.pointerId);
      bench.settle();
      if (index >= 0) {
        if (tool !== 'course') bench.hold(tool, index);
        this.drag = { from, x: point[0], y: point[1] };
        this.refresh();
      } else if (from === 'plan') this.drag = { from: 'view', x: point[0], y: point[1] };
      else if (tool !== 'course') {
        bench.turnTo(tool, strip.read(bench, point).d);
        this.show();
      }
    };
    plan.canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') fingers.set(event.pointerId, at(event, plan.canvas));
      if (fingers.size < 2) { grab(event, 'plan'); return; }
      plan.canvas.setPointerCapture(event.pointerId);
      this.drag = null;
    });
    plan.canvas.addEventListener('pointermove', (event) => {
      if (!fingers.has(event.pointerId)) return;
      const pinching = fingers.size === 2, before = pinching ? spread() : null;
      fingers.set(event.pointerId, at(event, plan.canvas));
      if (!before) return;
      const now = spread();
      plan.pan(now.x - before.x, now.y - before.y);
      plan.zoom(now.gap / before.gap, [now.x, now.y]);
    });
    for (const type of ['pointerup', 'pointercancel'] as const) plan.canvas.addEventListener(type, (event) => fingers.delete(event.pointerId));
    strip.canvas.addEventListener('pointerdown', (event) => grab(event, 'strip'));
    for (const canvas of [plan.canvas, strip.canvas]) {
      canvas.addEventListener('pointermove', (event) => this.pull(at(event, canvas)));
      for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { this.drag = null; });
      canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    }
    plan.canvas.addEventListener('dblclick', (event) => {
      const { bench, tool } = this, point = at(event, plan.canvas), { x, z } = plan.toPlan(point), mark = bench.under(x, z);
      if (tool === 'course' || plan.gripAt(bench, tool, point) >= 0 || Math.hypot(mark.pos.x - x, mark.pos.z - z) > mark.halfWidth + 24 / plan.scale) return;
      this.actions.sound('accept');
      this.add(mark.d);
    });
    strip.canvas.addEventListener('dblclick', (event) => {
      const { bench, tool } = this, point = at(event, strip.canvas);
      if ((tool !== 'heights' && tool !== 'widths') || strip.gripAt(bench, tool, point) >= 0) return;
      this.actions.sound('accept');
      this.add(strip.read(bench, point).d);
    });
    plan.canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      plan.zoom(WHEEL_STEP ** -event.deltaY, at(event, plan.canvas));
    }, { passive: false });
    window.addEventListener('keydown', (event) => {
      if (this.root.hidden || this.entry.editing || !(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      this.travel(key === 'y' || event.shiftKey ? 1 : -1);
    });
  }

  /** El ratón se ha movido con algo cogido. */
  private pull([px, py]: readonly [number, number]): void {
    const { drag, bench, plan, strip, tool } = this;
    if (!drag) return;
    const dx = px - drag.x, dy = py - drag.y;
    drag.x = px;
    drag.y = py;
    if (drag.from === 'view') {
      plan.pan(dx, dy);
      return;
    }
    if (drag.from === 'strip') {
      const { d, value } = strip.read(bench, [px, py]), { index } = bench;
      bench.moveTo(d, (sketch) => {
        if (tool === 'heights') sketch.heights[index].y = value;
        else sketch.widths[index].half = value;
      });
    } else if (tool === 'corners') {
      const { x, z } = bench.sketch.corners[bench.index];
      bench.moveCorner(x + dx / plan.scale, z + dy / plan.scale);
    } else {
      const { x, z } = plan.toPlan([px, py]), mark = bench.under(x, z, tool === 'course' ? 0 : bench.place);
      if (tool === 'course') bench.moveStart(mark.d);
      else bench.moveTo(mark.d, tool === 'items' ? ({ items }) => { this.across(items[bench.index], (x - mark.pos.x) * mark.left.x + (z - mark.pos.z) * mark.left.z); } : undefined);
    }
    this.refresh();
  }

  // Menús.

  /** Las filas de una herramienta: elegirla, elegir qué se toca, sus valores y lo que se puede hacer con ello. */
  private rowsOf(tool: Tool): MenuRow[] {
    const { one } = TOOLS.find((entry) => entry.tool === tool)!, none = (): boolean => this.bench.index < 0;
    const first: MenuRow = { label: 'Editing', value: () => TOOLS.find((entry) => entry.tool === tool)!.name, change: (d) => this.turnTo(cycled(TOOLS.map((entry) => entry.tool), tool, d)) };
    const last: MenuRow[] = [
      { label: 'Test drive', accept: () => this.tryOut(), note: () => 'Starts a little before what you are editing' },
      { label: 'Ship', value: this.actions.ship.name, change: (d) => { this.actions.ship.step(d); this.menus[tool].refresh(); }, accept: () => this.actions.ship.pick() },
      { label: 'Undo', accept: () => this.travel(-1), hidden: () => !this.bench.undoable },
      { label: 'Done', accept: () => this.leave() },
    ];
    const pick: MenuRow = {
      label: one, hidden: none, change: (d) => { this.bench.step(d); this.show(); },
      value: () => { const { bench } = this, order = bench.order(bench.layer), kind = bench.layer === 'pieces' ? `${NAMES[bench.sketch.pieces[bench.index].kind]}, ` : bench.layer === 'items' ? `${NAMES[bench.sketch.items[bench.index].kind]}, ` : ''; return `${kind}${order.indexOf(bench.index) + 1} of ${order.length}`; },
    };
    const place: MenuRow = { label: 'Distance from start', hidden: none, value: () => kilometres(this.bench.place), change: (d) => { this.bench.moveTo(this.bench.place + d * STRIDE); this.show(); } };
    const drop = (label: string, hidden = none): MenuRow => ({ label, hidden, accept: () => this.remove() });
    switch (tool) {
      case 'corners': return [first, pick, ...this.cornerRows(), ...last];
      case 'heights': return [
        first, pick, this.number('Height', LIMITS.y, 50, metres, ({ heights }, i) => heights[i].y, ({ heights }, i, y) => { heights[i].y = y; }), place,
        { label: 'Add a point', accept: () => this.add() }, drop('Remove this point'),
        { label: 'Make it all flat', hidden: none, accept: () => { this.bench.settle(); this.set('', (sketch) => { sketch.heights = [{ ...sketch.start, y: this.average(sketch.heights.map(({ y }) => y)) }]; }); this.turnTo(tool); } }, ...last,
      ];
      case 'widths': return [
        first, pick, this.number('Width', LIMITS.half, 20, (half) => metres(half * 2), ({ widths }, i) => widths[i].half, ({ widths }, i, half) => { widths[i].half = half; }), place,
        { label: 'Add a point', accept: () => this.add() }, drop('Remove this point'),
        { label: 'Same width everywhere', hidden: none, accept: () => { const { half } = this.bench.sketch.widths[this.bench.index]; this.set('', (sketch) => { sketch.widths = [{ ...sketch.start, half }]; }); this.turnTo(tool); } }, ...last,
      ];
      case 'pieces': return [first, pick, ...this.pieceRows(place), { label: 'Add', value: () => NAMES[this.newPiece], change: (d) => { this.newPiece = cycled(PIECE_KINDS, this.newPiece, d); }, accept: () => this.add() }, drop('Remove this piece'), ...last];
      case 'items': return [
        first, pick, place,
        this.number('Across the road', LIMITS.lateral, 40, (lateral) => (Math.abs(lateral) < 5 ? 'Middle' : `${metres(Math.abs(lateral))} ${lateral > 0 ? 'left' : 'right'}`), ({ items }, i) => items[i].lateral, ({ items }, i, lateral) => { items[i].lateral = lateral; }, undefined, -1),
        this.number('Length', () => lengthRange(this.item.kind) ?? [0, 0], 100, metres, ({ items }, i) => items[i].length, ({ items }, i, length) => { items[i].length = length; }, () => this.item.kind === 'boost' || this.item.kind === 'leap'),
        this.number('Width', LIMITS.spot, 10, (half) => metres(half * 2), ({ items }, i) => items[i].half, ({ items }, i, half) => { items[i].half = half; }),
        {
          label: 'Shortcut', hidden: () => this.bench.index < 0 || this.item.kind !== 'leap', accept: () => this.cut(1), change: (d) => this.cut(d),
          value: () => { const landing = this.bench.leapOf(this.bench.index)?.landing; return !this.bench.settled ? 'Checking…' : !landing ? 'None' : landing.most ? `${landing.kmh} to ${landing.most} km/h` : `From ${landing.kmh} km/h`; },
          note: () => (this.lost === this.bench.place ? 'No corner here can be cut in the air' : 'Moves it to the next corner you can cut'),
        },
        { label: 'Add', value: () => NAMES[this.newItem], change: (d) => { this.newItem = cycled(ITEM_KINDS, this.newItem, d); }, accept: () => this.add() }, drop('Remove this one'), ...last,
      ];
      default: return [first, ...this.courseRows(), ...last];
    }
  }

  private get item(): Item { return this.bench.sketch.items[this.bench.index]; }
  private average(list: readonly number[]): number { return Math.round(list.reduce((sum, value) => sum + value, 0) / list.length); }

  /** Fila con una medida de lo que hay cogido. @param toRight -1 si el valor crece hacia la izquierda */
  private number(label: string, range: Range | (() => Range), step: number, text: (value: number) => string, read: (sketch: Sketch, index: number) => number, write: (sketch: Sketch, index: number, value: number) => void, hidden?: () => boolean, toRight = 1): MenuRow {
    return {
      label, hidden: () => this.bench.index < 0 || (hidden?.() ?? false), value: () => text(read(this.bench.sketch, this.bench.index)),
      change: (d) => {
        const { bench } = this, { index } = bench, now = read(bench.sketch, index), jump = Math.abs(now) > step * 40 ? step * 2 : step;
        this.set(`${label} ${index}`, (sketch) => write(sketch, index, Workbench.nudge(now, d * toRight, jump, typeof range === 'function' ? range() : range)));
      },
    };
  }

  private cornerRows(): MenuRow[] {
    return [
      this.number('Radius', LIMITS.radius, 50, (radius) => { const { radii } = this.bench.compiled, fits = radii[this.bench.index]; return fits < radius - 10 ? `${metres(radius)}, ${Math.round(fits / 10)} fit` : metres(radius); }, ({ corners }, i) => corners[i].radius, ({ corners }, i, radius) => { corners[i].radius = radius; }),
      {
        label: 'Banking', value: () => { const { bank } = this.bench.sketch.corners[this.bench.index]; return bank === null ? 'As the course' : degrees(bank); },
        change: (d) => {
          const { bench } = this, { index } = bench, { bank } = bench.sketch.corners[index];
          // Un paso por debajo de cero vuelve a llevar el de toda la pista.
          const next = bank === null ? (d > 0 ? 0 : LIMITS.bank[1]) : bank + d * BANK_STEP;
          this.set(`bank ${index}`, ({ corners }) => { corners[index].bank = next < -0.01 || next > LIMITS.bank[1] + 0.01 ? null : next; });
        },
      },
      { label: 'Add a corner', accept: () => this.add(), note: () => 'Halfway to the next one' },
      { label: 'Add a chicane', accept: () => { this.bench.addChicane(); this.show(); }, note: () => 'On the way to the next one' },
      { label: 'Remove this corner', hidden: () => this.bench.sketch.corners.length <= LIMITS.corners[0], accept: () => this.remove() },
    ];
  }

  private pieceRows(place: MenuRow): MenuRow[] {
    const kind = (): PieceKind | null => (this.bench.index >= 0 && this.bench.layer === 'pieces' ? this.bench.sketch.pieces[this.bench.index].kind : null), not = (...kinds: PieceKind[]) => (): boolean => !kinds.includes(kind() as PieceKind);
    /** Una medida que solo tiene una clase de pieza. */
    const of = <K extends string>(label: string, key: K, range: Range | (() => Range), step: number, text: (value: number) => string, ...kinds: PieceKind[]): MenuRow =>
      this.number(label, range, step, text, ({ pieces }, i) => (pieces[i] as unknown as Record<K, number>)[key] ?? 0, ({ pieces }, i, value) => { Object.assign(pieces[i], { [key]: value }); }, not(...kinds));
    return [
      place,
      of('Length', 'length', () => lengthRange(kind() ?? 'open') ?? [0, 0], 100, metres, 'tube', 'cylinder', 'half pipe', 'tunnel', 'open'),
      of('Width', 'half', () => { const piece = this.bench.sketch.pieces[this.bench.index]; return isRound(piece) ? roundRange(piece.kind) : [0, 0]; }, 20, (half) => metres(half * 2), 'tube', 'cylinder', 'half pipe'),
      of('Radius', 'radius', LIMITS.loop, 50, metres, 'loop'),
      {
        label: 'Exit', hidden: not('loop'),
        value: () => { const piece = this.bench.sketch.pieces[this.bench.index]; return piece?.kind === 'loop' ? `${metres(Math.abs(piece.shift))} ${piece.shift > 0 ? 'left' : 'right'}` : ''; },
        change: (d) => {
          const { index } = this.bench;
          this.set(`Exit ${index}`, ({ pieces }) => {
            const piece = pieces[index];
            if (piece.kind !== 'loop') return;
            const next = Math.round(piece.shift / 100 - d) * 100;
            // Por en medio, la salida quedaría encima de la entrada: se pasa al otro lado.
            piece.shift = Math.abs(next) < LEAST_SHIFT ? -Math.sign(piece.shift) * LEAST_SHIFT : next;
          });
        },
      },
      of('Ramp height', 'rise', LIMITS.rise, 10, metres, 'jump'),
      of('Landing drop', 'drop', LIMITS.drop, 50, metres, 'jump'),
    ];
  }

  private courseRows(): MenuRow[] {
    const sketch = (): Sketch => this.bench.sketch, music = Object.keys(MUSIC_NAMES) as RaceTheme[];
    return [
      {
        label: 'Name', value: () => (this.entry.editing ? this.entry.shown : sketch().name), note: () => 'Select it to type your own',
        change: () => this.set('name', (s) => { s.name = nameFor(s.place, Math.random); }), accept: () => this.entry.open(sketch().name),
      },
      { label: 'Setting', value: () => TRAIT_NAMES.place.values[PLACES.indexOf(sketch().place)], change: (d) => this.set('place', (s) => { s.place = cycled(PLACES, s.place, d); }) },
      { label: 'Music', value: () => MUSIC_NAMES[sketch().music], change: (d) => this.set('music', (s) => { s.music = cycled(music, s.music, d); }) },
      { label: 'Colour', value: () => `${NEONS.findIndex((neon) => neon === sketch().neon) + 1} of ${NEONS.length}`, chip: () => hex(sketch().neon), change: (d) => this.set('neon', (s) => { s.neon = cycled<number>(NEONS, s.neon, d); }) },
      { label: 'Banking', value: () => degrees(sketch().bank), change: (d) => this.set('bank', (s) => { s.bank = Workbench.nudge(s.bank, d, BANK_STEP, LIMITS.bank); }) },
      {
        label: 'Boost pads', value: () => { const count = sketch().items.filter(({ kind }) => kind === 'boost').length, { pads } = this.spread; return pads ? `${nameOf('pads', pads)}: ${count}` : String(count); },
        note: () => 'Lays them all again. Undo brings yours back', change: (d) => this.layBoosts(cycled(TRAITS.pads, this.spread.pads ?? 'normal', this.spread.pads ? d : 0), this.spread.chain),
      },
      { label: 'Boost chains', value: () => nameOf('chain', this.spread.chain), hidden: () => this.spread.pads === null || this.spread.pads === 'none', change: (d) => this.layBoosts(this.spread.pads ?? 'normal', cycled(TRAITS.chain, this.spread.chain, d)) },
      { label: 'Energy zones', value: () => String(this.bench.zones), change: (d) => this.layEnergy(Workbench.nudge(this.bench.zones, d, 1, [1, 5]), this.spread.width ?? 'normal') },
      { label: 'Energy width', value: () => (this.spread.width ? nameOf('pitWidth', this.spread.width) : 'As it is'), hidden: () => this.bench.zones === 0, change: (d) => this.layEnergy(this.bench.zones, cycled(TRAITS.pitWidth, this.spread.width ?? 'normal', this.spread.width ? d : 0)) },
      { label: 'Move the start line', value: () => '', change: (d) => { this.bench.moveStart(d * STRIDE); this.refresh(); } },
    ];
  }

  /** Lleva la banda de salto que hay cogida a la siguiente curva que se pueda atajar, o a la anterior. */
  private cut(direction: number): void {
    this.lost = this.bench.aim(direction) ? -1 : this.bench.place;
    this.show();
  }
  /** Reparte los turbos por toda la vuelta. */
  private layBoosts(pads: Traits['pads'], chain: Traits['chain']): void {
    Object.assign(this.spread, { pads, chain });
    this.bench.layPads(pads, chain);
    this.refresh();
  }
  /** Y las zonas de recarga. */
  private layEnergy(zones: number, width: Traits['pitWidth']): void {
    this.spread.width = width;
    this.bench.layPits(zones, width);
    this.refresh();
  }

  // Lo que se ve.

  /** Tras cambiar lo que hay cogido: que se vea en la planta. */
  private show(): void {
    const { bench, tool, plan } = this;
    if (tool === 'course' || bench.index >= 0) plan.reveal(plan.gripOf(bench, tool, tool === 'course' ? 0 : bench.index));
    this.refresh();
  }

  private refresh(): void {
    const { bench, tool, root } = this;
    const { sketch } = bench, { theme } = SETTINGS[sketch.place];
    root.style.setProperty('--neon', hex(sketch.neon));
    root.style.setProperty('--sky', hex(theme.skyHorizon));
    this.title.textContent = sketch.name;
    this.menus[tool].refresh();
    this.hint.innerHTML = `<span>${TOOLS.find((entry) => entry.tool === tool)!.hint}</span><span><kbd class="key">LB</kbd><kbd class="key">RB</kbd> Next one <kbd class="key">Right stick</kbd> Move it <kbd class="key">LT</kbd><kbd class="key">RT</kbd> Zoom <kbd class="key">X</kbd> Undo <kbd class="key">Y</kbd> Test drive <kbd class="b">B</kbd> Done</span>`;
    this.report();
  }

  /** Cómo está la pista: lo que mide, lo que han dicho los pilotos de pruebas y lo que se ve mal. */
  private report(): void {
    const { bench, state } = this, line = (text: string, className: string): HTMLElement => Object.assign(document.createElement('p'), { textContent: text, className });
    const { warnings, kmh, proven, track } = bench, lines = [line(kilometres(track.length), 'length')];
    if (kmh !== null) lines.push(line(`Test pilots: ${Math.round(kmh)} km/h average`, 'good'));
    else if (!proven) lines.push(line('Test pilots on their way…', 'wait'));
    const said = new Map<string, number>();
    for (const { text } of warnings) said.set(text, (said.get(text) ?? 0) + 1);
    for (const [text, times] of said) lines.push(line(times > 1 ? `${text} (${times} places)` : text, 'bad'));
    if (this.failed) lines.push(line('The browser would not save this course: save it to a file', 'bad'));
    state.replaceChildren(...lines);
  }

  private save(): void {
    if (!this.unsaved) return;
    const { bench, id } = this;
    this.failed = !keepOwn(id, bench.sketch, bench.kmh);
    this.unsaved = false;
  }

  /** Una llamada por fotograma. */
  draw(seconds: number): void {
    const { bench, tool, model } = this, neon = hex(bench.sketch.neon), done = bench.update();
    if (done === 'rebuilt') {
      this.shape = buildModel(bench.track);
      this.unsaved = true;
      // Los atajos de las bandas de salto no se saben hasta que se ha rehecho la pista.
      this.menus[tool].refresh();
    } else if (done === 'tested') {
      // Se guarda cuando se deja de tocar, con la opinión de los pilotos.
      this.unsaved ||= findOwn(this.id)?.kmh !== bench.kmh;
      this.save();
    }
    if (done) this.report();
    this.plan.draw(bench, tool, neon, seconds);
    this.strip.draw(bench, tool, neon, this.drag?.from === 'strip');
    fitCanvas(model);
    drawModel(model, this.shape, 0.5 + seconds * TURN_RATE, bench.sketch.neon);
  }
}
