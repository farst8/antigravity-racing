import { clamp, lerp } from '../math/vec3';

/**
 * Grito del piloto al caer al vacío (racer.c, func_80090AFC lo lanza en ese momento). No es una
 * grabación: una voz sintetizada con cuerdas vocales, que dan el tono y la aspereza, y una boca que
 * lo filtra con las resonancias de una «a» muy abierta. Se aleja: baja de tono, pierde brillo y
 * deja ecos entre los edificios.
 */
const TAU = Math.PI * 2;
/** Cada cuántas muestras se mueven la boca y el tono. */
const CONTROL = 32;

/** Valores a lo largo del grito: [segundos, valor]. */
type Curve = ReadonlyArray<readonly [number, number]>;
function at(curve: Curve, t: number): number {
  for (let i = 1; i < curve.length; i++) {
    const [t1, v1] = curve[i], [t0, v0] = curve[i - 1];
    if (t <= t1) return lerp(v0, v1, clamp((t - t0) / (t1 - t0), 0, 1));
  }
  return curve[curve.length - 1][1];
}

/** Tono de la voz en hercios: salta al darse cuenta de la caída, se sostiene y cae. */
const PITCH: Curve = [[0, 235], [0.1, 330], [0.24, 455], [0.6, 480], [1.1, 445], [1.6, 375], [2.2, 285]];
const LOUDNESS: Curve = [[0, 0], [0.05, 0.55], [0.2, 1], [0.9, 0.95], [1.5, 0.6], [2, 0.26], [2.3, 0]];
/** Resonancias de la boca: de una «u» breve a una «a» a voz en grito. Frecuencia, anchura y nivel. */
const FORMANTS: ReadonlyArray<{ readonly frequency: Curve; readonly width: number; readonly level: number }> = [
  { frequency: [[0, 480], [0.14, 930], [1.2, 960], [2.2, 760]], width: 120, level: 1 },
  { frequency: [[0, 950], [0.14, 1480], [1.2, 1430], [2.2, 1180]], width: 150, level: 0.85 },
  { frequency: [[0, 2350], [0.14, 2720], [2.2, 2500]], width: 210, level: 1 },
  { frequency: [[0, 3400], [2.2, 3550]], width: 280, level: 0.8 },
  { frequency: [[0, 4500], [2.2, 4400]], width: 420, level: 0.4 },
];
/** Cuánto pesan los agudos en la voz. */
const BRIGHTNESS = 7;
const ECHOES = [[0.137, 0.3], [0.229, 0.22], [0.371, 0.17], [0.53, 0.1]] as const;

/** Resonador de dos polos cuya frecuencia puede moverse mientras suena. */
class Resonator {
  private a1 = 0;
  private a2 = 0;
  private gain = 0;
  private y1 = 0;
  private y2 = 0;

  tune(frequency: number, width: number, rate: number): void {
    const r = Math.exp((-Math.PI * width) / rate), angle = (TAU * frequency) / rate;
    this.a1 = 2 * r * Math.cos(angle);
    this.a2 = -r * r;
    // Misma altura de pico en cualquier frecuencia.
    this.gain = (1 - r) * Math.sqrt(1 - 2 * r * Math.cos(2 * angle) + r * r);
  }

  run(x: number): number {
    const y = this.gain * x + this.a1 * this.y1 + this.a2 * this.y2;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/** @param length muestras que ocupa, ecos incluidos */
export function synthesizeScream(length: number, rate: number, random: () => number): Float32Array {
  const voice = new Float32Array(length);
  const mouth = FORMANTS.map(() => new Resonator());
  const wobble = [random() * TAU, random() * TAU, random() * TAU];
  let raw = 0, phase = 0, tremble = 0, pitch = PITCH[0][1], loudness = 0, rough = 0, far = 0, muffled = 0, damp = 1, flutter = 0;
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    if (i % CONTROL === 0) {
      // Las cuerdas nunca vibran igual: temblor lento, ruido de afinación y vibrato de esfuerzo.
      tremble = tremble * 0.94 + (random() - 0.5) * 0.012;
      pitch = at(PITCH, t) * (1 + tremble + 0.012 * Math.sin(TAU * 6.1 * t + wobble[0]) + 0.008 * Math.sin(TAU * 9.7 * t + wobble[1]));
      flutter = flutter * 0.8 + (random() - 0.5) * 0.09;
      loudness = at(LOUDNESS, t) * (1 + flutter);
      rough = clamp((t - 0.12) / 0.3, 0, 1);
      far = clamp((t - 0.35) / 1.8, 0, 1);
      damp = 1 - Math.exp((-TAU * lerp(11000, 2100, far)) / rate);
      mouth.forEach((m, k) => m.tune(at(FORMANTS[k].frequency, t) * (1 - 0.05 * far), FORMANTS[k].width, rate));
    }
    const step = pitch / rate;
    phase += step;
    const cycle = phase % 1;
    // Pulso glotal: el aire crece mientras las cuerdas se abren y se corta en seco al cerrarse.
    const flow = cycle < 0.62 ? Math.sin((Math.PI * cycle) / 1.24) ** 2 * 1.7 - 0.55 : -0.55 + 1.15 * Math.exp(-(cycle - 0.62) * 34);
    // Al salir de los labios los agudos ganan fuerza: es lo que da filo al grito.
    let source = flow * 0.35 + (flow - raw) * BRIGHTNESS;
    raw = flow;
    // Aspereza propia de un grito: un pulso de cada dos sale distinto y la fuerza tiembla a unos 70 Hz.
    source *= 1 - 0.28 * rough * (0.5 + 0.5 * Math.sin(Math.PI * phase)) - 0.2 * rough * (0.5 + 0.5 * Math.sin(TAU * 71 * t + wobble[2]));
    const breath = (random() * 2 - 1) * (0.16 + 0.22 * Math.max(0, source));
    let sum = 0;
    for (let k = 0; k < mouth.length; k++) sum += mouth[k].run(source + breath) * FORMANTS[k].level * (k % 2 ? -1 : 1);
    muffled += (sum * loudness - muffled) * damp;
    voice[i] = Math.tanh(muffled * 4);
  }
  const out = voice.slice();
  for (const [delay, level] of ECHOES) {
    const offset = Math.round(delay * rate * (0.96 + random() * 0.08));
    let soft = 0;
    for (let i = offset; i < length; i++) {
      soft += (voice[i - offset] - soft) * 0.22;
      out[i] += soft * level * clamp((i / rate) / 1.2, 0.25, 1);
    }
  }
  return out;
}
