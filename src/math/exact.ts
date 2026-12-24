/**
 * Seno, coseno, arcotangente y compañía que dan siempre el mismo número. La norma de JavaScript deja que las de Math difieran en la última
 * cifra de un navegador a otro, y una pista se genera a base de descartar planos y de mandar pilotos a probarlos: basta esa cifra para que
 * un código acabe en otro trazado. Aquí solo se suma, se resta, se multiplica, se divide y se saca la raíz cuadrada, que la norma sí
 * obliga a redondear igual en todas partes. Todo lo que decide cómo es una pista (track, generator, physics) usa estas.
 *
 * Por dentro se trabaja con el doble de cifras: cada número es una suma de dos, uno con lo que cabe y otro con lo que falta. Así el
 * resultado es el exacto, redondeado, que es también lo que dan los Chrome recientes.
 */

/** Lo que falta del último número calculado. */
let rest = 0;

/** Parte un número en dos mitades cuyo producto no pierde nada (Dekker). */
const SPLIT = 134217729;

function add(a: number, a2: number, b: number, b2: number): number {
  const sum = a + b, v = sum - a, tail = a - (sum - v) + (b - v) + (a2 + b2), out = sum + tail;
  rest = tail - (out - sum);
  return out;
}

function times(a: number, a2: number, b: number, b2: number): number {
  const p = a * b, s = SPLIT * a, t = SPLIT * b, ah = s - (s - a), al = a - ah, bh = t - (t - b), bl = b - bh;
  const tail = ah * bh - p + ah * bl + al * bh + al * bl + (a * b2 + a2 * b), out = p + tail;
  rest = tail - (out - p);
  return out;
}

function over(a: number, a2: number, b: number, b2: number): number {
  const q = a / b, p = times(q, 0, b, b2), more = (a - p - rest + a2) / b, out = q + more;
  rest = more - (out - q);
  return out;
}

/** Serie de potencias de `x`, del término más alto al más bajo. Los más pequeños van en `fine`, con las cifras de siempre: no hacen falta más. */
function series(x: number, x2: number, fine: readonly number[], coarse: readonly number[]): number {
  let tail = 0;
  for (let i = fine.length - 1; i >= 0; i--) tail = tail * x + fine[i];
  let sum = tail;
  rest = 0;
  for (let i = coarse.length - 2; i >= 0; i -= 2) {
    sum = times(sum, rest, x, x2);
    sum = add(coarse[i], coarse[i + 1], sum, rest);
  }
  return sum;
}

/** Uno entre factoriales, con el signo que toca: sin x = x + x³·(…), cos x = 1 + x²·(…), con las potencias de x² dentro. */
const SINE = [-0.16666666666666666, -9.25185853854297e-18, 0.008333333333333333, 1.1564823173178714e-19, -0.0001984126984126984, -1.7209558293420705e-22, 2.7557319223985893e-6, -1.858393274046472e-22, -2.505210838544172e-8, 1.448814070935912e-24, 1.6059043836821613e-10, 1.2585294588752098e-26, -7.647163731819816e-13, -7.03872877733453e-30];
const SINE_FINE = [2.8114572543455206e-15, -8.22063524662433e-18, 1.9572941063391263e-20, -3.868170170630684e-23, 6.446950284384474e-26, -9.183689863795546e-29];
const COSINE = [-0.5, 0, 0.041666666666666664, 2.3129646346357427e-18, -0.001388888888888889, 5.300543954373577e-20, 2.48015873015873e-5, 2.1511947866775882e-23, -2.755731922398589e-7, -2.3767714622250297e-23, 2.08767569878681e-9, -1.20734505911326e-25, -1.1470745597729725e-11, -2.0655512752830745e-28];
const COSINE_FINE = [4.779477332387385e-14, -1.5619206968586225e-16, 4.110317623312165e-19, -8.896791392450574e-22, 1.6117375710961184e-24, -2.4795962632247976e-27];
/** 1/3, 1/5, 1/7...: atan x = x + x³·(…). */
const ARC = [-0.3333333333333333, -1.850371707708594e-17, 0.2, -1.1102230246251566e-17, -0.14285714285714285, -7.93016446160826e-18, 0.1111111111111111, 6.1679056923619804e-18];
const ARC_FINE = [-0.09090909090909091, 0.07692307692307693, -0.06666666666666667, 0.058823529411764705, -0.05263157894736842, 0.047619047619047616];
/** Arcotangente de 0/16, 1/16, 2/16... hasta 1. */
const ARCS = [0, 0, 0.06241880999595735, -1.5490756308295046e-18, 0.12435499454676144, -3.1253241424539383e-18, 0.18534794999569476, 4.180692268843079e-18, 0.24497866312686414, 1.0698755618734451e-17, 0.3028848683749714, -1.1010827903001369e-17, 0.35877067027057225, -2.4623815582638635e-17, 0.4124104415973873, -1.587652227770689e-17, 0.4636476090008061, 2.2698777452961687e-17, 0.5123894603107377, -2.5462781472855804e-17, 0.5585993153435624, -5.4556305485916264e-18, 0.6022873461349642, 2.950430737228402e-17, 0.6435011087932844, 1.5834785051444286e-17, 0.6823165548747481, 6.943223671560008e-18, 0.7188299996216245, -2.1478388444456983e-17, 0.7531512809621944, -2.4256934659182068e-17, 0.7853981633974483, 3.061616997868383e-17];

