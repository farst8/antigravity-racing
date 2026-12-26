import * as THREE from 'three';
import * as exact from '../math/exact';
import type { Vec3 } from '../math/vec3';
import type { Landmark } from '../track/landmarks';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import type { Drop } from './city';
import { AbyssMist } from './abyssMist';
import { createCanyon } from './canyon';
import { CanyonFloor } from './canyonFloor';
import { City } from './city';
import { createBeacons, createCityLife } from './cityLife';
import type { Living } from './cityLife';
import type { CitySpec } from './cityPlans';
import { ABYSS_CITY, ARENA_CITY, ARENA_TOWERS, CLOUD_CITY, DISTRICT_CITY, METRO_CITY, OCEAN_CITY, PORT_CITY, PORT_YARDS } from './cityPlans';
import { ROOMY, lineOf } from './clearance';
import { CloudSea } from './clouds';
import { FrozenLake } from './frozenLake';
import { createGlacier } from './glacier';
import { createIcefield } from './icefield';
import { DECK, createIslands } from './islands';
import { centreOf, createKillBox } from './killBox';
import { createJungle } from './jungle/jungle';
import { Wayside } from './jungle/wayside';
import { createLightning } from './lightning';
import type { MonumentKind } from './monuments';
import { MONUMENTS } from './monuments';
import type { Theme } from './palette';
import { Sea } from './sea';
import { OCEAN_LIFE, createSeaLife } from './seaLife';
import { SKYLINE, SKYLINE_RADIUS, createSky } from './sky';
import { createSpaceport } from './spaceport';
import { createSphereCity } from './sphereCity';
import type { Surroundings } from './surroundings';
import { groundTexture } from './textures';
import { HEART } from './titan';
import { createDesertTown } from './town';

const CITY_MARGIN = 7000;
/** Lo que mide el suelo y, en las pistas muy largas, lo que sigue más allá de ellas: hasta donde la bruma lo tapa todo. */
const GROUND_SIZE = 90000, GROUND_BEYOND = 34000;

export interface Scenery {
  readonly group: THREE.Group;
  /** Sigue a la cámara. */
  readonly sky: THREE.Group;
  /** Suelo o mar: tapado casi siempre, conviene dibujarlo después que la ciudad. */
  readonly ground: THREE.Mesh;
  /** El agua, que se repasa con sus reflejos. */
  readonly sea?: Sea;
  /** El lago helado, que también se repasa. */
  readonly lake?: FrozenLake;
  /** Desde dónde se fotografía el entorno para los reflejos. */
  readonly lookout: THREE.Vector3;
  /** Punto del que sale la luz principal, si no viene del cielo. */
  readonly core?: THREE.Vector3;
  /** Lo que reacciona al paso de las naves. */
  readonly wayside?: Wayside;
  /** ¿Hay un edificio ahí? */
  readonly solid: ((pos: Vec3) => boolean) | null;
  animate(seconds: number, camera: THREE.Camera): void;
}

/** Lo que recorre en planta una nave mientras cae, y cuánto se desvía de la pista, medido en el juego. */
const FALL_TRAVEL = 2900;
const FALL_ANGLE = 0.95;

/** Hacia dónde caen las naves que se salen por cada lado de los tramos sin muros. */
function fallPaths(track: Track): Drop[] {
  const f = createFrame(), paths: Drop[] = [];
  for (const { start, length } of track.zones.open) {
    for (let s = start; s <= start + length; s += 300) {
      track.sample(s, f);
      const from = new THREE.Vector2(f.pos.x, f.pos.z), heading = exact.atan2(f.basis.forward.z, f.basis.forward.x);
      for (const turn of [heading - FALL_ANGLE, heading + FALL_ANGLE]) {
        paths.push({ from, to: new THREE.Vector2(from.x + exact.cos(turn) * FALL_TRAVEL, from.y + exact.sin(turn) * FALL_TRAVEL) });
      }
    }
  }
  return paths;
}

/** Anchura libre a cada lado de un atajo por el aire, y lo que sigue despejado más allá de la llegada. */
const LEAP_ROOM = 460;
const LEAP_OVERSHOOT = 1500;

/** Los atajos por el aire: por ahí vuelan las naves y ahí hay que ver el tramo de llegada. */
function leapPaths(track: Track): Drop[] {
  const f = createFrame(), paths: Drop[] = [];
  for (const { start, landing } of track.zones.leaps) {
    if (!landing) continue;
    track.sample(start, f);
    const from = new THREE.Vector2(f.pos.x, f.pos.z);
    track.sample(landing.s, f);
    const to = new THREE.Vector2(f.pos.x, f.pos.z), far = new THREE.Vector2().subVectors(to, from).setLength(LEAP_OVERSHOOT);
    paths.push({ from, to: to.add(far), room: LEAP_ROOM });
  }
  return paths;
}

