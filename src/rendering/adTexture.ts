import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { blob, draw } from './canvas';

type G = CanvasRenderingContext2D;
/** Lado de cada anuncio y reparto en la textura: tres columnas por dos filas. */
const S = 512;
export const AD_COLUMNS = 3;
export const AD_ROWS = 2;
export const AD_COUNT = AD_COLUMNS * AD_ROWS;

const path = (g: G, points: readonly number[]): void => {
  g.beginPath();
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 4) g.quadraticCurveTo(points[i], points[i + 1], points[i + 2], points[i + 3]);
  g.closePath();
};
const vertical = (g: G, a: string, b: string): CanvasGradient => {
  const fill = g.createLinearGradient(0, 0, 0, S);
  fill.addColorStop(0, a); fill.addColorStop(1, b);
  return fill;
};
const title = (g: G, text: string, line: string, color: string, y = 446): void => {
  g.textAlign = 'center';
  g.shadowColor = color; g.shadowBlur = 18;
  g.fillStyle = color;
  g.font = '900 62px system-ui, sans-serif';
  g.fillText(text, S / 2, y, S - 50);
  g.shadowBlur = 0;
  g.font = '600 25px system-ui, sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText(line, S / 2, y + 36, S - 50);
};

/** Un ojo enorme que mira a la ciudad. */
function eye(g: G): void {
  g.fillStyle = vertical(g, '#1b0d12', '#3d1a14'); g.fillRect(0, 0, S, S);
  blob(g, 256, 200, 330, '#d9703a', 0.5);
  path(g, [24, 214, 246, 10, 488, 214, 262, 372, 24, 214]);
  g.fillStyle = '#f3e4d4'; g.fill();
  g.save(); g.clip();
  const iris = g.createRadialGradient(256, 200, 26, 256, 200, 112);
  iris.addColorStop(0, '#ffdf8a'); iris.addColorStop(0.45, '#1fb6ad'); iris.addColorStop(0.88, '#0b4a5e'); iris.addColorStop(1, '#041a24');
  g.fillStyle = iris; g.beginPath(); g.arc(256, 200, 112, 0, Math.PI * 2); g.fill();
  const random = seededRandom(3);
  for (let i = 0; i < 150; i++) {
    const a = random() * Math.PI * 2, r0 = 42 + random() * 18, r1 = 74 + random() * 34;
    g.strokeStyle = `rgba(${random() < 0.5 ? '255,226,150' : '4,30,44'},0.4)`; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(256 + Math.cos(a) * r0, 200 + Math.sin(a) * r0); g.lineTo(256 + Math.cos(a) * r1, 200 + Math.sin(a) * r1); g.stroke();
  }
  g.fillStyle = '#020406'; g.beginPath(); g.arc(256, 200, 44, 0, Math.PI * 2); g.fill();
  // Reflejo: el perfil de la ciudad y una llamarada.
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.ellipse(218, 160, 25, 16, -0.5, 0, Math.PI * 2); g.fill();
  blob(g, 296, 236, 26, '#ff8a2a', 0.9);
  g.fillStyle = 'rgba(20,4,2,0.5)'; g.fillRect(0, 60, S, 62);
  g.restore();
  g.strokeStyle = '#120608'; g.lineWidth = 15; g.lineCap = 'round';
  g.beginPath(); g.moveTo(20, 216); g.quadraticCurveTo(246, 8, 490, 214); g.stroke();
  g.lineWidth = 6;
  for (let i = 0; i < 13; i++) {
    const t = 0.1 + i * 0.066, x = 20 + 470 * t, y = 216 - 206 * 4 * t * (1 - t) * 0.5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (t - 0.5) * 66, y - 38); g.stroke();
  }
  title(g, 'IRIS', 'we see you better than you do', '#ffb35c');
}

