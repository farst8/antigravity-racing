import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { lerp } from '../math/vec3';
import { blob, css, draw, grey } from './canvas';
import type { Theme } from './palette';

/** Unidades de pista que cubre una repetición de la textura a lo largo. */
export const ROAD_TILE = 1040;

/** Losas del mosaico y su tamaño en píxeles: unas 150 unidades de largo y 90 de ancho, para que se lean a toda velocidad. */
const SHARDS = 90;
const SHARD_LENGTH = [170, 420] as const;
const SHARD_WIDTH = [90, 230] as const;

/** Manchas angulosas de pintura gastada, sin costuras. Sin ellas el asfalto es liso y correr sobre él no se nota. */
function paintMosaic(g: CanvasRenderingContext2D, W: number, H: number, colors: readonly string[], random: () => number): void {
  for (let i = 0; i < SHARDS; i++) {
    const x = random() * W, y = random() * H, long = lerp(...SHARD_LENGTH, random()), wide = lerp(...SHARD_WIDTH, random()), lean = (random() - 0.5) * 150;
    const at = (side: number, along: number): [number, number] => [side * wide * (0.32 + random() * 0.2) + lean * along, along * long * (0.85 + random() * 0.3)];
    const shape = [at(-0.5, -0.5), at(0.6, -0.42), at(1, -0.1), at(0.8, 0.35), at(0.1, 0.5), at(-0.9, 0.3), at(-1, -0.2)];
    g.fillStyle = colors[i % colors.length];
    g.globalAlpha = 0.55 + random() * 0.35;
    for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
      g.beginPath();
      for (const [sx, sy] of shape) g.lineTo(x + dx + sx, y + dy + sy);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

/** De noche el asfalto recibe poca luz: la pintura del mosaico devuelve esta parte de más, y lo demás se oscurece otro tanto. */
export const PAINT_GAIN = 2.6;

/** Asfalto: placas con juntas, tornillos, rodadas, mosaico y líneas de carril, con los colores de la pista. */
export function roadTexture({ road, mosaic }: Theme): THREE.CanvasTexture {
  const W = 1024, H = 2048;
  const texture = draw(W, H, (g) => {
    const random = seededRandom(7);
    g.fillStyle = css(road, 1 / PAINT_GAIN);
    g.fillRect(0, 0, W, H);
    paintMosaic(g, W, H, [css(mosaic[0]), css(mosaic[1], 0.45), css(road, 0.3 / PAINT_GAIN), css(mosaic[1]), css(mosaic[0], 0.45)], random);
    const cols = [0, 96, 256, 432, 592, 768, 928, W];
    for (let c = 0; c < cols.length - 1; c++) {
      let y = 0;
      while (y < H) {
        const h = Math.min(H - y, 128 * (1 + Math.floor(random() * 3)));
        const x = cols[c], w = cols[c + 1] - x;
        // Cada placa aclara u oscurece un poco lo que lleva pintado.
        const shade = random() - 0.5;
        g.fillStyle = shade > 0 ? `rgba(255,255,255,${shade * 0.09})` : `rgba(0,0,0,${-shade * 0.5})`;
        g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(255,255,255,0.13)';
        g.fillRect(x, y, w, 3);
        g.fillStyle = 'rgba(0,0,0,0.42)';
        g.fillRect(x, y + h - 4, w, 4);
        g.fillRect(x + w - 3, y, 3, h);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        for (const [bx, by] of [[14, 16], [w - 18, 16], [14, h - 20], [w - 18, h - 20]]) g.fillRect(x + bx, y + by, 6, 6);
        if (random() < 0.16) {
          // Rejilla de ventilación.
          g.fillStyle = 'rgba(0,0,0,0.4)';
          for (let k = 0; k < 6; k++) g.fillRect(x + w * 0.25, y + 34 + k * 11, w * 0.5, 5);
        }
        y += h;
      }
    }
    // Rodadas oscuras y arañazos en el sentido de la marcha.
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(0,0,0,${0.04 + random() * 0.09})`;
      g.fillRect(180 + random() * 660, random() * H, 3 + random() * 14, 200 + random() * 700);
    }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(255,255,255,${0.03 + random() * 0.06})`;
      g.fillRect(random() * W, random() * H, 2, 20 + random() * 110);
    }
    // Líneas de carril y bandas de borde.
    g.fillStyle = 'rgba(120,130,150,0.8)';
    for (const x of [256, 768]) for (let y = 0; y < H; y += 512) g.fillRect(x - 4, y, 8, 300);
    g.fillStyle = 'rgba(20,24,40,0.55)';
    for (const x of [44, W - 84]) {
      for (let y = 0; y < H; y += 64) {
        g.beginPath();
        g.moveTo(x, y); g.lineTo(x + 40, y + 24); g.lineTo(x + 40, y + 52); g.lineTo(x, y + 28);
        g.fill();
      }
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Dónde está mojado el asfalto: charcos que brillan entre placas casi secas. Va con las mismas coordenadas que la textura. */
export function wetTexture(): THREE.CanvasTexture {
  const W = 512, H = 1024;
  const texture = draw(W, H, (g) => {
    const random = seededRandom(19);
    g.fillStyle = grey(84);
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 150; i++) {
      const x = random() * W, y = random() * H, r = 22 + random() * 70, strength = 0.2 + random() * 0.5, wet = random() < 0.62;
      g.save();
      g.translate(x, 0); g.scale(0.6, 1);
      for (const wrap of [0, y < H / 2 ? H : -H]) blob(g, 0, y + wrap, r * 1.5, wet ? '#ffffff' : '#101010', strength);
      g.restore();
    }
    // Las dos rodadas van más secas.
    for (const x of [0.36, 0.64]) {
      const lane = g.createLinearGradient((x - 0.07) * W, 0, (x + 0.07) * W, 0);
      lane.addColorStop(0, 'rgba(10,10,10,0)'); lane.addColorStop(0.5, 'rgba(10,10,10,0.42)'); lane.addColorStop(1, 'rgba(10,10,10,0)');
      g.fillStyle = lane;
      g.fillRect((x - 0.07) * W, 0, 0.14 * W, H);
    }
  });
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Calles y manzanas vistas desde arriba. @param line color de las líneas o, de noche, de las farolas */
export function groundTexture(base: number, line: number, night: boolean): THREE.CanvasTexture {
  const size = 1024, cell = 128;
  const texture = draw(size, size, (g) => {
    const random = seededRandom(41);
    g.fillStyle = css(base, 1);
    g.fillRect(0, 0, size, size);
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        g.fillStyle = css(base, 0.75 + random() * 0.6);
        g.fillRect(x * cell + 12, y * cell + 12, 104, 104);
        for (let k = 0; k < 9; k++) {
          g.fillStyle = css(base, 0.6 + random() * (night ? 1.6 : 1));
          g.fillRect(x * cell + 16 + random() * 70, y * cell + 16 + random() * 70, 10 + random() * 26, 10 + random() * 26);
        }
      }
    }
    if (!night) {
      g.fillStyle = css(line, 1);
      for (let i = 0; i < 8; i++) { g.fillRect(i * cell - 2, 0, 4, size); g.fillRect(0, i * cell - 2, size, 4); }
      return;
    }
    // Calles mojadas: charcos de luz bajo las farolas, y neones que manchan alguna esquina.
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i <= 8; i++) {
      const main = i % 4 === 0;
      for (let k = 0; k < size; k += 26) {
        const strength = (main ? 0.42 : 0.2) * (0.6 + random() * 0.6), r = main ? 21 : 14, color = random() < 0.82 ? css(line) : '#2f8fa0';
        blob(g, i * cell, k, r, color, strength); blob(g, k, i * cell, r, color, strength);
      }
    }
    for (let i = 0; i < 34; i++) blob(g, 60 + random() * 904, 60 + random() * 904, 22 + random() * 40, ['#ff3f8e', '#2fc4d6', '#ff8a3a'][Math.floor(random() * 3)], 0.12 + random() * 0.24);
    for (let i = 0; i < 1300; i++) {
      const along = random() * size, road = Math.floor(random() * 9) * cell + (random() < 0.5 ? -6 : 4);
      g.fillStyle = random() < 0.5 ? '#ffe0a8' : random() < 0.75 ? '#ff4a34' : '#9ff0ff';
      if (random() < 0.5) g.fillRect(along, road, 4, 2); else g.fillRect(road, along, 2, 4);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Carteles de marcas inventadas, uno por fila. */
export const BILLBOARD_COUNT = 8;
export function billboardTexture(): THREE.CanvasTexture {
  const ads: ReadonlyArray<readonly [string, string, string, string]> = [
    ['HYPERIA', 'ion engines', '#10204f', '#5df2ff'],
    ['Line 7', 'the city with no ground', '#ffc61a', '#1b1f3a'],
    ['TURBOMATE', 'wake up', '#d81f4a', '#fff3c4'],
    ['ORBIT FM', '107.9', '#3a1467', '#ff9fc8'],
    ['Nebula', 'sky hotel', '#0c5a6b', '#f7f4ee'],
    ['VOLTRANZA', 'power to go', '#111522', '#a6ff5c'],
    ['Mile Zero', 'tyres you never use', '#f7f4ee', '#e02a28'],
    ['GRAVITON', 'magnetic suspension', '#e85d1f', '#12151f'],
  ];
  const rowH = 192;
  return draw(768, rowH * ads.length, (g) => {
    g.textAlign = 'center';
    ads.forEach(([name, line, back, front], i) => {
      const y = i * rowH;
      g.fillStyle = back;
      g.fillRect(0, y, 768, rowH);
      g.fillStyle = front;
      g.fillRect(0, y + 8, 768, 5);
      g.fillRect(0, y + rowH - 13, 768, 5);
      g.font = `900 ${name.length > 9 ? 92 : 108}px system-ui, sans-serif`;
      g.fillText(name, 384, y + 112, 700);
      g.font = '600 38px system-ui, sans-serif';
      g.fillText(line, 384, y + 160, 700);
    });
  });
}

/** Halo circular suave para sumar luz. */
export function glowTexture(): THREE.CanvasTexture {
  return draw(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,0.9)');
    r.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
}

/** Galones luminosos de los paneles de boost; se repite a lo largo y se desplaza para animarlos. */
export function chevronTexture(): THREE.CanvasTexture {
  const texture = draw(128, 128, (g) => {
    const base = g.createLinearGradient(0, 0, 128, 0);
    base.addColorStop(0, '#ffd21f'); base.addColorStop(0.12, '#6e4a02'); base.addColorStop(0.88, '#6e4a02'); base.addColorStop(1, '#ffd21f');
    g.fillStyle = base;
    g.fillRect(0, 0, 128, 128);
    for (const [grow, color] of [[10, '#ffae00'], [0, '#fffbd0']] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(16, 104 + grow); g.lineTo(64, 40 - grow); g.lineTo(112, 104 + grow); g.lineTo(112, 72 - grow); g.lineTo(64, 8 - grow); g.lineTo(16, 72 - grow);
      g.closePath();
      g.fill();
    }
  });
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Celdas de energía de la zona de recarga, con una banda clara que avanza. */
export function rechargeTexture(): THREE.CanvasTexture {
  const texture = draw(128, 256, (g) => {
    const wave = g.createLinearGradient(0, 0, 0, 256);
    wave.addColorStop(0, '#5a1440'); wave.addColorStop(0.5, '#ff4fa8'); wave.addColorStop(0.62, '#ffd3ea'); wave.addColorStop(0.7, '#8a2260'); wave.addColorStop(1, '#5a1440');
    g.fillStyle = wave;
    g.fillRect(0, 0, 128, 256);
    g.fillStyle = 'rgba(30,4,24,0.55)';
    for (let x = 0; x <= 128; x += 32) g.fillRect(x - 2, 0, 4, 256);
    for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 128, 4);
    g.fillStyle = '#ffd3ea';
    g.fillRect(0, 0, 5, 256);
    g.fillRect(123, 0, 5, 256);
  });
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Panel LED de la barrera: mensajes que corren a lo largo de la pista. Se repite y se desplaza. */
export function tickerTexture(course: string): THREE.CanvasTexture {
  const W = 2048, H = 64;
  const texture = draw(W, H, (g) => {
    g.fillStyle = '#05070b';
    g.fillRect(0, 0, W, H);
    g.font = '800 44px system-ui, sans-serif';
    g.textBaseline = 'middle';
    let x = 20;
    for (const [text, color] of [[course, '#ffb347'], ['»»»', '#ff4a34'], ['RACE PACE', '#4fe6f5'], ['»»»', '#ff4a34'], ['MIND THE GAP', '#ffb347'], ['»»»', '#4fe6f5']] as const) {
      g.fillStyle = color;
      g.fillText(text, x, H / 2 + 2);
      x += g.measureText(text).width + 62;
    }
    // Puntos del panel.
    g.fillStyle = 'rgba(0,0,0,0.42)';
    for (let k = 0; k < W; k += 4) g.fillRect(k, 0, 1, H);
    for (let k = 0; k < H; k += 4) g.fillRect(0, k, W, 1);
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Público de las gradas a contraluz, con pantallas y bengalas. */
export function crowdTexture(): THREE.CanvasTexture {
  const W = 1024, H = 128;
  const texture = draw(W, H, (g) => {
    const random = seededRandom(63);
    g.fillStyle = '#0a0d13';
    g.fillRect(0, 0, W, H);
    for (let row = 0; row < 4; row++) {
      for (let x = 0; x < W; x += 13) {
        const y = 10 + row * 31 + random() * 5, tone = 22 + Math.floor(random() * 46), px = x + random() * 5;
        g.fillStyle = `rgb(${tone + Math.floor(random() * 34)},${tone + 8},${tone + 14 + Math.floor(random() * 26)})`;
        g.beginPath(); g.arc(px + 5, y + 4, 4, 0, Math.PI * 2); g.fill();
        g.fillRect(px, y + 8, 10, 15);
        if (random() < 0.13) { g.fillStyle = ['#bff4ff', '#ffd08a', '#ff5a9a'][Math.floor(random() * 3)]; g.fillRect(px + 2, y + 9, 4, 6); }
      }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Pantalla del puente de salida: la pista y, debajo, a qué se corre. */
export function gantryTexture(course: string, terms: string): THREE.CanvasTexture {
  const W = 2048, H = 304;
  return draw(W, H, (g) => {
    const back = g.createLinearGradient(0, 0, W, 0);
    back.addColorStop(0, '#2b1a04'); back.addColorStop(0.5, '#070a10'); back.addColorStop(1, '#03222a');
    g.fillStyle = back;
    g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [blur, ink] of [[40, '#ff8a2a'], [0, '#fff1d6']] as const) {
      g.shadowColor = '#ff8a2a'; g.shadowBlur = blur;
      g.fillStyle = ink;
      g.font = '900 156px system-ui, sans-serif';
      g.fillText(course, W / 2, H / 2 - 22, W * 0.68);
    }
    g.shadowBlur = 0;
    g.fillStyle = '#6fe9f7';
    g.font = '700 46px system-ui, sans-serif';
    g.fillText(terms, W / 2, H - 54);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = `rgba(255,198,26,${0.9 - i * 0.16})`;
      g.beginPath(); g.moveTo(60 + i * 52, 60); g.lineTo(100 + i * 52, H / 2); g.lineTo(60 + i * 52, H - 60); g.lineTo(84 + i * 52, H - 60); g.lineTo(124 + i * 52, H / 2); g.lineTo(84 + i * 52, 60); g.fill();
      g.fillStyle = `rgba(25,211,230,${0.9 - i * 0.16})`;
      const x = W - 60 - i * 52;
      g.beginPath(); g.moveTo(x, 60); g.lineTo(x - 40, H / 2); g.lineTo(x, H - 60); g.lineTo(x - 24, H - 60); g.lineTo(x - 64, H / 2); g.lineTo(x - 24, 60); g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,0.3)';
    for (let k = 0; k < W; k += 5) g.fillRect(k, 0, 1.5, H);
    for (let k = 0; k < H; k += 5) g.fillRect(0, k, W, 1.5);
  });
}

/** Chapa de las naves: juntas entre paneles, remaches, trampillas y desgaste. Casi blanca, porque multiplica a la pintura. */
export function hullTexture(): THREE.CanvasTexture {
  const S = 1024;
  const texture = draw(S, S, (g) => {
    const random = seededRandom(77);
    g.fillStyle = grey(236);
    g.fillRect(0, 0, S, S);
    const panel = (x: number, y: number, w: number, h: number, depth: number): void => {
      if (depth > 0 && (depth > 3 || random() < 0.86) && Math.max(w, h) > 70) {
        const k = 0.32 + random() * 0.36;
        if (w > h) { panel(x, y, w * k, h, depth - 1); panel(x + w * k, y, w * (1 - k), h, depth - 1); }
        else { panel(x, y, w, h * k, depth - 1); panel(x, y + h * k, w, h * (1 - k), depth - 1); }
        return;
      }
      const tone = 214 + Math.floor(random() * 41);
      g.fillStyle = grey(tone);
      g.fillRect(x, y, w, h);
      // Junta oscura y filo claro: parece un escalón.
      g.fillStyle = 'rgba(20,24,34,0.6)';
      g.fillRect(x, y, w, 2.2); g.fillRect(x, y, 2.2, h);
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.fillRect(x + 2.5, y + 2.5, w - 2.5, 1.5); g.fillRect(x + 2.5, y + 2.5, 1.5, h - 2.5);
      const kind = random();
      if (kind < 0.3 && w > 40 && h > 40) {
        g.fillStyle = 'rgba(24,28,40,0.55)';
        for (const [dx, dy] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]] as const) { g.beginPath(); g.arc(x + dx, y + dy, 2.6, 0, 7); g.fill(); }
      } else if (kind < 0.42 && w > 50 && h > 40) {
        g.fillStyle = 'rgba(16,20,30,0.66)';
        for (let i = 0; i < 5; i++) g.fillRect(x + w * 0.22, y + h * 0.24 + i * h * 0.11, w * 0.56, h * 0.05);
      } else if (kind < 0.52 && w > 40 && h > 40) {
        g.strokeStyle = 'rgba(20,24,34,0.6)'; g.lineWidth = 2;
        g.strokeRect(x + w * 0.25, y + h * 0.25, w * 0.5, h * 0.5);
      }
    };
    panel(0, 0, S, S, 8);
    // Desgaste: arañazos y hollín a lo largo de la marcha.
    for (let i = 0; i < 150; i++) {
      g.fillStyle = `rgba(30,30,36,${0.05 + random() * 0.14})`;
      g.fillRect(random() * S, random() * S, 1 + random() * 3, 20 + random() * 110);
    }
    for (let i = 0; i < 26; i++) blob(g, random() * S, random() * S, 30 + random() * 80, '#2a2622', 0.05 + random() * 0.09);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
