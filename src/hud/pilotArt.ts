/**
 * Dibujos de tebeo hechos con trazos: contorno negro, dos tonos planos y trama de puntos en las sombras.
 * Los personajes son propios: mecánicos y pilotos con el casco puesto, que se distinguen por sus colores.
 */
export interface Livery {
  /** Casco, su franja y el traje. */
  readonly shell: string;
  readonly stripe: string;
  readonly suit: string;
  /** Lo que brilla en la visera. */
  readonly visor: string;
}

const INK = '#07060d';

/** Trazo grueso con su contorno: brazos, tubos y correas. */
const limb = (path: string, width: number, color: string, shade: string): string =>
  `<path d="${path}" stroke="${INK}" stroke-width="${width + 7}"/><path d="${path}" stroke="${color}" stroke-width="${width}"/>`
  + `<path d="${path}" stroke="${shade}" stroke-width="${width * 0.34}" transform="translate(${(width * 0.28).toFixed(1)} ${(width * 0.12).toFixed(1)})"/>`;

/** Casco visto de frente, centrado en el origen: unas 64 unidades de ancho por 74 de alto. */
export function helmet({ shell, stripe, visor }: Livery): string {
  const dome = 'M-31 6C-34 -27 -19 -41 0 -41C19 -41 34 -27 31 6C30 20 25 29 17 33L-17 33C-25 29 -30 20 -31 6Z';
  const glass = 'M-25 -9C-20 -17 20 -17 25 -9L23 8C13 14 -13 14 -23 8Z';
  return `<g stroke-linejoin="round" stroke-linecap="round">
    <path d="M-36 -4h72v13h-72z" fill="#2b3040" stroke="${INK}" stroke-width="4"/>
    <path d="${dome}" fill="${shell}" stroke="${INK}" stroke-width="4.5"/>
    <path d="M9 -40C27 -36 33 -22 31 6C30 20 25 29 17 33L6 33C20 22 24 -12 9 -40Z" fill="${INK}" opacity="0.34"/>
    <path d="M-7 -41C-3 -42 3 -42 7 -41L5 -13L-5 -13Z" fill="${stripe}" stroke="${INK}" stroke-width="2"/>
    <path d="M-22 -26C-18 -33 -13 -36 -9 -37" fill="none" stroke="#ffffff" stroke-width="3.4" opacity="0.85"/>
    <path d="${glass}" fill="#0c1020" stroke="${INK}" stroke-width="4"/>
    <path d="M-21 -8C-17 -13 17 -13 21 -8L20 -3C10 -7 -12 -6 -20 1Z" fill="${visor}" opacity="0.9"/>
    <path d="M-15 -8L-9 -11L-13 6L-19 5Z" fill="#ffffff" opacity="0.8"/>
    <path d="M-14 20L-9 28M-5 21L-3 29M5 21L3 29M14 20L9 28" fill="none" stroke="${INK}" stroke-width="3.6"/>
  </g>`;
}

/** Medidas del cartel dentro del dibujo de quien lo levanta. */
export const BOARD = { x: 34, y: 8, width: 172, height: 158 } as const;
export const HOLDER_SIZE = { width: 240, height: 304 } as const;

/** Cuatro dedos y el pulgar, cerrados sobre el canto del cartel. `side` es −1 a la izquierda. */
function grip(side: number, color: string): string {
  const x = 120 + side * 90;
  const fingers = [0, 1, 2, 3].map((i) => `<rect x="${x - 13}" y="${116 + i * 11.5}" width="26" height="12" rx="6" fill="${color}" stroke="${INK}" stroke-width="3.4"/>`).join('');
  return `${fingers}<path d="M${x + side * 11} 164C${x + side * 15} 150 ${x + side * 15} 130 ${x + side * 9} 118" fill="none" stroke="${INK}" stroke-width="3" opacity="0.55"/>`;
}

/**
 * Mecánico de boxes que levanta un cartel por encima de la cabeza.
 * @param sign lo que lleva escrito, en las coordenadas de `BOARD`; @param id distingue las tramas de cada dibujo
 */
export function signHolder(livery: Livery, sign: string, id: string): string {
  const { suit, shell, stripe } = livery, { x, y, width, height } = BOARD, dark = '#00000055';
  const arm = (side: number): string => {
    const at = (dx: number): number => 120 + side * dx;
    return limb(`M${at(44)} 262C${at(66)} 262 ${at(98)} 246 ${at(97)} 222C${at(96)} 204 ${at(90)} 190 ${at(89)} 160`, 26, suit, dark)
      // Muñequera del guante.
      + `<path d="M${at(75)} 176L${at(105)} 172L${at(106)} 186L${at(77)} 190Z" fill="${stripe}" stroke="${INK}" stroke-width="3.4"/>`;
  };
  return `<svg viewBox="0 0 ${HOLDER_SIZE.width} ${HOLDER_SIZE.height}" aria-hidden="true">
    <defs>
      <pattern id="${id}-dots" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="3.5" cy="3.5" r="2.1" fill="${INK}"/></pattern>
      <linearGradient id="${id}-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2136"/><stop offset="0.45" stop-color="#080a14"/><stop offset="1" stop-color="#0d1020"/></linearGradient>
      <linearGradient id="${id}-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f5ff"/><stop offset="0.45" stop-color="#8b95ae"/><stop offset="0.55" stop-color="#4a5268"/><stop offset="1" stop-color="#c3cbe0"/></linearGradient>
    </defs>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">${arm(-1)}${arm(1)}</g>
    <g stroke-linejoin="round">
      <path d="M58 304L62 262C64 246 82 238 100 236L140 236C158 238 176 246 178 262L182 304Z" fill="${suit}" stroke="${INK}" stroke-width="5"/>
      <path d="M128 236L140 236C158 238 176 246 178 262L182 304L146 304C152 280 146 254 128 236Z" fill="url(#${id}-dots)" opacity="0.5"/>
      <path d="M92 238L108 304M148 238L132 304" stroke="${INK}" stroke-width="13" fill="none"/><path d="M92 238L108 304M148 238L132 304" stroke="${stripe}" stroke-width="7" fill="none"/>
      <path d="M96 232C104 246 136 246 144 232L144 244C134 256 106 256 96 244Z" fill="${shell}" stroke="${INK}" stroke-width="4"/>
      <path d="M156 268l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#ffd640" stroke="${INK}" stroke-width="2.6"/>
    </g>
    <rect x="${x - 7}" y="${y - 7}" width="${width + 14}" height="${height + 14}" fill="url(#${id}-metal)" stroke="${INK}" stroke-width="5"/>
    <rect x="${x + 2}" y="${y + 2}" width="${width - 4}" height="${height - 4}" fill="url(#${id}-glass)" stroke="${INK}" stroke-width="3"/>
    <path d="M${x + 4} ${y + 4}h58l-46 ${height - 8}h-12z" fill="#ffffff" opacity="0.05"/>
    ${sign}
    ${grip(-1, stripe)}${grip(1, stripe)}
    <g transform="translate(120 207)">${helmet(livery)}</g>
  </svg>`;
}
