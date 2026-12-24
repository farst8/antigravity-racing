import * as THREE from 'three';
import * as C from '../physics/constants';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import { draw } from './canvas';
import { MeshBuilder } from './meshBuilder';
import { PALETTE } from './palette';
import { point } from './roadShape';
import type { TrackDetail } from './trackDetail';
import { LIGHT_BLENDING } from './wetRoad';

/** Verde eléctrico: no lo lleva nada más en la pista. */
const GREEN = 0x4dff8e;
const GREEN_DEEP = 0x12a04c;
/** Alto de la cuña: la mitad que en el original, para que la nave no la atraviese a la vista. */
const RISE = C.LEAP_PAD_HEIGHT / 2;
const CHEVRON_WIDTH = 72;
const CURTAIN = 58;
const CURTAIN_TONE = 0x0a5c2b;
/** Luz que derrama la banda sobre el asfalto, antes de ella. */
const SPILL = 420;
/** Marcas de toma de contacto en el tramo de llegada, como las de un aeródromo. */
const TOUCH_BARS = 6;
const TOUCH_SPACING = 190;

/** Galones que apuntan hacia delante, claros sobre verde oscuro. */
function chevrons(): THREE.CanvasTexture {
  const texture = draw(128, 128, (g) => {
    g.fillStyle = '#04331a';
    g.fillRect(0, 0, 128, 128);
    g.shadowColor = '#4dff8e'; g.shadowBlur = 12;
    g.strokeStyle = '#d4ffe2';
    g.lineWidth = 20;
    g.beginPath(); g.moveTo(8, 112); g.lineTo(64, 26); g.lineTo(120, 112); g.stroke();
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Bandas de salto: cuña con galones, filo encendido, cortina de luz y, donde se cae al atajar, marcas en el suelo. */
export function createLeapBands(track: Track): TrackDetail {
  const group = new THREE.Group(), { leaps } = track.zones;
  if (leaps.length === 0) return { group, animate: () => undefined };
  const a = createFrame(), b = createFrame(), ramp = new MeshBuilder(), solid = new MeshBuilder(), light = new MeshBuilder();
  for (const { start, length, lateral, halfWidth, landing } of leaps) {
    track.sample(start, a); track.sample(start + length, b);
    const l = lateral + halfWidth, r = lateral - halfWidth, repeats = Math.round((2 * halfWidth) / CHEVRON_WIDTH);
    ramp.quad(point(a, l, 1), point(a, r, 1), point(b, r, RISE), point(b, l, RISE), PALETTE.white, [[0, 0], [repeats, 0], [repeats, 1], [0, 1]]);
    // Costados y dorso de la cuña.
    solid.tri(point(a, l, 0), point(b, l, RISE), point(b, l, 0), GREEN_DEEP);
    solid.tri(point(a, r, 0), point(b, r, 0), point(b, r, RISE), GREEN_DEEP);
    solid.quad(point(b, l, 0), point(b, l, RISE), point(b, r, RISE), point(b, r, 0), PALETTE.dark);
    track.sample(start + length - 7, a);
    solid.quad(point(a, l, RISE), point(a, r, RISE), point(b, r, RISE + 1), point(b, l, RISE + 1), GREEN);
    light.gradient(point(b, l, RISE), point(b, l, RISE + CURTAIN), point(b, r, RISE + CURTAIN), point(b, r, RISE), CURTAIN_TONE, 0);
    // Un poste bajo en cada extremo.
    track.sample(start + length + 10, a);
    for (const side of [l, r]) solid.box((x, y, z) => point(z ? b : a, side + (x ? -5 : 5), y ? RISE + 26 : 0), GREEN);
    for (let i = 0; i < 6; i++) {
      const s = start - SPILL + (i * SPILL) / 6, tone = (k: number): number => new THREE.Color(GREEN_DEEP).multiplyScalar(0.55 * k * k).getHex();
      track.sample(s, a); track.sample(s + SPILL / 6, b);
      light.gradient(point(a, l, 2), point(b, l, 2), point(b, r, 2), point(a, r, 2), tone(i / 6), tone((i + 1) / 6));
    }
    if (!landing) continue;
    for (let i = 0; i < TOUCH_BARS; i++) {
      const s = landing.s + (i - (TOUCH_BARS - 1) / 2) * TOUCH_SPACING;
      track.sample(s, a); track.sample(s + 74, b);
      for (const side of [1, -1]) for (const [from, to] of [[70, 96], [116, 142], [162, 188]] as const) {
        solid.quad(point(a, side > 0 ? to : -from, 1.6), point(a, side > 0 ? from : -to, 1.6), point(b, side > 0 ? from : -to, 1.6), point(b, side > 0 ? to : -from, 1.6), GREEN_DEEP);
      }
    }
  }
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, ...LIGHT_BLENDING, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
  const face = new THREE.MeshBasicMaterial({ map: chevrons(), fog: false });
  group.add(
    new THREE.Mesh(ramp.build(), face),
    new THREE.Mesh(solid.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })),
    new THREE.Mesh(light.build(), glow));
  return {
    group,
    animate(seconds) {
      const beat = 0.5 + 0.5 * Math.sin(seconds * 7);
      glow.opacity = 0.7 + 0.3 * beat;
      face.color.setScalar(0.75 + 0.25 * beat);
    },
  };
}
