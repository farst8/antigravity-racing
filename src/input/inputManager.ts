import { clamp } from '../math/vec3';
import type { DriveInput } from './driveInput';
import { neutralInput } from './driveInput';
import { KNOCK_LIMITS, MotionSensor } from './knock';
import { Rumble } from './rumble';
import { TouchInput } from './touch';

/** Teclas por `code`: funcionan igual en cualquier distribución de teclado. */
const KEYS = {
  accelerate: ['ArrowUp', 'Space', 'KeyX'],
  brake: ['ArrowDown'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  noseDown: ['KeyW'],
  noseUp: ['KeyS'],
  strafeLeft: ['KeyQ', 'KeyZ'],
  strafeRight: ['KeyE', 'KeyC'],
  boost: ['ShiftLeft', 'ShiftRight', 'KeyF'],
  spin: ['KeyG'],
  view: ['KeyV'],
  pause: ['KeyP', 'Escape'],
  reset: ['Backspace', 'KeyR'],
  mute: ['KeyM'],
  music: ['KeyN'],
  meter: ['KeyT'],
  copy: ['KeyL'],
  // En los menús las mismas teclas tienen otro sentido.
  menuUp: ['ArrowUp', 'KeyW'],
  menuDown: ['ArrowDown', 'KeyS'],
  menuLeft: ['ArrowLeft', 'KeyA'],
  menuRight: ['ArrowRight', 'KeyD'],
  accept: ['Enter', 'NumpadEnter', 'Space'],
  cancel: ['Escape', 'Backspace'],
  // Y en el editor de pistas. Con «grab» apretado, las flechas mueven lo que hay cogido.
  previous: ['KeyQ'],
  next: ['KeyE'],
  zoomIn: ['NumpadAdd', 'Equal', 'BracketRight'],
  zoomOut: ['NumpadSubtract', 'Minus', 'Slash'],
  grab: ['ShiftLeft', 'ShiftRight'],
  tryOut: ['KeyG'],
  undo: ['KeyU'],
  redo: ['KeyY'],
  remove: ['Delete'],
} as const;
export type Action = keyof typeof KEYS;

/** Botones del mando estándar de la Gamepad API. */
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;
const PAD_ACTIONS: Partial<Record<Action, readonly number[]>> = {
  accelerate: [PAD.A], boost: [PAD.B], brake: [PAD.X],
  strafeLeft: [PAD.LB, PAD.LT], strafeRight: [PAD.RB, PAD.RT],
  spin: [PAD.Y],
  left: [PAD.LEFT], right: [PAD.RIGHT],
  view: [PAD.R3], pause: [PAD.START], reset: [PAD.BACK],
  menuUp: [PAD.UP], menuDown: [PAD.DOWN], menuLeft: [PAD.LEFT], menuRight: [PAD.RIGHT],
  accept: [PAD.A], cancel: [PAD.B],
  previous: [PAD.LB], next: [PAD.RB], zoomIn: [PAD.RT], zoomOut: [PAD.LT], tryOut: [PAD.Y], undo: [PAD.X],
};

const ACTIONS = Object.keys(KEYS) as Action[];
const KEY_TO_ACTIONS = new Map<string, Action[]>();
for (const action of ACTIONS) for (const code of KEYS[action]) KEY_TO_ACTIONS.set(code, [...(KEY_TO_ACTIONS.get(code) ?? []), action]);

/** La palanca también mueve los menús: cuenta como pulsación al pasar de aquí, y se repite si se mantiene. */
const MENU_STICK = 0.55;
const REPEAT_DELAY = 24;
const REPEAT_EVERY = 8;
const MENU_MOVES = ['menuUp', 'menuDown', 'menuLeft', 'menuRight'] as const satisfies readonly Action[];

/** racer.c: el giro se ignora por debajo del 10 % del recorrido. */
const DEAD_ZONE = 0.1;
/** Con teclado el giro llega a tope en 5 pasos (83 ms) y se suelta en 4. */
const KEY_STEER_ATTACK = 0.2;
const KEY_STEER_RELEASE = 0.25;

/** racer.c, tiltUpInput = stickY / 63: el morro llega a tope antes que la palanca, también en diagonal. El giro, igual con las físicas del original. */
const STICK_GAIN = 1.27;

const applyDeadZone = (v: number): number =>
  Math.abs(v) < DEAD_ZONE ? 0 : clamp((v - Math.sign(v) * DEAD_ZONE) / (1 - DEAD_ZONE), -1, 1);

/** El giro del original: proporcional a la palanca desde el centro; por debajo del 10 % no cuenta. */
const direct = (v: number): number => (Math.abs(v * STICK_GAIN) < DEAD_ZONE ? 0 : clamp(v * STICK_GAIN, -1, 1));

/** Lo que un menú necesita saber de quien lo maneja. */
export interface Buttons {
  /** Se ha pulsado algo en este paso. */
  readonly anyPressed: boolean;
  wasPressed(action: Action): boolean;
}

/** Teclas pulsadas. Lo leen todos los mandos que incluyen el teclado. */
class Keyboard {
  private readonly keys = new Set<string>();
  /** Pulsaciones aún no leídas: una tecla muy breve nunca se pierde entre dos pasos. */
  private readonly tapped = new Set<Action>();

  constructor(target: Window) {
    target.addEventListener('keydown', (e) => {
      const actions = KEY_TO_ACTIONS.get(e.code);
      if (!actions || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      for (const action of actions) this.tapped.add(action);
    });
    target.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    target.addEventListener('blur', () => { this.keys.clear(); });
  }

  isTapped(action: Action): boolean { return this.tapped.has(action); }
  isDown(action: Action): boolean { return KEYS[action].some((code) => this.keys.has(code)); }
  /** Tras leerlas en todos los mandos. */
  forgetTaps(): void { this.tapped.clear(); }
}

/** Lo que alguien tiene en las manos: el teclado, un mando de juego o todo a la vez. */
export class Controller implements Buttons {
  readonly drive: DriveInput = neutralInput();
  /** Palanca derecha, para girar lo que se mira en los menús: x a la derecha, y hacia abajo. */
  readonly look = { x: 0, y: 0 };
  private readonly held = new Set<Action>();
  private readonly pressed = new Set<Action>();
  private readonly heldSteps = new Map<Action, number>();
  private keySteer = 0;
  /** Se iba con el gas puesto solo en el paso anterior. */
  private cruising = false;
  /** Gira como la palanca del original, sin suavizar el centro. */
  directSteering = false;
  /** Mando que se tocó por última vez: si hay varios para una sola persona, vibra ese y no los que están en la mesa. */
  private inHand = -1;
  readonly rumble = new Rumble(() => {
    const pads = this.pads(), last = pads.filter((pad) => pad.index === this.inHand);
    return last.length > 0 ? last : pads.slice(0, 1);
  }, () => this.touch?.active ?? false, (ms) => this.touch?.knock.buzzing(ms, performance.now()));

  /** @param name con el que se recuerda; @param pads mandos de juego que escucha en cada paso; @param touch los mandos de la pantalla, si también valen */
  constructor(readonly name: string, private readonly keyboard: Keyboard | null, private readonly pads: () => readonly Gamepad[], private readonly touch: TouchInput | null = null) {}

  /** Falso si era un mando y se ha desenchufado o se ha quedado sin pilas. */
  get connected(): boolean { return this.keyboard !== null || this.pads().length > 0; }

  /** Se ha pulsado algo en este paso. */
  get anyPressed(): boolean { return this.pressed.size > 0; }

  wasPressed(action: Action): boolean { return this.pressed.has(action); }
  isDown(action: Action): boolean { return this.held.has(action); }

  /** @returns si se está usando */
  poll(): boolean {
    const pads = this.pads(), { keyboard, touch, held, pressed } = this;
    this.inHand = pads.find(isTouched)?.index ?? this.inHand;
    const [x, y] = [0, 1].map((axis) => furthest(pads, axis));
    const stick = menuMove(x, y);
    pressed.clear();
    for (const action of ACTIONS) {
      const tapped = (keyboard?.isTapped(action) ?? false) || (touch?.isTapped(action) ?? false);
      const down = tapped || action === stick || (keyboard?.isDown(action) ?? false) || (touch?.isDown(action) ?? false)
        || (PAD_ACTIONS[action]?.some((b) => pads.some((pad) => pad.buttons[b]?.pressed)) ?? false);
      if (down && (!held.has(action) || tapped)) pressed.add(action);
      if (down) held.add(action);
      else held.delete(action);
    }
    for (const action of MENU_MOVES) {
      const steps = held.has(action) ? (this.heldSteps.get(action) ?? 0) + 1 : 0;
      this.heldSteps.set(action, steps);
      if (steps > REPEAT_DELAY && steps % REPEAT_EVERY === 0) pressed.add(action);
    }

    const target = Number(held.has('right')) - Number(held.has('left'));
    if (target !== 0 && target * this.keySteer < 0) this.keySteer = 0;
    const rate = target === 0 ? KEY_STEER_RELEASE : KEY_STEER_ATTACK;
    this.keySteer += clamp(target - this.keySteer, -rate, rate);

    const stickX = applyDeadZone(x), stickY = applyDeadZone(y), d = this.drive;
    d.steer = clamp(this.keySteer + (this.directSteering ? direct(x) : stickX) + (touch?.steer ?? 0), -1, 1);
    d.pitch = clamp(Number(held.has('noseUp')) - Number(held.has('noseDown')) + stickY * STICK_GAIN + (touch?.pitch ?? 0), -1, 1);
    d.brake = held.has('brake') || furthest(pads, 3) > 0.5;
    // El gas que se pone solo se quita al frenar, y al volver cuenta como pulsarlo de nuevo: así también se recupera el agarre con un toque.
    const cruising = touch !== null && touch.active && touch.cruise && !d.brake;
    d.accelerate = held.has('accelerate') || cruising;
    d.acceleratePressed = pressed.has('accelerate') || (cruising && !this.cruising);
    this.cruising = cruising;
    d.boostPressed = pressed.has('boost');
    d.strafeLeft = held.has('strafeLeft');
    d.strafeRight = held.has('strafeRight');
    d.strafeLeftPressed = pressed.has('strafeLeft');
    d.strafeRightPressed = pressed.has('strafeRight');
    d.spinPressed = pressed.has('spin');
    this.look.x = applyDeadZone(furthest(pads, 2));
    this.look.y = applyDeadZone(furthest(pads, 3));
    return held.size > 0 || (touch?.used ?? false) || stickX !== 0 || stickY !== 0 || this.look.x !== 0 || this.look.y !== 0;
  }
}

const isTouched = (pad: Gamepad): boolean => pad.buttons.some((b) => b.pressed) || pad.axes.some((v) => Math.abs(v) > MENU_STICK);

/** Entre varios mandos manda la palanca que esté más lejos del centro. */
const furthest = (pads: readonly Gamepad[], axis: number): number =>
  pads.reduce((best, pad) => (Math.abs(pad.axes[axis] ?? 0) > Math.abs(best) ? pad.axes[axis] : best), 0);

/** Dirección de menú que marca la palanca izquierda, si la hay. */
function menuMove(x: number, y: number): Action | null {
  if (Math.max(Math.abs(x), Math.abs(y)) < MENU_STICK) return null;
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? 'menuLeft' : 'menuRight';
  return y < 0 ? 'menuUp' : 'menuDown';
}

/** La Gamepad API admite cuatro mandos a la vez. */
const MAX_PADS = 4;

/** Teclado y mandos: todos juntos para los menús y para quien juega solo, y cada uno por su lado cuando juegan dos. */
export class InputManager {
  /** Todo lo que haya, como si fuera un solo mando. */
  readonly all: Controller;
  /** Los mandos dibujados en la pantalla. */
  readonly touch = new TouchInput();
  /** El sensor de movimiento del teléfono, para dar el turbo con un golpecito. */
  readonly motion: MotionSensor;
  /** El teclado y cada mando, por separado. */
  readonly devices: readonly Controller[];
  /** Hora de la última vez que alguien tocó el teclado, un mando o el ratón. */
  lastUse = performance.now();
  private readonly keyboard: Keyboard;
  private pads: readonly Gamepad[] = [];
  private strangers = 0;
  /** Fuerza de la vibración, de 0 a 1. */
  rumbleGain = 1;

  constructor(target: Window) {
    this.keyboard = new Keyboard(target);
    this.motion = new MotionSensor(target, this.touch.knock);
    this.all = new Controller('todos', this.keyboard, () => this.pads, this.touch);
    this.devices = [
      new Controller('teclado', this.keyboard, () => []),
      ...Array.from({ length: MAX_PADS }, (_, i) => new Controller(`mando-${i}`, null, () => this.pads.filter((pad) => pad.index === i))),
    ];
    for (const type of ['keydown', 'pointerdown', 'pointermove', 'wheel']) target.addEventListener(type, () => { this.lastUse = performance.now(); }, { passive: true });
    // Se juega con lo último que se haya tocado: con el dedo salen los mandos de la pantalla, y con el ratón o con un mando de verdad se quitan.
    target.addEventListener('pointerdown', (event) => { this.touch.active = event.pointerType === 'touch' || (this.touch.active && event.pointerType !== 'mouse'); }, { passive: true, capture: true });
    // Tocar un botón de un menú también sacude el teléfono, y no es un golpe. En carrera lo dicen los mandos; un toque donde no hay nada que pulsar sí vale.
    for (const type of ['pointerdown', 'pointerup'] as const) {
      target.addEventListener(type, ({ target: on }) => { if (!this.touch.driving && on instanceof Element && on.closest('button, a, .row')) this.touch.knock.touched(performance.now()); }, { passive: true, capture: true });
    }
  }

  /** Cuánto cuesta el golpecito del turbo. @param strength puesto en KNOCK_LIMITS; nulo, no se usa */
  set knocking(strength: number | null) {
    this.touch.knock.limit = strength === null ? Infinity : KNOCK_LIMITS[strength];
    this.motion.use(strength !== null);
  }

  /** Con las físicas del original, la palanca gira como allí. */
  set directSteering(on: boolean) { for (const hand of [this.all, ...this.devices]) hand.directSteering = on; }

  /** Todos los mandos callan en el acto. */
  still(): void { for (const hand of [this.all, ...this.devices]) hand.rumble.still(); }

  /** Mandos enchufados que el navegador no sabe interpretar. */
  get unknownPads(): number { return this.strangers; }

  /** Lee teclado y mandos. Se llama una vez por paso de simulación. */
  poll(): void {
    const plugged = (navigator.getGamepads?.() ?? []).filter((pad): pad is Gamepad => pad?.connected === true);
    this.pads = plugged.filter((pad) => pad.mapping === 'standard');
    this.strangers = plugged.length - this.pads.length;
    if (this.touch.active && this.pads.some(isTouched)) {
      this.touch.active = false;
      this.touch.letGo();
    }
    if (this.touch.knock.take(performance.now()) && this.touch.active && this.touch.driving) this.touch.tap('boost');
    if (this.all.poll()) this.lastUse = performance.now();
    for (const device of this.devices) device.poll();
    for (const hand of [this.all, ...this.devices]) hand.rumble.step(this.rumbleGain);
    this.keyboard.forgetTaps();
    this.touch.forgetTaps();
  }
}
