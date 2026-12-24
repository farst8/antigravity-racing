import { SAMPLE_NAMES, synthesize } from './synth';

/** Calcula las muestras en otro hilo: el menú y la salida no pierden ni un fotograma mientras tanto. */
for (const name of SAMPLE_NAMES) {
  const channels = synthesize(name);
  self.postMessage({ name, channels }, { transfer: [channels[0].buffer, channels[1].buffer] });
}
