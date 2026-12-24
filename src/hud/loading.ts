import type { CourseSpec } from '../game/courses';
import { drawModel, fitCanvas, modelOf } from './courseArt';
import './courses.css';
import { hex } from './shipCard';

/** Lo que se ve mientras se construye una pista. El avance se anima en CSS: sigue moviéndose aunque el juego esté ocupado. */
export class LoadingScreen {
  private readonly root = document.createElement('div');
  private readonly name = document.createElement('h1');
  private readonly model = document.createElement('canvas');
  private readonly bar = document.createElement('i');
  private readonly note = document.createElement('p');

  constructor(container: HTMLElement) {
    this.root.className = 'loading';
    this.root.hidden = true;
    const track = Object.assign(document.createElement('div'), { className: 'bar' }), scan = Object.assign(document.createElement('div'), { className: 'scan' });
    track.append(this.bar);
    this.model.className = 'model';
    this.note.className = 'note';
    this.root.append(this.model, scan, this.name, track, this.note);
    container.append(this.root);
  }

  open(course: CourseSpec): void {
    this.root.hidden = false;
    this.root.style.setProperty('--neon', hex(course.neon));
    this.root.style.setProperty('--sky', hex(course.theme.skyHorizon));
    this.name.textContent = course.name;
    this.note.textContent = '';
    this.progress(0);
    fitCanvas(this.model);
    drawModel(this.model, modelOf(course), 0.5, course.neon);
  }

  /** @param done de 0 a 1 */
  progress(done: number): void { this.bar.style.transform = `scaleX(${done.toFixed(3)})`; }

  /** Algo que hay que esperar cuando la pista ya está. */
  tell(text: string): void { this.note.textContent = text; }

  close(): void { this.root.hidden = true; }
}
