import * as THREE from 'three';
import { seededRandom } from '../math/random';
import { Vec3 } from '../math/vec3';
import type { LinePoint } from './clearance';
import { MeshBuilder } from './meshBuilder';
import type { Theme } from './palette';

const BLOCKS = 260;
const CLEARANCE = 620;

/** Bloques lisos de la pista de pruebas: referencia de escala y velocidad, sin más adorno. */
export function createDesertTown(theme: Theme, ground: number, line: readonly LinePoint[], bounds: THREE.Box2): THREE.Group {
  const random = seededRandom(1998), size = bounds.getSize(new THREE.Vector2()), mesh = new MeshBuilder(), group = new THREE.Group();
  for (let placed = 0; placed < BLOCKS; ) {
    const x = bounds.min.x + random() * size.x, z = bounds.min.y + random() * size.y, w = 280 + random() * 480, d = 280 + random() * 480;
    if (Math.min(...line.map(([lx, lz]) => Math.hypot(lx - x, lz - z))) - Math.max(w, d) / 2 < CLEARANCE) continue;
    placed++;
    const h = 260 + random() ** 2 * 1500, color = theme.buildings[Math.floor(random() * theme.buildings.length)];
    mesh.box((i, j, k) => new Vec3(x + (i - 0.5) * w, ground + (j ? h : 0), z + (k - 0.5) * d), color);
  }
  group.add(new THREE.Mesh(mesh.build(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  return group;
}
