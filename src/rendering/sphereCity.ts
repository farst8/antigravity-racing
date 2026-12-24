import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { draw } from './canvas';
import type { Living } from './cityLife';
import { MeshBuilder, mixedMaterial } from './meshBuilder';
import { Vec3 } from '../math/vec3';
import { standBox } from './islands';

const W = 2048;
const H = 1024;
const HAZE = '0.3';

/** Ventanas, juntas y anillos de luz de la esfera, sobre negro: solo lo que brilla. */
function lights(name: string): THREE.CanvasTexture {
  const texture = draw(W, H, (g) => {
    const random = seededRandom(2026);
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    // Pisos: filas de ventanas en grupos, más prietas hacia el ecuador.
    for (let y = 70; y < H - 70; y += 9) {
      const near = Math.abs(y - H / 2);
      if (near < 62 || Math.floor(y / 9) % 13 === 0) continue;
      const squeeze = Math.max(0.25, Math.cos(((y - H / 2) / H) * Math.PI));
      for (let x = 0; x < W;) {
        const run = 10 + random() * 90, on = random() < 0.42;
        for (let k = 0; on && k < run; k += 7 / squeeze) {
          if (random() < 0.3) continue;
          g.fillStyle = random() < 0.7 ? `rgba(255,${190 + Math.floor(random() * 40)},120,${0.35 + random() * 0.6})` : `rgba(150,${190 + Math.floor(random() * 50)},255,${0.3 + random() * 0.5})`;
          g.fillRect(x + k, y, 3.4 / squeeze, 4);
        }
        x += run + 6 + random() * 40;
      }
    }
    for (let y = 70; y < H - 70; y += 117) { g.fillStyle = 'rgba(154,107,255,0.75)'; g.fillRect(0, y - 5, W, 2.5); }
    for (let k = 0; k < 24; k++) { g.fillStyle = 'rgba(95,224,245,0.35)'; g.fillRect((k / 24) * W, 70, 2, H - 140); }
    // Ecuador: panel corrido con el nombre de la pista.
    const band = g.createLinearGradient(0, H / 2 - 52, 0, H / 2 + 52);
    band.addColorStop(0, '#5fe0f5'); band.addColorStop(0.06, '#0c0818'); band.addColorStop(0.94, '#0c0818'); band.addColorStop(1, '#ff5a9a');
    g.fillStyle = band;
    g.fillRect(0, H / 2 - 52, W, 104);
    g.fillStyle = '#e6dcff';
    g.font = '900 74px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let k = 0; k < 3; k++) g.fillText(name, ((k + 0.5) / 3) * W, H / 2 + 4, W / 3 - 60);
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Chapa de la esfera: placas de tonos cercanos con juntas. */
function plates(): THREE.CanvasTexture {
  return draw(1024, 512, (g) => {
    const random = seededRandom(77);
    for (let y = 0; y < 512; y += 16) for (let x = 0; x < 1024; x += 32) {
      const v = 46 + Math.floor(random() * 26);
      g.fillStyle = `rgb(${v},${v + 3},${v + 16})`;
      g.fillRect(x + (y % 32 ? 16 : 0), y, 31, 15);
    }
  });
}

/**
 * Ciudad esférica en el centro del óvalo, o donde quepa en las pistas generadas: sola entre las nubes, siempre a la vista y siempre derecha, dice dónde
 * está arriba cuando la pista se pone de canto.
 */
export function createSphereCity(name: string, x: number, y: number, z: number, radius: number, clouds: number): Living {
  const group = new THREE.Group(), glowing = lights(name);
  const skin = new THREE.MeshLambertMaterial({ map: plates(), emissive: 0xffffff, emissiveMap: glowing });
  skin.defines = { ...skin.defines, HAZE };
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 72, 48), skin);
  ball.position.set(x, y, z);
  group.add(ball);

  // Tallo, coronas y antenas.
  const solid = new MeshBuilder(), glow = new MeshBuilder(), steel = 0x2a2d3f, dark = 0x171926;
  const foot = clouds - 700, neck = y - radius * 0.86;
  for (const [w, turn] of [[560, 0], [400, 1]] as const) standBox(solid, x, foot, z, turn ? w : w * 1.5, neck - foot, turn ? w * 1.9 : w, turn ? dark : steel);
  for (let k = 0; k < 7; k++) standBox(glow, x, clouds + 60 + k * ((neck - clouds) / 7), z, 850, 12, 566, k % 2 ? 0x9a6bff : 0x5fe0f5);
  const ringAt = (m: MeshBuilder, r0: number, r1: number, y0: number, y1: number, color: number): void => {
    const p = (i: number, r: number, h: number): Vec3 => new Vec3(x + Math.cos((i / 48) * Math.PI * 2) * r, h, z - Math.sin((i / 48) * Math.PI * 2) * r);
    for (let i = 0; i < 48; i++) m.box((a, b, c) => p(i + a, c ? r1 : r0, b ? y1 : y0), color);
  };
  ringAt(solid, radius * 0.5, radius * 0.62, y - radius * 0.9, y - radius * 0.8, steel);
  ringAt(solid, radius * 0.32, radius * 0.4, y + radius * 0.9, y + radius * 0.98, steel);
  ringAt(glow, radius * 0.4, radius * 0.405, y + radius * 0.93, y + radius * 0.95, 0xffb35c);
  standBox(solid, x, y + radius * 0.95, z, 190, 260, 190, steel, dark);
  standBox(solid, x, y + radius * 0.95 + 260, z, 26, 620, 26, dark);
  standBox(glow, x, y + radius * 0.95 + 880, z, 34, 30, 34, 0xff3a2a);
  const frame = mixedMaterial();
  frame.defines = { ...frame.defines, HAZE };
  group.add(new THREE.Mesh(solid.build({ glow }), frame));

  // Dos aros de tráfico que giran despacio alrededor, cada uno con su inclinación.
  const orbits = ([[1.28, 0.3, 0x9a6bff, 0.05], [1.46, -0.42, 0x5fe0f5, -0.036]] as const).map(([k, tilt, color, speed]) => {
    const m = new MeshBuilder(), g = new MeshBuilder(), n = 96, r = radius * k;
    const p = (i: number, d: number, h: number): Vec3 => new Vec3(Math.cos((i / n) * Math.PI * 2) * (r + d), h, -Math.sin((i / n) * Math.PI * 2) * (r + d));
    for (let i = 0; i < n; i++) {
      m.box((a, b, c) => p(i + a, c ? 34 : -34, b ? 9 : -9), i % 8 === 0 ? steel : dark);
      if (i % 4 !== 3) g.box((a, b, c) => p(i + 0.1 + a * 0.8, c ? 38 : 35, b ? 5 : -5), i % 16 === 0 ? 0xffffff : color);
    }
    const mesh = new THREE.Mesh(m.build({ glow: g }), frame), holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.set(tilt, 0, tilt * 0.7);
    holder.add(mesh);
    group.add(holder);
    return { mesh, speed };
  });
  return { group, animate: (seconds) => { ball.rotation.y = seconds * 0.012; for (const { mesh, speed } of orbits) mesh.rotation.y = seconds * speed; } };
}
