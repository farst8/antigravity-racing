import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { COURSE_BYTES, COURSE_COUNT, readExtract } from '../src/original/cartridge';

const SCRIPT = 'jugar-con-nvidia.sh', OUT = 'pistas-originales.js', ALL = COURSE_BYTES * COURSE_COUNT;
const EDITIONS = { E: 0x2ad1e0, P: 0x2bfe30, J: 0x2ad660 } as const;
const ORDERS = { z64: [0, 1, 2, 3], v64: [1, 0, 3, 2], n64: [3, 2, 1, 0] } as const;
/** Lo que hay donde las pistas: cualquier cosa, con tal de que no se repita. */
const blocks = Uint8Array.from({ length: ALL }, (_, i) => (i * 31 + (i >> 8) * 7) & 255);

/** Un cartucho de mentira, con los bytes en el orden de su extensión. */
function cartridge(code: string, region: keyof typeof EDITIONS, order: keyof typeof ORDERS): Uint8Array {
  const bytes = new Uint8Array(EDITIONS[region] + ALL + 64).fill(0x20, 0, 64);
  bytes.set([0x80, 0x37, 0x12, 0x40]);
  bytes.set([...code + region].map((letter) => letter.charCodeAt(0)), 0x3b);
  bytes[0x3f] = 0;
  bytes.set(blocks, EDITIONS[region]);
  return bytes.map((_, i) => bytes[(i & ~3) + ORDERS[order][i & 3]]);
}

let folder = '';
const run = (): string => execFileSync('sh', [join(folder, 'juego', SCRIPT), 'pistas'], { env: { ...process.env, XDG_DATA_HOME: join(folder, 'datos') }, encoding: 'utf8' });
const extracted = (): Uint8Array => Uint8Array.from(Buffer.from(/^window\.pistasOriginales="([A-Za-z0-9+/=]+)";\n$/.exec(readFileSync(join(folder, OUT), 'utf8'))?.[1] ?? '', 'base64'));

beforeEach(() => {
  // Con un espacio, como la carpeta de verdad.
  folder = mkdtempSync(join(tmpdir(), 'carpeta del juego '));
  mkdirSync(join(folder, 'juego'));
  copyFileSync(SCRIPT, join(folder, 'juego', SCRIPT));
});
afterEach(() => rmSync(folder, { recursive: true }));

describe('jugar-con-nvidia.sh', () => {
  it('se puede ejecutar', () => expect(statSync(SCRIPT).mode & 0o111).toBe(0o111));

  it.each((['E', 'P', 'J'] as const).flatMap((region) => (['z64', 'v64', 'n64'] as const).map((order) => [region, order] as const)))('saca las pistas de la edición %s en .%s', (region, order) => {
    writeFileSync(join(folder, `mi copia.${order}`), cartridge('CFZ', region, order));
    expect(run()).toContain(`mi copia.${order}`);
    const reading = readExtract(extracted());
    expect('bytes' in reading && Buffer.from(reading.bytes).equals(Buffer.from(blocks))).toBe(true);
    expect(readdirSync(join(folder, 'juego'))).toEqual([SCRIPT]);
    expect(existsSync(join(folder, `${OUT}.nuevo`))).toBe(false);
  });

  it('no toca otros cartuchos, y no repite lo que ya está hecho', () => {
    expect(run()).toBe('');
    writeFileSync(join(folder, 'a.z64'), cartridge('NSM', 'E', 'z64'));
    writeFileSync(join(folder, 'b.z64'), 'nada');
    expect(run()).toBe('');
    expect(existsSync(join(folder, OUT))).toBe(false);
    writeFileSync(join(folder, 'c.Z64'), cartridge('CFZ', 'E', 'z64'));
    expect(run()).toContain('c.Z64');
    expect(run()).toBe('');
  });
});
