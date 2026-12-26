import { describe, expect, it } from 'vitest';
import { ENGINE_VOICES } from '../src/audio/engineVoices';
import type { RecordingName } from '../src/audio/recordings';
import { RECORDING_NAMES } from '../src/audio/recordings';
import type { SoundState } from '../src/audio/shipSound';
import { ShipSound, soundSet } from '../src/audio/shipSound';
import type { SampleName, Stereo } from '../src/audio/synth';
import { SAMPLE_NAMES, SAMPLE_RATE } from '../src/audio/synth';
import { FLEET } from '../src/race/roster';

interface FakeBuffer { length: number; sampleRate: number; numberOfChannels: number; getChannelData(c: number): Float32Array }

/** Contexto mínimo con la misma restricción que los navegadores: la reverberación exige su frecuencia. */
function fakeContext(sampleRate: number): { context: BaseAudioContext; reverb: () => FakeBuffer | null } {
  let loaded: FakeBuffer | null = null;
  const param = { value: 0, setTargetAtTime: () => undefined };
  const node = (): Record<string, unknown> => ({
    connect: (to: unknown) => to, disconnect: () => undefined, start: () => undefined, stop: () => undefined,
    gain: { ...param }, frequency: { ...param }, Q: { ...param }, pan: { ...param }, playbackRate: { ...param },
  });
  const context = {
    sampleRate,
    createBuffer: (channels: number, length: number, rate: number): FakeBuffer => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, sampleRate: rate, numberOfChannels: channels, getChannelData: (c) => data[c] };
    },
    createGain: node, createBiquadFilter: node, createStereoPanner: node, createBufferSource: node,
    createConvolver: () => Object.defineProperty(node(), 'buffer', {
      set(buffer: FakeBuffer) {
        if (buffer.sampleRate !== sampleRate) throw new Error('NotSupportedError');
        loaded = buffer;
      },
    }),
  };
  return { context: context as unknown as BaseAudioContext, reverb: () => loaded };
}

describe('efectos de sonido', () => {
  const tone: Stereo = [0, 1].map(() => Float32Array.from({ length: SAMPLE_RATE / 10 }, (_, i) => Math.sin(i / 20))) as unknown as Stereo;
  const samples = new Map<SampleName, Stereo>(SAMPLE_NAMES.map((name) => [name, tone]));
  const recordings = new Map<RecordingName, AudioBuffer>(RECORDING_NAMES.map((name) => [name, { duration: 6.3 } as AudioBuffer]));

  it('dan un motor propio a cada nave', () => {
    expect(Object.keys(ENGINE_VOICES).map(Number)).toEqual(FLEET);
    const mixes = Object.values(ENGINE_VOICES).map(({ voice, body }) => `${voice.loop} ${voice.rate} ${body.loop} ${body.rate}`);
    expect(new Set(mixes).size).toBe(FLEET.length);
    const { context } = fakeContext(48000);
    const sound = new ShipSound(context, context.createGain(), soundSet(context, samples, recordings));
    FLEET.forEach((ship) => expect(() => sound.setEngine(ship)).not.toThrow());
  });

  it.each([44100, 48000, 96000, 192000])('arrancan con una tarjeta de sonido a %i Hz', (rate) => {
    const { context, reverb } = fakeContext(rate);
    const output = context.createGain();
    expect(() => new ShipSound(context, output, soundSet(context, samples, recordings))).not.toThrow();
    const room = reverb();
    expect((room?.length ?? 0) / rate).toBeCloseTo(0.1, 3);
    // Mismo instante, mismo valor: no cambia de tono ni de duración.
    expect(room?.getChannelData(0)[Math.round(rate * 0.05)]).toBeCloseTo(tone[0][SAMPLE_RATE * 0.05], 1);
  });

  it('en el aire responden a la velocidad, al cabeceo, al alabeo y a la guiñada', () => {
    const flying: SoundState = {
      lit: 1, kmh: 900, throttle: true, boosting: false, slide: 0, slideSide: 0, strafe: 0, turn: 0, onPit: false, energy: 1, ground: null,
      flight: 1, dive: 0, bank: 0, skew: 0, enclosure: 0, silent: false,
    };
    /** Último valor pedido a cada mando de las dos capas de vuelo, tras un segundo volando así. */
    const listen = (change: Partial<SoundState>): Record<'glide' | 'whistle', { volume: number; rate: number; pan: number }> => {
      const { context } = fakeContext(48000), sound = new ShipSound(context, context.createGain(), soundSet(context, samples, recordings));
      const heard = { glide: { volume: 0, rate: 0, pan: 0 }, whistle: { volume: 0, rate: 0, pan: 0 } };
      const spied = sound as unknown as { set: (name: string, at: number, volume: number, rate: number, cutoff: number, pan?: number) => void };
      spied.set = (name, _at, volume, rate, _cutoff, pan = 0) => { if (name === 'glide' || name === 'whistle') Object.assign(heard[name], { volume, rate, pan }); };
      for (let i = 0; i < 60; i++) sound.update({ ...flying, ...change }, i / 60, 1 / 60);
      return heard;
    };
    const level = listen({});
    expect(listen({ flight: 0 }).glide.volume).toBeCloseTo(0, 5);
    expect(listen({ silent: true }).whistle.volume).toBeCloseTo(0, 5);
    expect(listen({ kmh: 400 }).glide.volume).toBeLessThan(level.glide.volume * 0.6);
    expect(listen({ kmh: 400 }).glide.rate).toBeLessThan(level.glide.rate);
    expect(listen({ dive: 1 }).whistle.rate).toBeGreaterThan(level.whistle.rate * 1.3);
    expect(listen({ dive: -1 }).whistle.rate).toBeLessThan(level.whistle.rate * 0.75);
    expect(listen({ bank: 1 }).glide.pan).toBeGreaterThan(0.4);
    expect(listen({ bank: -1 }).glide.pan).toBeLessThan(-0.4);
    expect(listen({ turn: 1 }).whistle.volume).toBeGreaterThan(level.whistle.volume * 1.5);
    expect(listen({ turn: -1 }).whistle.pan).toBeLessThan(-0.3);
  });
});
