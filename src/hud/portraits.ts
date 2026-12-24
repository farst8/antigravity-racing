import type { Pilot } from '../game/settings';
import type { RivalName } from '../race/roster';
import { RIVALS } from '../race/roster';
import type { Livery } from './pilotArt';
import { helmet } from './pilotArt';
import type { Paint, Paints } from './shipCard';
import { hex } from './shipCard';

/**
 * Caras de los pilotos, para la clasificación del campeonato. Son personajes propios, uno por rival y sacado de su nombre, con el mismo
 * trazo que las figuras del menú: contorno negro grueso, colores planos y una sombra a un lado. Caben en 80 × 88 unidades, centradas.
 */
const INK = '#07060d';
const BOX = '-40 -44 80 88';

/** Pieza con su contorno. */
const part = (d: string, fill: string, line = 3.6): string => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${line}"/>`;
/** Trazo suelto. */
const line = (d: string, color = INK, width = 3): string => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
/** Mancha sin contorno: brillos y sombras. */
const tint = (d: string, fill = INK, opacity = 0.24): string => `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
const dot = (x: number, y: number, r: number, fill: string, outline = 0): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${outline ? ` stroke="${INK}" stroke-width="${outline}"` : ''}/>`;
/** Lo mismo a los dos lados. */
const both = (art: string): string => `${art}<g transform="scale(-1 1)">${art}</g>`;

const HEAD = 'M-25 -12C-25 -32 25 -32 25 -12L24 8C23 22 12 34 0 34C-12 34 -23 22 -24 8Z';
const HEAD_SHADE = 'M10 -26C22 -24 25 -18 25 -12L24 8C23 22 12 34 0 34C14 24 18 -4 10 -26Z';
const face = (skin: string, shape = HEAD, shade = HEAD_SHADE): string => part(shape, skin) + tint(shade);
const ears = (skin: string): string => both(part('M-23 -6C-33 -10 -33 10 -22 8Z', skin));
/** Auriculares con su micrófono. */
const headset = (color: string): string => both(part('M-25 -12L-34 -9L-34 9L-25 12Z', color)) + line('M-31 10C-28 24 -20 26 -10 25', INK, 3.4) + dot(-9, 25, 3, color, 2.4);
/** Ojos: blanco, iris y una ceja que marca el humor. `tilt` positivo, enfadado. */
const eyes = (iris: string, tilt = 3, brow = INK, y = 0): string => both(
  `<path d="M-19 ${y - 1}L-5 ${y + tilt - 1}L-6 ${y + 7}C-10 ${y + 9} -16 ${y + 8} -18 ${y + 5}Z" fill="#fff" stroke="${INK}" stroke-width="2.4"/>${dot(-10.5, y + 4.2, 2.8, iris)}`
  + line(`M-21 ${y - 6}L-4 ${y - 5 + tilt * 1.6}`, brow, 4.4));
/** Ojos grandes, con pestañas y brillo. */
const softEyes = (iris: string, brow = INK): string => both(
  `<path d="M-19 4C-18 -5 -7 -5 -5 4C-8 9 -16 9 -19 4Z" fill="#fff" stroke="${INK}" stroke-width="2.4"/>${dot(-11.5, 2.4, 4, iris)}${dot(-12.6, 1, 1.4, '#fff')}`
  + line('M-20 3L-23.5 -1M-19 0C-16 -5 -8 -5 -5 2', INK, 3) + line('M-19 -9C-15 -12 -9 -12 -6 -9', brow, 3));
const nose = line('M-1 6C-3 12 -3 14 2 14', INK, 2.4);
const mouth = (d: string): string => line(d, INK, 3);
const grin = (d: string): string => part(d, '#fff', 2.8);
const lips = (color: string): string => part('M-7 23C-4 20 -1 21 0 22C1 21 4 20 7 23C4 28 -4 28 -7 23Z', color, 2);

