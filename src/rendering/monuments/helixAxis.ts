import * as THREE from 'three';
import { Vec3 } from '../../math/vec3';
import { HELIX } from '../../track/helixCircuit';
import { TrackClearance } from '../clearance';
import { strut } from '../islands';
import { MeshBuilder, mixedMaterial } from '../meshBuilder';
import type { Monument, MonumentPlan } from './monument';
import { HAZE, livingSkin } from './monument';

/** Separación entre peldaños, lo que llegan a cada lado y cuánto se retuerce la escalera en una vuelta entera. */
const RUNG = 250;
const REACH = 400;
const TWIST = 5200;
const CORE = 58;
const CYAN = 0x3de0ff;
const ROSE = 0xff4fa8;
const STEEL = 0x232b3c;
const PALE = 0xe6ecff;

/** Pulsos que recorren el eje en el sentido de la salida. */
const PULSE = `
  float run = vPlace.x / 2600.0 - time * 0.8, beat = pow( 0.5 + 0.5 * cos( 6.2832 * run ), 14.0 );
  float band = step( 0.12, fract( vPlace.x / 125.0 ) );
  color = mix( vec3( 0.05, 0.55, 0.9 ), vec3( 0.9, 0.09, 0.42 ), 0.5 + 0.5 * sin( vPlace.x / 2100.0 + time * 0.3 ) ) * ( 0.32 + 1.5 * beat ) * band + vec3( 0.7, 0.8, 1.0 ) * beat * 0.5 * band;`;

/**
 * El eje de Twin Helix: una segunda doble hélice, de luz, por el centro de la que forman los dos ramales. Sirve de referencia para no perder
 * de vista dónde está el suelo. Lo que estorbaría a la pista no se pone.
 */
export const HELIX_AXIS: MonumentPlan = {
  raise(track): Monument {
    const group = new THREE.Group(), time = { value: 0 }, clearance = new TrackClearance(track), y = HELIX.height;
    const at = (x: number, r: number, turn: number): Vec3 => new Vec3(x, y + Math.sin(turn) * r, Math.cos(turn) * r);
    const angle = (x: number): number => (x / TWIST) * Math.PI * 2, spare = REACH + 130;
    const free = (x: number): boolean => [0, 1, 2, 3, 4, 5].every((k) => !clearance.blocks(at(x, spare, (k / 6) * Math.PI * 2))) && !clearance.blocks(at(x, 0, 0));
    const spots: number[] = [], chunks: Array<{ solid: MeshBuilder; glow: MeshBuilder }> = [];
    for (let x = HELIX.start; x < HELIX.start + HELIX.length; x += RUNG) if (free(x)) spots.push(x);
    spots.forEach((x, i) => {
      const { solid, glow } = (chunks[Math.floor(i / 18)] ??= { solid: new MeshBuilder(), glow: new MeshBuilder() }), a = angle(x), next = x + RUNG, joined = spots[i + 1] === next;
      for (const [turn, color] of [[a, CYAN], [a + Math.PI, ROSE]] as const) {
        strut(solid, at(x, CORE, turn), at(x, REACH, turn), 22, STEEL);
        strut(glow, at(x, CORE + 60, turn), at(x, REACH - 70, turn), 27, color);
        strut(solid, at(x - 34, REACH, turn), at(x + 34, REACH, turn), 74, STEEL);
        strut(glow, at(x - 37, REACH, turn), at(x - 34, REACH, turn), 40, PALE);
        if (joined) strut(glow, at(x, REACH, turn), at(next, REACH, turn + angle(RUNG)), 15, color);
      }
      if (joined) return;
      // Remate de cada tramo.
      for (let k = 0; k < 12; k++) strut(solid, at(x, 180, (k / 12) * Math.PI * 2), at(x, 180, ((k + 1) / 12) * Math.PI * 2), 90, STEEL);
    });
    const metal = mixedMaterial();
    metal.defines = { ...metal.defines, HAZE };
    for (const { solid, glow } of chunks) group.add(new THREE.Mesh(solid.build({ glow }), metal));
    // El eje, a trozos: uno por cada tramo seguido.
    const skin = livingSkin(time, PULSE);
    for (let i = 0; i < spots.length;) {
      let j = i;
      while (spots[j + 1] === spots[j] + RUNG) j++;
      const from = spots[i], long = spots[j] - from;
      if (long > 0) group.add(new THREE.Mesh(new THREE.CylinderGeometry(CORE, CORE, long, 10, Math.max(1, Math.round(long / 2000))).rotateZ(Math.PI / 2).translate(from + long / 2, y, 0), skin));
      i = j + 1;
    }
    return { group, animate: (seconds) => { time.value = seconds % 900; } };
  },
};
