import type { Buttons } from '../input/inputManager';
import { STEPS_PER_SECOND } from '../physics/constants';
import type { Cover } from './cover';
import { lettering } from './lettering';
import { neonWord } from './neon';
import { byTouch } from './touchMode';

/**
 * Hasta dónde hay que oír la música, en segundos: es la primera frase de «Title», que calla justo antes de que entre
 * la batería. El original cierra el paso 80 pasos (title.c, Title_Update), que siguen valiendo si no hay música.
 */
const FIRST_PHRASE = 4.42;
const LOCKED_STEPS = 80;
/** Tiempo que se da al navegador para arrancar la música por su cuenta antes de pedir que se pulse algo. */
const PATIENCE = 0.7 * STEPS_PER_SECOND;
/** Y para que suene después de haber pulsado: con el mando, Firefox no lo permite nunca. */
const GRACE = 0.6 * STEPS_PER_SECOND;

/** Portada: espera a la música, la deja sonar un poco y entonces acepta Start. */
export class TitleScreen {
  private readonly root = document.createElement('div');
  private readonly prompt = document.createElement('div');
  private readonly name = document.createElement('div');
  private readonly nudge = document.createElement('p');
  private steps = 0;
  /** Paso en el que se pulsó algo sin que sonara nada todavía. */
  private pressedAt = -1;
  /** Paso en el que empezó el espectáculo: la música, o la espera sin ella. */
  private startedAt = -1;
  private open = false;
  private clicked = false;
  /** En la segunda visita, desde el menú, no se hace esperar tanto. */
  private seen = false;

  constructor(container: HTMLElement, private readonly cover: Cover) {
    this.root.className = 'title';
    this.root.hidden = true;
    this.prompt.className = 'prompt';
    this.name.className = 'name';
    this.prompt.innerHTML = `<svg viewBox="0 0 300 52" role="img" aria-label="Push Start">${neonWord('Push Start', '#ff2f5e', { x: 150, y: 9, width: 284, height: 34 })}</svg>`;
    this.nudge.className = 'nudge';
    this.root.append(this.name, this.nudge, this.prompt);
    this.root.addEventListener('pointerdown', () => { this.clicked = true; });
    container.append(this.root);
  }

  begin(): void {
    this.steps = 0;
    this.pressedAt = this.startedAt = -1;
    this.open = this.clicked = false;
    this.root.hidden = false;
    this.nudge.textContent = byTouch() ? 'Tap the screen to begin' : 'Press any key or click to begin';
    this.nudge.hidden = this.prompt.hidden = true;
    this.name.replaceChildren(...(this.cover.hasArt ? [] : [lettering('Antigravity', 'fire')]));
    this.root.classList.toggle('framed', this.cover.hasArt);
    this.cover.dark = true;
    this.cover.show('title');
  }

  end(): void {
    this.root.hidden = true;
    this.cover.dark = false;
    this.seen = true;
  }

  /**
   * Un paso de la portada.
   * @param heard segundos que lleva oyéndose la música, o nulo si no va a sonar
   * @returns verdadero cuando se pulsa Start y ya se puede pasar
   */
  step(input: Buttons, heard: number | null): boolean {
    this.steps++;
    const pressed = this.clicked || input.anyPressed, chosen = this.clicked || input.wasPressed('accept') || input.wasPressed('pause');
    this.clicked = false;
    if (this.startedAt < 0) {
      if (pressed && this.pressedAt < 0) this.pressedAt = this.steps;
      const silent = this.pressedAt >= 0 && this.steps - this.pressedAt > GRACE;
      if (heard === 0 && !silent) {
        this.nudge.hidden = this.pressedAt >= 0 || this.steps < PATIENCE;
        return false;
      }
      this.startedAt = this.steps;
      this.nudge.hidden = true;
      this.cover.dark = false;
      this.cover.strike();
      return false;
    }
    if (!this.open) {
      const waited = this.steps - this.startedAt > LOCKED_STEPS;
      this.open = waited && (!heard || this.seen || heard > FIRST_PHRASE);
      if (this.open) {
        this.prompt.hidden = false;
        this.cover.strike();
      }
      return false;
    }
    return chosen;
  }
}
