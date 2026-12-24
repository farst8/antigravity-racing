import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generate } from '../src/generator/courseGenerator';
import * as exact from '../src/math/exact';

/** Argumentos y resultado exacto, calculado con doscientas cifras binarias y redondeado una sola vez. */
const TRUTH = {
  sin: [[0.1, 0.09983341664682815], [0.5, 0.479425538604203], [1.1, 0.8912073600614354], [2.4, 0.675463180551151], [-3.9, 0.6877661591839738], [22, -0.008851309290403876], [-355, 3.014435335948845e-5], [1e-9, 1e-9]],
  cos: [[0.1, 0.9950041652780258], [0.5, 0.8775825618903728], [1.1, 0.4535961214255773], [2.4, -0.7373937155412454], [-3.9, -0.7259323042001402], [22, -0.9999608263946371], [-355, -0.999999999545659], [1e-9, 1]],
  tan: [[0.3, 0.30933624960962325], [-1.2, -2.5721516221263188], [1.57, 1255.7655915007897], [5.5, -0.995584052213885]],
  atan: [[0.03, 0.0299910048568779], [-0.7, -0.6107259643892086], [1.9, 1.0863183977578734], [250, 1.5667963481280252]],
  acos: [[0.999999, 0.0014142136802445852], [0.5, 1.0471975511965979], [-0.2, 1.7721542475852274], [-0.97, 2.896027136074501]],
  atan2: [[1, 2, 0.4636476090008061], [-3, 0.7, -1.3415643935179014], [0.2, -5, 3.1016139664665032], [-4, -4.5, -2.4149503129080676]],
} as const;

describe('funciones exactas', () => {
  it('dan el resultado redondeado una sola vez, hasta la última cifra', () => {
    for (const [name, rows] of Object.entries(TRUTH)) for (const row of rows as ReadonlyArray<readonly number[]>) {
      const args = row.slice(0, -1), call = exact[name as keyof typeof TRUTH] as (...values: readonly number[]) => number;
      expect(call(...args), `${name}(${args.join(', ')})`).toBe(row[row.length - 1]);
    }
  });

  it('en los extremos se portan como las de siempre', () => {
    expect([exact.sin(0), exact.cos(0), exact.tan(0), exact.atan(0), exact.acos(1), exact.acos(-1), exact.acos(0)]).toEqual([0, 1, 0, 0, 0, Math.PI, Math.PI / 2]);
    expect([exact.atan2(0, 1), exact.atan2(0, -1), exact.atan2(-0, -1), exact.atan2(1, 0), exact.atan2(-1, 0)]).toEqual([0, Math.PI, -Math.PI, Math.PI / 2, -Math.PI / 2]);
    expect([exact.hypot(0, 0), exact.hypot(3, -4), exact.hypot(2, 3, 6), exact.square(-7)]).toEqual([0, 5, 7, 49]);
    for (const wrong of [exact.sin(NaN), exact.cos(Infinity), exact.acos(1.1), exact.atan2(NaN, 1), exact.hypot(NaN, 1)]) expect(wrong).toBeNaN();
  });

  it('no se apartan de las del navegador más que en la última cifra', () => {
    for (let i = 0; i < 20000; i++) {
      const x = (i - 10000) * 0.00317, y = ((i * 7919) % 20011) / 10005.5 - 1;
      for (const [mine, theirs] of [[exact.sin(x), Math.sin(x)], [exact.cos(x), Math.cos(x)], [exact.atan(x), Math.atan(x)], [exact.acos(y), Math.acos(y)], [exact.atan2(x, y), Math.atan2(x, y)], [exact.hypot(x, y), Math.hypot(x, y)]] as const) {
        if (Math.abs(mine - theirs) > 4.5e-16 * Math.max(1e-3, Math.abs(theirs))) expect(mine, String(x)).toBeCloseTo(theirs, 15);
      }
    }
  });
});

/** Todo lo que decide el trazado de un código, en un número. */
function printOf(code: string): string {
  const { circuit, features, track, kmh } = generate(code);
  let hash = 0;
  for (const letter of JSON.stringify([circuit, features, track.length, kmh])) hash = (Math.imul(hash, 31) + letter.charCodeAt(0)) | 0;
  return `${track.length.toFixed(3)} ${hash >>> 0}`;
}

describe('una pista es la misma en todos los navegadores', () => {
  it('los códigos que antes cambiaban de uno a otro dan el trazado de Chrome', () => {
    // Comprobados también en los motores de Safari y de Firefox. Si esto falla, los códigos y las marcas de quien juega dejan de valer.
    const prints = {
      '6PGTVYXL': '93810.553 2097605377', XZPDWS87: '192552.707 2288375825', RU39FUTN: '57915.953 1953470462', CENBP3CY: '58759.904 3700983715', UX4SZWU7: '143630.485 432660241',
      FLDOB325: '115708.963 582462008', VUTIJXVY: '40756.704 4166413093', '2437WZ96': '90493.201 4180378572', CV4FE67R: '77933.762 1582327193', LQCWIFUT: '67119.601 2157331235',
    };
    for (const [code, print] of Object.entries(prints)) expect(printOf(code), code).toBe(print);
  });

  it('nada de lo que decide una pista usa funciones que cambian de un navegador a otro', () => {
    const loose = /Math\.(?:a?sinh?|a?cosh?|a?tanh?|atan2|hypot|pow|cbrt|exp|expm1|log|log2|log10|log1p)\b|(?<!BigInt\([^)]*\) |\dn )\*\* /;
    for (const folder of ['generator', 'track', 'physics']) for (const file of readdirSync(join('src', folder))) {
      readFileSync(join('src', folder, file), 'utf8').split('\n').forEach((line, i) => {
        const code = line.replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, '');
        if (!/^\s*(?:\/\*)?\*/.test(code)) expect(loose.test(code), `${folder}/${file}:${i + 1}: ${line.trim()}`).toBe(false);
      });
    }
  });
});
