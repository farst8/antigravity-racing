import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { alpha, blob, draw, grey } from './canvas';

/** Familias de fachada apiladas en capas: muros, y qué ventanas están encendidas. */
export interface Facades { readonly map: THREE.DataArrayTexture; readonly light: THREE.DataArrayTexture }
type Painter = (g: CanvasRenderingContext2D, light: boolean, random: () => number) => void;

const FACADE_W = 512;
const FACADE_H = 1024;
/** Plantas y ventanas de una repetición, y su tamaño real. */
const ROWS = 24;
const COLUMNS = 10;
export const FACADE_WIDTH = 360;
export const FACADE_HEIGHT = 760;

const WARM = ['#ffb35c', '#ffcf8a', '#ff9440', '#ffe2b0'];
const COLD = ['#8fe6e0', '#c9f4ff', '#5cc7d6'];
const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)];

/** Suciedad: chorretones bajo las cornisas, para que ninguna pared quede lisa. */
function grime(g: CanvasRenderingContext2D, random: () => number, count: number): void {
  for (let i = 0; i < count; i++) {
    const x = random() * FACADE_W, y = random() * FACADE_H, h = 60 + random() * 260;
    const fill = g.createLinearGradient(0, y, 0, y + h);
    fill.addColorStop(0, `rgba(0,0,0,${0.12 + random() * 0.2})`);
    fill.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fill;
    g.fillRect(x, y, 3 + random() * 18, h);
  }
}

/** Bloque de viviendas: ventanas desiguales, aparatos de aire, tuberías y balcones. */
const housing = (lit: number): Painter => (g, light, random) => {
  const cw = FACADE_W / COLUMNS, rh = FACADE_H / ROWS;
  g.fillStyle = light ? '#000' : grey(196);
  g.fillRect(0, 0, FACADE_W, FACADE_H);
  for (let r = 0; r < ROWS; r++) {
    if (!light) {
      g.fillStyle = grey(150); g.fillRect(0, r * rh, FACADE_W, 3);
      g.fillStyle = grey(225); g.fillRect(0, r * rh + 3, FACADE_W, 2);
    }
    for (let c = 0; c < COLUMNS; c++) {
      const on = random() < lit, tone = random() < 0.8 ? pick(WARM, random) : pick(COLD, random);
      const w = cw * (0.42 + random() * 0.3), h = rh * 0.52, x = c * cw + (cw - w) * random(), y = r * rh + rh * 0.24;
      const shade = random(), extra = random(), side = random();
      if (light) {
        if (!on) continue;
        g.fillStyle = alpha(tone, 0.35 + random() * 0.65);
        g.fillRect(x, y, w, h);
        // Persianas a medio bajar y siluetas: evitan la rejilla de rectángulos idénticos.
        g.fillStyle = 'rgba(0,0,0,0.75)';
        g.fillRect(x, y, w, h * shade * 0.6);
        if (extra < 0.3) g.fillRect(x + w * side * 0.7, y + h * 0.35, w * 0.22, h);
        g.fillRect(x + w / 2 - 1, y, 2, h);
        continue;
      }
      g.fillStyle = grey(60 + Math.floor(shade * 34));
      g.fillRect(x - 2, y - 2, w + 4, h + 4);
      g.fillStyle = grey(28 + Math.floor(shade * 26));
      g.fillRect(x, y, w, h);
      if (extra < 0.32) {
        g.fillStyle = grey(138); g.fillRect(x + w * 0.1, y + h + 2, w * 0.62, rh * 0.17);
        g.fillStyle = grey(70); g.fillRect(x + w * 0.16, y + h + 4, w * 0.3, rh * 0.1);
      } else if (extra > 0.86) {
        g.fillStyle = grey(110); g.fillRect(c * cw + 2, y + h - 2, cw - 4, 4);
        for (let k = 0; k < 7; k++) g.fillRect(c * cw + 4 + (k * (cw - 8)) / 7, y + h * 0.5, 2, h * 0.5);
      }
    }
  }
  if (light) return;
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(random() * COLUMNS) * cw, w = 4 + random() * 7;
    g.fillStyle = grey(92); g.fillRect(x - w / 2, 0, w, FACADE_H);
    g.fillStyle = grey(168); g.fillRect(x - w / 2, 0, 2, FACADE_H);
    for (let y = random() * 60; y < FACADE_H; y += 86) { g.fillStyle = grey(120); g.fillRect(x - w / 2 - 2, y, w + 4, 7); }
  }
  grime(g, random, 60);
};

