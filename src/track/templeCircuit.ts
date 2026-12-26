import type { CircuitSpec, Corner, ZoneSpec } from './circuitBuilder';

const pad = (at: number, lateral: number, halfWidth = 66): ZoneSpec => ({ at, length: 170, lateral, halfWidth });

/**
 * La pirámide, en planta: por la cara del sur suben las terrazas, una por tramo, y por la del norte baja la escalinata. Cada terraza está
 * `step` por detrás de la anterior y `rise` más alta.
 */
export const TEMPLE = { reach: 3300, first: 6400, step: 1700, rise: 520, legs: 5, turn: 850 } as const;

/** El zigzag de las terrazas: dos ángulos rectos por horquilla. */
function ladder(): Corner[] {
  const { reach, first, step, legs, turn } = TEMPLE, out: Corner[] = [];
  for (let i = 0; i < legs - 1; i++) {
    const side = i % 2 ? -1 : 1, z = first - i * step;
    out.push({ x: side * reach, z, radius: turn * 0.999 }, { x: side * reach, z: z - step, radius: turn * 0.999 });
  }
  return out;
}

/**
 * Una pirámide escalonada que se sube en zigzag, terraza a terraza, por horquillas llanas donde manda el freno y la salida vale más que la
 * entrada; y que se baja de una vez, por la escalinata del otro lado, en línea recta y con turbos en fila. Abajo, una curva inmensa a fondo
 * rodea el lago y devuelve a la primera terraza. Media vuelta de paciencia y media de locura. Trazado propio.
 */
export const TEMPLE_CIRCUIT: CircuitSpec = {
  corners: [
    ...ladder(),
    // La plaza de arriba, y de cara a la escalinata.
    { x: 0, z: TEMPLE.first - (TEMPLE.legs - 1) * TEMPLE.step, radius: 1300 },
    { x: 0, z: -13800, radius: 3600 },
    { x: -9800, z: -13800, radius: 3800 },
    // Como una serpiente, por la orilla del lago.
    { x: -9800, z: -6300, radius: 2600 },
    { x: -12600, z: -2300, radius: 2600 },
    { x: -12600, z: TEMPLE.first, radius: 1800 },
  ],
  startAt: 0.45,
  // Se sube en las rectas y las horquillas quedan llanas.
  heights: [
    [0, 500], [0.02, 500], [0.088, 1000], [0.1206, 1000], [0.18, 1580], [0.2123, 1580], [0.2717, 2160], [0.304, 2160], [0.3634, 2740], [0.3957, 2740], [0.43, 2900],
    [0.535, 600], [0.63, 500], [0.68, 700], [0.735, 500], [0.79, 760], [0.84, 500], [1, 500],
  ],
  halfWidths: [[0, 340], [0.08, 340], [0.1, 390], [0.38, 390], [0.41, 340], [0.45, 420], [0.53, 420], [0.56, 460], [0.72, 460], [0.77, 330], [0.88, 330], [0.91, 380], [0.95, 340], [1, 340]],
  bends: [[0, 0], [1, 0]],
  maxBank: 0,
  // Solo hay peralte abajo, en la curva del lago y en las eses de la serpiente.
  bankLimits: [[0, 0], [0.53, 0], [0.56, 0.5], [0.85, 0.5], [0.89, 0], [1, 0]],
  byPlan: true,
  padsToScale: true,
  boostPads: [
    pad(0.05, 0),
    // Uno a la salida de cada horquilla, por dentro: lo coge quien ha frenado antes.
    pad(0.133, 150), pad(0.224, -150), pad(0.316, 150), pad(0.403, 0),
    // Por la escalinata.
    pad(0.446, 0), pad(0.463, 0), pad(0.48, 0), pad(0.497, 0), pad(0.514, 0),
    pad(0.62, 0), pad(0.71, 250), pad(0.77, -120), pad(0.81, 130), pad(0.865, 0), pad(0.94, 0),
  ],
  pits: [{ at: 0.147, length: 2300, lateral: -265, halfWidth: 85 }, { at: 0.33, length: 2300, lateral: -265, halfWidth: 85 }, { at: 0.962, length: 3000, lateral: -245, halfWidth: 80 }],
  open: [],
  clearance: 420,
};
