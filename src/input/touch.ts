import { clamp } from '../math/vec3';
import type { Action } from './inputManager';
import { KnockDetector } from './knock';

/** Desde dónde cuenta la palanca táctil, de 0 a 1. A lo largo pide más: subir o bajar el pulgar al girar no debe mover el morro. */
const DEAD_X = 0.1;
const DEAD_Y = 0.34;
/** Cerca del centro responde algo menos que en línea recta: con el pulgar sobre un cristal cuesta más afinar que con una palanca. */
const CURVE = 1.2;

const settle = (v: number, dead: number): number => (Math.abs(v) <= dead ? 0 : Math.sign(v) * (clamp((Math.abs(v) - dead) / (1 - dead), 0, 1) ** CURVE));

/** La pantalla de un teléfono o de una tableta es lo primero con lo que se maneja el equipo: ni ratón ni teclado. */
export const isHandheld = (): boolean => globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false;

/**
 * Lo que se hace con los dedos. Lo escriben los mandos dibujados en la pantalla (hud/touchPad.ts y hud/touchBar.ts), que son los
 * que saben dónde se toca, y lo lee el mando único de quien juega solo (inputManager.ts), igual que las teclas.
 */
export class TouchInput {
  /** Se está jugando con los dedos: hay que enseñar los mandos de la pantalla. */
  active = isHandheld();
  /** Lo que pone el gas solo, cuando toca: sujetar un botón toda la carrera cansa el pulgar y tapa la vista. */
  cruise = false;
  /** Los mandos de la carrera están puestos: un golpecito en el teléfono da el turbo. */
  driving = false;
  readonly knock = new KnockDetector();
  private x = 0;
  private y = 0;
  private readonly held = new Set<Action>();
  /** Pulsaciones aún no leídas: un toque muy breve nunca se pierde entre dos pasos. */
  private readonly tapped = new Set<Action>();

  /** Palanca, de -1 a 1: a la derecha y hacia abajo. */
  lean(x: number, y: number): void {
    this.x = settle(x, DEAD_X);
    this.y = settle(y, DEAD_Y);
  }

  get steer(): number { return this.x; }
  get pitch(): number { return this.y; }

  press(action: Action): void {
    if (this.held.has(action)) return;
    this.held.add(action);
    this.tapped.add(action);
  }

  release(action: Action): void { this.held.delete(action); }

  /** Un toque suelto. */
  tap(action: Action): void { this.tapped.add(action); }

  /** Se levantan todos los dedos. */
  letGo(): void {
    this.x = this.y = 0;
    this.held.clear();
  }

  isDown(action: Action): boolean { return this.held.has(action); }
  isTapped(action: Action): boolean { return this.tapped.has(action); }
  /** Tras leerlas. */
  forgetTaps(): void { this.tapped.clear(); }

  get used(): boolean { return this.held.size > 0 || this.x !== 0 || this.y !== 0; }
}