/** Torre de oficinas: bandas de cristal con plantas enteras encendidas. */
const offices = (lit: number): Painter => (g, light, random) => {
  const rh = FACADE_H / ROWS, panes = 20, pw = FACADE_W / panes;
  g.fillStyle = light ? '#000' : grey(120);
  g.fillRect(0, 0, FACADE_W, FACADE_H);
  for (let r = 0; r < ROWS; r++) {
    const y = r * rh, h = rh * 0.6, floorOn = random() < lit * 1.5, tone = random() < 0.65 ? pick(COLD, random) : pick(WARM, random);
    if (!light) {
      const glass = g.createLinearGradient(0, y + rh * 0.2, 0, y + rh * 0.2 + h);
      glass.addColorStop(0, grey(40)); glass.addColorStop(1, grey(78));
      g.fillStyle = glass;
      g.fillRect(0, y + rh * 0.2, FACADE_W, h);
      g.fillStyle = grey(176); g.fillRect(0, y + rh * 0.86, FACADE_W, 3);
    }
    for (let p = 0; p < panes; p++) {
      const on = floorOn ? random() < 0.82 : random() < lit * 0.25, k = random();
      if (light && on) {
        g.fillStyle = alpha(tone, 0.3 + k * 0.45);
        g.fillRect(p * pw + 1, y + rh * 0.2, pw - 2, h);
        // Luminarias del techo, más claras que la sala.
        g.fillStyle = alpha('#ffffff', 0.55);
        g.fillRect(p * pw + 4, y + rh * 0.25, pw - 8, 2);
      } else if (!light) {
        g.fillStyle = grey(96); g.fillRect(p * pw - 1, y + rh * 0.2, 2, h);
      }
    }
  }
  if (!light) grime(g, random, 24);
};

/** Megabloque: hormigón con nervios, rendijas de luz y maquinaria a la vista. */
const bunker = (lit: number): Painter => (g, light, random) => {
  g.fillStyle = light ? '#000' : grey(150);
  g.fillRect(0, 0, FACADE_W, FACADE_H);
  const ribs = 8, rw = FACADE_W / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * rw;
    if (!light) {
      g.fillStyle = grey(186); g.fillRect(x, 0, rw * 0.2, FACADE_H);
      g.fillStyle = grey(96); g.fillRect(x + rw * 0.2, 0, 4, FACADE_H);
    }
    for (let y = 0; y < FACADE_H; ) {
      const h = 26 + random() * 110, kind = random(), k = random();
      const px = x + rw * 0.3, w = rw * 0.6;
      if (!light) {
        g.fillStyle = grey(110 + Math.floor(k * 50)); g.fillRect(px, y + 3, w, h - 6);
        g.fillStyle = grey(70); g.fillRect(px, y + h - 5, w, 3);
        if (kind > 0.6) for (let l = 0; l < h / 9; l++) { g.fillStyle = grey(62); g.fillRect(px + 5, y + 8 + l * 9, w - 10, 4); }
      } else if (kind < lit) {
        g.fillStyle = alpha(random() < 0.7 ? pick(WARM, random) : pick(COLD, random), 0.4 + k * 0.6);
        if (k < 0.5) g.fillRect(px + w * 0.44, y + 8, 5, h - 16);
        else for (let l = 0; l < 4; l++) g.fillRect(px + 5 + l * w * 0.23, y + h * 0.4, w * 0.13, 6);
      } else if (kind > 0.985) {
        blob(g, px + w / 2, y + h / 2, 12, '#ff3a2a', 1);
      }
      y += h;
    }
  }
  if (!light) grime(g, random, 90);
};