/** Avenida despejada a lo largo del cuadrado de Death Race: de las paredes y del techo se cae a los lados, y hacia delante. */
const PLAZA = { from: -8200, to: 6400, aside: 950, room: 520 } as const;
const PLAZA_PATHS: readonly Drop[] = [-1, 1].map((side) => ({
  from: new THREE.Vector2(PLAZA.from, side * PLAZA.aside), to: new THREE.Vector2(PLAZA.to, side * PLAZA.aside), room: PLAZA.room,
}));

/** Cuánto quedan por debajo de las nubes las calles de la ciudad que asoma, y cuánto miden la esfera y el mar de nubes. */
const SUNKEN = 1250;
const SPHERE = 2050, SPHERE_LIFT = 2000 / SPHERE;
const CLOUD_MARGIN = 21000;

/** Desde muy arriba, el perfil lejano de la ciudad queda por debajo de la vista: se hunde y se acerca para seguir en su sitio. */
const FAR_CITY = 19000;
function sinkSkyline(band: THREE.Object3D, ground: number): Living {
  const { position: { y } } = band;
  return {
    group: new THREE.Group(),
    animate(_, camera) {
      const depth = Math.max(0, camera.position.y - ground - ROOMY), scale = Math.min(1, FAR_CITY / Math.hypot(SKYLINE_RADIUS, depth));
      band.scale.setScalar(scale);
      band.position.y = (y - depth) * scale;
    },
  };
}

