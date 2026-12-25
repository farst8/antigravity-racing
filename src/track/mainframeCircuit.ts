import type { CircuitSpec, Corner, ZoneSpec } from './circuitBuilder';

const pad = (at: number, lateral: number, halfWidth = 66): ZoneSpec => ({ at, length: 170, lateral, halfWidth });
/** Todas las esquinas son de noventa grados justos: solo cambia lo que se redondean. */
const square = (x: number, z: number, radius = 540): Corner => ({ x, z, radius });

/**
 * Todo ángulos rectos y ni un peralte, como la traza de una placa: una avenida larga, una espiral cuadrada que se va estrechando y de
 * la que se sale por debajo, y una escalera. El vértice de dentro es casi una esquina; la calzada es ancha para que se pueda abrir, cortar
 * y volver a abrir, y en la escalera quien acierta pasa casi en línea recta de esquina a esquina. Trazado propio.
 */
export const MAINFRAME_CIRCUIT: CircuitSpec = {
  corners: [
    // Espiral cuadrada: seis a la derecha seguidas, con brazos cada vez más cortos.
    square(8600, -3000), square(8600, 8200), square(-2600, 8200), square(-2600, 1700), square(5700, 1700), square(5700, 5200),
    // Se sale por debajo de ella, y escalera: derecha, izquierda, derecha, izquierda, derecha y a la avenida.
    square(-6600, 5200), square(-6600, 2500), square(-9300, 2500), square(-9300, -200), square(-12000, -200), square(-12000, -3000),
  ],
  startAt: 0.55,
  // Cada brazo, un piso más abajo. Los escalones van siempre en las rectas: las esquinas se toman en llano.
  heights: [
    [0, 1900], [0.13, 1900], [0.2, 1500], [0.265, 1500], [0.33, 1200], [0.49, 1200], [0.525, 700], [0.548, 700], [0.568, 300], [0.72, 300],
    [0.744, 450], [0.77, 700], [0.8, 950], [0.83, 1200], [0.86, 1500], [0.93, 1900], [1, 1900],
  ],
  halfWidths: [[0, 430], [0.24, 430], [0.3, 380], [0.37, 400], [0.42, 330], [0.5, 330], [0.54, 380], [0.6, 260], [0.68, 260], [0.715, 420], [0.87, 430], [1, 430]],
  bends: [[0, 0], [1, 0]],
  maxBank: 0,
  tight: true,
  padsToScale: true,
  boostPads: [
    // En la avenida, por parejas a los lados; el último, por dentro: quien lo coge entra en la primera esquina muy cerrado.
    pad(0.03, 0), pad(0.058, 270), pad(0.058, -270), pad(0.084, -290),
    pad(0.15, 270), pad(0.19, -270), pad(0.345, 200), pad(0.405, 0), pad(0.476, 170), pad(0.508, -170),
    // Tres seguidos en el túnel, camino de una esquina de noventa grados.
    pad(0.605, 0), pad(0.637, 120), pad(0.669, -120),
    // En la escalera, uno en medio de cada recta: los pisa quien la baja en diagonal.
    pad(0.765, 0), pad(0.823, 0),
    pad(0.905, 250), pad(0.965, -200),
  ],
  // Dos: la primera, en el brazo de abajo de la espiral, por fuera; la segunda, a la entrada de la avenida, por dentro.
  pits: [{ at: 0.264, length: 4600, lateral: 275, halfWidth: 90 }, { at: 0.882, length: 4600, lateral: -325, halfWidth: 90 }],
  // Sin muros en la tercera esquina y en el brazo de dentro de la espiral, donde está el escalón más alto.
  open: [[0.352, 0.388], [0.462, 0.526]],
  tunnels: [[0.6, 0.705]],
};
