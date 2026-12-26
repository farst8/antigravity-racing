import * as THREE from 'three';
import { Vec3 } from '../../math/vec3';
import { createBeacons } from '../cityLife';
import { strut } from '../islands';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import type { Monument, MonumentPlan } from './monument';
import { HAZE, livingLight, livingSkin, turned } from './monument';

/** Entre los dos cuellos de la pista, a la misma distancia de uno y de otro. */
const PLACE = { x: -40, z: -120 } as const;
/** Alturas sobre el fondo del cañón: bases del cristal, cintura y tapa. */
const FOOT = 560, WAIST = 2900, HEAD = 5240;
const BULB = 960, NECK = 74;
const POSTS = 6, POST_RING = 1180;

const STONE = 0xb99264;
const STONE_DARK = 0x7c5c3c;
const BRONZE = 0x8a5f2a;
const LAMP = 0xffc866;

/** Radio del cristal: `t` va de 0 en la tapa a 1 en la cintura. */
const glass = (t: number): number => NECK + (BULB - NECK) * Math.cos((Math.PI / 2) * t ** 1.55) ** 0.85;
/** Hasta dónde llega la arena en cada ampolla, contado igual. */
const HEAP = 0.42, LEFT = 0.38;

const SAND = `
  vec3 light = normalize( vec3( 0.94, 0.42, -0.16 ) );
  float grain = drift( vPlace.xz / 26.0 + vPlace.y / 19.0 ) * 0.5 + chance( floor( vPlace.xz / 9.0 ) + floor( vPlace.y / 9.0 ) ) * 0.5;
  float slide = 0.5 + 0.5 * sin( vPlace.y / 34.0 + time * 1.6 + 5.0 * drift( vec2( atan( vPlace.z, vPlace.x ) * 6.0, 3.0 ) ) );
  color = vec3( 0.6, 0.27, 0.055 ) * ( 0.34 + 0.6 * max( 0.0, dot( normalize( vSide ), light ) ) ) * ( 0.7 + 0.45 * grain + 0.1 * slide );`;
const FALL = `
  float strand = drift( vec2( vUv.x * 14.0, vPlace.y / 90.0 + time * 9.0 ) );
  color = vec3( 1.0, 0.62, 0.22 ) * ( 0.65 + 0.75 * strand );`;
/** Cristal: solo se ve de canto y donde le da el sol. */
const GLASS = `
  float facing = abs( dot( normalize( vSide ), normalize( vToEye ) ) );
  float shine = pow( max( 0.0, dot( reflect( - normalize( vToEye ), normalize( vSide ) ), normalize( vec3( 0.94, 0.3, -0.16 ) ) ) ), 26.0 );
  color = vec3( 0.32, 0.6, 0.72 ) * ( 0.02 + 0.5 * pow( max( 0.0, 1.0 - facing ), 3.0 ) ) + vec3( 1.0, 0.8, 0.5 ) * shine * 0.5;`;