/** Retrato de perfil bajo luz de neón. */
function portrait(g: G): void {
  g.fillStyle = vertical(g, '#0a2b38', '#3b0b33'); g.fillRect(0, 0, S, S);
  blob(g, 390, 150, 260, '#ff3f8e', 0.55); blob(g, 80, 330, 260, '#19c9d6', 0.45);
  // Melena por detrás, cara de perfil hacia la izquierda y flequillo.
  g.fillStyle = '#07060f'; path(g, [196, 74, 330, -8, 418, 118, 470, 270, 404, 392, 330, 400, 268, 330, 250, 180, 196, 74]); g.fill();
  const skin = g.createLinearGradient(120, 0, 360, 0);
  skin.addColorStop(0, '#ffc7b0'); skin.addColorStop(0.5, '#d9748e'); skin.addColorStop(1, '#4a1f57');
  g.fillStyle = skin;
  g.beginPath();
  g.moveTo(206, 92); g.quadraticCurveTo(168, 120, 166, 168); g.quadraticCurveTo(162, 186, 142, 214); g.quadraticCurveTo(136, 224, 154, 230);
  g.quadraticCurveTo(160, 236, 150, 246); g.quadraticCurveTo(146, 254, 156, 258); g.quadraticCurveTo(150, 268, 160, 274);
  g.quadraticCurveTo(156, 306, 190, 312); g.quadraticCurveTo(236, 312, 256, 288); g.lineTo(262, 384); g.lineTo(348, 384);
  g.lineTo(330, 180); g.quadraticCurveTo(300, 70, 206, 92); g.closePath(); g.fill();
  g.fillStyle = '#07060f'; path(g, [186, 96, 250, 46, 334, 98, 366, 190, 326, 300, 300, 236, 282, 168, 240, 128, 186, 96]); g.fill();
  g.fillStyle = '#ff1f4a'; path(g, [150, 246, 168, 236, 184, 250, 172, 266, 156, 262, 148, 254, 150, 246]); g.fill();
  g.strokeStyle = '#14060f'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(176, 180); g.quadraticCurveTo(194, 192, 220, 178); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.moveTo(176, 150); g.quadraticCurveTo(196, 138, 224, 146); g.stroke();
  g.strokeStyle = '#ffd75a'; g.lineWidth = 5; g.beginPath(); g.arc(292, 268, 17, 0, Math.PI * 2); g.stroke();
  title(g, 'SILK', 'new skin every season', '#ff8fc0');
}

/** Cuenco humeante. */
function noodles(g: G): void {
  g.fillStyle = vertical(g, '#2a0503', '#7a1608'); g.fillRect(0, 0, S, S);
  blob(g, 256, 250, 280, '#ff9a2a', 0.6);
  g.strokeStyle = 'rgba(255,240,220,0.5)'; g.lineWidth = 15; g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const x = 150 + i * 70;
    g.beginPath(); g.moveTo(x, 200); g.bezierCurveTo(x - 46, 150, x + 46, 110, x, 34); g.stroke();
  }
  g.fillStyle = '#ffd98a'; g.beginPath(); g.ellipse(256, 232, 172, 42, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#e08a2a'; g.lineWidth = 6;
  for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(150 + i * 14, 232 + (i % 3) * 7, 26, 0.2, 2.9); g.stroke(); }
  g.fillStyle = '#fff6e4'; g.beginPath(); g.ellipse(196, 224, 35, 19, 0.1, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ff9d1c'; g.beginPath(); g.ellipse(196, 224, 16, 10, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1b0a0c'; path(g, [80, 236, 256, 296, 432, 236, 420, 372, 256, 384, 92, 372, 80, 236]); g.fill();
  g.fillStyle = '#ff4a24'; g.fillRect(104, 296, 304, 12);
  g.strokeStyle = '#f7e6c4'; g.lineWidth = 11;
  for (const d of [0, 30]) { g.beginPath(); g.moveTo(470, 60 + d); g.lineTo(280 + d * 0.4, 236); g.stroke(); }
  title(g, 'NOODLES 24H', 'level 40, south walkway', '#ffd98a', 452);
}

/** Planeta con anillo: la promesa de marcharse. */
function colony(g: G): void {
  g.fillStyle = vertical(g, '#020617', '#123a63'); g.fillRect(0, 0, S, S);
  const random = seededRandom(6);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 130; i++) g.fillRect(random() * S, random() * S * 0.8, 1 + random() * 2, 1 + random() * 2);
  const ring = (front: boolean): void => {
    for (const [r, color] of [[214, '#ffcf8a'], [190, '#c9773a'], [170, '#ffe6bd']] as const) {
      g.strokeStyle = color; g.lineWidth = 9;
      g.beginPath(); g.ellipse(256, 196, r, r * 0.24, -0.32, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); g.stroke();
    }
  };
  ring(false);
  const ball = g.createRadialGradient(206, 146, 12, 256, 196, 122);
  ball.addColorStop(0, '#ffe9c0'); ball.addColorStop(0.4, '#e8763a'); ball.addColorStop(1, '#360d2c');
  g.fillStyle = ball; g.beginPath(); g.arc(256, 196, 116, 0, Math.PI * 2); g.fill();
  ring(true);
  title(g, 'NOVA COLONY', 'start over, far from here', '#8fe6ff');
}