/** @param name nombre de la pista, para los rótulos; @param own lo que se reparte solo, en vez de lo que hay puesto a mano; @param kind lo que distingue a esta pista */
export function createScenery(track: Track, name: string, theme: Theme, landmarks: readonly Landmark[], own?: Surroundings, kind?: MonumentKind): Scenery {
  const group = new THREE.Group(), sky = createSky(theme), plan = kind && MONUMENTS[kind];
  group.add(sky);

  const f = createFrame(), line = lineOf(track), bounds = new THREE.Box2();
  for (const [x, z] of line) bounds.expandByPoint(new THREE.Vector2(x, z));
  const spread = bounds.getSize(new THREE.Vector2()), size = Math.max(GROUND_SIZE, Math.max(spread.x, spread.y) + GROUND_BEYOND * 2);
  bounds.expandByScalar(CITY_MARGIN);

  const center = bounds.getCenter(new THREE.Vector2()), living: Living[] = [];
  const lookout = new THREE.Vector3(center.x, track.ground + 700, center.y);
  let ground: THREE.Mesh, sea: Sea | undefined, lake: FrozenLake | undefined, core: THREE.Vector3 | undefined, wayside: Wayside | undefined, solid: Scenery['solid'] = null, heightAt = (_x: number, _z: number): number => track.ground;
  const raiseCity = (spec: CitySpec, streets: number): void => {
    const city = new City(theme, spec, streets, line, bounds, spec.islands ? [] : theme.place === 'arena' ? PLAZA_PATHS : [...fallPaths(track), ...leapPaths(track), ...(plan?.clear ?? [])]);
    group.add(city.group);
    solid = (pos) => city.contains(pos);
    living.push(createCityLife(city.plan), createBeacons(city.beacons));
  };
  if (theme.place === 'ocean') {
    const city = own?.city ?? OCEAN_CITY, { islands = [], arcologies } = city;
    for (const { x, z, w, d } of islands) bounds.union(new THREE.Box2().setFromCenterAndSize(new THREE.Vector2(x, z), new THREE.Vector2(w, d)));
    sea = new Sea(theme, track.ground, center, size);
    ground = sea.mesh;
    raiseCity(city, track.ground + DECK);
    const onLand = (x: number, z: number): boolean => islands.some((i) => Math.abs(x - i.x) < i.w / 2 + 100 && Math.abs(z - i.z) < i.d / 2 + 100);
    living.push(sea, createIslands(islands, arcologies, track.ground), createSeaLife(own?.sea ?? OCEAN_LIFE, track.ground, line, onLand));
  } else if (theme.place === 'port') {
    const { islands = [], arcologies } = PORT_CITY, land = [...islands, ...Object.values(PORT_YARDS)];
    for (const { x, z, w, d } of land) bounds.union(new THREE.Box2().setFromCenterAndSize(new THREE.Vector2(x, z), new THREE.Vector2(w, d)));
    sea = new Sea(theme, track.ground, center, size);
    ground = sea.mesh;
    raiseCity(PORT_CITY, track.ground + DECK);
    living.push(sea, createIslands(land, arcologies, track.ground), createSpaceport(track));
    const skyline = sky.getObjectByName(SKYLINE);
    if (skyline) living.push(sinkSkyline(skyline, track.ground));
    track.sample(0, f);
    lookout.set(f.pos.x, f.pos.y + 420, f.pos.z);
  } else if (theme.place === 'canyon') {
    const floor = theme.floor ? new CanyonFloor(theme, theme.floor, track.ground, center, size) : (sea = new Sea(theme, track.ground, center, size));
    ground = floor.mesh;
    living.push(floor, createCanyon(track, line, track.ground, theme, own?.rocks, plan?.pools));
    // El centro es roca maciza: se mira desde encima de la salida.
    track.sample(0, f);
    lookout.set(f.pos.x, f.pos.y + 260, f.pos.z);
  } else if (theme.place === 'jungle' && plan?.land) {
    sea = new Sea(theme, track.ground, center, size);
    ground = sea.mesh;
    const jungle = createJungle(track, landmarks, track.ground, plan.land);
    ({ heightAt } = jungle);
    living.push(sea, jungle);
    wayside = new Wayside(track, plan.land, plan.veils ?? []);
    group.add(wayside.group);
    track.sample(0, f);
    lookout.set(f.pos.x, f.pos.y + 260, f.pos.z);
  } else if (theme.place === 'glacier') {
    // El coloso y su excavación están hechos a la medida de Titan's Hand; en las generadas, un lago con agujas de hielo.
    const ice = own?.ice, [first] = ice?.crystals ?? [];
    lake = new FrozenLake(theme, track.ground, center, size, ice ? new THREE.Vector2(first?.x ?? center.x, first?.z ?? center.y) : new THREE.Vector2(...HEART));
    ground = lake.mesh;
    group.add(ground);
    if (ice) living.push(createIcefield(track, bounds, ice));
    else {
      const glacier = createGlacier(track, bounds);
      living.push(glacier);
      // Quien se cae en la muñeca puede acabar contra el coloso.
      solid = ({ x, y, z }) => { const top = glacier.heightAt(x, z); return top !== null && y < top; };
    }
    track.sample(0, f);
    lookout.set(f.pos.x, f.pos.y + 420, f.pos.z);
  } else if (theme.place === 'clouds') {
    const city = own?.city ?? CLOUD_CITY, { islands = [] } = city, sphere = own?.sphere ?? { x: center.x, z: center.y, radius: SPHERE }, span = bounds.getSize(new THREE.Vector2()), clouds = new CloudSea(theme, track.ground, center, span.x + CLOUD_MARGIN, span.y + CLOUD_MARGIN);
    for (const { x, z, w, d } of islands) bounds.union(new THREE.Box2().setFromCenterAndSize(new THREE.Vector2(x, z), new THREE.Vector2(w, d)));
    ground = clouds.mesh;
    raiseCity(city, track.ground - SUNKEN);
    living.push(clouds, createSphereCity(name.toUpperCase(), sphere.x, track.ground + sphere.radius * SPHERE_LIFT, sphere.z, sphere.radius, track.ground));
    // El centro lo ocupa la esfera: se mira desde encima de la salida.
    track.sample(0, f);
    lookout.set(f.pos.x, f.pos.y + 500, f.pos.z);
  } else {
    const texture = groundTexture(theme.ground, theme.groundLine, theme.place !== 'desert');
    texture.repeat.setScalar((24 * size) / GROUND_SIZE);
    ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: texture }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(center.x, track.ground, center.y);
    group.add(ground);
    if (theme.place === 'desert') group.add(createDesertTown(theme, track.ground, line, bounds));
    else raiseCity(own?.city ?? (theme.place === 'city' ? METRO_CITY : theme.place === 'abyss' ? ABYSS_CITY : theme.place === 'arena' ? ARENA_CITY : DISTRICT_CITY), track.ground);
    if (theme.place === 'abyss') {
      living.push(new AbyssMist(theme, track.ground, center, size));
      track.sample(0, f);
      lookout.set(f.pos.x, f.pos.y + 420, f.pos.z);
    }
    if (theme.place === 'arena') {
      const { x, y, z } = centreOf(track), skyline = sky.getObjectByName(SKYLINE);
      core = new THREE.Vector3(x, y, z);
      living.push(createKillBox(track, landmarks, ARENA_TOWERS));
      if (skyline) living.push(sinkSkyline(skyline, track.ground));
      track.sample(0, f);
      lookout.set(f.pos.x, f.pos.y + 420, f.pos.z);
    }
  }
  // En una pista generada no se sabe qué hay en el centro: se mira desde encima de la salida.
  if (own) {
    track.sample(0, f);
    lookout.set(f.pos.x, f.pos.y + 420, f.pos.z);
  }
  if (theme.storm) living.push(createLightning());
  if (plan) {
    const monument = plan.raise(track, track.ground, heightAt);
    living.push(monument);
    const { contains } = monument, others = solid;
    if (contains) solid = (pos) => contains(pos) || (others?.(pos) ?? false);
  }
  for (const part of living) group.add(part.group);
  return { group, sky, ground, sea, lake, lookout, core, wayside, solid, animate: (seconds, camera) => { for (const part of living) part.animate(seconds, camera); } };
}
