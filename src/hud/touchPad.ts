import type { Action } from '../input/inputManager';
import type { TouchInput } from '../input/touch';
import { clamp } from '../math/vec3';
import './touch.css';

/** Cómo está el turbo de quien corre: en la primera vuelta todavía no hay. */
export type BoostState = 'locked' | 'ready' | 'on';
/** Qué hay que enseñar: los mandos, o nada más que la carrera, donde un toque cuenta como aceptar. */
export type PadState = { readonly boost: BoostState; readonly gas: boolean } | 'watch';

type Key = 'accelerate' | 'brake' | 'strafeLeft' | 'strafeRight' | 'spin' | 'boost';
const LABELS: ReadonlyArray<readonly [key: Key, mark: string, label: string]> = [
  ['accelerate', '', 'Gas'], ['brake', '', 'Brake'], ['strafeLeft', '«', 'Slide'], ['strafeRight', '»', 'Slide'], ['spin', '', 'Spin'], ['boost', '', 'Boost'],
];

/** Un dedo cuenta para un botón hasta esta distancia de su borde, en píxeles: entre dos vecinos, para los dos. */
const REACH = 11;
/** Hasta dónde se coge la palanca, desde su centro y respecto a su radio: no hace falta mirar para acertar. */
const GRASP = 2.8;
/** Recorrido de la palanca hasta el tope, respecto al tamaño de un botón. */
const THROW = 0.86;

interface Spot { readonly key: Key | 'pause'; readonly box: DOMRect }
interface Finger { on: Set<Key> }

/**
 * Los mandos de la carrera en una pantalla táctil. La palanca está siempre en el mismo sitio y apunta desde su centro hacia donde esté el
 * pulgar izquierdo; los botones se pueden recorrer sin levantar el derecho, y entre dos se pulsan ambos.
 */
export class TouchPad {
  private readonly root = document.createElement('div');
  private readonly thumb = document.createElement('div');
  private readonly knob = document.createElement('i');
  private readonly keys = new Map<Key, HTMLElement>();
  private readonly halt = document.createElement('div');
  private spots: readonly Spot[] = [];
  private readonly fingers = new Map<number, Finger>();
  /** El dedo que lleva la palanca. */
  private steering = -1;
  /** Dónde está su centro, hasta dónde se coge y lo que recorre, en píxeles. */
  private stick = { x: 0, y: 0, grasp: 0, travel: 50 };
  private shown = '';

  constructor(container: HTMLElement, private readonly input: TouchInput) {
    this.root.className = 'touchpad';
    this.root.hidden = true;
    this.thumb.className = 'thumb';
    this.thumb.append(this.knob);
    this.halt.className = 'halt';
    this.halt.ariaLabel = 'Pause';
    this.root.append(this.thumb, this.halt);
    for (const [key, mark, label] of LABELS) {
      const button = document.createElement('div');
      button.className = 'knob';
      button.dataset.key = key;
      if (mark) button.append(Object.assign(document.createElement('b'), { textContent: mark }));
      button.append(Object.assign(document.createElement('span'), { textContent: label }));
      this.keys.set(key, button);
      this.root.append(button);
    }
    container.append(this.root);
    // Sin esto, un dedo en el borde de la pantalla pasa de página en vez de girar.
    this.root.addEventListener('touchstart', (event) => { if (event.cancelable) event.preventDefault(); }, { passive: false });
    this.root.addEventListener('pointerdown', (event) => this.down(event));
    this.root.addEventListener('pointermove', (event) => this.move(event));
    for (const type of ['pointerup', 'pointercancel'] as const) this.root.addEventListener(type, ({ pointerId }) => this.up(pointerId));
    window.addEventListener('resize', () => { this.spots = []; });
  }