const PI = 3.141592653589793, PI_REST = 1.2246467991473532e-16, HALF = PI / 2, HALF_REST = PI_REST / 2, PER_QUARTER = 0.6366197723675814;
/** Un cuarto de vuelta en trozos cortos: multiplicados por un entero no pierden nada. */
const QUARTER = [1.5707963267341256, 6.077100506303966e-11, 2.0222662487111665e-21, 8.4784276603689e-32] as const;

/** Lo que queda de un ángulo al quitarle cuartos de vuelta, y cuántos se le han quitado. */
let turned = 0, angle = 0, angleRest = 0;
function reduce(x: number): void {
  const k = Math.floor(x * PER_QUARTER + 0.5), [p, q, r, t] = QUARTER;
  turned = k & 3;
  const first = add(x - k * p, 0, -k * q, 0), last = add(first, rest, -k * r, -k * t);
  angle = last;
  angleRest = rest;
}

/** Con qué parte de lo sumado al final puede equivocarse la cuenta corta. Es generosa: de sobra para que, si acepta un resultado, sea el exacto. */
const DOUBT = 8.881784197001252e-16;

/**
 * Seno y coseno de un ángulo de menos de un octavo de vuelta. Primero, una cuenta corta en la que solo lo que más pesa lleva cifras de más: si
 * se equivocara todo lo que puede y aun así redondeara a lo mismo, vale. Una vez de cada veinte no se sabe, y se hace la cuenta entera.
 */
function sineOf(x: number, x2: number): number {
  const square = times(x, x2, x, x2), squareRest = rest, cube = times(square, squareRest, x, x2), cubeRest = rest;
  const lead = times(cube, cubeRest, SINE[0], SINE[1]), leadRest = rest, sum = x + lead;
  const small = cube * square * (SINE[2] + square * (SINE[4] + square * (SINE[6] + square * (SINE[8] + square * (SINE[10] + square * (SINE[12] + square * (SINE_FINE[0] + square * (SINE_FINE[1] + square * SINE_FINE[2]))))))));
  const tail = x - sum + lead + leadRest + x2 + small, doubt = (Math.abs(tail) + Math.abs(small)) * DOUBT, out = sum + (tail - doubt);
  return out === sum + (tail + doubt) ? out : longSine(x, x2);
}
function cosineOf(x: number, x2: number): number {
  const square = times(x, x2, x, x2), half = square / 2, sum = 1 - half;
  const small = square * square * (COSINE[2] + square * (COSINE[4] + square * (COSINE[6] + square * (COSINE[8] + square * (COSINE[10] + square * (COSINE[12] + square * (COSINE_FINE[0] + square * (COSINE_FINE[1] + square * COSINE_FINE[2]))))))));
  const tail = 1 - sum - half - rest / 2 + small, doubt = (Math.abs(tail) + small) * DOUBT, out = sum + (tail - doubt);
  return out === sum + (tail + doubt) ? out : longCosine(x, x2);
}
function longSine(x: number, x2: number): number {
  const square = times(x, x2, x, x2), squareRest = rest, sum = series(square, squareRest, SINE_FINE, SINE), part = times(sum, rest, square, squareRest), cube = times(part, rest, x, x2);
  return add(x, x2, cube, rest);
}
function longCosine(x: number, x2: number): number {
  const square = times(x, x2, x, x2), squareRest = rest, sum = series(square, squareRest, COSINE_FINE, COSINE), part = times(sum, rest, square, squareRest);
  return add(1, 0, part, rest);
}

