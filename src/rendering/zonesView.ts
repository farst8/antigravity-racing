import * as THREE from 'three';
import { lerp } from '../math/vec3';
import type { Track, TrackZone } from '../track/track';
import { createFrame, laneOf } from '../track/track';
import { MeshBuilder } from './meshBuilder';
import { PALETTE } from './palette';
import { chevronTexture, rechargeTexture } from './textures';
import { point } from './roadShape';
import { LIGHT_BLENDING } from './wetRoad';

const SLICE = 45;
/** Largo de cada flecha de un turbo de anchura normal; en uno mayor crecen todas, y siguen siendo tres. */
const PAD_TILE = 57;
const PAD_HALF = 60;
const PIT_TILE = 300;
const CURTAIN_HEIGHT = 46;
/** Altura del suelo de la zona. En las secciones curvas, algo más: las caras del asfalto son anchas y asomarían por encima. */
const LIFT = 1.5;
const CURVED_LIFT = 3;
/** Anchura de cada tira, en unidades de sección curva: una sola cortaría por dentro del tubo o del cilindro. */
const COLUMN = 30;
/** Más tenue que la de los paneles: la zona de recarga es mucho más larga. */
const PIT_CURTAIN = 0x8f2f60;

export interface ZonesView { readonly group: THREE.Group; animate(seconds: number): void }

/** Paneles de boost y zonas de recarga: suelo con textura en marcha y cortinas de luz a los lados. */
export function createZonesView(track: Track): ZonesView {
  const group = new THREE.Group();
  const a = createFrame(), b = createFrame();
  const curtains = new MeshBuilder();
  const floor = (zones: readonly TrackZone[], tileOf: (zone: TrackZone) => number, texture: THREE.Texture, light: number): void => {
    if (zones.length === 0) return;
    const mesh = new MeshBuilder();
    for (const zone of zones) {
      const { start, length } = zone, slices = Math.ceil(length / SLICE), tile = tileOf(zone);
      /** Bordes izquierdo y derecho a esa distancia del principio. */
      const edges = (d: number): readonly [number, number] => { const { lateral, halfWidth } = laneOf(zone, d); return [lateral + halfWidth, lateral - halfWidth]; };
      const widest = Math.max(...[0, length].map((d) => laneOf(zone, d).halfWidth)) * 2;
      const curved = [0, 0.5, 1].some((k) => Math.abs(track.sample(start + k * length, a).bend) > 0.001);
      const lift = curved ? CURVED_LIFT : LIFT, columns = curved ? Math.ceil(widest / COLUMN) : 1;
      for (let i = 0; i < slices; i++) {
        const from = (i * length) / slices, to = ((i + 1) * length) / slices;
        track.sample(start + from, a);
        track.sample(start + to, b);
        const v0 = from / tile, v1 = to / tile, [la, ra] = edges(from), [lb, rb] = edges(to);
        for (let c = 0; c < columns; c++) {
          const u0 = c / columns, u1 = (c + 1) / columns;
          mesh.quad(point(a, lerp(la, ra, u0), lift), point(a, lerp(la, ra, u1), lift), point(b, lerp(lb, rb, u1), lift), point(b, lerp(lb, rb, u0), lift), 0xffffff, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
        }
        for (const [p, q] of [[la, lb], [ra, rb]] as const) {
          curtains.gradient(point(a, p, 1), point(a, p, CURTAIN_HEIGHT), point(b, q, CURTAIN_HEIGHT), point(b, q, 1), light, 0x000000);
        }
      }
    }
    group.add(new THREE.Mesh(mesh.build(), new THREE.MeshBasicMaterial({ map: texture })));
  };
  const chevrons = chevronTexture(), energy = rechargeTexture();
  // Un número entero de flechas: ninguna queda cortada por el final.
  floor(track.zones.boostPads, ({ length, halfWidth }) => length / Math.max(1, Math.round(length / (PAD_TILE * Math.max(1, halfWidth / PAD_HALF)))), chevrons, PALETTE.boostPad);
  floor(track.zones.pits, () => PIT_TILE, energy, PIT_CURTAIN);
  const glow = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, ...LIGHT_BLENDING, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false,
  });
  if (!curtains.isEmpty) group.add(new THREE.Mesh(curtains.build(), glow));
  return {
    group,
    animate(seconds) {
      chevrons.offset.y = -(seconds * 2.4) % 1;
      energy.offset.y = -(seconds * 1.6) % 1;
      glow.opacity = 0.6 + 0.25 * Math.sin(seconds * 9);
    },
  };
}
