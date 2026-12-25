import * as THREE from 'three';
import { valueNoise } from '../math/noise';
import { seededRandom } from '../math/random';
import { clamp } from '../math/vec3';
import { draw } from './canvas';
import type { DuskSky, Theme } from './palette';
import { glowTexture } from './textures';

/** Color en valores de pantalla, de 0 a 255. */
type Tone = readonly [number, number, number];
type Ramp = ReadonlyArray<readonly [degrees: number, color: Tone]>;

const hex = (n: number): Tone => [n >> 16, (n >> 8) & 255, n & 255];
const mix = (a: Tone, b: Tone, t: number): Tone => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = ([r, g, b]: Tone, a = 1): string => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const ZENITH = hex(0x1a1c4c);
/** Grados sobre el horizonte a los que va cada color de un cielo propio (palette.ts, DuskSky). */
const STOPS = [3, 9, 18, 32, 52] as const;
const ramp = (colors: DuskSky['away'], zenith: number): Ramp => [...colors.map((c, i) => [STOPS[i], hex(c)] as const), [90, hex(zenith)]];
/** Cielo del lado del sol, por grados sobre el horizonte. El primer color es el de la bruma del tema. */
const SUNWARD: Ramp = [[3, hex(0xff9a50)], [9, hex(0xf8704e)], [18, hex(0xd24e62)], [32, hex(0x86407e)], [52, hex(0x3e2f6e)], [90, ZENITH]];
/** El lado contrario: la sombra de la Tierra, azulada, y encima el cinturón rosa. */
const AWAY: Ramp = [[3, hex(0x6c5486)], [9, hex(0x8f5f8c)], [17, hex(0xb0668a)], [30, hex(0x77508c)], [52, hex(0x36316c)], [90, ZENITH]];

const along = (ramp: Ramp, base: Tone, degrees: number): Tone => {
  let from: readonly [number, Tone] = [0, base];
  for (const stop of ramp) {
    if (degrees <= stop[0]) return mix(from[1], stop[1], (degrees - from[0]) / (stop[0] - from[0]));
    from = stop;
  }
  return from[1];
};

/** Cuánto mira al sol una dirección del horizonte, de 0 a 1. Es la misma cuenta que hace la bruma (atmosphere.ts). */
export const SUNWARD_POWER = 2.4;
const facing = (cos: number): number => (0.5 + 0.5 * cos) ** SUNWARD_POWER;

const puffs = valueNoise(71), wisps = valueNoise(72), curls = valueNoise(73);
const clouds = (x: number, z: number): number => {
  const bend = 1.4 * (curls(x * 0.5, z * 0.5) - 0.5);
  return puffs(x * 0.9 + bend, z * 1.5 + bend) * 0.5 + wisps(x * 2.1 + bend, z * 3.4) * 0.27 + curls(x * 4.6, z * 7.2) * 0.15 + puffs(x * 9.7, z * 14.1) * 0.08;
};