/** El reloj de arena colosal que dibuja la propia pista: el monumento de Hourglass Dunes, con la arena cayendo de verdad. */
export const HOURGLASS: MonumentPlan = {
  pools: [{ ...PLACE, radius: 900 }],
  raise(_, ground): Monument {
    const group = new THREE.Group(), time = { value: 0 }, { x, z } = PLACE, solid = new MeshBuilder(), glow = new MeshBuilder();
    const ring = (i: number, sides: number, r: number, y: number): Vec3 => new Vec3(x + Math.cos((i / sides) * Math.PI * 2) * r, ground + y, z + Math.sin((i / sides) * Math.PI * 2) * r);
    /** Tambor de piedra: canto y las dos caras. */
    const drum = (r0: number, r1: number, y0: number, y1: number, color: number, sides = 24): void => {
      for (let i = 0; i < sides; i++) {
        solid.quad(ring(i + 1, sides, r0, y0), ring(i, sides, r0, y0), ring(i, sides, r1, y1), ring(i + 1, sides, r1, y1), i % 2 ? color : STONE_DARK);
        solid.tri(ring(0.5, 1, 0, y1), ring(i + 1, sides, r1, y1), ring(i, sides, r1, y1), color);
        solid.tri(ring(0.5, 1, 0, y0), ring(i, sides, r0, y0), ring(i + 1, sides, r0, y0), STONE_DARK);
        if (i % 2) glow.quad(ring(i + 0.8, sides, r1 + 3, y1 - 44), ring(i + 0.2, sides, r1 + 3, y1 - 44), ring(i + 0.2, sides, r1 + 3, y1 - 30), ring(i + 0.8, sides, r1 + 3, y1 - 30), LAMP);
      }
    };
    drum(1560, 1500, -80, 190, STONE); drum(1430, 1380, 190, 380, STONE); drum(1300, 1260, 380, FOOT, STONE);
    drum(1260, 1300, HEAD, HEAD + 170, STONE); drum(1080, 900, HEAD + 170, HEAD + 330, STONE); drum(420, 60, HEAD + 330, HEAD + 760, BRONZE, 8);
    for (let i = 0; i < POSTS; i++) {
      strut(solid, ring(i, POSTS, POST_RING, FOOT), ring(i, POSTS, POST_RING, HEAD), 104, BRONZE);
      for (const y of [FOOT + 60, WAIST - 60, HEAD - 180]) strut(solid, ring(i, POSTS, POST_RING, y), ring(i, POSTS, POST_RING, y + 120), 168, STONE_DARK);
      strut(glow, ring(i, POSTS, POST_RING, WAIST - 20), ring(i, POSTS, POST_RING, WAIST + 20), 174, LAMP);
      // Tirantes que abrazan la cintura.
      strut(solid, ring(i, POSTS, POST_RING, WAIST), ring(i, POSTS, NECK + 26, WAIST), 44, BRONZE);
    }
    for (let i = 0; i < 12; i++) strut(solid, ring(i, 12, NECK + 24, WAIST), ring(i + 1, 12, NECK + 24, WAIST), 78, BRONZE);
    const stone = mixedMaterial({ side: THREE.DoubleSide });
    stone.defines = { ...stone.defines, HAZE };
    group.add(new THREE.Mesh(solid.build({ glow }), stone));

    const half = WAIST - FOOT, low = (t: number): number => FOOT + half * t, high = (t: number): number => HEAD - half * t, steps = 12;
    const curve = Array.from({ length: steps + 1 }, (_, i) => i / steps);
    const heapTop = low(HEAP) + 380, sand = livingSkin(time, SAND, THREE.DoubleSide), inside = 0.965;
    // Abajo, el montón, con su cono; arriba, lo que queda, con el embudo por el que se va.
    group.add(new THREE.Mesh(turned([...curve.map((k) => [glass(k * HEAP) * inside, low(k * HEAP)] as const), [0, heapTop]], 40, x, ground, z), sand));
    group.add(new THREE.Mesh(turned([...curve.map((k) => [glass(1 - k * (1 - LEFT)) * inside, high(1 - k * (1 - LEFT))] as const), [0, high(LEFT) - 520]], 40, x, ground, z), sand));
    group.add(new THREE.Mesh(new THREE.CylinderGeometry(22, 30, WAIST - heapTop + 60, 10, 1, true).translate(x, ground + (WAIST + heapTop) / 2 - 20, z), livingSkin(time, FALL)));
    const pane = new THREE.Mesh(turned([...curve.map((t) => [glass(t), low(t)] as const), ...curve.slice(0, -1).reverse().map((t) => [glass(t), high(t)] as const)], 48, x, ground, z), livingLight(time, GLASS));
    pane.renderOrder = 3;
    group.add(pane);
    const beacons = createBeacons([new THREE.Vector3(x, ground + HEAD + 800, z)]);
    group.add(beacons.group);
    return { group, animate: (seconds) => { time.value = seconds % 900; beacons.animate(seconds); } };
  },
};
