import * as THREE from 'three';
import type { Landmark } from '../../track/landmarks';
import type { Track } from '../../track/track';
import type { Living } from '../cityLife';
import { TrackClearance } from '../clearance';
import { createBirds } from './birds';
import { createBowers, createGates } from './bowers';
import { createFireflies } from './fireflies';
import { Headroom } from './headroom';
import { createHolloway } from './holloway';
import type { JungleLand } from './land';
import { createPlants } from './plants';
import { createStilts } from './stilts';
import { Terrain } from './terrain';

export interface Jungle extends Living {
  readonly heightAt: (x: number, z: number) => number;
}

/**
 * La selva entera: suelo, plantas, luciérnagas, pájaros y lo que sostiene la pista.
 * @param level altura del agua
 */
export function createJungle(track: Track, landmarks: readonly Landmark[], level: number, land: JungleLand): Jungle {
  const group = new THREE.Group(), terrain = new Terrain(track, level, land), heightAt = terrain.heightAt.bind(terrain), headroom = new Headroom(terrain.passages);
  const parts = [createPlants(terrain, headroom, land, level), createFireflies(terrain, land, level), createBirds(terrain, land), createHolloway(track, heightAt, land)].filter((part): part is Living => part !== null);
  const clearance = new TrackClearance(track), bowers = land.ruins ? createGates(track, landmarks, clearance, heightAt, land.ruins) : createBowers(track, landmarks, clearance, land);
  group.add(terrain.group, createStilts(track, clearance, heightAt, land));
  if (bowers) group.add(bowers);
  for (const part of parts) group.add(part.group);
  return { group, heightAt, animate: (seconds, camera) => { for (const part of parts) part.animate(seconds, camera); } };
}
