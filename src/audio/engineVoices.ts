import { planOf } from '../shipyard/fleet';
import type { RecordingName } from './recordings';

/** Una grabación en bucle dentro del motor: a qué velocidad se reproduce y cuánto se oye. */
interface Part { readonly loop: RecordingName; readonly rate: number; readonly volume: number }

/** Sonido propio de una nave. */
export interface EngineVoice {
  /** Timbre reconocible, el que sube de tono al acelerar. */
  readonly voice: Part;
  /** Masa grave que sostiene el conjunto. */
  readonly body: Part;
  /** Fuego que arde mientras dura el turbo. */
  readonly burn: Part;
  /** Encendido del turbo, y su velocidad de reproducción. */
  readonly ignite: RecordingName;
  readonly igniteRate: number;
}

const part = (loop: RecordingName, rate: number, volume: number): Part => ({ loop, rate, volume });

/** Las naves de serie, en el orden de SHIPS (race/roster.ts). */
export const ENGINE_VOICES: readonly EngineVoice[] = [
  // Alcotán: caza clásico, gruñido con garganta.
  { voice: part('antorcha', 1, 1), body: part('rugido', 1, 0.6), burn: part('barrido', 1.05, 1), ignite: 'turboCaza', igniteRate: 1 },
  // Mastín: el mismo gruñido, más hondo y con trueno debajo.
  { voice: part('antorcha', 0.74, 1.05), body: part('trueno', 1, 0.75), burn: part('llama', 0.85, 1), ignite: 'turboPesado', igniteRate: 1 },
  // Libélula: zumbido fino de plasma, sin apenas grave.
  { voice: part('plasma', 1.38, 0.95), body: part('barrido', 1.25, 0.4), burn: part('barrido', 1.35, 0.95), ignite: 'turboPlasma', igniteRate: 1.18 },
  // Vencejo: cuatro motores que cantan a la vez.
  { voice: part('plasma', 1.02, 1), body: part('antorcha', 1.2, 0.6), burn: part('barrido', 1.15, 1), ignite: 'turboCaza', igniteRate: 1.12 },
  // Galgo: turbinas abiertas y escape que petardea.
  { voice: part('turbina', 1.12, 1), body: part('llama', 1.12, 0.65), burn: part('llama', 1.25, 1.05), ignite: 'turboReactor', igniteRate: 1.1 },
  // Manta: plasma grave y liso.
  { voice: part('plasma', 0.72, 1.05), body: part('latido', 1.1, 0.65), burn: part('barrido', 0.85, 1), ignite: 'turboPlasma', igniteRate: 0.9 },
  // Bisonte: máquina descomunal, casi todo grave.
  { voice: part('impulso', 0.85, 1.05), body: part('trueno', 0.8, 0.9), burn: part('trueno', 1.25, 1.1), ignite: 'turboPesado', igniteRate: 0.86 },
  // Aguijón: un reactor con asiento.
  { voice: part('turbina', 0.8, 1.05), body: part('rugido', 1.15, 0.7), burn: part('rugido', 1.4, 1.05), ignite: 'turboReactor', igniteRate: 0.94 },
  // Abejorro: anillos que laten.
  { voice: part('impulso', 1.4, 1), body: part('latido', 1.35, 0.7), burn: part('barrido', 0.95, 1), ignite: 'turboPlasma', igniteRate: 1.02 },
  // Marlín: silbido de turbina fina sobre plasma.
  { voice: part('turbina', 1.34, 0.95), body: part('plasma', 0.9, 0.55), burn: part('barrido', 1.25, 1), ignite: 'turboCaza', igniteRate: 1.2 },
  // Carey: latido hondo dentro del caparazón.
  { voice: part('impulso', 1.08, 1.05), body: part('latido', 0.85, 0.8), burn: part('llama', 0.95, 1), ignite: 'turboPesado', igniteRate: 1.08 },
  // Armiño: monoplaza, agudo y seco.
  { voice: part('antorcha', 1.32, 0.95), body: part('barrido', 1.05, 0.45), burn: part('llama', 1.35, 1), ignite: 'turboReactor', igniteRate: 1.2 },
  // Garza: turbina larga y serena.
  { voice: part('turbina', 0.98, 1), body: part('latido', 1.2, 0.55), burn: part('barrido', 1.1, 1), ignite: 'turboReactor', igniteRate: 1.02 },
  // Íbice: gruñido de bestia con reactor detrás.
  { voice: part('antorcha', 0.86, 1.05), body: part('rugido', 0.82, 0.8), burn: part('rugido', 1.2, 1.05), ignite: 'turboPesado', igniteRate: 0.94 },
  // Mantis: un filo que vibra.
  { voice: part('plasma', 1.55, 0.9), body: part('antorcha', 1.45, 0.45), burn: part('barrido', 1.45, 0.95), ignite: 'turboPlasma', igniteRate: 1.3 },
  // Géminis: dos turbinas que no acaban de ir a la par.
  { voice: part('turbina', 1.05, 0.95), body: part('turbina', 0.7, 0.7), burn: part('llama', 1.1, 1), ignite: 'turboReactor', igniteRate: 1.06 },
  // Armadillo: ronquido dentro de la coraza.
  { voice: part('impulso', 0.96, 1), body: part('rugido', 0.72, 0.8), burn: part('llama', 0.8, 1.05), ignite: 'turboPesado', igniteRate: 1.02 },
  // Bogavante: golpeteo de maquinaria de barco.
  { voice: part('impulso', 1.22, 1), body: part('trueno', 1.12, 0.65), burn: part('rugido', 1.1, 1), ignite: 'turboPesado', igniteRate: 1.14 },
  // Verbena: ocho cilindros en uve.
  { voice: part('llama', 0.92, 1), body: part('latido', 1.55, 0.75), burn: part('llama', 1.3, 1.05), ignite: 'turboCaza', igniteRate: 0.9 },
  // Búnker: un diésel detrás de una pared.
  { voice: part('impulso', 0.72, 1.05), body: part('rugido', 0.6, 0.9), burn: part('trueno', 1.1, 1.1), ignite: 'turboPesado', igniteRate: 0.78 },
  // Nóctula: aleteo rápido y un silbido por encima.
  { voice: part('barrido', 1.5, 0.9), body: part('latido', 1.75, 0.6), burn: part('barrido', 1.2, 1), ignite: 'turboPlasma', igniteRate: 1.1 },
  // Guacamaya: antorcha aguda y chillona.
  { voice: part('antorcha', 1.52, 0.9), body: part('turbina', 1.3, 0.5), burn: part('llama', 1.45, 1), ignite: 'turboCaza', igniteRate: 1.28 },
  // Tintorera: tres motores hondos que empujan juntos.
  { voice: part('turbina', 0.62, 1.05), body: part('trueno', 0.92, 0.8), burn: part('rugido', 0.95, 1.1), ignite: 'turboPesado', igniteRate: 0.9 },
  // Marsopa: un silbido largo y limpio.
  { voice: part('plasma', 1.22, 0.95), body: part('turbina', 1.5, 0.4), burn: part('barrido', 1.4, 1), ignite: 'turboReactor', igniteRate: 1.26 },
  // Escarabajo: runrún de caparazón y cañonazo.
  { voice: part('latido', 1.9, 1), body: part('impulso', 0.8, 0.7), burn: part('trueno', 1.4, 1.05), ignite: 'turboPesado', igniteRate: 1.22 },
  // Salamandra: lancha fueraborda.
  { voice: part('llama', 1.18, 1), body: part('impulso', 1.5, 0.6), burn: part('llama', 1, 1.05), ignite: 'turboCaza', igniteRate: 0.96 },
  // Lechuza: casi un soplo.
  { voice: part('barrido', 1.1, 0.9), body: part('plasma', 0.78, 0.5), burn: part('barrido', 0.86, 1.05), ignite: 'turboReactor', igniteRate: 1.02 },
  // Ocelote: motor de chatarra que ronronea.
  { voice: part('impulso', 0.86, 1.05), body: part('trueno', 1.24, 0.7), burn: part('rugido', 1.18, 1.05), ignite: 'turboPesado', igniteRate: 1.04 },
  // Coralillo: siseo tenso y mordisco.
  { voice: part('rugido', 1.34, 0.95), body: part('barrido', 1.6, 0.45), burn: part('llama', 1.3, 1.1), ignite: 'turboCaza', igniteRate: 1.12 },
  // Hipopótamo: diésel hondo.
  { voice: part('latido', 1.12, 1.1), body: part('trueno', 0.8, 0.85), burn: part('impulso', 0.72, 1.1), ignite: 'turboPesado', igniteRate: 0.82 },
  // Cardenal: afilado, con un silbido encima.
  { voice: part('turbina', 1.36, 0.95), body: part('plasma', 1.4, 0.45), burn: part('barrido', 1.24, 1.05), ignite: 'turboCaza', igniteRate: 1.18 },
  // Ajolote: burbujeo redondo.
  { voice: part('latido', 1.5, 0.95), body: part('plasma', 0.9, 0.6), burn: part('rugido', 0.96, 1), ignite: 'turboReactor', igniteRate: 0.94 },
  // Barracuda: zumbido eléctrico.
  { voice: part('plasma', 1.02, 1.05), body: part('impulso', 1.7, 0.5), burn: part('trueno', 1.5, 1.05), ignite: 'turboCaza', igniteRate: 1.04 },
  // Tejón: ocho cilindros.
  { voice: part('impulso', 1.02, 1.1), body: part('latido', 0.9, 0.7), burn: part('rugido', 0.82, 1.1), ignite: 'turboPesado', igniteRate: 1.1 },
  // Ciervo volante: zumbido grueso de élitros.
  { voice: part('latido', 1.7, 1), body: part('trueno', 1.08, 0.75), burn: part('rugido', 0.9, 1.1), ignite: 'turboPesado', igniteRate: 1 },
  // Pez martillo: chorro limpio.
  { voice: part('turbina', 1.12, 1), body: part('barrido', 0.9, 0.5), burn: part('plasma', 0.9, 1.1), ignite: 'turboReactor', igniteRate: 1.12 },
  // Camaleón: motor de blindado.
  { voice: part('trueno', 1.02, 1.05), body: part('latido', 0.76, 0.85), burn: part('impulso', 0.62, 1.15), ignite: 'turboPesado', igniteRate: 0.78 },
  // Águila pescadora: reactor de caza veterano.
  { voice: part('rugido', 1.12, 1), body: part('turbina', 0.92, 0.6), burn: part('barrido', 1.02, 1.15), ignite: 'turboCaza', igniteRate: 0.88 },
  // Narval: canto hondo bajo el agua.
  { voice: part('plasma', 0.82, 1.1), body: part('latido', 1.04, 0.6), burn: part('barrido', 0.76, 1.1), ignite: 'turboReactor', igniteRate: 0.86 },
  // Zorro: zumbido fino y vivo.
  { voice: part('impulso', 1.62, 0.9), body: part('plasma', 1.3, 0.5), burn: part('llama', 1.16, 1.05), ignite: 'turboCaza', igniteRate: 1.22 },
  // Chacal: el mismo zumbido con dos cohetes detrás.
  { voice: part('impulso', 1.48, 0.9), body: part('trueno', 1.36, 0.7), burn: part('trueno', 1.24, 1.15), ignite: 'turboCaza', igniteRate: 0.92 },
  // Pantera: gruñido grave.
  { voice: part('rugido', 0.86, 1.1), body: part('impulso', 0.7, 0.7), burn: part('trueno', 0.98, 1.1), ignite: 'turboPesado', igniteRate: 0.94 },
  // Hámster: rueda pequeña que gira muy deprisa.
  { voice: part('latido', 2.1, 0.9), body: part('impulso', 1.9, 0.5), burn: part('plasma', 1.5, 1), ignite: 'turboReactor', igniteRate: 1.36 },
  // Víbora: siseo largo.
  { voice: part('barrido', 1.3, 1), body: part('llama', 1.6, 0.45), burn: part('llama', 1.44, 1.15), ignite: 'turboReactor', igniteRate: 1.18 },
  // Gallo: motor preparado.
  { voice: part('llama', 0.92, 1.05), body: part('rugido', 1.5, 0.55), burn: part('rugido', 1.08, 1.15), ignite: 'turboCaza', igniteRate: 1.0 },
  // Zapatero: rasguño fino sobre el agua.
  { voice: part('barrido', 1.46, 0.95), body: part('plasma', 1.12, 0.5), burn: part('turbina', 1.3, 1.05), ignite: 'turboReactor', igniteRate: 1.3 },
  // Martín pescador: doble turbina afinada.
  { voice: part('turbina', 0.98, 1.05), body: part('turbina', 1.48, 0.5), burn: part('plasma', 1.16, 1.1), ignite: 'turboCaza', igniteRate: 1.08 },
  // Pez globo: burbujas a presión.
  { voice: part('latido', 1.32, 1), body: part('barrido', 0.7, 0.6), burn: part('impulso', 0.9, 1.1), ignite: 'turboReactor', igniteRate: 0.8 },
  // Cangrejo ermitaño: taller en marcha.
  { voice: part('impulso', 0.72, 1.1), body: part('latido', 0.7, 0.9), burn: part('trueno', 0.74, 1.15), ignite: 'turboPesado', igniteRate: 0.74 },
  // Cuervo: grave y seco, casi sin aviso.
  { voice: part('trueno', 1.18, 1), body: part('rugido', 0.72, 0.65), burn: part('llama', 0.8, 1.15), ignite: 'turboPesado', igniteRate: 0.98 },
];

