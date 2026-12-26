import antorcha from './grabaciones/antorcha.ogg?inline';
import barrido from './grabaciones/barrido.ogg?inline';
import barro from './grabaciones/barro.ogg?inline';
import cascada from './grabaciones/cascada.ogg?inline';
import chorro from './grabaciones/chorro.ogg?inline';
import energia from './grabaciones/energia.ogg?inline';
import explosionLejos from './grabaciones/explosion-lejos.ogg?inline';
import explosion from './grabaciones/explosion.ogg?inline';
import golpe from './grabaciones/golpe.ogg?inline';
import hielo from './grabaciones/hielo.ogg?inline';
import impulso from './grabaciones/impulso.ogg?inline';
import latido from './grabaciones/latido.ogg?inline';
import latigazo from './grabaciones/latigazo.ogg?inline';
import llama from './grabaciones/llama.ogg?inline';
import panel from './grabaciones/panel.ogg?inline';
import pasada from './grabaciones/pasada.ogg?inline';
import planeo from './grabaciones/planeo.ogg?inline';
import plasma from './grabaciones/plasma.ogg?inline';
import rafaga from './grabaciones/rafaga.ogg?inline';
import recarga from './grabaciones/recarga.ogg?inline';
import reventonMetal from './grabaciones/reventon-metal.ogg?inline';
import reventon from './grabaciones/reventon.ogg?inline';
import rugido from './grabaciones/rugido.ogg?inline';
import silbido from './grabaciones/silbido.ogg?inline';
import siseo from './grabaciones/siseo.ogg?inline';
import trueno from './grabaciones/trueno.ogg?inline';
import turboCaza from './grabaciones/turbo-caza.ogg?inline';
import turboPesado from './grabaciones/turbo-pesado.ogg?inline';
import turboPlasma from './grabaciones/turbo-plasma.ogg?inline';
import turboReactor from './grabaciones/turbo-reactor.ogg?inline';
import turbina from './grabaciones/turbina.ogg?inline';

/**
 * Grabaciones de dominio público (CC0) incrustadas en el juego. El origen y la licencia de cada una
 * están en grabaciones/CREDITOS.md.
 */
const FILES = {
  // Bucles de motor y de fuego.
  antorcha, turbina, plasma, impulso, rugido, trueno, latido, llama, barrido, siseo,
  // Bucles de la zona de energía y de los propulsores laterales.
  recarga, chorro,
  // Bucles de rodar sobre hielo y sobre barro.
  hielo, barro,
  // Bucles de volar: el aire por el casco y su silbido.
  planeo, silbido,
  // Encendidos del turbo, uno por familia de nave.
  turboCaza, turboReactor, turboPesado, turboPlasma,
  // Golpes de sonido sueltos.
  panel, explosion, explosionLejos, reventon, reventonMetal, energia, golpe, latigazo, rafaga, pasada, cascada,
} as const;

export type RecordingName = keyof typeof FILES;
export const RECORDING_NAMES = Object.keys(FILES) as RecordingName[];

/**
 * Los bucles llevan este margen repetido a cada lado. Así el punto de repetición cae siempre dentro de
 * la grabación, aunque el navegador recorte o añada unas muestras al descomprimir.
 */
export const LOOP_MARGIN = 0.15;

/** Lee un archivo incrustado sin pasar por la red: al abrir el juego desde el disco no todos los navegadores lo permiten. */
function bytesOf(dataUri: string): ArrayBuffer {
  const text = atob(dataUri.slice(dataUri.indexOf(',') + 1));
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes.buffer;
}

/** Descomprime las grabaciones fuera del hilo principal, antes incluso de tener permiso para sonar. */
export async function loadRecordings(): Promise<ReadonlyMap<RecordingName, AudioBuffer>> {
  const decoder = new OfflineAudioContext(2, 1, 48000);
  // Safari no sabe leer Ogg hasta la versión 18.4: allí la que falle se queda muda, y suena lo que el juego sintetiza.
  const hush = (error: unknown): AudioBuffer => {
    console.warn('A recording could not be read:', error);
    return new AudioBuffer({ length: 48000, sampleRate: 48000 });
  };
  const entries = await Promise.all(RECORDING_NAMES.map(async (name) =>
    [name, await decoder.decodeAudioData(bytesOf(FILES[name])).catch(hush)] as const));
  return new Map(entries);
}
