import type { CircuitSpec, ZoneSpec } from './circuitBuilder';

const pad = (at: number, lateral: number, halfWidth = 66): ZoneSpec => ({ at, length: 170, lateral, halfWidth });

/**
 * Un reloj de arena visto desde arriba, y también en la anchura: la calzada se abre hasta caber veinte naves y se cierra hasta tres. En los
 * bulbos hay que elegir, porque los turbos van por fuera y la energía por dentro; en los cuellos no hay nada que elegir y mandan los codazos.
 * Por el primero se cae como la arena, cuesta abajo y con turbos en fila; por el último se vuelve a subir, sin muros. La anchura
 * cambiante es cosa de los trazados del original (course.c, radiusLeft y radiusRight de cada tramo); el dibujo y las medidas son propios.
 */
export const HOURGLASS_CIRCUIT: CircuitSpec = {
  corners: [
    // Bulbo de arriba, primer cuello, bulbo de abajo y segundo cuello.
    { x: 9200, z: -11500, radius: 2300 },
    { x: 1500, z: 200, radius: 3600 },
    { x: 8600, z: 12200, radius: 1900 },
    { x: -9000, z: 12200, radius: 3000 },
    { x: -1500, z: 200, radius: 3600 },
    { x: -9400, z: -11500, radius: 1950 },
  ],
  startAt: 0.4,
  // Tras la caída del cuello, tres dunas seguidas: rápido, se pasa de cresta en cresta.
  heights: [
    [0, 2700], [0.15, 2700], [0.175, 2850], [0.2, 2700], [0.24, 2500], [0.33, 800], [0.35, 940], [0.368, 800], [0.386, 940], [0.404, 800],
    [0.65, 700], [0.69, 750], [0.8, 2450], [0.835, 2500], [0.88, 2300], [0.93, 2600], [0.97, 2700], [1, 2700],
  ],
  halfWidths: [
    [0, 300], [0.035, 300], [0.1, 820], [0.16, 820], [0.238, 112], [0.3, 112], [0.365, 880], [0.45, 880], [0.5, 460], [0.522, 125], [0.545, 125],
    [0.59, 900], [0.64, 900], [0.725, 130], [0.79, 130], [0.85, 760], [0.93, 760], [0.965, 300], [1, 300],
  ],
  bends: [[0, 0], [1, 0]],
  maxBank: 0,
  // Solo se inclina la curva grande de abajo.
  banks: [[0, 0], [0.553, 0], [0.585, -0.5], [0.635, -0.5], [0.67, 0], [1, 0]],
  padsToScale: true,
  boostPads: [
    pad(0.026, 0),
    // Bulbo de arriba, por fuera.
    pad(0.1, 560), pad(0.135, 600), pad(0.2, 300),
    // La caída.
    pad(0.244, 0, 50), pad(0.26, 0, 50), pad(0.276, 0, 50), pad(0.292, 0, 50),
    // Entre las dunas, a los lados; y por fuera de la curva.
    pad(0.359, 520), pad(0.359, -520), pad(0.395, 560), pad(0.43, 600),
    pad(0.533, 0, 50),
    // En abanico al salir del cuello corto, y el mejor arriba del peralte.
    pad(0.578, 380), pad(0.578, -380), pad(0.605, 640), pad(0.636, 640),
    pad(0.736, 0, 50), pad(0.768, 0, 50),
    pad(0.842, 0), pad(0.874, 420),
  ],
  // Tres, siempre por dentro y donde la anchura no cambia: si se metieran en un cuello acabarían fuera de la calzada.
  pits: [
    { at: 0.114, length: 3300, lateral: -540, halfWidth: 110 }, { at: 0.406, length: 3300, lateral: -600, halfWidth: 110 },
    { at: 0.852, length: 3300, lateral: -540, halfWidth: 110 },
  ],
  open: [[0.745, 0.79]],
  // Con sitio para el borde de abajo de la curva inclinada, que cuelga 430 unidades por debajo del eje.
  clearance: 660,
};