/** Las del astillero suenan según el motor que se les ponga, en el orden de PARTS.engines (shipyard/catalogue.ts). */
export const YARD_VOICES: readonly EngineVoice[] = [
  // Uno grande: chorro lleno, sin adornos.
  { voice: part('turbina', 0.9, 1.05), body: part('rugido', 0.94, 0.7), burn: part('rugido', 1.02, 1.1), ignite: 'turboReactor', igniteRate: 0.98 },
  // Dos: antorchas a la par.
  { voice: part('antorcha', 1.08, 1), body: part('llama', 0.98, 0.6), burn: part('barrido', 1.08, 1.05), ignite: 'turboCaza', igniteRate: 1.06 },
  // Tres: dos agudos sobre uno hondo.
  { voice: part('turbina', 1.24, 0.95), body: part('rugido', 0.88, 0.75), burn: part('llama', 1.08, 1.05), ignite: 'turboCaza', igniteRate: 0.94 },
  // Cuatro: un coro de plasma.
  { voice: part('plasma', 1.12, 1), body: part('turbina', 0.84, 0.6), burn: part('barrido', 1.18, 1.05), ignite: 'turboPlasma', igniteRate: 1.08 },
  // La ranura: siseo ancho y parejo.
  { voice: part('barrido', 1.22, 1), body: part('latido', 1.16, 0.6), burn: part('plasma', 0.8, 1.1), ignite: 'turboPlasma', igniteRate: 0.94 },
  // Las barquillas: dos zumbidos hondos, uno a cada lado.
  { voice: part('plasma', 0.88, 1.05), body: part('impulso', 1.14, 0.65), burn: part('barrido', 0.92, 1.05), ignite: 'turboPlasma', igniteRate: 0.84 },
  // El cohete: trueno, y poco más.
  { voice: part('trueno', 0.92, 1.1), body: part('rugido', 0.68, 0.85), burn: part('trueno', 1.12, 1.15), ignite: 'turboPesado', igniteRate: 0.88 },
  // Uno encima de otro: el de arriba responde al de abajo.
  { voice: part('antorcha', 0.94, 1), body: part('antorcha', 0.62, 0.7), burn: part('llama', 1.16, 1.05), ignite: 'turboReactor', igniteRate: 1.08 },
  // Las turbinas: dos aviones de línea.
  { voice: part('turbina', 0.74, 1.05), body: part('turbina', 1.12, 0.55), burn: part('rugido', 1.14, 1.05), ignite: 'turboReactor', igniteRate: 0.88 },
  // La batería: cuatro pequeños que petardean.
  { voice: part('llama', 1.06, 1), body: part('impulso', 1.3, 0.65), burn: part('llama', 1.38, 1.05), ignite: 'turboCaza', igniteRate: 1.16 },
  // El cohete lunar: cuatro truenos a la vez.
  { voice: part('trueno', 0.74, 1.15), body: part('trueno', 1.06, 0.7), burn: part('rugido', 0.62, 1.15), ignite: 'turboPesado', igniteRate: 0.72 },
  // Los pilones: un zumbido limpio que sube.
  { voice: part('plasma', 1.3, 1), body: part('plasma', 0.66, 0.7), burn: part('barrido', 1.36, 1.1), ignite: 'turboPlasma', igniteRate: 1.2 },
  // Los fuera borda: petardeo mojado.
  { voice: part('latido', 1.5, 1.05), body: part('impulso', 1.02, 0.7), burn: part('latido', 1.9, 1.1), ignite: 'turboCaza', igniteRate: 0.86 },
  // El ocho cilindros: gruñido gordo.
  { voice: part('rugido', 0.74, 1.15), body: part('latido', 0.86, 0.85), burn: part('rugido', 1.24, 1.15), ignite: 'turboPesado', igniteRate: 1.06 },
  // Los de poscombustión: dos reactores roncos y un desgarro encima.
  { voice: part('rugido', 1.12, 1.1), body: part('turbina', 0.92, 0.65), burn: part('trueno', 1.3, 1.1), ignite: 'turboCaza', igniteRate: 0.8 },
  // Los enterrados: un soplo hondo, tapado por el casco.
  { voice: part('barrido', 0.78, 1), body: part('turbina', 0.66, 0.6), burn: part('rugido', 0.82, 1), ignite: 'turboReactor', igniteRate: 0.78 },
  // La rendija: aire que silba al salir aplastado.
  { voice: part('barrido', 1.48, 1), body: part('plasma', 0.58, 0.65), burn: part('barrido', 1.02, 1.1), ignite: 'turboPlasma', igniteRate: 1.02 },
];
/** Cuanto más grande es el motor, más grave: por medidas, de XS a XL. */
const DEPTHS: readonly number[] = [1.16, 1.08, 1, 0.93, 0.86];
const yardVoices = new Map<number, EngineVoice>();

/** El motor de una nave, por su número (shipyard/fleet.ts). A la misma nave, siempre el mismo objeto. */
export function voiceOf(ship: number): EngineVoice {
  const plan = planOf(ship);
  if (!plan) return ENGINE_VOICES[ship] ?? ENGINE_VOICES[0];
  const { engines, engineSize } = plan, key = engines * DEPTHS.length + engineSize, known = yardVoices.get(key);
  if (known) return known;
  const { voice, body, burn, ignite, igniteRate } = YARD_VOICES[engines], depth = DEPTHS[engineSize], tuned = (each: Part): Part => ({ ...each, rate: each.rate * depth });
  const own = { voice: tuned(voice), body: tuned(body), burn: tuned(burn), ignite, igniteRate: igniteRate * depth };
  yardVoices.set(key, own);
  return own;
}
