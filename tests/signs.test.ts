import { afterEach, describe, expect, it, vi } from 'vitest';
import { Signs, ordinalEnding, spellings } from '../src/hud/signs';

/** Hace como si en la carpeta de cifras estuvieran esas piezas, tan anchas como altas. */
async function signsWith(pieces: readonly string[]): Promise<Signs> {
  vi.stubGlobal('Image', class {
    src = '';
    readonly naturalWidth = 600;
    readonly naturalHeight = 600;
    decode(): Promise<void> { return pieces.some((name) => this.src.endsWith(`/cifras/${name}.png`)) ? Promise.resolve() : Promise.reject(new Error('No está')); }
  });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => null }) });
  const signs = new Signs();
  await signs.load();
  return signs;
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('rótulos', () => {
  it('pone a cada puesto su terminación inglesa', () => {
    const endings = [1, 2, 3, 4, 10, 11, 12, 13, 20, 21, 22, 23, 24, 30].map((n) => `${n}${ordinalEnding(n)}`);
    expect(endings).toEqual(['1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '20th', '21st', '22nd', '23rd', '24th', '30th']);
  });
});

describe('nombres de los archivos', () => {
  it('admite mayúsculas, espacios y guiones bajos', () => {
    expect(spellings('final-lap')).toEqual(expect.arrayContaining(['final-lap', 'Final Lap', 'Final lap', 'FINAL_LAP', 'finallap']));
    expect(spellings('gp-race')).toContain('GP Race');
    expect(spellings('finish')).toEqual(['finish', 'Finish', 'FINISH']);
  });
});

describe('textos montados con las piezas', () => {
  it('escribe la vuelta y el tiempo, más anchos cuantas más piezas', async () => {
    const signs = await signsWith(['lap', '1', '2', '3', 'colon', 'point']), third = signs.write('Lap 3', 8);
    expect(third).not.toBeNull();
    expect(signs.write('Lap 3', 8)).toBe(third);
    expect(signs.write('Lap 12', 8)!.spec.width).toBeGreaterThan(third!.spec.width);
    expect(signs.write('1:32.21', 8)!.spec.width).toBeGreaterThan(third!.spec.width);
    expect(third!.spec.tall).toBe(8);
  });
  it('sin alguna de las piezas, lo escribe el juego', async () => {
    expect((await signsWith(['lap', '1'])).write('Lap 2', 8)).toBeNull();
    expect((await signsWith(['1', '2'])).write('Lap 2', 8)).toBeNull();
    expect((await signsWith(['1', '2', 'colon'])).write('1:22.1', 8)).toBeNull();
  });
});
