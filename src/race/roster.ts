import type { MachineSpec } from '../physics/machine';
import { BALANCED } from '../physics/machine';

/** Nave que se puede elegir. `engine` es el ajuste de motor recomendado: 0 aceleración, 1 velocidad. */
export interface ShipClass extends MachineSpec {
  readonly role: string;
  readonly description: string;
  readonly engine: number;
}

/**
 * Cada una con su número, que es como la recuerdan los ajustes, los récords y los fantasmas: no se cambia, y el de una que se quita no se
 * vuelve a dar.
 *
 * Las cuatro primeras son inventadas, con letras y pesos nuestros en la escala del original. Las demás llevan los datos reales de la
 * nave en la que se inspira su diseño, indicada por su número: las 30 de F-Zero X (racer.c, sDefaultMachines) y las 11 que F-Zero GX
 * añadió después con las mismas letras (mutecity.org). Nombres, dibujos y descripciones son nuestros. Las cinco últimas las dibujó el
 * usuario en sus láminas, y llevan el nombre, las letras y el peso que les puso.
 */
export const SHIPS: Readonly<Record<number, ShipClass>> = {
  0: {
    ...BALANCED, name: 'Kestrel', role: 'All-rounder', engine: 0.5,
    description: 'Good at everything. The one to learn a course with.',
  },
  1: {
    name: 'Mastiff', role: 'Fast and heavy', body: 'A', boost: 'C', grip: 'D', weight: 2100, engine: 0.7,
    description: 'Tops the speed charts and hits the hardest. Slow off the line and quick to slide.',
  },
  5: {
    name: 'Manta', role: 'Flying wing', body: 'B', boost: 'D', grip: 'A', weight: 1560, engine: 0.5,
    description: 'Sticks to the track like nothing else its weight. Makes little of its boost.',
  },
  7: {
    name: 'Stinger', role: 'Dragster', body: 'D', boost: 'B', grip: 'E', weight: 1720, engine: 0.9,
    description: 'A jet engine with a seat. Nobody keeps up on the straights; in the corners, pray.',
  },
  9: { // F-Zero X, n.º 7.
    name: 'Marlin', role: 'Blue wedge', body: 'B', boost: 'C', grip: 'B', weight: 1260, engine: 0.5,
    description: 'Long nose, two tall fins and no weak spot. Does what you ask, when you ask.',
  },
  10: { // F-Zero X, n.º 3.
    name: 'Hawksbill', role: 'Low twin-point', body: 'D', boost: 'A', grip: 'D', weight: 1420, engine: 0.55,
    description: 'A broad twin-pointed hull, inches off the ground. Tremendous boost, but it slides early and marks easily.',
  },
  11: { // F-Zero X, n.º 2.
    name: 'Ermine', role: 'Single-seater', body: 'C', boost: 'C', grip: 'A', weight: 1150, engine: 0.5,
    description: 'The front wing pins it to the track. Light and precise: steer it with two fingers.',
  },
  12: { // F-Zero X, n.º 10.
    name: 'Heron', role: 'Combat fighter', body: 'E', boost: 'B', grip: 'B', weight: 1390, engine: 0.6,
    description: 'Long nose and two upright fins on the wingtips. Turns in clean and boosts well, as long as nobody hits it.',
  },
  13: { // F-Zero X, n.º 11.
    name: 'Ibex', role: 'Battering ram', body: 'B', boost: 'B', grip: 'C', weight: 1490, engine: 0.6,
    description: 'Two horns, a riveted hull and one enormous jet. Takes a knock, gives it back and has boost to spare.',
  },
  14: { // F-Zero GX, n.º 33.
    name: 'Mantis', role: 'Twin scythe', body: 'C', boost: 'C', grip: 'A', weight: 1100, engine: 0.5,
    description: 'A compact block between two steel blades. Dives into corners like no other, light on its feet.',
  },
  15: { // F-Zero X, n.º 22.
    name: 'Gemini', role: 'Twin hull', body: 'E', boost: 'A', grip: 'C', weight: 780, engine: 0.6,
    description: 'Twin needles joined by a walkway. The lightest thing on the grid: all boost, and a shove away from disaster.',
  },
  16: { // F-Zero X, n.º 24.
    name: 'Armadillo', role: 'Four ridges', body: 'A', boost: 'C', grip: 'C', weight: 2110, engine: 0.4,
    description: 'An almond hull and four wedge-shaped ridges. Arrives in one piece where others arrive in bits.',
  },
  17: { // F-Zero X, n.º 27.
    name: 'Lobster', role: 'Four prongs', body: 'C', boost: 'A', grip: 'D', weight: 950, engine: 0.55,
    description: 'A cockpit between two claws and a long arm on each side. Far lighter than it looks, with a vicious boost.',
  },
  18: { // F-Zero GX, n.º 38.
    name: 'Carnival', role: 'Flying taxi', body: 'B', boost: 'D', grip: 'B', weight: 1280, engine: 0.55,
    description: 'Glass dome, fifties tail fins and a chequered trim. A comfortable ride that is in no hurry to boost.',
  },
  19: { // F-Zero X, n.º 29.
    name: 'Bunker', role: 'Armoured van', body: 'A', boost: 'B', grip: 'E', weight: 2220, engine: 0.6,
    description: 'Riveted plates and an iron engine across the full width. A wall with a good boost that would rather not turn.',
  },
  20: { // F-Zero GX, n.º 00.
    name: 'Noctule', role: 'Bat', body: 'A', boost: 'B', grip: 'D', weight: 2080, engine: 0.6,
    description: 'Folded wings, swept-back claws and a long crest. Looks fragile and is anything but: solid armour and a strong boost.',
  },
  21: { // F-Zero GX, n.º 40.
    name: 'Macaw', role: 'Fighting bird', body: 'B', boost: 'B', grip: 'C', weight: 1080, engine: 0.45,
    description: 'Four red wings and two engines on its back. Light, tough and quick on the boost.',
  },
  22: { // F-Zero GX, n.º 31.
    name: 'Blue Shark', role: 'Big predator', body: 'A', boost: 'B', grip: 'E', weight: 2490, engine: 0.7,
    description: 'Three engines and two jaws at the front. The heaviest ship there is: swallows the straights and hates every corner.',
  },
  23: { // F-Zero GX, n.º 32.
    name: 'Porpoise', role: 'Needle nose', body: 'E', boost: 'A', grip: 'C', weight: 900, engine: 0.6,
    description: 'A long beak with the engine in its tail. Slips through any gap, flies on boost and pays dearly for every knock.',
  },
  24: { // F-Zero X, n.º 6.
    name: 'Scarab', role: 'Shell with a cannon', body: 'B', boost: 'B', grip: 'C', weight: 1620, engine: 0.5,
    description: 'A green shell with a thruster on its back. Good armour, good boost and just enough grip to use them.',
  },
  25: { // F-Zero X, n.º 5.
    name: 'Salamander', role: 'Speedboat', body: 'A', boost: 'D', grip: 'B', weight: 1960, engine: 0.6,
    description: 'Low, wide and full of flames. Heavy armour that still turns. Save the boost for when it counts.',
  },
  26: { // F-Zero GX, n.º 34.
    name: 'Barn Owl', role: 'Flying wing', body: 'B', boost: 'A', grip: 'E', weight: 1330, engine: 0.5,
    description: 'All wing, no tail. The boost is breathtaking and so are the slides that come after it.',
  },
  27: { // F-Zero X, n.º 4.
    name: 'Ocelot', role: 'Bolted muscle', body: 'B', boost: 'D', grip: 'A', weight: 1780, engine: 0.6,
    description: 'Tiger skin over scrap plate. Digs its claws into any corner, but makes little of its boost.',
  },
  28: { // F-Zero X, n.º 8.
    name: 'Coral Snake', role: 'Fangs first', body: 'B', boost: 'B', grip: 'C', weight: 990, engine: 0.5,
    description: 'Two ringed fangs ahead of the wings. Light, sturdy and lively on boost: a fighter that forgives.',
  },
  29: { // F-Zero X, n.º 9.
    name: 'Hippo', role: 'Box on skis', body: 'E', boost: 'A', grip: 'D', weight: 1870, engine: 0.65,
    description: 'Tall, heavy and surprisingly fragile. A huge boost between two skis that never quite hold the line.',
  },
  30: { // F-Zero X, n.º 1.
    name: 'Cardinal', role: 'Red dart', body: 'E', boost: 'A', grip: 'C', weight: 1330, engine: 0.65,
    description: 'A flat beak, a long neck and three blades behind. Lives on its boost and hates being touched.',
  },
  31: { // F-Zero X, n.º 12.
    name: 'Axolotl', role: 'Broad shell', body: 'B', boost: 'C', grip: 'B', weight: 1010, engine: 0.4,
    description: 'A red shell, wide flanks and a hoop over the engines. Light, balanced and never lets you down.',
  },
  32: { // F-Zero X, n.º 13.
    name: 'Barracuda', role: 'Three-plane tail', body: 'E', boost: 'A', grip: 'C', weight: 1620, engine: 0.7,
    description: 'Three huge tail planes swallow the air and spit out speed. Strikes on boost and cannot take a hit back.',
  },
  33: { // F-Zero X, n.º 14.
    name: 'Badger', role: 'Street racer', body: 'B', boost: 'D', grip: 'A', weight: 1050, engine: 0.6,
    description: 'A racing car that lost its wheels and never missed them. Light and glued to the road, with a modest boost.',
  },
  34: { // F-Zero X, n.º 15.
    name: 'Stag Beetle', role: 'Ivory jaws', body: 'B', boost: 'D', grip: 'A', weight: 1520, engine: 0.5,
    description: 'Two ivory jaws under an olive shell. Holds the tightest line in the pack and lets the others waste their boost.',
  },
  35: { // F-Zero X, n.º 16.
    name: 'Hammerhead', role: 'Ribs and arrows', body: 'C', boost: 'A', grip: 'D', weight: 1010, engine: 0.6,
    description: 'White ribs, small fins on the nose and a wing on the tail. Goes off like a shot, and not always where you look.',
  },
  36: { // F-Zero X, n.º 17.
    name: 'Chameleon', role: 'Armoured scout', body: 'A', boost: 'B', grip: 'D', weight: 2060, engine: 0.45,
    description: 'Jungle paint on a course made of neon. Thick plates and a strong boost, so give it room in the corners.',
  },
  37: { // F-Zero X, n.º 18.
    name: 'Osprey', role: 'Old fighter', body: 'C', boost: 'C', grip: 'A', weight: 1460, engine: 0.65,
    description: 'Three tails, painted claws and a long list of victories. Won most of them on the inside of a corner.',
  },
  38: { // F-Zero X, n.º 19.
    name: 'Narwhal', role: 'Tower wedge', body: 'C', boost: 'C', grip: 'A', weight: 910, engine: 0.45,
    description: 'A wedge with a tower on its back and two rudders behind. Light as a cork and glued to its line.',
  },
  39: { // F-Zero X, n.º 20.
    name: 'Fox', role: 'Winged twin', body: 'E', boost: 'B', grip: 'B', weight: 860, engine: 0.55,
    description: 'The twin with wings. The lighter of the two: in and out of the corner before anyone notices.',
  },
  40: { // F-Zero X, n.º 21.
    name: 'Jackal', role: 'Booster twin', body: 'E', boost: 'B', grip: 'B', weight: 1140, engine: 0.65,
    description: 'The twin that traded its wings for two boosters. Heavier and steadier, and every bit as fragile.',
  },
  41: { // F-Zero X, n.º 23.
    name: 'Panther', role: 'Four claws', body: 'B', boost: 'A', grip: 'E', weight: 1530, engine: 0.6,
    description: 'Black as the night and one claw on each corner. A brutal boost, and it always wants to go sideways.',
  },
  42: { // F-Zero GX, n.º 35.
    name: 'Hamster', role: 'Pocket rocket', body: 'D', boost: 'A', grip: 'D', weight: 880, engine: 0.3,
    description: 'Short, chubby and always running. Tiny weight, enormous boost and very little patience for corners.',
  },
  43: { // F-Zero GX, n.º 36.
    name: 'Viper', role: 'Twisted body', body: 'B', boost: 'C', grip: 'B', weight: 1630, engine: 0.55,
    description: 'Two tails, two rockets and a body tied in a knot. For all its looks, the steadiest of the lot.',
  },
  44: { // F-Zero X, n.º 25.
    name: 'Rooster', role: 'Hot rod', body: 'B', boost: 'A', grip: 'E', weight: 1170, engine: 0.7,
    description: 'A burning beak and a windshield as wide as the car. Loves long straights, and drifts through everything else.',
  },
  45: { // F-Zero X, n.º 26.
    name: 'Water Strider', role: 'Long skis', body: 'D', boost: 'A', grip: 'D', weight: 900, engine: 0.5,
    description: 'A cabin perched high on two endless skis. Skims over the course on boost, and skids just as easily.',
  },
  46: { // F-Zero X, n.º 28.
    name: 'Kingfisher', role: 'Walled needle', body: 'E', boost: 'B', grip: 'B', weight: 1780, engine: 0.65,
    description: 'A long beak between two walls as long as the ship. Holds its speed and its line, but dreads a collision.',
  },
  47: { // F-Zero GX, n.º 37.
    name: 'Pufferfish', role: 'Angry balloon', body: 'D', boost: 'B', grip: 'A', weight: 1414, engine: 0.45,
    description: 'Round, pink and in a bad mood. Never loses its line and bursts at the first good poke.',
  },
  48: { // F-Zero GX, n.º 39.
    name: 'Hermit Crab', role: 'Mobile home', body: 'A', boost: 'D', grip: 'B', weight: 999, engine: 0.4,
    description: 'Turret, propeller, antenna and half a workshop on its back. Unbreakable, and lighter than anyone expects.',
  },
  49: { // F-Zero X, n.º 30.
    name: 'Raven', role: 'Steel beaks', body: 'A', boost: 'E', grip: 'A', weight: 2340, engine: 0.7,
    description: 'Two steel beaks and nothing to say. The thickest armour and the firmest grip, with hardly any boost.',
  },
  50: { // Lámina del usuario, n.º 34. Pilota Marina Frost.
    name: 'Storm Manta', role: 'Twin-jet ray', body: 'D', boost: 'B', grip: 'A', weight: 1180, engine: 0.5,
    description: 'Marina Frost flies this ray on a Hydros-Plasma Twin Jet. It clings to any corner, but its thin wings hate a shove.',
  },
  51: { // Lámina del usuario, n.º 47. Pilota Dr. Aris Thorne.
    name: 'Quantum Speeder', role: 'Twin-hull racer', body: 'B', boost: 'B', grip: 'A', weight: 1280, engine: 0.6,
    description: 'Dr. Aris Thorne hung a cockpit between two hulls and lit a Quantum-Tachyon Drive. No weak side to speak of.',
  },
  52: { // Lámina del usuario, n.º 48. Pilota Gale Orbit.
    name: 'Rotor Disc', role: 'Flying ring', body: 'B', boost: 'B', grip: 'A', weight: 1420, engine: 0.5,
    description: 'Gale Orbit sits off to one side of a Toroidal Magnetic Induction ring. Heavy, sure-footed, and it never looks where it goes.',
  },
  53: { // Lámina del usuario, n.º 53. Pilota Baron Offset.
    name: 'Offset Drift', role: 'Lopsided drifter', body: 'C', boost: 'A', grip: 'B', weight: 1340, engine: 0.55,
    description: 'Baron Offset bolted a fighter to an engine twice its size with a girder. The Cantilever Asymmetric Drive boosts like few others.',
  },
  54: { // Lámina del usuario, n.º 52. Pilota Zack Matrix.
    name: 'Prism Matrix', role: 'Faceted ram', body: 'A', boost: 'B', grip: 'B', weight: 1780, engine: 0.6,
    description: 'Zack Matrix trusts flat armour and four square jets of a Faceted Poly-Plasma Drive. Hit it and you will come off worse.',
  },
};