/** Apila varias imágenes en una textura de capas. Así toda la ciudad comparte material y se dibuja en menos veces. */
function stack(paints: ReadonlyArray<(g: CanvasRenderingContext2D) => void>): THREE.DataArrayTexture {
  const row = FACADE_W * 4, data = new Uint8Array(row * FACADE_H * paints.length);
  paints.forEach((paint, layer) => {
    const canvas = document.createElement('canvas');
    canvas.width = FACADE_W;
    canvas.height = FACADE_H;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    if (!g) throw new Error('Cannot create the texture canvas');
    paint(g);
    const { data: pixels } = g.getImageData(0, 0, FACADE_W, FACADE_H);
    // De abajo arriba, como las demás texturas.
    for (let y = 0; y < FACADE_H; y++) data.set(pixels.subarray(y * row, (y + 1) * row), (layer * FACADE_H + FACADE_H - 1 - y) * row);
  });
  const texture = new THREE.DataArrayTexture(data, FACADE_W, FACADE_H, paints.length);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Tres familias de fachada. `lit` es la proporción de ventanas encendidas. */
export function facades(lit: number): Facades {
  const families: ReadonlyArray<readonly [Painter, number]> = [[housing(lit), 23], [offices(lit), 57], [bunker(lit), 91]];
  const paints = (light: boolean): Array<(g: CanvasRenderingContext2D) => void> => families.map(([paint, seed]) => (g) => paint(g, light, seededRandom(seed)));
  return { map: stack(paints(false)), light: stack(paints(true)) };
}

/** Muro de megaestructura: miles de luces diminutas ordenadas por plantas, con huecos y pasillos. */
export function arcologyTexture(): THREE.CanvasTexture {
  const texture = draw(1024, 1024, (g) => {
    const random = seededRandom(404);
    g.fillStyle = '#05080c';
    g.fillRect(0, 0, 1024, 1024);
    for (let y = 0; y < 1024; y += 16) {
      g.fillStyle = y % 128 === 0 ? '#1c222b' : '#0b0f15';
      g.fillRect(0, y, 1024, 3);
      let on = random() < 0.5;
      for (let x = 0; x < 1024; x += 8) {
        if (random() < 0.12) on = !on;
        if (!on || random() < 0.35) continue;
        g.fillStyle = alpha(random() < 0.84 ? pick(WARM, random) : pick(COLD, random), 0.25 + random() * 0.7);
        g.fillRect(x + 2, y + 6, 4, 5);
      }
    }
    for (let i = 0; i < 14; i++) {
      const x = Math.floor(random() * 64) * 16;
      g.fillStyle = '#030508'; g.fillRect(x, 0, 14, 1024);
      g.fillStyle = alpha('#ff9440', 0.5); g.fillRect(x + 6, 0, 2, 1024);
    }
    for (let i = 0; i < 26; i++) { g.fillStyle = '#04070b'; g.fillRect(random() * 1000, random() * 1000, 30 + random() * 160, 16 + random() * 60); }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Un signo inventado: trazos sobre una rejilla, como los de un alfabeto que no existe. */
function glyph(g: CanvasRenderingContext2D, x: number, y: number, size: number, random: () => number): void {
  const at = (i: number): number => (i / 3) * size;
  g.beginPath();
  const strokes = 3 + Math.floor(random() * 3);
  for (let i = 0; i < strokes; i++) {
    const row = Math.floor(random() * 4), col = Math.floor(random() * 4), kind = random();
    if (kind < 0.4) { g.moveTo(x, y + at(row)); g.lineTo(x + size, y + at(row)); }
    else if (kind < 0.75) { g.moveTo(x + at(col), y); g.lineTo(x + at(col), y + size); }
    else if (kind < 0.9) { g.moveTo(x + at(col), y + at(row)); g.lineTo(x + at(3 - col), y + size); }
    else { g.moveTo(x + size * 0.75, y + size * 0.5); g.arc(x + size / 2, y + size / 2, size / 4, 0, Math.PI * 2); }
  }
  g.stroke();
}

/** Rótulos verticales de neón, uno por columna. */
export const SIGN_COUNT = 8;
export function signTexture(): THREE.CanvasTexture {
  const W = 128, H = 640;
  const words: ReadonlyArray<readonly [string, string, string]> = [
    ['', '#ff2f6e', '#2a0614'], ['HOTEL', '#38e8ff', '#04202a'], ['', '#ffa12e', '#2b1503'], ['BAR 9', '#ff4fd0', '#26062a'],
    ['', '#5dffb0', '#04261a'], ['RAMEN', '#ff5a2e', '#2b0a03'], ['', '#38c8ff', '#071428'], ['DREAM', '#ffd75a', '#241a02'],
  ];
  return draw(W * SIGN_COUNT, H, (g) => {
    const random = seededRandom(77);
    words.forEach(([word, color, back], i) => {
      const x = i * W;
      g.save();
      g.beginPath(); g.rect(x, 0, W, H); g.clip();
      g.fillStyle = back;
      g.fillRect(x, 0, W, H);
      g.shadowColor = color;
      g.lineCap = 'round';
      for (const [blur, width, ink] of [[26, 9, color], [8, 4, '#ffffff']] as const) {
        g.shadowBlur = blur;
        g.strokeStyle = g.fillStyle = ink;
        g.lineWidth = width;
        g.strokeRect(x + 11, 11, W - 22, H - 22);
        if (word) {
          g.font = '800 84px system-ui, sans-serif';
          g.textAlign = 'center';
          [...word].forEach((letter, k) => { if (width === 9) g.strokeText(letter, x + W / 2, 118 + k * 112, 84); else g.fillText(letter, x + W / 2, 118 + k * 112, 84); });
        } else {
          const shapes = seededRandom(100 + i);
          for (let k = 0; k < 6; k++) glyph(g, x + 34, 38 + k * 99, 60, shapes);
        }
      }
      g.restore();
      // Un tramo del tubo fundido.
      if (random() < 0.5) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x, random() * H * 0.8, W, 60); }
    });
  });
}

/** Perfil del cielo lejano: siluetas y luces que se pierden en la bruma. Se repite a los lados. */
/** Perfil de torres lejanas. @param islands en grupos, con mar entre ellos */
export function skylineTexture(haze: string, islands: boolean): THREE.CanvasTexture {
  const W = 2048, H = 512;
  const texture = draw(W, H, (g) => {
    const random = seededRandom(301);
    for (const [layer, count, low, high] of [[0.72, 90, 0.3, 0.92], [0.5, 110, 0.18, 0.62]] as const) {
      for (let i = 0; i < count; i++) {
        const w = 14 + random() * 54, tall = H * (low + random() ** 2 * (high - low)), x = random() * W;
        const h = islands ? tall * Math.max(0, 0.15 + 0.85 * Math.sin((x / W) * Math.PI * 4 + 0.7) + 0.25 * Math.sin((x / W) * Math.PI * 14)) : tall;
        if (h < 90) continue;
        for (const wrap of [0, -W]) {
          g.fillStyle = '#05080d'; g.fillRect(x + wrap, H - h, w, h);
          g.fillStyle = alpha(haze, layer); g.fillRect(x + wrap, H - h, w, h);
          if (i % 5 === 0) { g.fillStyle = alpha(haze, 1); g.fillRect(x + wrap + w / 2 - 1, H - h - 26, 2, 26); }
        }
        for (let k = 0; k < (w * h) / 420; k++) {
          g.fillStyle = alpha(random() < 0.8 ? pick(WARM, random) : pick(COLD, random), 0.2 + random() * 0.5);
          g.fillRect((x + 2 + random() * (w - 5)) % W, H - h + 4 + random() * (h - 8), 1.6, 2);
        }
      }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Techo de nubes bajas, iluminado desde abajo por la ciudad, con un claro alrededor de la luna. */
export function cloudTexture(top: string, horizon: string, warm: string, cold: string, clearing: readonly [number, number]): THREE.CanvasTexture {
  const W = 2048, H = 1024;
  const texture = draw(W, H, (g) => {
    const random = seededRandom(12);
    const base = g.createLinearGradient(0, 0, 0, H / 2);
    base.addColorStop(0, top); base.addColorStop(0.62, top); base.addColorStop(1, horizon);
    g.fillStyle = base;
    g.fillRect(0, 0, W, H / 2);
    g.fillStyle = horizon;
    g.fillRect(0, H / 2, W, H / 2);
    for (let i = 0; i < 420; i++) {
      g.fillStyle = `rgba(220,235,255,${0.2 + random() * 0.5})`;
      g.fillRect(random() * W, random() * H * 0.4, 1.4, 1.4);
    }
    const puff = (x: number, y: number, r: number, color: string, strength: number): void => {
      const dx = Math.abs(x - clearing[0] * W), dy = Math.abs(y - clearing[1] * H);
      const open = Math.min(1, Math.hypot(dx / 260, dy / 120));
      g.save();
      g.translate(0, y); g.scale(1, 0.34);
      for (const wrap of [0, x < W / 2 ? W : -W]) blob(g, x + wrap, 0, r, color, strength * open);
      g.restore();
    };
    for (let i = 0; i < 620; i++) {
      const t = random(), y = H * (0.04 + 0.46 * Math.sqrt(t)), r = 60 + random() * 190;
      puff(random() * W, y, r, random() < 0.62 ? '#000207' : cold, 0.1 + random() * 0.2);
    }
    for (let i = 0; i < 200; i++) {
      const y = H * (0.36 + random() * 0.14);
      puff(random() * W, y, 60 + random() * 200, random() < 0.6 ? warm : cold, 0.05 + random() * 0.13);
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Altura de la Vía Láctea en el cielo, de 0 (cénit) a 1 (nadir), según la vuelta de horizonte `u`. */
export const milkyWay = (u: number): number => 0.27 - 0.17 * Math.sin(u * Math.PI * 2 + 0.9);

/** Cielo limpio sobre las nubes, con la Vía Láctea cruzándolo en diagonal. Las estrellas van aparte, como puntos. */
export function starTexture(top: string, horizon: string): THREE.CanvasTexture {
  const W = 2048, H = 1024;
  const texture = draw(W, H, (g) => {
    const random = seededRandom(904);
    const base = g.createLinearGradient(0, 0, 0, H / 2);
    base.addColorStop(0, top); base.addColorStop(0.62, top); base.addColorStop(1, horizon);
    g.fillStyle = base;
    g.fillRect(0, 0, W, H / 2);
    g.fillStyle = horizon;
    g.fillRect(0, H / 2, W, H / 2);
    const puff = (x: number, y: number, r: number, color: string, strength: number): void => {
      for (const wrap of [0, x < W / 2 ? W : -W]) blob(g, x + wrap, y, r, color, strength);
    };
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 900; i++) {
      const x = random() * W, y = H * milkyWay(x / W) + (random() + random() - 1) * 62;
      puff(x, y, 14 + random() * 52, pick(['#141a38', '#24193a', '#10213a', '#2e2430'], random), 0.05 + random() * 0.08);
    }
    // Vetas de polvo oscuro por el centro.
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 320; i++) {
      const x = random() * W;
      puff(x, H * milkyWay(x / W) + 6 + (random() - 0.5) * 34, 6 + random() * 26, '#02030b', 0.14 + random() * 0.2);
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Llamarada de chimenea: lengua de fuego sobre negro, para sumar. */
export function flameTexture(): THREE.CanvasTexture {
  return draw(128, 256, (g) => {
    const random = seededRandom(8);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 90; i++) {
      const t = random(), spread = 34 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.12));
      blob(g, 64 + (random() - 0.5) * 2 * spread, 238 - t * 215, 22 * (1.15 - t), t < 0.35 ? '#ffd9a0' : t < 0.7 ? '#ff8a2a' : '#c2300c', 0.22);
    }
  });
}

/** Luna velada: mares y cráteres borrosos, limbo oscuro y jirones de nube por delante. */
export function moonTexture(): THREE.CanvasTexture {
  const S = 512;
  return draw(S, S, (g) => {
    const random = seededRandom(19);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, S, S);
    for (const [x, y, r] of [[170, 150, 120], [250, 200, 110], [340, 190, 90], [200, 330, 80], [380, 300, 70], [150, 240, 90]] as const) {
      for (let i = 0; i < 9; i++) blob(g, x + (random() - 0.5) * r, y + (random() - 0.5) * r, r * (0.4 + random() * 0.6), '#4a5a62', 0.16);
    }
    for (let i = 0; i < 90; i++) {
      const x = random() * S, y = random() * S, r = 3 + random() ** 3 * 22;
      blob(g, x, y, r * 1.5, '#ffffff', 0.4);
      blob(g, x + r * 0.15, y + r * 0.15, r, '#6d7c84', 0.4);
    }
    for (const [x, y] of [[230, 420], [330, 110]] as const) {
      for (let i = 0; i < 22; i++) {
        const a = random() * Math.PI * 2, reach = 50 + random() * 90;
        for (let k = 0.2; k < 1; k += 0.08) blob(g, x + Math.cos(a) * reach * k, y + Math.sin(a) * reach * k, 7 * (1.2 - k), '#ffffff', 0.35);
      }
    }
    const limb = g.createRadialGradient(S * 0.44, S * 0.44, S * 0.2, S / 2, S / 2, S * 0.5);
    limb.addColorStop(0, 'rgba(10,20,26,0)'); limb.addColorStop(0.75, 'rgba(10,20,26,0.18)'); limb.addColorStop(1, 'rgba(10,20,26,0.8)');
    g.fillStyle = limb;
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) blob(g, random() * S, S * (0.62 + 0.09 * Math.sin(i)) + (random() - 0.5) * 60, 30 + random() * 60, '#0c1a20', 0.16);
  });
}
