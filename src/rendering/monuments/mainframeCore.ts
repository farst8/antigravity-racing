import * as THREE from 'three';
import { Vec3 } from '../../math/vec3';
import { createBeacons } from '../cityLife';
import { standBox, strut } from '../islands';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import type { Monument, MonumentPlan } from './monument';
import { HAZE, livingLight, livingSkin } from './monument';

/** Centro del procesador, en el hueco de la espiral, y semilados de su zócalo y de su cuerpo. */
const HEART = { x: 1250, z: 3340 } as const;
const BASE = { w: 2600, d: 980, top: 420 } as const;
const BODY = { w: 1950, d: 740, top: 2560 } as const;
const FINS = { count: 17, top: 3330 } as const;
const BEAM = 6800;

const BLACK = 0x10161a;
const STEEL = 0x27302f;
const GOLD = 0x9a7a34;
const GREEN = 0x3dffa0;
const CYAN = 0x43d9e8;
const AMBER = 0xffb03c;

/** Miles de pilotos que parpadean por bastidores, con oleadas de trabajo que suben. */
const PANELS = `
  vec2 p = abs( vSide.x ) > 0.5 ? vPlace.zy : vPlace.xy;
  vec2 spot = p / vec2( 56.0, 32.0 ), cell = floor( spot ), in_ = abs( fract( spot ) - 0.5 );
  vec2 rack = vec2( floor( p.x / 448.0 ), floor( p.y / 352.0 ) );
  float frame = step( 0.045, fract( p.x / 448.0 ) ) * step( 0.06, fract( p.y / 352.0 ) );
  float busy = chance( rack + floor( time * 0.35 + chance( rack.yx ) * 5.0 ) );
  float beat = floor( time * ( 0.7 + 3.0 * chance( cell.yx ) ) + chance( cell ) * 9.0 );
  float on = step( 0.86 - 0.62 * busy, chance( cell + beat * 0.37 ) );
  float soft = fwidth( spot.x ), near = 1.0 - smoothstep( 0.25, 0.9, soft );
  float lamp = ( 1.0 - smoothstep( 0.24, 0.24 + soft, in_.x ) ) * ( 1.0 - smoothstep( 0.2, 0.2 + soft * 1.7, in_.y ) );
  float wave = pow( max( 0.0, 0.5 + 0.5 * cos( 6.2832 * ( p.y - time * 620.0 ) / 2300.0 ) ), 10.0 );
  float kind = chance( rack * 3.1 + 7.0 );
  vec3 tone = kind < 0.62 ? vec3( 0.05, 1.0, 0.36 ) : kind < 0.9 ? vec3( 0.06, 0.66, 0.9 ) : vec3( 1.0, 0.42, 0.05 );
  float lit = mix( 0.12 + 0.24 * busy, on * lamp, near );
  color = vec3( 0.006, 0.012, 0.011 ) + tone * frame * lit * ( 0.55 + 2.1 * wave );`;

/** Datos que suben del procesador hacia el cielo. */
const STREAM = `
  float facing = abs( dot( normalize( vSide ), normalize( vToEye ) ) );
  vec2 bit = vec2( floor( vUv.x * 40.0 ), 0.0 );
  float run = vPlace.y / 240.0 - time * ( 3.0 + 5.0 * chance( bit ) );
  float on = step( 0.72, chance( bit + vec2( 0.0, floor( run ) ) ) ) * ( 1.0 - smoothstep( 0.0, 1.0, fract( - run ) ) * 0.4 );
  color = mix( vec3( 0.1, 1.0, 0.45 ), vec3( 0.1, 0.75, 1.0 ), vUv.y ) * ( 0.1 + 0.5 * on ) * pow( facing, 1.5 ) * pow( max( 0.0, 1.0 - vUv.y ), 1.6 ) * 0.62;`;

/**
 * El procesador que da nombre a Dark Mainframe: un bloque del tamaño de un barrio en mitad de la espiral, con las paredes llenas de pilotos,
 * un disipador por tejado y un chorro de datos que se ve desde la salida.
 */
