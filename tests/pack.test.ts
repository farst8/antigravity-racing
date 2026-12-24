import { describe, expect, it } from 'vitest';
import { Pack, isCartridge, isExtract, placeOf } from '../src/pack/pack';

describe('el pack del jugador', () => {
  it('encuentra cada cosa se elija la carpeta que se elija', () => {
    for (const above of ['FZeroX 2027/', 'mi pack/FZeroX 2027/', '']) {
      expect(placeOf(`${above}Audio/Music/01. Title.mp3`)).toBe('audio/music/01. title.mp3');
      expect(placeOf(`${above}Rotulos/Inicio menu.jpeg`)).toBe('rotulos/inicio menu.jpeg');
      expect(placeOf(`${above}Rotulos/cifras/0.png`)).toBe('rotulos/cifras/0.png');
    }
    expect(placeOf('Music/01. Title.mp3')).toBe('audio/music/01. title.mp3');
    expect(placeOf('Rótulos/Final Lap.png'.normalize('NFD'))).toBe('rotulos/final lap.png');
  });

  it('deja fuera todo lo demás', () => {
    for (const path of ['FZeroX 2027/otra cosa', 'FZeroX 2027/juego/index.html', 'FZeroX 2027/Audio/leeme.txt', 'FZeroX 2027/Audio/Music/01. Title.exe', 'FZeroX 2027/Rotulos/otra/cosa.png', 'FZeroX 2027/juego/_anterior/viejo/Audio/Music/01. Title.mp3', 'Rotulos', 'foto.png']) expect(placeOf(path)).toBeNull();
  });

  it('reconoce el cartucho suelto en la carpeta, no más adentro', () => {
    expect(['F/baserom.us.rev0.z64', 'F/juego.N64', 'F/pistas-originales.js', 'pistas-originales.js'].map(isCartridge)).toEqual([true, true, true, true]);
    expect(['F/a/b/c.z64', 'F/index.js', 'F/otras-pistas-originales.js.txt'].map(isCartridge)).toEqual([false, false, false]);
    expect([isExtract('F/pistas-originales.js'), isExtract('F/baserom.z64')]).toEqual([true, false]);
  });

  it('desde el disco pide los archivos a la carpeta de al lado; desde una web, solo lo guardado', () => {
    expect(new Pack(false).url("Audio/Music/07. Devil's Forest.mp3")).toBe("../Audio/Music/07.%20Devil's%20Forest.mp3");
    expect(new Pack(true).url('Audio/Music/01. Title.mp3')).toBeNull();
    expect(new Pack(true).describe(24)).toBe('24 original courses');
    expect(new Pack(true).describe(0)).toBe('');
  });

  it('si en la carpeta no hay nada suyo, lo dice y no guarda nada', async () => {
    const pack = new Pack(true);
    expect(await pack.take([{ path: 'fotos/playa.png', file: new File(['x'], 'playa.png') }], () => Promise.resolve(false), () => undefined)).toBe(false);
    expect(pack.news).toMatch(/no Audio or Rotulos/);
    expect(pack.busy).toBe(false);
  });
});
