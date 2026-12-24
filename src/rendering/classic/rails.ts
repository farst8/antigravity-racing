import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import type { RailStyle } from './look';
import type { Lamplit, Painter } from './painter';
import { paintTwice } from './painter';

/** Unidades de pista que cubre una repetición. */
export const RAIL_TILE = 400;
const W = 1024, H = 256;

const every = (count: number, paint: (x: number, i: number) => void): void => { for (let i = 0; i < count; i++) paint((i * W) / count, i); };

/** Mute City: hilera de lámparas blancas con su aro de color, y por fuera bloques ámbar. */
const lamps = (ring: number) => (p: Painter): void => {
  p.pipe(0, 30, 0x2c3438).pipe(204, 52, 0x8a8a8a);
  every(3, (x) => {
    p.block(x + 262, 62, 156, 84, 0x6a5a10).block(x + 300, 82, 80, 44, 0xb8a020);
    p.block(x + 210, 150, 262, 52, 0xb06a08).block(x + 262, 160, 150, 34, 0xe0900c);
    p.oval(x + 170, 98, 132, 64, 0x050807).oval(x + 170, 98, 122, 57, ring, 1).oval(x + 170, 98, 98, 42, 0xf6fff8, 1);
  });
};

/** Port Town: abrazaderas doradas con su lámpara verde agua, sobre tubería verde. */
const clamps = (p: Painter): void => {
  p.pipe(0, 120, 0x5fae98).pipe(120, 74, 0xc4c8b8).pipe(194, 62, 0x4c9a80);
  every(4, (x) => p.box(x, 0, 5, H, 0x173a34));
  every(2, (x) => {
    p.collar(x + 120, 26, 300, 196, 0xc08408).collar(x + 170, 26, 200, 196, 0xf0b010);
    p.block(x + 96, 40, 340, 96, 0x1d3f40).block(x + 130, 52, 272, 72, 0x2c5a5a);
    p.lamp(x + 206, 60, 118, 54, 0x4cffc4);
  });
};

/** Big Blue: tubos blancos y azules con una franja de agua encendida. */
const lattice = (p: Painter): void => {
  const random = seededRandom(5);
  p.pipe(0, 62, 0x1c4ab0).pipe(62, 56, 0xe4e8dc).pipe(196, 60, 0xd8dccc);
  p.box(0, 118, W, 78, 0x1690f0, 0.55);
  for (let i = 0; i < 90; i++) p.box(random() * W, 120 + random() * 60, 16 + random() * 70, 6 + random() * 9, [0x7ce0ff, 0x0a62d8, 0xb4f0ff][i % 3], 0.6);
  every(4, (x) => {
    p.block(x + 40, 6, 96, 74, 0x2a62d4).block(x + 136, 30, 40, 26, 0xf4f8ff).collar(x + 54, 74, 66, 46, 0xb8c4e8);
    p.box(x, 196, 5, 60, 0x4a5a58);
  });
};

/** Sectores y Rainbow Road: mordazas amarillas sobre acero. */
const gold = (p: Painter): void => {
  p.pipe(0, 200, 0x6c7068).pipe(200, 56, 0x44484c);
  every(2, (x) => {
    p.collar(x + 60, 18, 392, 176, 0xb07c06).block(x + 90, 96, 332, 92, 0xffc414, 9);
    p.box(x + 150, 120, 40, 68, 0x3c2a02).box(x + 322, 120, 40, 68, 0x3c2a02).box(x + 232, 150, 48, 38, 0xe8e8e0);
    p.block(x + 136, 26, 240, 88, 0x34383a).block(x + 176, 38, 160, 62, 0x8a8e90).block(x + 210, 50, 92, 38, 0x4a4e50);
  });
};

/** Sand Ocean y Red Canyon: circuito impreso con sus pistas y sus pilotos. */
const circuit = (board: number, trace: number, led: number, pipe: number) => (p: Painter): void => {
  const random = seededRandom(9);
  p.pipe(0, 42, pipe).pipe(186, 70, pipe).box(0, 42, W, 144, board);
  for (let i = 0; i < 64; i++) {
    const x = Math.floor(random() * 32) * 32, y = 50 + Math.floor(random() * 9) * 14, wide = 32 + Math.floor(random() * 5) * 24, down = Math.floor(random() * 5) * 14;
    p.box(x, y, wide, 7, trace, 0.25).box(x + wide - 7, y, 7, Math.min(down, 180 - y), trace, 0.25).box(x - 4, y - 4, 15, 15, trace, 0.25);
  }
  every(2, (x) => {
    p.block(x + 70, 60, 150, 58, 0x20241c).block(x + 300, 96, 120, 74, 0x2a2e24);
    p.lamp(x + 112, 74, 66, 30, led).lamp(x + 336, 118, 48, 30, led);
  });
};