  /** Una llamada por fotograma. @param state lo que toca enseñar; nulo, nada */
  update(state: PadState | null): void {
    const look = state === null ? '' : state === 'watch' ? 'watch' : `${state.boost} ${state.gas ? 'gas' : 'auto'}`;
    if (look === this.shown) return;
    const [before] = this.shown.split(' '), [now] = look.split(' ');
    this.shown = look;
    this.input.driving = state !== null && state !== 'watch';
    this.root.hidden = state === null;
    this.root.classList.toggle('watch', state === 'watch');
    if (state === null || state === 'watch') {
      this.letGo();
      return;
    }
    this.root.classList.toggle('gas', state.gas);
    const boost = this.keys.get('boost');
    if (boost) {
      boost.dataset.state = now;
      // Que se note el momento en que se puede usar.
      if (before === 'locked' && now === 'ready') boost.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 700, iterations: 2 });
    }
    this.spots = [];
  }

  /** Se levantan todos los dedos: los mandos se han quitado de delante. */
  private letGo(): void {
    this.fingers.clear();
    this.steering = -1;
    this.input.letGo();
    this.thumb.classList.remove('held');
    this.knob.style.transform = '';
    for (const button of this.keys.values()) button.classList.remove('down');
  }

  /** Dónde ha quedado cada botón. Se mide cuando cambia algo, y no en cada toque. */
  private measure(): readonly Spot[] {
    if (this.spots.length > 0) return this.spots;
    const spots: Spot[] = [{ key: 'pause', box: this.halt.getBoundingClientRect() }];
    for (const [key, button] of this.keys) {
      const box = button.getBoundingClientRect();
      if (box.width > 0) spots.push({ key, box });
    }
    const { left, top, width } = this.thumb.getBoundingClientRect();
    this.stick = { x: left + width / 2, y: top + width / 2, grasp: (width / 2) * GRASP, travel: (this.keys.get('boost')?.getBoundingClientRect().width || 62) * THROW };
    return this.spots = spots;
  }

  private under(x: number, y: number): readonly Spot[] {
    return this.measure().filter(({ box: { left, right, top, bottom } }) => x > left - REACH && x < right + REACH && y > top - REACH && y < bottom + REACH);
  }

  private down({ pointerId, clientX: x, clientY: y }: PointerEvent): void {
    if (this.shown === 'watch') {
      this.input.tap('accept');
      return;
    }
    const spots = this.under(x, y), { stick } = this;
    if (spots.some(({ key }) => key === 'pause')) {
      this.input.tap('pause');
      return;
    }
    // Un dedo en un mando sacude el teléfono, y no es el golpecito del turbo.
    if (spots.length === 0 && Math.hypot(x - stick.x, y - stick.y) < stick.grasp) {
      this.input.knock.touched(performance.now());
      if (this.steering >= 0) return;
      this.steering = pointerId;
      this.thumb.classList.add('held');
      this.steer(x, y);
      return;
    }
    if (spots.length > 0) this.input.knock.touched(performance.now());
    this.fingers.set(pointerId, { on: new Set() });
    this.touch(pointerId, x, y);
  }

  private move({ pointerId, clientX: x, clientY: y }: PointerEvent): void {
    if (pointerId === this.steering) this.steer(x, y);
    else if (this.fingers.has(pointerId)) this.touch(pointerId, x, y);
  }

  private up(pointerId: number): void {
    if (pointerId === this.steering) {
      this.steering = -1;
      this.input.lean(0, 0);
      this.input.knock.touched(performance.now());
      this.thumb.classList.remove('held');
      this.knob.style.transform = '';
      return;
    }
    const finger = this.fingers.get(pointerId);
    if (!finger) return;
    if (finger.on.size > 0) this.input.knock.touched(performance.now());
    this.fingers.delete(pointerId);
    for (const key of finger.on) this.lift(key);
  }

  private steer(x: number, y: number): void {
    this.measure();
    const { stick } = this, dx = (x - stick.x) / stick.travel, dy = (y - stick.y) / stick.travel, most = Math.max(1, Math.hypot(dx, dy)) / stick.travel;
    // Cada sentido llega al tope por su cuenta: girar del todo no quita bajar el morro del todo.
    this.input.lean(clamp(dx, -1, 1), clamp(dy, -1, 1));
    this.knob.style.transform = `translate(${dx / most}px, ${dy / most}px)`;
  }

  /** Un dedo está en un punto: se pulsan los botones que tiene debajo y se sueltan los que ha dejado. */
  private touch(pointerId: number, x: number, y: number): void {
    const finger = this.fingers.get(pointerId);
    if (!finger) return;
    const now = new Set<Key>();
    for (const { key } of this.under(x, y)) if (key !== 'pause') now.add(key);
    const before = finger.on;
    finger.on = now;
    for (const key of before) if (!now.has(key)) this.lift(key);
    for (const key of now) {
      if (before.has(key)) continue;
      this.input.press(key as Action);
      this.keys.get(key)?.classList.add('down');
    }
  }

  /** Suelta un botón, si no lo tiene otro dedo. */
  private lift(key: Key): void {
    if ([...this.fingers.values()].some(({ on }) => on.has(key))) return;
    this.input.release(key);
    this.keys.get(key)?.classList.remove('down');
  }
}