/** Dos carpas que giran una tras otra. */
function koi(g: G): void {
  g.fillStyle = vertical(g, '#03191c', '#07434a'); g.fillRect(0, 0, S, S);
  blob(g, 256, 210, 260, '#1fd6c4', 0.35);
  g.strokeStyle = 'rgba(140,240,230,0.3)'; g.lineWidth = 3;
  for (let i = 1; i < 6; i++) { g.beginPath(); g.ellipse(256, 210, i * 48, i * 36, 0, 0, Math.PI * 2); g.stroke(); }
  for (const [angle, body, patch] of [[0, '#fff3e4', '#ff4a24'], [Math.PI, '#ff7a2a', '#fff3e4']] as const) {
    g.save();
    g.translate(256, 210); g.rotate(angle);
    g.fillStyle = body;
    path(g, [-150, -20, -132, -118, -12, -124, 78, -124, 116, -58, 60, -84, -10, -80, -84, -78, -150, -20]); g.fill();
    path(g, [-150, -20, -196, -2, -196, 52, -158, 22, -128, 40, -140, 6, -150, -20]); g.fill();
    path(g, [-20, -84, -2, -34, 32, -30, 26, -62, 8, -84]); g.fill();
    g.fillStyle = patch;
    for (const [x, y, r] of [[60, -96, 21], [-14, -108, 26], [-92, -86, 19]] as const) { g.beginPath(); g.ellipse(x, y, r * 1.3, r * 0.6, 0.35, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#05080c'; g.beginPath(); g.arc(94, -76, 5, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  title(g, 'GARDEN 0', 'real water, by appointment', '#7dffe6');
}

/** Cápsula para dormir. */
function capsule(g: G): void {
  g.fillStyle = vertical(g, '#12062b', '#4b1a7a'); g.fillRect(0, 0, S, S);
  blob(g, 256, 200, 260, '#b58cff', 0.5);
  g.save();
  g.translate(256, 200); g.rotate(-0.55);
  const half = (from: number, a: string, b: string): void => {
    const fill = g.createLinearGradient(0, -62, 0, 62);
    fill.addColorStop(0, a); fill.addColorStop(1, b);
    g.fillStyle = fill;
    g.beginPath(); g.arc(from * 92, 0, 62, from > 0 ? -Math.PI / 2 : Math.PI / 2, from > 0 ? Math.PI / 2 : Math.PI * 1.5); g.lineTo(0, from > 0 ? 62 : -62); g.lineTo(0, from > 0 ? -62 : 62); g.closePath(); g.fill();
  };
  half(-1, '#fff3c4', '#ff9a2a'); half(1, '#ffffff', '#8f6bd8');
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(-120, -42, 226, 11);
  g.restore();
  title(g, 'MORPHEA', 'eight hours in a capsule', '#e0c8ff');
}

/** Anuncios inventados para pantallas gigantes, el dirigible y los hologramas. */
export function adTexture(): THREE.CanvasTexture {
  return draw(S * AD_COLUMNS, S * AD_ROWS, (g) => {
    [eye, portrait, noodles, colony, koi, capsule].forEach((paint, i) => {
      g.save();
      g.translate((i % AD_COLUMNS) * S, Math.floor(i / AD_COLUMNS) * S);
      g.beginPath(); g.rect(0, 0, S, S); g.clip();
      paint(g);
      // Líneas de barrido y borde de módulo LED.
      g.fillStyle = 'rgba(0,0,0,0.2)';
      for (let y = 0; y < S; y += 5) g.fillRect(0, y, S, 2);
      g.fillStyle = 'rgba(0,0,0,0.28)';
      for (let k = 128; k < S; k += 128) { g.fillRect(k - 1, 0, 2, S); g.fillRect(0, k - 1, S, 2); }
      g.restore();
    });
  });
}

/** Rectángulo de un anuncio en la textura: [u0, v0, u1, v1]. */
export function adFrame(i: number): readonly [number, number, number, number] {
  const column = i % AD_COLUMNS, row = Math.floor((i % AD_COUNT) / AD_COLUMNS);
  // Un margen mínimo evita que asome el vecino al filtrar.
  const inset = 0.002;
  return [column / AD_COLUMNS + inset, 1 - (row + 1) / AD_ROWS + inset, (column + 1) / AD_COLUMNS - inset, 1 - row / AD_ROWS - inset];
}