/** Un dibujo por rival, por su nombre (roster.ts). */
const FACES: Record<RivalName, string> = {
  // Media melena de color ámbar y cascos.
  Amber: part('M-30 22C-38 -10 -30 -40 0 -40C30 -40 38 -10 30 22L20 26L-20 26Z', '#ff9d1f') + face('#f6c79b') + softEyes('#b5541c', '#a84e08') + nose + lips('#d8433c')
    + part('M-27 4C-28 -20 -14 -20 4 -27C10 -20 24 -18 27 4C34 -16 28 -39 0 -40C-28 -39 -34 -16 -27 4Z', '#ffb02e') + tint('M12 -37C28 -32 33 -14 27 4C25 -10 22 -18 12 -22Z') + line('M-22 -24C-17 -32 -9 -35 -2 -35', '#ffe08a', 3) + headset('#37405e'),
  // Piel pálida y pelo como la aurora.
  Boreal: part('M-28 30C-42 0 -30 -42 2 -42C32 -42 40 -4 29 32L18 22L-18 22Z', '#35d9a4') + part('M-28 30C-40 6 -34 -22 -20 -34C-26 -8 -24 14 -18 26Z', '#7a5cff', 2.4) + part('M29 32C40 0 34 -24 20 -36C27 -10 25 12 19 26Z', '#2aa8e8', 2.4)
    + face('#dcebf7') + both(line('M-19 3C-15 8 -9 8 -5 3', INK, 3.2)) + both(line('M-19 -8L-7 -8', '#7a5cff', 3)) + nose + mouth('M-7 23C-3 26 3 26 7 23') + both(tint('M-21 12h8v4h-8z', '#35d9a4', 0.8))
    + part('M-27 0C-24 -14 -10 -14 0 -26C10 -14 24 -14 27 0C32 -22 22 -40 0 -40C-22 -40 -32 -22 -27 0Z', '#4ff0b4') + tint('M8 -39C26 -34 32 -18 27 0C24 -12 16 -14 8 -20Z'),
  // Robot de un solo visor.
  Cobalt: both(part('M-24 -10L-37 -14L-37 12L-24 12Z', '#8fa0bd')) + line('M20 -30L30 -42', INK, 5) + dot(30, -41, 4, '#ff4d3d', 2.6)
    + part('M-26 -26L-16 -36L16 -36L26 -26L26 12L16 34L-16 34L-26 12Z', '#2f62e0') + tint('M12 -36L16 -36L26 -26L26 12L16 34L6 34C16 10 18 -14 12 -36Z') + part('M-22 -10L22 -10L20 6L-20 6Z', '#0a1026') + part('M-14 -6h28v7h-28z', '#5df2ff', 0)
    + part('M-12 16h24v11h-24z', '#c9d3ea', 3) + line('M-6 16v11M0 16v11M6 16v11', INK, 2.6) + line('M-18 -28L-10 -32', '#a9c3ff', 3.4) + both(dot(-20, 14, 1.8, INK)),
  // Casco afilado de velocista.
  Dart: part('M0 -44L9 -20L-9 -20Z', '#1d2338') + part('M-28 8C-30 -22 -14 -36 0 -40C14 -36 30 -22 28 8L16 30L0 38L-16 30Z', '#ffd21f') + tint('M8 -37C22 -28 30 -14 28 8L16 30L0 38C16 16 18 -14 8 -37Z')
    + part('M-25 -8L0 2L25 -8L21 12L0 20L-21 12Z', '#0b1024') + part('M-20 -1L-2 6L-6 10L-18 6Z', '#ff5a3c', 0) + line('M-10 26L-5 32M10 26L5 32', INK, 3.4) + line('M-20 -18C-16 -26 -10 -30 -6 -32', '#fff7c4', 3.4) + part('M-4 -36L4 -36L2 -4L-2 -4Z', '#1d2338', 2),
  // Bajo la capucha solo hay luz.
  Ether: part('M0 -42C24 -38 36 -8 34 38L18 32L6 38L-6 32L-18 38L-34 34C-36 -8 -24 -38 0 -42Z', '#8d7bd8') + tint('M8 -40C26 -32 36 -6 34 38L22 34C28 4 24 -24 8 -40Z') + part('M0 -28C18 -26 25 -4 22 18C14 30 -14 30 -22 18C-25 -4 -18 -26 0 -28Z', '#120e2c')
    + both(part('M-17 0C-13 -7 -6 -5 -4 3C-9 7 -15 6 -17 0Z', '#b8fff4', 0)) + tint('M-14 16C-6 22 6 22 14 16C8 26 -8 26 -14 16Z', '#8d7bd8', 0.7) + line('M-26 -10C-24 -24 -16 -32 -8 -35', '#cfc3ff', 3.4),
  // Pelo en llamas y sonrisa de sobra.
  Flare: part('M-30 2L-38 -14L-27 -14L-32 -34L-17 -26L-13 -44L-1 -29L10 -44L16 -26L33 -34L27 -14L38 -12L30 4Z', '#ff4a1c') + part('M-24 -4L-26 -20L-14 -16L-10 -30L0 -20L10 -30L14 -16L26 -20L24 -4Z', '#ffc02a', 0)
    + face('#e9a878', 'M-24 -10C-22 -20 22 -20 24 -10L23 10C20 24 10 35 0 35C-10 35 -20 24 -23 10Z', 'M12 -17C22 -16 24 -12 24 -10L23 10C20 24 10 35 0 35C14 24 18 2 12 -17Z') + eyes('#c43310', 4, '#8c1f08') + nose + grin('M-12 20C-4 23 6 22 13 17C12 27 -6 30 -12 20Z') + line('M-5 21.5L-4 26M3 21.5L4 25', INK, 2),
  // Un peñasco con malas pulgas.
  Granite: part('M-30 -14L-20 -34L-2 -39L18 -35L31 -16L33 10L22 32L2 37L-20 33L-33 12Z', '#8b909c') + tint('M18 -35L31 -16L33 10L22 32L2 37L14 14L10 -12Z') + part('M-26 -10L26 -10L22 0L-22 0Z', '#5d626e', 3) + both(dot(-11, 3, 4.4, '#ffb02e', 2.4))
    + mouth('M-14 21L-6 18L6 20L15 17') + line('M-20 -34L-14 -24L-18 -17M14 26L20 18L30 16M-33 12L-24 14', INK, 2.6) + line('M-24 -20L-17 -29', '#c9cdd6', 3.4),
  // Rizos castaños y pecas.
  Hazel: [[-27, 14, 10], [27, 14, 10], [-31, -2, 11], [31, -2, 11], [-26, -19, 12], [26, -19, 12], [-13, -31, 12], [13, -31, 12], [0, -34, 11]].map(([x, y, r]) => dot(x, y, r, '#8a4b22', 3.6)).join('')
    + face('#f2c39c') + softEyes('#4b8a3a', '#6b3614') + nose + mouth('M-9 21C-4 27 4 27 9 21') + both(dot(-17, 12, 1.3, '#b5683c') + dot(-13, 14.5, 1.3, '#b5683c') + dot(-9.5, 12, 1.3, '#b5683c'))
    + [[-16, -20, 9], [-3, -23, 9], [11, -22, 9], [21, -14, 7]].map(([x, y, r]) => dot(x, y, r, '#a65e2e', 3)).join('') + tint('M12 -40C34 -34 42 -8 34 16L24 14C28 -8 24 -26 12 -40Z', INK, 0.2),
  // De otro planeta: frente enorme y ojos negros.
  Indigo: part('M0 -42C28 -42 37 -20 31 -2C27 14 12 37 0 37C-12 37 -27 14 -31 -2C-37 -20 -28 -42 0 -42Z', '#6a4fe0') + tint('M10 -41C32 -37 37 -18 31 -2C27 14 12 37 0 37C18 18 24 -14 10 -41Z')
    + both(part('M-26 -6C-18 -12 -6 -2 -4 10C-14 14 -26 6 -26 -6Z', '#0b0920') + tint('M-22 -5C-18 -7 -14 -5 -12 -1L-19 0Z', '#fff', 0.85)) + mouth('M-5 25L5 25') + both(dot(-14, -26, 2.6, '#3b2a9c')) + dot(0, -30, 3.2, '#3b2a9c') + line('M-24 -24C-19 -33 -12 -36 -6 -37', '#b3a4ff', 3.4),
  // Máscara de jade con adornos de oro.
  Jade: part('M-24 -26L0 -44L24 -26L36 -30L32 -8L26 0L-26 0L-32 -8L-36 -30Z', '#e8b93a') + part('M-26 -20C-14 -30 14 -30 26 -20L27 8L14 32L0 38L-14 32L-27 8Z', '#29b36f') + tint('M10 -27C18 -26 24 -22 26 -20L27 8L14 32L0 38C14 18 16 -8 10 -27Z')
    + both(part('M-21 -4L-6 0L-8 8L-19 6Z', '#0a1f18', 2.6) + line('M-23 -10L-5 -5', '#e8b93a', 4)) + part('M-3 -14L3 -14L5 12L-5 12Z', '#3ed68a', 2.6) + part('M-11 19L11 19L7 27L-7 27Z', '#0a1f18', 2.6) + line('M-5 19L-4 24M5 19L4 24M0 19L0 25', '#e8f7ef', 2.4) + dot(0, -30, 5, '#ff4d5e', 3) + both(line('M-20 14L-13 24', '#e8b93a', 3)),
  // Una mole: mandíbula cuadrada, calva y bigote.
  Kilo: ears('#c98d62') + part('M-26 -18C-24 -40 24 -40 26 -18L29 12L22 34L-22 34L-29 12Z', '#d99c6e') + tint('M12 -34C22 -32 26 -24 26 -18L29 12L22 34L8 34C18 12 20 -12 12 -34Z') + eyes('#3a2a1c', 3, '#3a1f10', -2)
    + part('M0 12C-8 8 -20 14 -23 27C-14 20 -6 22 0 20C6 22 14 20 23 27C20 14 8 8 0 12Z', '#4a2814') + line('M-6 28L6 28', INK, 3) + line('M-16 -28C-12 -32 -7 -34 -2 -34', '#ffe2c4', 3.6) + line('M12 -22L20 -14M18 -24L13 -13', '#8c3a24', 2.6),
  // Lince: pinceles en las orejas y patillas.
  Lynx: both(part('M-25 -14L-34 -44L-9 -28Z', '#d99a4e') + tint('M-24 -20L-29 -35L-15 -27Z', '#5a2c18', 0.8) + line('M-34 -43L-36 -44', INK, 5)) + part('M-26 -14C-16 -30 16 -30 26 -14L36 14L25 16L28 28L14 26L0 36L-14 26L-28 28L-25 16L-36 14Z', '#e6ac5c') + tint('M12 -25C20 -22 24 -18 26 -14L36 14L25 16L28 28L14 26L0 36C16 18 18 -6 12 -25Z')
    + part('M0 6C-12 4 -17 16 -13 23L0 33L13 23C17 16 12 4 0 6Z', '#fff4df', 2.6) + both(part('M-22 -6L-6 0L-8 7L-18 6Z', '#c8ff5a', 2.6) + line('M-12 -1.5L-12 6', INK, 3.4) + line('M-20 18L-32 16M-19 22L-30 25', INK, 2)) + part('M-6 8L6 8L0 14Z', '#c8475a', 2.4) + mouth('M0 14L0 20M-8 22C-4 25 -1 23 0 20C1 23 4 25 8 22') + line('M-6 -22L-4 -14M6 -22L4 -14M0 -24L0 -14', '#8c5420', 3),
  // El viento le ha peinado así.
  Mistral: part('M-26 2C-34 -28 -10 -40 10 -38L40 -40L28 -29L40 -25L28 -18L36 -11L25 -8L26 6Z', '#e9eefc') + face('#d8a07a') + eyes('#2f7fd0', 2, '#9aa6c8') + nose + mouth('M-8 24C-2 24 5 23 10 20') + tint('M-14 28L14 28L0 34Z', '#9aa6c8', 0.6)
    + part('M-27 -8C-26 -30 0 -34 24 -28L25 -8L18 -16L-18 -16Z', '#ffffff') + line('M-18 -22C-8 -28 6 -29 18 -26M4 -34C16 -35 24 -36 30 -37', '#a9b6da', 2.6) + part('M-28 -21L28 -21L28 -13L-28 -13Z', '#4a3222', 2.6) + both(part('M-22 -26L-3 -26L-4 -10L-20 -10Z', '#37c9ff') + tint('M-18 -23L-11 -23L-15 -13L-18 -13Z', '#fff', 0.7)),
  // Androide de porcelana y nácar.
  Nacre: both(part('M-24 -8C-38 -16 -38 14 -24 12Z', '#f3c7e2') + line('M-32 -4L-26 2L-32 8', '#a86fc0', 2.2)) + part('M0 -40C22 -40 30 -22 27 0C25 22 12 36 0 36C-12 36 -25 22 -27 0C-30 -22 -22 -40 0 -40Z', '#f7f2fb') + part('M0 -40C22 -40 30 -22 27 0L18 -4C16 -20 8 -28 0 -28C-8 -28 -16 -20 -18 -4L-27 0C-30 -22 -22 -40 0 -40Z', '#cfe6ff', 2.6)
    + tint('M10 -38C26 -32 30 -16 27 0C25 22 12 36 0 36C16 20 20 -16 10 -38Z', '#8a5cc0', 0.3) + both(part('M-19 2C-15 -5 -7 -4 -5 4C-9 8 -16 8 -19 2Z', '#2a1a4a', 2.4) + dot(-12, 2, 3, '#ff8ad8')) + line('M0 -28L0 14M-14 12L-20 18M14 12L20 18', '#b79ad8', 2) + lips('#d86fb0') + dot(0, -33, 4, '#ffd9f2', 2.6),
  // Casco negro, cerrado del todo.
  Onyx: part('M-35 -5h70v14h-70z', '#3a3f50') + part('M-31 8C-34 -26 -19 -41 0 -41C19 -41 34 -26 31 8L24 30L10 36L-10 36L-24 30Z', '#1b1d28') + part('M-26 -14C-18 -20 18 -20 26 -14L25 12L12 22L-12 22L-25 12Z', '#05060c') + tint('M-21 -12C-12 -16 -4 -16 2 -16L-10 16L-21 10Z', '#7d8cff', 0.4)
    + line('M-22 -4L22 -4', '#ff2f4a', 3.6) + line('M-9 28L9 28', '#ff2f4a', 3) + line('M-22 -26C-17 -33 -11 -36 -5 -37', '#767d9a', 3.6) + part('M-4 -41L4 -41L3 -19L-3 -19Z', '#ff2f4a', 2.4),
  // Lucio: mucho morro y muchos dientes.
  Pike: both(part('M-24 -4L-40 -14L-36 4L-40 18L-24 12Z', '#d86a3a')) + part('M0 -42L8 -26L-8 -26Z', '#d86a3a') + part('M-22 -22C-12 -32 12 -32 22 -22L30 4C30 24 16 36 0 36C-16 36 -30 24 -30 4Z', '#5f9a4a') + tint('M12 -28C18 -26 22 -22 22 -22L30 4C30 24 16 36 0 36C18 22 20 -6 12 -28Z')
    + both(dot(-16, -10, 7.4, '#ffe14d', 3) + dot(-14.5, -10, 3, INK)) + part('M-26 10C-14 4 14 4 26 10C24 26 12 31 0 31C-12 31 -24 26 -26 10Z', '#4a1020', 3) + part('M-24 9L-19 17L-14 7.6L-8 17L-3 6.6L3 17L8 6.8L14 17L19 7.8L24 15L26 10C14 4 -14 4 -26 9Z', '#fff', 2) + part('M-17 26L-12 19L-7 29L-1 20L5 30L11 20L17 26C10 32 -10 32 -17 26Z', '#fff', 2)
    + both(dot(-6, -2, 1.7, INK)) + [[-6, -20], [6, -22], [0, -14]].map(([x, y]) => dot(x, y, 2.2, '#c8dc7a')).join(''),
  // Una pecera con una galaxia dentro.
  Quasar: part('M-20 26h40l4 12h-48z', '#8f9ab8') + dot(0, -4, 34, '#140a34', 3.8) + `<g transform="rotate(-24)"><ellipse rx="27" ry="9" cy="-2" fill="none" stroke="#ff6be0" stroke-width="4"/><ellipse rx="17" ry="5" cy="-2" fill="none" stroke="#5df2ff" stroke-width="3"/></g>`
    + dot(-1, -4, 9, '#fff6c8') + dot(-1, -4, 5, '#ffffff') + line('M-1 -26L-1 18M-20 -4L18 -4', '#fff6c8', 1.6) + [[-18, -20], [17, -22], [21, 10], [-22, 10], [6, 19]].map(([x, y]) => dot(x, y, 1.6, '#fff')).join('') + line('M-27 -14C-23 -25 -15 -31 -7 -33', '#fff', 3.4),
  // Cresta roja y gafas de sol.
  Rush: part('M-8 -20L-13 -44L-3 -36L3 -44L8 -35L15 -41L10 -18Z', '#ff2f4a') + ears('#eeb48c') + face('#f0bb94') + tint('M-24 -10C-22 -30 -12 -28 -8 -27L-9 -18ZM24 -10C22 -30 12 -28 8 -27L9 -18Z', '#7a4a34', 0.5) + part('M-24 -6L24 -6L22 7L6 8L0 0L-6 8L-22 7Z', '#11131d') + tint('M-20 -4L-12 -4L-16 5L-20 5ZM6 -4L13 -4L9 6L6 5Z', '#7ad8ff', 0.9)
    + nose + grin('M-11 20L12 19C10 28 -7 29 -11 20Z') + line('M-11 23.6L11 22.8', INK, 1.8) + dot(-28, 8, 2.6, '#ffd21f', 2) + line('M12 28L17 23', INK, 2.2),
  // Veterano con parche y barba.
  Slate: ears('#c99a7c') + face('#d6a888') + part('M-25 6L-18 12L-6 16L6 16L18 12L25 6C28 28 14 40 0 40C-14 40 -28 28 -25 6Z', '#9aa3b2') + tint('M25 6C28 28 14 40 0 40C12 34 17 24 18 12Z') + mouth('M-8 23C-3 21 3 21 8 23') + part('M-7 -8L-26 -20L-25 -10L-9 -4Z', '#151824', 0) + line('M-28 -20L28 4', '#151824', 3.4) + part('M3 -6L21 -5L19 8L7 9Z', '#151824')
    + `<path d="M-19 0L-5 2L-6 8C-10 10 -16 9 -18 6Z" fill="#fff" stroke="${INK}" stroke-width="2.4"/>` + dot(-10.5, 5, 2.7, '#3f6fa0') + line('M-21 -5L-5 -1', '#6d7687', 4.6) + part('M-26 -4C-32 -34 -12 -40 2 -40C22 -40 31 -26 26 -4L20 -18L6 -24L-10 -23L-20 -18Z', '#b4bccb') + line('M-14 -31C-6 -35 4 -35 12 -32', '#e6ebf4', 3),
  // Yeti: todo pelo y la cara azul de frío.
  Tundra: part('M0 -44L8 -37L18 -41L22 -31L33 -30L31 -18L40 -9L33 0L39 11L30 16L31 28L20 28L14 39L4 34L-6 41L-13 33L-25 35L-26 23L-37 18L-32 8L-40 -2L-32 -10L-36 -22L-25 -26L-23 -38L-11 -35Z', '#eef6ff') + tint('M18 -41L22 -31L33 -30L31 -18L40 -9L33 0L39 11L30 16L31 28L20 28L14 39L4 34C24 20 28 -14 18 -41Z', '#3a6ab0', 0.35)
    + part('M-21 -12C-14 -24 14 -24 21 -12C26 6 16 25 0 25C-16 25 -26 6 -21 -12Z', '#5fa8e8') + eyes('#1a3a6a', 3, '#eef6ff', -4) + part('M-6 6L6 6L3 11L-3 11Z', '#1a3a6a', 2) + part('M-12 16L12 16L9 21L-9 21Z', '#12264a', 2.4) + part('M-9 21L-5 12L-3 21ZM9 21L5 12L3 21Z', '#fff', 1.8),
  // Cuernos y dos brasas en la sombra.
  Umbra: both(part('M-20 -20C-38 -20 -41 -34 -35 -44C-32 -34 -22 -34 -10 -30Z', '#d9ccf2')) + part('M0 -36C24 -36 31 -14 28 6C24 24 10 34 0 38C-10 34 -24 24 -28 6C-31 -14 -24 -36 0 -36Z', '#2a1a4a') + tint('M10 -34C26 -28 31 -10 28 6C24 24 10 34 0 38C18 16 20 -14 10 -34Z', '#000', 0.4)
    + part('M0 -20L10 -8L22 -10C24 8 12 24 0 30C-12 24 -24 8 -22 -10L-10 -8Z', '#0b0718', 2.6) + both(part('M-19 -2L-5 5L-9 9L-17 6Z', '#ff3bd0', 0)) + line('M-7 19L-3 22L0 18L3 22L7 19', '#ff3bd0', 2.4) + line('M-21 -20C-17 -27 -11 -30 -5 -31', '#8a6ad0', 3.4),
  // Todo aristas.
  Vertex: part('M0 -42L34 -14L22 26L0 38L-22 26L-34 -14Z', '#18c7c0') + part('M0 -42L34 -14L0 -8Z', '#5df0e0', 2.6) + part('M0 -42L-34 -14L0 -8Z', '#a8fff2', 2.6) + part('M34 -14L22 26L0 38L0 -8Z', '#0f8f98', 2.6) + part('M-26 -8L-3 0L-6 9L-22 5Z', '#071a24', 2.6) + part('M26 -8L3 0L6 9L22 5Z', '#071a24', 2.6) + part('M-20 -2L-8 2L-9 5L-19 3Z', '#ffe14d', 0) + part('M20 -2L8 2L9 5L19 3Z', '#ffe14d', 0) + part('M-8 20L8 20L0 28Z', '#071a24', 2.6),
  // Lobo de acero.
  Wolfram: both(part('M-24 -10L-31 -43L-6 -27Z', '#6b7690') + tint('M-22 -16L-26 -33L-12 -25Z', '#1a2030', 0.7)) + part('M-25 -14C-14 -30 14 -30 25 -14L34 8L22 12L12 30L0 38L-12 30L-22 12L-34 8Z', '#9aa6c0') + tint('M12 -25C20 -22 24 -16 25 -14L34 8L22 12L12 30L0 38C12 14 16 -8 12 -25Z') + part('M-7 0L7 0L12 20L0 32L-12 20Z', '#e2e8f4', 2.6)
    + both(part('M-22 -5L-7 2L-10 8L-19 5Z', '#ff9d1f', 2.6) + line('M-25 -11L-6 -2', INK, 3.6)) + part('M-7 14L7 14L0 21Z', '#11131d', 2.4) + mouth('M0 21L0 26M-8 27L0 26L8 27') + part('M-3 -26L3 -26L2 -6L-2 -6Z', '#d5dcea', 2) + both(dot(-26, 4, 1.9, INK)),
  // Lámpara de gas noble con patas.
  Xenon: part('M-15 24L15 24L18 39L-18 39Z', '#6a7288') + line('M-16 29L16 29M-17 34L17 34', INK, 2.6) + part('M0 -42C24 -42 33 -24 31 -8C29 8 18 14 15 25L-15 25C-18 14 -29 8 -31 -8C-33 -24 -24 -42 0 -42Z', '#1a3a6a') + dot(0, -9, 21, '#2b7ae0') + dot(0, -9, 16, '#7fe8ff') + dot(0, -9, 10, '#ffffff', 3) + dot(0, -9, 5, '#0b1430') + dot(-3, -12, 1.9, '#fff')
    + line('M-24 -20C-20 -30 -13 -35 -5 -37', '#d8f6ff', 3.6) + line('M-26 -2L-19 -5M26 -2L19 -5M-14 12L-11 6M14 12L11 6', '#7fe8ff', 2.4),
  // Afro enorme con una flor de milenrama.
  Yarrow: dot(0, -8, 35, '#2b1a18', 3.8) + tint('M12 -40C34 -32 40 -6 30 14L20 12C28 -8 26 -28 12 -40Z', '#000', 0.4) + face('#8a5236', 'M-21 -8C-20 -22 20 -22 21 -8L20 10C18 24 9 34 0 34C-9 34 -18 24 -20 10Z', 'M10 -18C18 -17 21 -12 21 -8L20 10C18 24 9 34 0 34C13 22 16 2 10 -18Z') + `<g transform="scale(.9)">${softEyes('#5a3a1c')}</g>` + nose + lips('#c8475a')
    + both(dot(-23, 18, 4.4, '#ffd21f', 2.6)) + [[19, -31], [26, -26], [25, -34], [31, -31], [21, -24]].map(([x, y]) => dot(x, y, 4.2, '#ffd83a', 2.4)).join('') + dot(25, -29, 2.6, '#ff9d1f') + line('M-27 -16C-24 -27 -17 -34 -9 -37', '#6b463c', 3),
  // Pájaro de cresta larga.
  Zephyr: part('M-6 -26C-2 -40 14 -44 30 -44C22 -38 22 -34 34 -33C24 -28 18 -24 14 -18Z', '#2f8fe0') + part('M-26 2C-28 -24 -14 -34 0 -34C16 -34 28 -22 26 4C24 24 12 34 0 34C-12 34 -24 24 -26 2Z', '#59c1ff') + tint('M10 -32C24 -26 28 -12 26 4C24 24 12 34 0 34C16 20 18 -12 10 -32Z') + part('M-23 4C-14 -8 -6 -6 0 2C6 -6 14 -8 23 4C22 22 12 32 0 32C-12 32 -22 22 -23 4Z', '#f4fbff', 2.6)
    + both(dot(-12, 2, 6.4, '#ffe14d', 2.8) + dot(-10.6, 2.4, 2.8, INK) + line('M-22 -7L-5 -3', INK, 3.8)) + part('M-9 10C-4 6 4 6 9 10L2 28L-1 28Z', '#ff9d1f') + line('M-7 14C-2 16 3 16 7 14', INK, 2.2),
  // Calavera en llamas.
  Blaze: part('M-28 14C-40 -2 -34 -14 -29 -24L-22 -16L-20 -42L-7 -28L2 -44L10 -27L23 -40L23 -16L31 -24C38 -10 38 2 28 14Z', '#ff5a1f') + part('M-24 4L-25 -14L-16 -12L-12 -28L-3 -18L4 -30L10 -17L18 -24L20 -10L26 -12L24 6Z', '#ffc93a', 0) + part('M-22 -4C-22 -20 22 -20 22 -4L22 10L14 17L13 32L-13 32L-14 17L-22 10Z', '#f7f3e8') + tint('M12 -15C20 -13 22 -8 22 -4L22 10L14 17L13 32L4 32C14 16 16 0 12 -15Z')
    + both(part('M-18 -2L-5 2L-7 11L-16 10Z', '#160a08', 2.6) + dot(-11, 5.5, 2.6, '#ff5a1f')) + part('M0 10L4 17L-4 17Z', '#160a08', 0) + line('M-10 22L10 22M-6 22V31M0 22V31M6 22V31', INK, 2.6),
  // Nubes por pelo, y gafas redondas.
  Cirrus: [[-28, -8, 10], [28, -8, 10], [-24, -22, 12], [24, -22, 12], [-9, -32, 12], [10, -32, 12]].map(([x, y, r]) => dot(x, y, r, '#eaf4ff', 3.4)).join('') + face('#f3cdb0') + tint('M-18 -26C-8 -32 10 -32 18 -26L14 -18L-14 -18Z', '#eaf4ff', 1) + both(dot(-11, 3, 9, '#bfe6ff', 3.2) + dot(-10, 4, 2.8, INK) + line('M-20 -10C-15 -13 -9 -12 -6 -9', '#c4d3e8', 4.6)) + line('M-2 3L2 3', INK, 3)
    + part('M0 14C-5 11 -13 13 -16 20C-10 21 -4 21 0 18C4 21 10 21 16 20C13 13 5 11 0 14Z', '#eaf4ff', 2.6) + mouth('M-4 25C-1 27 1 27 4 25'),
  // Turbante, gafas y pañuelo contra la arena.
  Dune: part('M-28 10L28 10L34 36L10 32L0 40L-14 32L-34 34Z', '#c8783a') + face('#b87a4c') + part('M-27 -8C-34 -34 -12 -42 2 -41C22 -41 34 -28 27 -8C14 -16 -14 -16 -27 -8Z', '#e8c98a') + line('M-27 -14C-12 -34 8 -36 20 -36M-20 -12C-4 -28 14 -28 28 -20M-26 -26C-16 -36 -6 -38 0 -40', '#9a6c38', 2.6) + part('M-27 -4L27 -4L27 3L-27 3Z', '#3a2a22', 2.4) + both(dot(-11, 0, 9.6, '#8a6a3c', 3.2) + dot(-11, 0, 6, '#ff7a2f', 2.4) + tint('M-15 -3L-10 -5L-13 3Z', '#fff', 0.8))
    + part('M-25 12C-12 8 12 8 25 12C24 28 12 38 0 38C-12 38 -24 28 -25 12Z', '#d98a48') + line('M-18 18C-6 14 8 14 19 18M-14 25C-4 21 6 22 14 26', '#8c4c1e', 2.4),
};

const liveryOf = ({ hull, hullLight, accent }: Paint): Livery => ({ shell: hex(hull), stripe: hex(accent), suit: hex(hullLight), visor: hex(accent) });

/** Cara de un participante: su personaje, o el casco con los colores de su nave si es un jugador. @param id su puesto en la lista de la carrera */
export function portrait(id: number, pilots: readonly Pilot[], paints: Paints): string {
  const pilot = pilots[id];
  const art = pilot ? helmet(liveryOf(paints.of(pilot))) : FACES[RIVALS[id - 1].name];
  return `<svg class="portrait" viewBox="${BOX}" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round">${art}</g></svg>`;
}