export function sin(x: number): number {
  if (x === 0) return x;
  reduce(x);
  const out = turned & 1 ? cosineOf(angle, angleRest) : sineOf(angle, angleRest);
  return turned & 2 ? -out : out;
}

export function cos(x: number): number {
  reduce(x);
  const out = turned & 1 ? sineOf(angle, angleRest) : cosineOf(angle, angleRest);
  return turned === 1 || turned === 2 ? -out : out;
}

export function tan(x: number): number {
  if (x === 0) return x;
  reduce(x);
  const s = longSine(angle, angleRest), sRest = rest, c = longCosine(angle, angleRest);
  return turned & 1 ? -over(c, rest, s, sRest) : over(s, sRest, c, rest);
}

/** Ángulo de un punto del primer cuadrante, con las cifras de más. Las dos distancias son positivas y no a la vez cero. */
function corner(y: number, y2: number, x: number, x2: number): number {
  const steep = y > x, a = steep ? x : y, a2 = steep ? x2 : y2, b = steep ? y : x, b2 = steep ? y2 : x2;
  // Se quita el ángulo conocido más cercano, y lo que queda es tan pequeño que la serie acaba enseguida.
  const near = Math.floor((a / b) * 16 + 0.5), slope = near / 16;
  const up = times(slope, 0, b, b2), top = add(a, a2, -up, -rest), topRest = rest;
  const along = times(slope, 0, a, a2), bottom = add(b, b2, along, rest), t = over(top, topRest, bottom, rest), tRest = rest;
  const square = times(t, tRest, t, tRest), squareRest = rest, sum = series(square, squareRest, ARC_FINE, ARC), part = times(sum, rest, square, squareRest), cube = times(part, rest, t, tRest);
  const small = add(t, tRest, cube, rest), out = add(ARCS[near * 2], ARCS[near * 2 + 1], small, rest);
  return steep ? add(HALF, HALF_REST, -out, -rest) : out;
}

export function atan2(y: number, x: number): number {
  if (y === 0) return x > 0 || Object.is(x, 0) ? y : Object.is(y, -0) ? -PI : x === x ? PI : NaN;
  const out = corner(Math.abs(y), 0, Math.abs(x), 0), whole = x < 0 ? add(PI, PI_REST, -out, -rest) : out;
  return y < 0 ? -whole : whole;
}

export const atan = (x: number): number => atan2(x, 1);

export function acos(x: number): number {
  if (x === 1) return 0;
  // El cateto que falta: raíz de (1 − x)(1 + x).
  const less = add(1, 0, -x, 0), lessRest = rest, more = add(1, 0, x, 0), area = times(less, lessRest, more, rest), areaRest = rest;
  const side = Math.sqrt(area), square = times(side, 0, side, 0), sideRest = side === 0 ? 0 : (area - square - rest + areaRest) / (2 * side);
  const out = corner(side, sideRest, Math.abs(x), 0);
  return x < 0 ? add(PI, PI_REST, -out, -rest) : out;
}

/** El cuadrado: elevar con ** pasa por la misma lotería que Math.pow. */
export const square = (x: number): number => x * x;

/** Distancia. Se mide todo respecto a la mayor de las medidas, y con tres se guarda lo que pierde la primera suma para dárselo a la segunda (Kahan). */
export function hypot(x: number, y: number, z?: number): number {
  const a = Math.abs(x), b = Math.abs(y), c = z === undefined ? 0 : Math.abs(z), most = Math.max(a, b, c);
  if (most === 0) return 0;
  const p = a / most, q = b / most, r = c / most, first = p * p, next = q * q, sum = first + next;
  return Math.sqrt(z === undefined ? sum : sum + (r * r - (sum - first - next))) * most;
}
