import * as THREE from 'three';
import { createAurora, rangeTexture } from './aurora';
import { css } from './canvas';
import { seededRandom } from '../math/random';
import { ridgeTexture } from './jungle/ridges';
import { cloudTexture, milkyWay, moonTexture, skylineTexture, starTexture } from './cityTextures';
import type { Theme } from './palette';
import { PLANET_SPAN, planetTexture } from './planet';
import { createSunset } from './sunset';
import { glowTexture } from './textures';

const SKY_RADIUS = 20000;
/** Dirección de la luna y del sol. */
export const MOON = new THREE.Vector3(0.12, 0.3, -1).normalize();
const DAY_SUN = new THREE.Vector3(0.12, 0.13, -1).normalize();
/** De dónde viene la luz del cielo en cada tema. */
export const lightFrom = ({ dusk }: Theme): THREE.Vector3 => (dusk ? new THREE.Vector3(...dusk.sun).normalize() : MOON);
export const SKYLINE_RADIUS = 17500;
/** Nombre con el que se encuentra la silueta lejana dentro del cielo. */
export const SKYLINE = 'skyline';
const SKYLINE_HEIGHT = 4300;
/** Lo que baja por debajo de la línea del horizonte. */
const SKYLINE_SUNK = 1100;

const FLAT = { fog: false, depthWrite: false } as const;

/** Lugares sin nubes ni luces de ciudad que tapen las estrellas. */
const starry = (theme: Theme): boolean => theme.place === 'clouds' || theme.place === 'glacier' || theme.stars === true;

function dome(theme: Theme): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(SKY_RADIUS, 32, 24);
  if (theme.smog) {
    // La esfera de Three.js coloca la dirección (-cos u, y, sen u) en la columna u de la textura.
    const d = MOON, u = (Math.atan2(d.z, -d.x) / (Math.PI * 2) + 1) % 1, v = Math.acos(d.y) / Math.PI;
    const map = starry(theme) ? starTexture(css(theme.skyTop), css(theme.skyHorizon)) : cloudTexture(css(theme.skyTop), css(theme.skyHorizon), css(theme.smog.warm), css(theme.smog.cold), [u, v]);
    return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, ...FLAT }));
  }
  const top = new THREE.Color(theme.skyTop), horizon = new THREE.Color(theme.skyHorizon), c = new THREE.Color();
  const pos = geometry.getAttribute('position'), colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(pos.getY(i) / SKY_RADIUS / 0.7, 0, 1);
    c.lerpColors(horizon, top, Math.sqrt(t)).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, ...FLAT }));
}

/** Luna velada con mares y halo, planeta con anillos en el puerto espacial, o sol liso de día. */
function sunOrMoon(theme: Theme): THREE.Group {
  const group = new THREE.Group(), night = theme.smog !== null, port = theme.place === 'port';
  // En la pasada transparente aunque sean opacos: así se dibujan después de la bóveda, que va la última.
  const material = (color: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, transparent: true, ...FLAT });
  const disc = new THREE.Mesh(port ? new THREE.PlaneGeometry(PLANET_SPAN, PLANET_SPAN) : new THREE.CircleGeometry(night ? 1150 : 2100, 48), material(port ? 0xffffff : theme.sun));
  if (night) disc.material.map = port ? planetTexture() : moonTexture();
  disc.renderOrder = -9;
  group.add(disc);
  if (night) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: port ? 0x8a5a34 : 0x3f7a86, transparent: true, opacity: port ? 0.34 : 0.5, blending: THREE.AdditiveBlending, ...FLAT }));
    halo.scale.setScalar(port ? 13500 : 8200);
    halo.renderOrder = -10;
    group.add(halo);
  }
  group.position.copy(night ? MOON : DAY_SUN).multiplyScalar(SKY_RADIUS * 0.9);
  group.lookAt(0, 0, 0);
  return group;
}

/** Silueta de la ciudad, o de las islas lejanas, que no se alcanza nunca: una banda que acompaña a la cámara. */
function skyline(theme: Theme): THREE.Mesh {
  const jungle = theme.place === 'jungle', map = jungle ? ridgeTexture(theme, lightFrom(theme), SKYLINE_SUNK / SKYLINE_HEIGHT) : theme.place === 'glacier' ? rangeTexture(css(theme.haze)) : skylineTexture(css(theme.haze), theme.place === 'ocean' || theme.place === 'clouds' || theme.place === 'port');
  map.repeat.set(jungle ? 1 : 3, 1);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(SKYLINE_RADIUS, SKYLINE_RADIUS, SKYLINE_HEIGHT, 48, 1, true),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, transparent: true, ...FLAT }));
  band.name = SKYLINE;
  band.position.y = SKYLINE_HEIGHT / 2 - SKYLINE_SUNK;
  band.renderOrder = -7;
  return band;
}

const STARS = 5200;

/** Estrellas de verdad, como puntos: nítidas a cualquier resolución. Algo más de la mitad, en la Vía Láctea. */
export function stars(): THREE.Points {
  const random = seededRandom(904), positions: number[] = [], colors: number[] = [], sizes: number[] = [], tone = new THREE.Color();
  for (let i = 0; i < STARS; i++) {
    const u = random(), river = random() < 0.56, v = river ? milkyWay(u) + (random() + random() + random() - 1.5) * 0.13 : Math.acos(1 - random()) / Math.PI, big = random() ** 7;
    if (v < 0 || v > 0.5) continue;
    // El mismo reparto que la textura de la bóveda.
    const polar = v * Math.PI, around = u * Math.PI * 2, r = SKY_RADIUS * 0.94;
    positions.push(-Math.cos(around) * Math.sin(polar) * r, Math.cos(polar) * r, Math.sin(around) * Math.sin(polar) * r);
    // Se apagan al acercarse a la bruma del horizonte.
    tone.set([0xffffff, 0xcfe0ff, 0xffe6c4, 0xdfd0ff][Math.floor(random() * 4)]).multiplyScalar((0.16 + random() * 0.34 + big * 0.6) * Math.min(1, (0.5 - v) * 9));
    colors.push(tone.r, tone.g, tone.b);
    sizes.push(1.3 + big * 2.2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
  const material = new THREE.PointsMaterial({ vertexColors: true, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, ...FLAT });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('uniform float size;', 'attribute float size;');
  };
  const points = new THREE.Points(geometry, material);
  points.renderOrder = -11;
  return points;
}

/** Cielo que sigue a la cámara. La bóveda se dibuja la última de lo opaco, solo donde no hay nada delante. */
export function createSky(theme: Theme): THREE.Group {
  const group = new THREE.Group();
  if (theme.dusk) group.add(...createSunset(theme, lightFrom(theme), SKY_RADIUS));
  else {
    group.add(dome(theme), sunOrMoon(theme));
    if (theme.smog) group.add(skyline(theme));
    if (starry(theme)) group.add(stars());
    if (theme.place === 'glacier') group.add(createAurora());
  }
  group.traverse((o) => { o.frustumCulled = false; });
  return group;
}
