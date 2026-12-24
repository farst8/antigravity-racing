import { describe, expect, it } from 'vitest';
import { ordinalEnding, spellings } from '../src/hud/signs';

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