/** Los números de las que se eligen, por orden. */
export const FLEET: readonly number[] = Object.keys(SHIPS).map(Number);

/** Números de naves que ya no están: Dragonfly, Swift, Greyhound, Bison y Bumblebee. Lo que se guardó con ellas sigue valiendo, con otra en su sitio. */
const RETIRED: ReadonlySet<number> = new Set([2, 3, 4, 6, 8]);
export const inService = (ship: number): number => (RETIRED.has(ship) ? FLEET[0] : ship);

export interface RivalEntry { readonly name: RivalName; readonly ship: number; readonly livery: number }

const NAMES = [
  'Amber', 'Boreal', 'Cobalt', 'Dart', 'Ether', 'Flare', 'Granite', 'Hazel', 'Indigo', 'Jade', 'Kilo', 'Lynx', 'Mistral', 'Nacre', 'Onyx',
  'Pike', 'Quasar', 'Rush', 'Slate', 'Tundra', 'Umbra', 'Vertex', 'Wolfram', 'Xenon', 'Yarrow', 'Zephyr', 'Blaze', 'Cirrus', 'Dune',
] as const;
export type RivalName = (typeof NAMES)[number];

/**
 * Los 29 rivales de siempre, para llenar una parrilla de 30 como la del original. Pasan por todas las naves antes de repetir:
 * la primera de cada una lleva su pintura de fábrica y las siguientes, otra cualquiera. El paso, 7, no debe dividir al número de naves.
 */
export const RIVALS: readonly RivalEntry[] = NAMES.map((name, i) => ({ name, ship: FLEET[(i * 7 + 9) % FLEET.length], livery: i < FLEET.length ? 0 : 1 + (i % 8) }));

/** Nombre de un participante. @param id su puesto en la lista de la carrera, donde los jugadores son los primeros */
export const pilotName = (id: number, players: number): string =>
  (id >= players ? RIVALS[id - 1].name : players === 1 ? 'You' : `Player ${id + 1}`);
