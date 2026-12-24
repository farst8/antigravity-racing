import { seededRandom } from '../math/random';
import { synthesizeScream } from './scream';

/**
 * Muestras que el juego calcula al cargar: viento, derrape, recarga, alarma, grito y avisos.
 * Motores, turbo y golpes son grabaciones (recordings.ts). Los bucles cierran sin clic: cada parcial y cada modulación
 * completa un número entero de ciclos.
 */
export const SAMPLE_RATE = 44100;
export type Stereo = readonly [Float32Array, Float32Array];

const TAU = Math.PI * 2;
const samples = (seconds: number): number => Math.round(seconds * SAMPLE_RATE);

function normalize(channels: Stereo, peak = 0.9): Stereo {
  let max = 1e-9;
  for (const c of channels) for (let i = 0; i < c.length; i++) max = Math.max(max, Math.abs(c[i]));
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] *= peak / max;
  return channels;
}

/** Iguala el nivel medio de los bucles, para que la mezcla dependa solo de sus volúmenes. */
function level(channels: Stereo, rms = 0.2): Stereo {
  for (const c of channels) {
    const k = rms / Math.sqrt(c.reduce((sum, v) => sum + v * v, 0) / c.length);
    for (let i = 0; i < c.length; i++) c[i] *= k;
  }
  return channels;
}

/** Filtro paso banda de dos polos, aplicado en el sitio. */
function bandpass(data: Float32Array, frequency: number, q: number): Float32Array {
  const w = (TAU * frequency) / SAMPLE_RATE, alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha;
  const b0 = alpha / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i], y = b0 * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    data[i] = y;
  }
  return data;
}

const whiteNoise = (length: number, random: () => number): Float32Array =>
  Float32Array.from({ length }, () => random() * 2 - 1);

/** Suma de ruidos coloreados que se repite sin costura mediante un fundido de sus extremos. */
function noiseLoop(seconds: number, bands: ReadonlyArray<readonly [number, number, number]>, gust: number, random: () => number): Float32Array {
  const n = samples(seconds), fade = samples(0.4);
  const raw = new Float32Array(n + fade);
  for (const [frequency, q, level] of bands) {
    const band = bandpass(whiteNoise(n + fade, random), frequency, q);
    // El nivel compensa que una banda estrecha deja pasar menos energía.
    const gain = level * Math.sqrt((q * 8000) / frequency);
    for (let i = 0; i < raw.length; i++) raw[i] += band[i] * gain;
  }
  const out = new Float32Array(n);
  const [p1, p2, p3] = [random() * TAU, random() * TAU, random() * TAU];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const swell = 1 + gust * (0.5 * Math.sin(TAU * 2 * t + p1) + 0.3 * Math.sin(TAU * 5 * t + p2) + 0.2 * Math.sin(TAU * 11 * t + p3));
    const k = i < fade ? i / fade : 1;
    const tail = i < fade ? raw[n + i] * Math.cos((k * Math.PI) / 2) : 0;
    out[i] = (raw[i] * Math.sin((k * Math.PI) / 2) + tail) * swell;
  }
  return out;
}

interface Partial { readonly frequency: number; readonly level: number }

/** Parciales con batidos: cada uno respira a su ritmo, así el tono nunca queda fijo. */
function partialLoop(seconds: number, partials: readonly Partial[], depth: number, random: () => number): Float32Array {
  const n = samples(seconds);
  const out = new Float32Array(n);
  for (const { frequency, level } of partials) {
    for (const spread of [-1, 0, 1]) {
      const cycles = Math.round(frequency * seconds + spread * (1 + Math.floor(random() * 3)));
      const phase = random() * TAU, lfo = 1 + Math.floor(random() * 7), lfoPhase = random() * TAU;
      const step = (TAU * cycles) / n, lfoStep = (TAU * lfo) / n;
      for (let i = 0; i < n; i++) {
        out[i] += Math.sin(step * i + phase) * level * (1 + depth * Math.sin(lfoStep * i + lfoPhase));
      }
    }
  }
  return out;
}

const stereo = (make: (random: () => number) => Float32Array, seed: number): Stereo =>
  [make(seededRandom(seed)), make(seededRandom(seed + 1))];
const loop = (make: (random: () => number) => Float32Array, seed: number): Stereo => level(stereo(make, seed));

/** Viento: ruido ancho a ráfagas. */
const wind = (): Stereo => loop((random) =>
  noiseLoop(6, [[700, 0.6, 0.7], [1900, 0.8, 0.5], [4200, 0.7, 0.22]], 0.6, random), 41);

