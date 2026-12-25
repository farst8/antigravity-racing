import { findCourse } from './game/courses';
import { Game } from './game/game';
import { findOriginals } from './game/originalCourses';
import { BRIDGE } from './net/bridge';
import { pack } from './pack/pack';
import { RIVALS } from './race/roster';

const container = document.getElementById('game');
if (!container) throw new Error('Missing container #game');

// ?auto=1 conduce solo · ?pista=metro, marea o pruebas salta la portada y el menú, y la ofrece elegida ·
// ?repetidor=wss://… usa ese repetidor Nostr para quedar a distancia, en vez de los públicos · ?puente=wss://… usa ese puente, y vacío, ninguno ·
// ?rivales=N reduce la parrilla en equipos lentos.
const params = new URLSearchParams(location.search);
const wanted = Number(params.get('rivales') ?? RIVALS.length);
const rivals = Number.isInteger(wanted) && wanted >= 0 ? Math.min(wanted, RIVALS.length) : RIVALS.length;

// Desde una web no hay carpetas al lado: lo del jugador es lo que haya guardado en este navegador.
await (pack.served ? pack.open() : findOriginals());
const game = new Game(container, {
  course: findCourse(params.get('pista')), direct: params.has('pista'), auto: params.get('auto') === '1', rivals,
  places: { relays: params.getAll('repetidor'), bridge: params.get('puente') ?? BRIDGE },
});
await game.start();
document.getElementById('boot')?.remove();