/** Bóveda: degradado de naranja a añil y bancos de nubes encendidos por debajo, con el canto que mira al sol en llamas. */
function vaultTexture(theme: Theme, sun: THREE.Vector3): THREE.CanvasTexture {
  const W = 2048, H = 1024, bottom = H / 2 + 24, haze = hex(theme.haze), glow = hex(theme.dusk?.glow ?? theme.haze);
  const flat = new THREE.Vector2(sun.x, sun.z).normalize(), own = theme.dusk?.sky;
  const sunward = own ? ramp(own.sunward, own.zenith) : SUNWARD, away = own ? ramp(own.away, own.zenith) : AWAY, flare = own ? hex(own.sun[1]) : [255, 214, 142] as const;
  const [litAway, litSun] = own ? own.clouds.lit.map(hex) : [[214, 104, 132], [255, 176, 96]] as const, [shadeAway, shadeSun] = own ? own.clouds.shade.map(hex) : [[84, 62, 116], [150, 62, 84]] as const;
  const texture = draw(W, H, (g) => {
    const image = g.createImageData(W, bottom), { data } = image;
    for (let j = 0, i = 0; j < bottom; j++) {
      const polar = ((j + 0.5) / H) * Math.PI, y = Math.cos(polar), level = Math.sin(polar), degrees = Math.max(0, 90 - (polar * 180) / Math.PI);
      for (let k = 0; k < W; k++, i += 4) {
        // La esfera de Three.js coloca la dirección (-cos u, y, sen u) en la columna u de la textura.
        const around = ((k + 0.5) / W) * Math.PI * 2, dx = -Math.cos(around), dz = Math.sin(around);
        const cos = dx * flat.x + dz * flat.y, toward = facing(cos), near = dx * level * sun.x + y * sun.y + dz * level * sun.z;
        let color = mix(along(away, haze, degrees), along(sunward, glow, degrees), toward);
        // Resplandor amplio alrededor del disco.
        color = mix(color, flare, 0.75 * Math.max(0, near) ** 60 + 0.3 * Math.max(0, near) ** 12);
        // Las nubes son un techo plano: hacia el horizonte se aprietan en bandas.
        if (degrees > 1) {
          const reach = 1 / (y + 0.09), x = dx * level * reach, z = dz * level * reach, d = clouds(x + 9, z + 5);
          const cover = smooth(0.47, 0.7, d) * smooth(1, 7, degrees) * smooth(78, 40, degrees);
          if (cover > 0) {
            const rim = clamp((d - clouds(x + 9 + flat.x * 0.13, z + 5 + flat.y * 0.13)) * 7 + 0.42, 0, 1), thick = smooth(0.52, 0.76, d);
            const lit = mix(litAway, litSun, toward), shade = mix(shadeAway, shadeSun, toward);
            color = mix(color, mix(shade, lit, clamp(rim * 1.15 - thick * 0.25, 0, 1)), cover * 0.86);
          }
        }
        data[i] = color[0]; data[i + 1] = color[1]; data[i + 2] = color[2]; data[i + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
    // Por debajo del horizonte, la misma bruma que arriba.
    g.drawImage(g.canvas, 0, bottom - 1, W, 1, 0, bottom, W, H - bottom);
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

const BAND_RADIUS = 17500;
const BAND_HEIGHT = 4300;
/** Lo que baja la banda por debajo de la línea del horizonte. */
const BAND_SUNK = 1100;

interface Butte { readonly at: number; readonly half: number; readonly tall: number }

/** Alto del perfil en una vuelta de horizonte: mesetas de cima plana, con cortado arriba y derrubio en la falda. */
function profile(buttes: readonly Butte[], u: number, floor: number): number {
  let best = floor;
  for (const { at, half, tall } of buttes) {
    const d = Math.abs(((u - at + 1.5) % 1) - 0.5) / half;
    if (d > 2.4) continue;
    const shape = d < 1 ? 1 - 0.05 * d : d < 1.14 ? 0.95 - ((d - 1) / 0.14) * 0.42 : 0.53 * (1 - (d - 1.14) / 1.26) ** 1.5;
    best = Math.max(best, tall * shape);
  }
  return best;
}

/** Mesetas lejanas que no se alcanzan nunca: tres filas de siluetas, cada vez más hundidas en la bruma. */
function buttesTexture(theme: Theme, sun: THREE.Vector3): THREE.CanvasTexture {
  const W = 4096, H = 512, base = (H * BAND_SUNK) / BAND_HEIGHT, haze = hex(theme.haze), glow = hex(theme.dusk?.glow ?? theme.haze);
  const flat = new THREE.Vector2(sun.x, sun.z).normalize(), random = seededRandom(515), rough = valueNoise(74);
  return draw(W, H, (g) => {
    for (const [count, tall, wide, veil] of [[13, 200, 0.016, 0.74], [17, 150, 0.012, 0.52], [15, 96, 0.01, 0.3]] as const) {
      const row: Butte[] = Array.from({ length: count }, (_, i) => ({ at: (i + random() * 0.9) / count, half: wide * (0.3 + random() * 1.3), tall: tall * (0.35 + 0.65 * random()) }));
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W, a = u * Math.PI * 2;
        // El cilindro de Three.js coloca la dirección (sen, cos) en la columna u.
        const air = mix(haze, glow, facing(Math.sin(a) * flat.x + Math.cos(a) * flat.y));
        const h = base + profile(row, u, 14 * rough(u * 64, 3)) + 5 * rough((u * 512) % 64, 9);
        const body = mix(hex(theme.dusk?.sky?.buttes ?? 0x3c2038), air, veil), fill = g.createLinearGradient(0, H - h, 0, H - base + 20);
        fill.addColorStop(0, css(body)); fill.addColorStop(0.55, css(mix(body, air, 0.35))); fill.addColorStop(1, css(air));
        g.fillStyle = fill;
        g.fillRect(x, H - h, 1, h);
      }
    }
  });
}

const FLAT = { fog: false, depthWrite: false } as const;

/** Cielo del atardecer: bóveda, sol enorme a ras de horizonte y mesetas en silueta. @param radius el de la bóveda */
export function createSunset(theme: Theme, sun: THREE.Vector3, radius: number): THREE.Object3D[] {
  const vault = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), new THREE.MeshBasicMaterial({ map: vaultTexture(theme, sun), side: THREE.BackSide, ...FLAT }));
  const place = sun.clone().multiplyScalar(radius * 0.9), out: THREE.Object3D[] = [vault], [wide, close, face] = theme.dusk?.sky?.sun ?? [0xff7a38, 0xffc878, 0xfff0c4];
  for (const [size, color, opacity] of [[15000, wide, 0.5], [6200, close, 0.75]] as const) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, ...FLAT }));
    halo.position.copy(place);
    halo.scale.setScalar(size);
    halo.renderOrder = -10;
    out.push(halo);
  }
  // En la pasada transparente aunque sea opaco: así se dibuja después de la bóveda, que va la última.
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1250, 64), new THREE.MeshBasicMaterial({ color: face, transparent: true, ...FLAT }));
  disc.position.copy(place);
  disc.lookAt(0, 0, 0);
  disc.renderOrder = -9;
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(BAND_RADIUS, BAND_RADIUS, BAND_HEIGHT, 48, 1, true),
    new THREE.MeshBasicMaterial({ map: buttesTexture(theme, sun), side: THREE.BackSide, transparent: true, ...FLAT }));
  band.position.y = BAND_HEIGHT / 2 - BAND_SUNK;
  band.renderOrder = -7;
  out.push(disc, band);
  return out;
}
