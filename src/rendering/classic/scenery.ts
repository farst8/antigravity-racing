import * as THREE from 'three';
import type { Track } from '../../track/track';
import { createFrame } from '../../track/track';
import type { Scenery } from '../scenery';
import { createClassicGround } from './ground';
import type { ClassicLook } from './look';
import { createClassicSky } from './sky';

/** Lo más hondo que queda el suelo bajo el punto más bajo de la pista. */
const DEPTH = 850;

/** Cielo, horizonte y suelo de una pista del cartucho, con los colores de su sitio. */
export function createClassicScenery(track: Track, look: ClassicLook): Scenery {
  const group = new THREE.Group(), sky = createClassicSky(look), f = createFrame(), bounds = new THREE.Box2();
  let low = Infinity;
  for (let s = 0; s < track.length; s += 250) {
    track.sample(s, f);
    bounds.expandByPoint(new THREE.Vector2(f.pos.x, f.pos.z));
    low = Math.min(low, f.pos.y);
  }
  // En el original el suelo está siempre a la misma altura y nunca lejos: así se lee mejor la velocidad.
  const center = bounds.getCenter(new THREE.Vector2()), base = Math.max(track.ground, low - DEPTH), ground = createClassicGround(track, look, bounds, base);
  group.add(sky.group, ground.group);
  return {
    group, sky: sky.group, ground: ground.mesh, lookout: new THREE.Vector3(center.x, base + 700, center.y),
    // Quien cae se estrella contra lo que haya debajo, no contra el fondo.
    solid: (pos) => pos.y < ground.height(pos.x, pos.z),
    animate(seconds, camera) {
      sky.group.position.copy(camera.position);
      sky.animate(seconds);
      ground.animate(seconds);
    },
  };
}