/** Devil's Forest: tubería roja, musgo y cañería de hielo. */
const moss = (p: Painter): void => {
  const random = seededRandom(14);
  p.pipe(0, 62, 0xd81c38).pipe(62, 26, 0xf0e088).pipe(170, 66, 0xc8f0f0).pipe(236, 20, 0x2a4a5a);
  p.box(0, 88, W, 82, 0x0c3a08);
  for (let i = 0; i < 620; i++) p.oval(random() * W, 92 + random() * 74, 5 + random() * 13, 4 + random() * 8, [0x1c6a10, 0x3a9a20, 0x0a2c06, 0x68c040][Math.floor(random() * 4)]);
  every(2, (x) => p.collar(x + 40, 0, 150, 66, 0xa01028).collar(x + 300, 168, 50, 70, 0x6aa8b0));
};

/** Devil's Forest 3 y Devil's Forest 2 por dentro: huesos o columnas viejas. */
const bone = (p: Painter): void => {
  const random = seededRandom(15);
  p.pipe(0, 64, 0x8c9478).pipe(64, 58, 0xe8e0b8).pipe(122, 60, 0x9c9c80).pipe(182, 46, 0xf0ecc8).pipe(228, 28, 0x6a7058);
  for (let i = 0; i < 240; i++) p.box(random() * W, random() * H, 20 + random() * 90, 2 + random() * 3, random() < 0.6 ? 0x4c5240 : 0xf8f4d8);
  every(2, (x) => p.box(x + 440, 0, 26, H, 0x1c2018).oval(x + 453, 128, 34, 70, 0x2a3024).box(x + 466, 0, 8, H, 0xf0ecd0));
};

/** White Land: tubos de neón. */
const tubes = (main: number, side: number) => (p: Painter): void => {
  p.pipe(8, 40, 0x10ffb0, 0.9).pipe(54, 22, 0x0a5a18).pipe(84, 82, main, 1).pipe(176, 40, 0xf0dcff, 0.8).pipe(222, 34, side, 0.5);
  every(4, (x) => p.box(x, 80, 14, 90, 0x1c0c30).box(x + 14, 172, 8, 46, 0x4a3a70));
};

/** White Land 2 y Rainbow Road por fuera: baldosas blancas, magenta y verde agua. */
const tiles = (p: Painter): void => {
  p.pipe(0, 140, 0xa0a4a8).box(0, 140, W, 22, 0x101214).pipe(162, 48, 0xf4f8f8).pipe(210, 46, 0x70787c);
  every(2, (x) => {
    p.box(x, 0, 6, H, 0x1a1c20).block(x + 110, 22, 270, 110, 0x5c8a80).block(x + 142, 36, 206, 82, 0x1c2c2a).lamp(x + 196, 52, 98, 50, 0x40ffc0);
    p.box(x + 90, 138, 310, 78, 0xff20ff, 0.8).box(x + 170, 138, 150, 78, 0xff90ff, 0.8);
  });
};

/** Space Plant: haz rojo entre blancos, con emisores azules. */
const beam = (p: Painter): void => {
  p.box(0, 0, W, 52, 0x0a0c10).pipe(52, 40, 0xf0f4fa).pipe(92, 34, 0x2c3a50).pipe(126, 66, 0xe01408, 0.9).box(0, 150, W, 14, 0xffc060, 1).pipe(192, 64, 0xa8c0b0);
  every(2, (x) => {
    p.block(x + 130, 40, 250, 70, 0x26344e).oval(x + 254, 40, 74, 34, 0x2aa8ff, 1).oval(x + 254, 40, 34, 16, 0xf0fcff, 1);
    p.block(x + 170, 110, 170, 92, 0xf4f8ff).block(x + 206, 128, 98, 50, 0x8ea6d0);
  });
};

/** Red Canyon 2: cajas de cristal oscuro con cantoneras verdes. */
const glass = (p: Painter): void => {
  p.box(0, 0, W, H, 0x20242c).pipe(150, 26, 0xf4f8c0).pipe(186, 52, 0xb4d8e4);
  every(2, (x) => {
    p.block(x + 40, 22, 432, 124, 0x4a583c).block(x + 80, 40, 352, 88, 0x5e6e4a);
    for (const end of [30, 422]) p.block(x + end, 8, 60, 148, 0x14b428).block(x + end + 12, 24, 36, 100, 0x40e858);
    p.collar(x + 226, 180, 60, 62, 0x5c5478);
  });
};

