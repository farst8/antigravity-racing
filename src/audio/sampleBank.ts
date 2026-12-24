import type { RecordingName } from './recordings';
import { loadRecordings } from './recordings';
import type { SampleName, Stereo } from './synth';
import { SAMPLE_NAMES, synthesize } from './synth';
import SynthWorker from './synthWorker?worker&inline';

/** Muestras del juego: unas se descomprimen y otras se calculan en segundo plano o, si el navegador no deja, de una en una. */
export class SampleBank {
  readonly samples = new Map<SampleName, Stereo>();
  recordings: ReadonlyMap<RecordingName, AudioBuffer> | null = null;
  /** Motivo por el que no se han podido leer las grabaciones. */
  failure = '';
  private working = true;

  constructor() {
    loadRecordings().then((recordings) => { this.recordings = recordings; }, (error: unknown) => {
      this.failure = error instanceof Error ? error.message : String(error);
      console.error('The recordings could not be read:', error);
    });
    try {
      const worker = new SynthWorker();
      worker.onmessage = ({ data }: MessageEvent<{ name: SampleName; channels: Stereo }>) => {
        this.samples.set(data.name, data.channels);
        if (this.computed) worker.terminate();
      };
      worker.onerror = () => {
        this.working = false;
        worker.terminate();
      };
    } catch {
      this.working = false;
    }
  }

  get computed(): boolean { return this.samples.size === SAMPLE_NAMES.length; }

  /** Una llamada por fotograma: solo trabaja si no hay segundo hilo. */
  update(): void {
    if (this.working || this.computed) return;
    const name = SAMPLE_NAMES.find((n) => !this.samples.has(n));
    if (name) this.samples.set(name, synthesize(name));
  }
}
