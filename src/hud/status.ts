import type { FrameLog } from '../game/frameLog';
import './hud.css';
import { byTouch } from './touchMode';

const FIELDS = ['fps', 'notice', 'sound', 'meter'] as const;
type Field = (typeof FIELDS)[number];

const METER_HINT = 'Press L to copy the log';
const NOTICE_MS = 1800;

/** Avisos del programa, comunes a todos los que juegan: imágenes por segundo, sonido, medidor de tirones y mensajes cortos. */
export class Status {
  private readonly fields = {} as Record<Field, HTMLElement>;
  private readonly shown = new Map<Field, string>();
  /** Línea de ayuda del medidor de tirones. */
  meterNote = METER_HINT;
  private flash = '';
  private flashUntil = 0;
  private frames = 0;
  private elapsed = 0;

  constructor(container: HTMLElement) {
    const root = document.createElement('div');
    root.className = 'hud status';
    for (const field of FIELDS) {
      const element = document.createElement(field === 'meter' ? 'pre' : 'div');
      element.className = field;
      root.append(element);
      this.fields[field] = element;
    }
    container.append(root);
  }

  setSound(blocked: boolean, muted: boolean, failure: string): void {
    this.text('sound', failure ? `Sound effects failed: ${failure}` : muted ? 'Sound muted' : blocked ? (byTouch() ? 'No sound: tap here' : 'No sound: click here or press a key') : '');
    this.fields.sound.dataset.blocked = String(failure !== '' || (blocked && !muted));
  }

  /** Aviso breve y discreto: opciones, música… */
  announce(message: string): void {
    this.flash = message;
    this.flashUntil = performance.now() + NOTICE_MS;
  }

  /** Una llamada por fotograma. */
  update(): void { this.text('notice', performance.now() < this.flashUntil ? this.flash : ''); }

  /** Medidor de tirones: cuántos ha habido y los últimos. Sin registro, se oculta. */
  showMeter(log: FrameLog | null, screen: string): void {
    if (!log) {
      this.meterNote = METER_HINT;
      this.text('meter', '');
      return;
    }
    const last = log.hitches.slice(-6).map(({ lap, at, ms, own }) =>
      `Lap ${lap}, ${Math.round(at * 100)}%: ${ms.toFixed(0)} ms (game ${own.toFixed(0)} ms)`);
    this.text('meter', [`Stutters: ${log.hitches.length}`, `Pace: ${log.pace.toFixed(1)} ms per frame`,
      log.card > 0.05 ? `GPU: ${log.card.toFixed(1)} ms` : 'GPU: no data in this browser', screen, this.meterNote, ...last].join('\n'));
  }

  countFrame(ms: number): void {
    this.frames++;
    this.elapsed += ms;
    if (this.elapsed < 500) return;
    this.text('fps', `${Math.round((this.frames * 1000) / this.elapsed)} FPS`);
    this.frames = this.elapsed = 0;
  }

  private text(field: Field, value: string): void {
    if (this.shown.get(field) === value) return;
    this.shown.set(field, value);
    this.fields[field].textContent = value;
  }
}