/** Derrape: roce magnético, ruido áspero con chirridos que van y vienen. */
const scrape = (): Stereo => loop((random) => {
  const hiss = noiseLoop(3, [[1300, 2.5, 0.8], [2700, 3, 0.5], [420, 1.2, 0.5]], 0.5, random);
  const squeal = partialLoop(3, [{ frequency: 911, level: 0.4 }, { frequency: 1367, level: 0.3 }, { frequency: 1789, level: 0.16 }], 1, random);
  return hiss.map((h, i) => h * 0.8 + squeal[i] * h * 0.5 + squeal[i] * 0.08);
}, 53);

/** Sonido con principio y fin: suma de una función por muestra, distinta en cada canal. */
function shot(seconds: number, seed: number, make: (length: number, random: () => number) => (t: number, i: number) => number): Stereo {
  return normalize(stereo((random) => {
    const n = samples(seconds), voice = make(n, random);
    return Float32Array.from({ length: n }, (_, i) => {
      const t = i / SAMPLE_RATE;
      return voice(t, i) * Math.min(1, t / 0.002) * Math.min(1, (seconds - t) / 0.03);
    });
  }, seed));
}

/**
 * Alarma de energía: pulso grave y redondo, como el sonar de un submarino. Suena siempre igual;
 * la urgencia la da solo el ritmo, que pone quien la dispara.
 */
const alarm = (): Stereo => shot(0.62, 139, (_, random) => {
  const phase = random() * 0.3;
  return (t) => {
    const swell = Math.min(1, t / 0.018) * Math.exp(-t * 6.5);
    return (Math.sin(TAU * 246.9 * t + phase) + 0.32 * Math.sin(TAU * 493.8 * t) * Math.exp(-t * 5) + 0.35 * Math.sin(TAU * 123.5 * t)) * swell;
  };
});

/** Grito del piloto al caer; los dos canales comparten voz y se distinguen en los ecos. */
const scream = (): Stereo => shot(2.9, 211, (n, random) => {
  const voice = synthesizeScream(n, SAMPLE_RATE, random);
  return (_, i) => voice[i];
});

const tick = (frequency: number, seconds: number, seed: number): Stereo =>
  shot(seconds, seed, () => (t) => (Math.sin(TAU * frequency * t) + 0.4 * Math.sin(TAU * frequency * 2 * t)) * Math.exp(-t * (5 / seconds)));

const bell = (frequencies: readonly number[], spacing: number, decay: number, seed: number): Stereo =>
  shot(spacing * frequencies.length + 0.9, seed, (_, random) => {
    const phase = random() * 0.4;
    return (t) => frequencies.reduce((sum, f, i) => {
      const u = t - i * spacing;
      if (u <= 0) return sum;
      const strike = Math.sin(TAU * f * u + phase) + 0.35 * Math.sin(TAU * f * 2.01 * u) * Math.exp(-u * 6) + 0.18 * Math.sin(TAU * f * 3.03 * u) * Math.exp(-u * 10);
      return sum + strike * Math.exp(-u * decay) * Math.min(1, u / 0.003);
    }, 0);
  });

/** Respuesta de sala para el eco: primeras reflexiones y cola difusa. */
const room = (): Stereo => shot(1.3, 127, (n, random) => {
  const noise = bandpass(whiteNoise(n, random), 900, 0.35);
  const taps = Array.from({ length: 9 }, () => ({ at: samples(0.008 + random() * 0.085), level: 0.5 * (random() * 2 - 1) }));
  return (t, i) => noise[i] * Math.exp(-t * 4.6) + taps.reduce((sum, tap) => sum + (i === tap.at ? tap.level : 0), 0);
});

const RECIPES = {
  wind, scrape, room, alarm, scream,
  lap: () => bell([587.3, 880], 0.11, 5, 131),
  record: () => bell([587.3, 740, 880, 1174.7], 0.1, 4, 137),
  unlock: () => bell([392, 587.3, 784], 0.12, 3.6, 163),
  finish: () => bell([523.3, 659.3, 784, 1046.5, 1318.5], 0.12, 2.6, 179),
  count: () => bell([392], 0, 7, 181),
  go: () => bell([784, 1174.7], 0.02, 4, 191),
  move: () => tick(920, 0.06, 193),
  accept: () => bell([587.3, 1174.7], 0.05, 14, 197),
} as const;

export type SampleName = keyof typeof RECIPES;
export const SAMPLE_NAMES = Object.keys(RECIPES) as SampleName[];
export const synthesize = (name: SampleName): Stereo => RECIPES[name]();