export const MAINFRAME_CORE: MonumentPlan = {
  clear: [{ from: new THREE.Vector2(-900, HEART.z), to: new THREE.Vector2(3400, HEART.z), room: 1350 }],
  raise(_, ground): Monument {
    const group = new THREE.Group(), time = { value: 0 }, solid = new MeshBuilder(), glow = new MeshBuilder(), { x, z } = HEART;
    const at = (dx: number, y: number, dz: number): Vec3 => new Vec3(x + dx, ground + y, z + dz);
    const block = (m: MeshBuilder, dx: number, y: number, dz: number, w: number, h: number, d: number, color: number, top = color): void => standBox(m, x + dx, ground + y, z + dz, w, h, d, color, top);
    // Zócalo con patillas doradas y pistas de cobre encendidas que salen del cuerpo a cuarenta y cinco grados.
    block(solid, 0, -60, 0, BASE.w * 2, BASE.top + 60, BASE.d * 2, BLACK, STEEL);
    for (let i = 0; i < 26; i++) for (const side of [1, -1]) {
      const dx = -BASE.w + 150 + i * ((BASE.w * 2 - 300) / 25);
      block(solid, dx, 40, side * (BASE.d + 45), 84, 250, 90, GOLD);
      block(glow, dx, 300, side * (BASE.d + 3), 34, 60, 6, i % 5 === 2 ? AMBER : GREEN);
    }
    for (let i = 0; i < 11; i++) for (const [side, end] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const from = at(end * BODY.w, BASE.top + 5, side * (60 + i * 58)), knee = at(end * (BODY.w + 130 + i * 34), BASE.top + 5, side * (60 + i * 58)), out = at(end * (BASE.w - 20), BASE.top + 5, side * Math.min(BASE.d - 20, 60 + i * 58 + BASE.w - BODY.w - 150 - i * 34));
      strut(glow, from, knee, 7, i % 4 === 3 ? CYAN : 0x1f9a62);
      strut(glow, knee, out, 7, i % 4 === 3 ? CYAN : 0x1f9a62);
    }
    // Aristas, cornisas y disipador.
    for (const sx of [1, -1]) for (const sz of [1, -1]) {
      block(solid, sx * BODY.w, BASE.top, sz * BODY.d, 190, BODY.top - BASE.top + 40, 190, STEEL);
      block(glow, sx * (BODY.w + 97), BASE.top + 60, sz * (BODY.d + 40), 5, BODY.top - BASE.top - 120, 24, CYAN);
    }
    for (const y of [1130, 1840]) block(solid, 0, y, 0, BODY.w * 2 + 90, 54, BODY.d * 2 + 90, STEEL);
    block(solid, 0, BODY.top, 0, BODY.w * 2 + 260, 110, BODY.d * 2 + 260, STEEL);
    for (let i = 0; i < FINS.count; i++) {
      const dx = (i / (FINS.count - 1) - 0.5) * (BODY.w * 2 + 60), tall = FINS.top - BODY.top - 110 - 220 * Math.abs(i / (FINS.count - 1) - 0.5) * 2;
      block(solid, dx, BODY.top + 110, 0, 92, tall, BODY.d * 2 + 120, i % 2 ? STEEL : BLACK);
      for (const side of [1, -1]) block(glow, dx, BODY.top + 130, side * (BODY.d + 63), 30, tall - 60, 5, i % 4 === 0 ? AMBER : GREEN);
      block(glow, dx, BODY.top + 110 + tall, 0, 22, 5, BODY.d * 2, 0x1f9a62);
    }
    const metal = mixedMaterial();
    metal.defines = { ...metal.defines, HAZE };
    group.add(new THREE.Mesh(solid.build({ glow }), metal));
    const walls = new THREE.BoxGeometry(BODY.w * 2, BODY.top - BASE.top, BODY.d * 2).translate(x, ground + (BODY.top + BASE.top) / 2, z);
    group.add(new THREE.Mesh(walls, livingSkin(time, PANELS)));
    const stream = livingLight(time, STREAM);
    for (const r of [460, 210]) {
      const column = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.5, r, BEAM, 28, 1, true).translate(x, ground + BODY.top + 300 + BEAM / 2, z), stream);
      column.renderOrder = 3;
      group.add(column);
    }
    const beacons = createBeacons([1, -1].flatMap((sx) => [1, -1].map((sz) => new THREE.Vector3(x + sx * BODY.w, ground + BODY.top + 180, z + sz * BODY.d))));
    group.add(beacons.group);
    return {
      group,
      animate: (seconds) => { time.value = seconds % 900; beacons.animate(seconds); },
      contains({ x: px, y, z: pz }) {
        const dx = Math.abs(px - x), dz = Math.abs(pz - z), h = y - ground;
        return (h < BASE.top && dx < BASE.w && dz < BASE.d) || (h < FINS.top && dx < BODY.w && dz < BODY.d);
      },
    };
  },
};
