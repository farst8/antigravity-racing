import * as THREE from 'three';
import { Vec3 } from '../../math/vec3';
import { EYE_SPAN, HELIX } from '../../track/helixCircuit';
import { TrackClearance } from '../clearance';
import { strut } from '../islands';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import type { Monument, MonumentPlan } from './monument';
import { HAZE, livingSkin } from './monument';

/** Radio de la jaula, por fuera de la hélice de la ida, distancia entre aros y largo en el que sus cadenas dan una vuelta entera. */
const REACH = 1580;
const HOOP = 1050;
const TWIST = 6300;
const SIDES = 24;
const TUBE = 30;
const CYAN = 0x3de0ff;
const ROSE = 0xff4fa8;
const STEEL = 0x232b3c;

/** Pulsos que recorren las cadenas en el sentido de la vuelta, hacia casa. */
const pulse = (color: string): string => `
  float run = vPlace.x / 3150.0 + time * 0.8, beat = pow( max( 0.0, 0.5 + 0.5 * cos( 6.2832 * run ) ), 14.0 );
  color = vec3( ${color} ) * ( 0.5 + 1.5 * beat ) + vec3( 0.7, 0.8, 1.0 ) * beat * 0.5;`;

/** Una cadena de luz enroscada en la jaula, al revés que la pista: las dos se cruzan, y con la velocidad se ven girar. */
class Chain extends THREE.Curve<THREE.Vector3> {
  constructor(private readonly from: number, private readonly to: number, private readonly turn: number) { super(); }
  override getPoint(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    const x = THREE.MathUtils.lerp(this.from, this.to, t), a = this.turn - (x / TWIST) * Math.PI * 2;
    return out.set(x, HELIX.height + Math.sin(a) * REACH, Math.cos(a) * REACH);
  }
}

/**
 * La jaula de Twin Helix: una doble cadena de luz con sus aros, por fuera de la hélice de la ida. Marca desde lejos por dónde pasa el eje, y desde
 * el hueco es el túnel que envuelve a la recta de vuelta. Dentro no hay nada: ahí solo están las dos calzadas.
 */
export const HELIX_AXIS: MonumentPlan = {
  raise(track): Monument {
    const group = new THREE.Group(), time = { value: 0 }, clearance = new TrackClearance(track), solid = new MeshBuilder(), glow = new MeshBuilder();
    const at = (x: number, turn: number, r = REACH): Vec3 => new Vec3(x, HELIX.height + Math.sin(turn) * r, Math.cos(turn) * r);
    const [from, to] = EYE_SPAN, hoops = Math.round((to - from) / HOOP), side = (k: number): number => (k / SIDES) * Math.PI * 2;
    const free = (x: number): boolean => Array.from({ length: SIDES }, (_, k) => side(k)).every((a) => !clearance.blocks(at(x, a)));
    const spots = Array.from({ length: hoops + 1 }, (_, i) => from + ((to - from) * i) / hoops).filter(free);
    for (const x of spots) for (let k = 0; k < SIDES; k++) {
      strut(solid, at(x, side(k)), at(x, side(k + 1)), 62, STEEL);
      // Cada aro lleva sus luces a tramos, por la cara de dentro.
      if (k % 3 === 0) strut(glow, at(x, side(k + 0.15), REACH - 34), at(x, side(k + 0.85), REACH - 34), 20, k % 2 ? ROSE : CYAN);
    }
    const metal = mixedMaterial();
    metal.defines = { ...metal.defines, HAZE };
    group.add(new THREE.Mesh(solid.build({ glow }), metal));
    const [first, last] = [spots[0], spots[spots.length - 1]];
    for (const [turn, color] of [[0, '0.05, 0.6, 0.95'], [Math.PI, '0.95, 0.1, 0.45']] as const) {
      group.add(new THREE.Mesh(new THREE.TubeGeometry(new Chain(first, last, turn), Math.round((last - first) / 110), TUBE, 6), livingSkin(time, pulse(color))));
    }
    return { group, animate: (seconds) => { time.value = seconds % 900; } };
  },
};