/** Fire Field: hilo de lava entre acero quemado. */
const ember = (p: Painter): void => {
  const random = seededRandom(19);
  p.box(0, 0, W, 62, 0x343c4c).pipe(48, 18, 0xe8ecf0).box(0, 66, W, 16, 0x08080a).pipe(82, 70, 0xff2408, 1).box(0, 106, W, 20, 0xffec40, 1).box(0, 152, W, 10, 0x08080a).pipe(162, 40, 0xb0a478).box(0, 202, W, 54, 0x4c5c48);
  for (let i = 0; i < 200; i++) p.box(random() * W, random() * 44, 6 + random() * 20, 4 + random() * 6, random() < 0.5 ? 0x5c6880 : 0x1c2230).box(random() * W, 206 + random() * 44, 8 + random() * 26, 5 + random() * 8, random() < 0.5 ? 0x8a2c10 : 0x2c3c2c);
  every(4, (x) => p.box(x, 162, 10, 40, 0x1c2c48).collar(x + 100, 74, 34, 88, 0x4a3c38));
};

/** Silence: tuberías grises y una roja, con collares rojos. */
const collars = (p: Painter): void => {
  p.pipe(0, 40, 0x4a4c50).pipe(40, 44, 0xf4f4f4).box(0, 84, W, 26, 0x08080a).pipe(110, 84, 0xe81010, 0.25).pipe(194, 40, 0xb8bcc0).pipe(234, 22, 0x3c3e42);
  every(2, (x) => p.collar(x + 110, 0, 210, 238, 0xc40808, 0.2).block(x + 144, 26, 142, 176, 0xff1c1c, 8));
};

/** Silence 2 y las naves de Silence: máquinas malva con anillos azules. */
const nodes = (p: Painter): void => {
  p.pipe(0, 52, 0x2c3440).pipe(52, 124, 0xb4b8ff).pipe(176, 54, 0x7c80d8).pipe(230, 26, 0x20204c);
  every(2, (x) => {
    for (const ring of [30, 200, 372]) p.collar(x + ring, 44, 26, 190, 0x3038c0);
    p.block(x + 230, 60, 134, 110, 0x9aa0f4).lamp(x + 96, 92, 54, 44, 0xb4f020).oval(x + 280, 24, 60, 20, 0xa8ffd0, 0.9);
  });
};

const STYLES: Readonly<Record<RailStyle, (p: Painter) => void>> = {
  greenLamps: lamps(0x10d850), pinkLamps: lamps(0xff4cc8), clamps, lattice, gold, moss, bone, tiles, beam, glass, ember, collars, nodes,
  greenCircuit: circuit(0x0a0c04, 0xb8b840, 0x20ff28, 0x5c6414), amberCircuit: circuit(0x0c0a04, 0xc8b440, 0xff8418, 0x6e6414),
  maze: circuit(0x06100e, 0x18f4d0, 0xffb010, 0x7ca4e0), magentaTubes: tubes(0xe838ff, 0x4c94ec), cyanTubes: tubes(0x48c4ff, 0x10e0ff),
};

export const railTexture = (style: RailStyle): Lamplit => paintTwice(W, H, STYLES[style]);

/** Material de una pieza pintada: le da la luz del día y, además, brillan sus lámparas. */
export const lamplitMaterial = ({ map, lights }: Lamplit, glow: number, options: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ map, emissiveMap: lights, emissive: 0xffffff, emissiveIntensity: glow, vertexColors: true, flatShading: true, ...options });

/** Luz que derraman sobre el asfalto las lámparas de cada bordillo, cuando es de noche. */
export const RAIL_LIGHT: Readonly<Record<RailStyle, number>> = {
  greenLamps: 0x8affb0, pinkLamps: 0xff9ce0, clamps: 0x30c8a0, lattice: 0x20a0e8, gold: 0xb08a30, greenCircuit: 0x30a030, amberCircuit: 0xc07020, moss: 0x305020, bone: 0x504c38,
  magentaTubes: 0xd050f0, cyanTubes: 0x40c0ff, tiles: 0xd040d0, beam: 0xe04030, maze: 0x20c0a8, glass: 0x209038, ember: 0xff5020, collars: 0xd02020, nodes: 0x70b080,
};
