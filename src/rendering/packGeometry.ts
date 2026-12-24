import * as THREE from 'three';

/** Triángulos sueltos: tres vértices por cara, sin compartir. */
export interface Soup {
  readonly positions: ArrayLike<number>;
  /** Cuatro componentes por vértice. */
  readonly colors: ArrayLike<number>;
  readonly uvs?: ArrayLike<number>;
  readonly normals?: ArrayLike<number>;
}

/** Palabras de 32 bits que identifican un vértice: posición, color, textura y normal. */
const WORDS = 3 + 4 + 2 + 3;

/**
 * Convierte triángulos sueltos en una malla con índice: los vértices iguales se guardan y se calculan una sola
 * vez. Una caja pasa de 36 vértices a 8 o 12, y la imagen es la misma. Sin `normals`, el material tiene que
 * calcular la luz por cara (flatShading).
 * @param bright conserva colores por encima de 1, a cambio de ocupar más
 */
export function packGeometry({ positions, colors, uvs, normals }: Soup, bright = false): THREE.BufferGeometry {
  const total = positions.length / 3, size = 2 ** Math.ceil(Math.log2(Math.max(8, total * 1.5)));
  const words = new Float32Array(total * WORDS), bits = new Uint32Array(words.buffer);
  const slots = new Int32Array(size).fill(-1), index = new Uint32Array(total);
  let count = 0;
  for (let i = 0; i < total; i++) {
    const at = count * WORDS;
    for (let k = 0; k < 3; k++) words[at + k] = positions[i * 3 + k];
    for (let k = 0; k < 4; k++) words[at + 3 + k] = bright ? colors[i * 4 + k] : Math.round(THREE.MathUtils.clamp(colors[i * 4 + k], 0, 1) * 65535);
    for (let k = 0; k < 2; k++) words[at + 7 + k] = uvs ? uvs[i * 2 + k] : 0;
    for (let k = 0; k < 3; k++) words[at + 9 + k] = normals ? normals[i * 3 + k] : 0;
    let hash = 0;
    for (let k = 0; k < WORDS; k++) hash = Math.imul(hash ^ bits[at + k], 0x9e3779b1) ^ (hash >>> 15);
    let slot = (hash ^ (hash >>> 13)) & (size - 1);
    for (; slots[slot] >= 0; slot = (slot + 1) & (size - 1)) {
      const other = slots[slot] * WORDS;
      let same = true;
      for (let k = 0; same && k < WORDS; k++) same = bits[other + k] === bits[at + k];
      if (same) break;
    }
    if (slots[slot] < 0) slots[slot] = count++;
    index[i] = slots[slot];
  }

  const take = (from: number, items: number, array: Float32Array | Uint16Array | Int16Array, scale = 1): typeof array => {
    for (let i = 0; i < count; i++) for (let k = 0; k < items; k++) array[i * items + k] = words[i * WORDS + from + k] * scale;
    return array;
  };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(take(0, 3, new Float32Array(count * 3)), 3));
  g.setAttribute('color', bright
    ? new THREE.BufferAttribute(take(3, 4, new Float32Array(count * 4)), 4)
    : new THREE.BufferAttribute(take(3, 4, new Uint16Array(count * 4)), 4, true));
  if (uvs) g.setAttribute('uv', new THREE.BufferAttribute(take(7, 2, new Float32Array(count * 2)), 2));
  if (normals) {
    const short = new Int16Array(count * 4);
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) short[i * 4 + k] = Math.round(words[i * WORDS + 9 + k] * 32767);
    g.setAttribute('normal', new THREE.BufferAttribute(short, 4, true));
  }
  g.setIndex(new THREE.BufferAttribute(count < 65536 ? Uint16Array.from(index) : index, 1));
  g.computeBoundingSphere();
  return g;
}
