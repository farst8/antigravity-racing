import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Huella de todo el código: dos juegos con la misma dan exactamente la misma carrera, que es lo que hace falta para correr a distancia. */
function buildId(folder: string): string {
  const hash = createHash('sha256');
  for (const name of readdirSync(folder, { recursive: true, encoding: 'utf8' }).sort()) if (/\.(ts|css|html)$/.test(name)) hash.update(name).update(readFileSync(join(folder, name)));
  return hash.digest('hex').slice(0, 6).toUpperCase();
}

// La plantilla vive en src/ y el juego compilado, en un único archivo, sale como index.html
// en la raíz: así el index.html que se ve en la carpeta es siempre el que se puede abrir.
export default defineConfig({
  root: 'src',
  base: './',
  define: { __BUILD__: JSON.stringify(buildId(join(import.meta.dirname, 'src'))) },
  build: { outDir: '..', emptyOutDir: false },
  plugins: [viteSingleFile()],
});
