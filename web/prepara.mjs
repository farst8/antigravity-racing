/**
 * Prepara la página para publicarla en GitHub Pages: `npm run build` y después `node web/prepara.mjs https://usuario.github.io/repositorio`.
 * Deja en `web/sitio` todo lo que hay que subir y nada más: ni la música, ni los rótulos, ni las pistas del cartucho, que son del jugador.
 */
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const here = import.meta.dirname, game = dirname(here), site = join(here, 'sitio');
const address = (process.argv[2] ?? '').replace(/\/+$/, '');
if (!/^https:\/\/[\w.-]+(\/[\w.-]+)*$/.test(address)) {
  console.error('Falta la dirección que va a tener la página, como https://usuario.github.io/repositorio');
  process.exit(1);
}

// La AGPL pide que quien juegue pueda llegar al código: de usuario.github.io/repositorio sale la dirección del repositorio.
const [, user, repo] = /^https:\/\/([\w-]+)\.github\.io\/([\w.-]+)$/.exec(address) ?? [];
const source = process.argv[3] ?? (user ? `https://github.com/${user}/${repo}` : '');
if (!source) {
  console.error('Falta, detrás de la dirección de la página, la del código fuente');
  process.exit(1);
}

const read = (path) => readFileSync(join(game, path), 'utf8').trim();
const page = (name) => readFileSync(join(here, name), 'utf8').replaceAll('%ADDRESS%', address).replaceAll('%SOURCE%', source);

rmSync(site, { recursive: true, force: true });
mkdirSync(join(site, 'play'), { recursive: true });
cpSync(join(here, 'img'), join(site, 'img'), { recursive: true });
cpSync(join(game, 'src/hud/letras/new-rocker.woff2'), join(site, 'img/new-rocker.woff2'));
for (const name of ['icon.svg', 'manifest.webmanifest']) cpSync(join(here, name), join(site, name));
writeFileSync(join(site, 'index.html'), page('index.html'));
cpSync(join(game, 'LICENSE'), join(site, 'LICENSE'));
writeFileSync(join(site, 'README.md'), page('README.md'));
// Sin esto, GitHub trataría la página como un blog de Jekyll.
writeFileSync(join(site, '.nojekyll'), '');
// El icono del juego es el mismo que el de la portada, y no sale en los buscadores por su cuenta.
writeFileSync(join(site, 'play/index.html'), readFileSync(join(game, 'index.html'), 'utf8').replace('<title>', `<!-- Antigravity Racing, AGPL-3.0-only. Source code: ${source} -->\n    <link rel="icon" href="../icon.svg" type="image/svg+xml" />\n    <link rel="apple-touch-icon" href="../img/icon-180.png" />\n    <link rel="manifest" href="../manifest.webmanifest" />\n    <meta name="robots" content="noindex" />\n    <title>`));
writeFileSync(join(site, 'licences.txt'), [
  'LICENCES AND CREDITS', '',
  '== Antigravity Racing ==', `Free software under the GNU Affero General Public License, version 3 (LICENSE). Source code: ${source}`, '',
  '== three.js (https://threejs.org) ==', read('node_modules/three/LICENSE'), '',
  '== Trystero and noble-secp256k1 ==', read('src/net/LICENCIAS.txt'), '',
  '== New Rocker typeface ==', read('src/hud/letras/LICENCIA-New-Rocker.txt'), '',
  '== Sounds: all of them public domain or CC0 (list in Spanish) ==', read('src/audio/grabaciones/CREDITOS.md'), '',
].join('\n'));

const files = readdirSync(site, { recursive: true, encoding: 'utf8' }).filter((name) => statSync(join(site, name)).isFile());
for (const name of files.sort()) console.log(String(Math.ceil(statSync(join(site, name)).size / 1024)).padStart(6), 'KB ', name);
