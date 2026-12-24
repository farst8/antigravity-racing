import * as exact from '../math/exact';
import type { Random } from '../generator/courseCode';
import { between, chance, pick } from '../generator/courseCode';
import { clamp } from '../math/vec3';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import type { CanyonRocks } from './canyon';
import type { Arcology, CitySpec, Island } from './cityPlans';
import { ABYSS_CITY, CLOUD_CITY, DISTRICT_CITY, METRO_CITY, OCEAN_CITY } from './cityPlans';
import type { IcefieldPlan } from './icefield';
import type { Theme } from './palette';
import type { SeaPlan } from './seaLife';

/** Lo que rodea a una pista generada. En las hechas a mano está puesto a mano (cityPlans.ts, seaLife.ts, canyon.ts); aquí se busca sitio. */
export interface Surroundings {
  readonly city?: CitySpec;
  readonly sea?: SeaPlan;
  readonly rocks?: CanyonRocks;
  readonly ice?: IcefieldPlan;
  readonly sphere?: Sphere;
}

/** Dónde va la ciudad esférica de las nubes, y su radio. */
export interface Sphere { readonly x: number; readonly z: number; readonly radius: number }

const STEP = 250;
/** Superficie de las ciudades hechas a mano, con sus márgenes: el número de edificios va en proporción. */
const USUAL_AREA = 1.2e9;
const MARGIN = 7000;

interface Box { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number }
interface Spot { readonly x: number; readonly z: number }

/** La pista en planta, para medir huecos. */
class Ground {
  readonly box: Box;
  readonly points: ReadonlyArray<Spot & { readonly y: number }>;
  readonly center: Spot;

  constructor(readonly track: Track) {
    const f = createFrame(), points: Array<Spot & { y: number }> = [];
    for (let s = 0; s < track.length; s += STEP) {
      const { pos: { x, y, z } } = track.sample(s, f);
      points.push({ x, z, y: y - track.ground });
    }
    this.points = points;
    const xs = points.map((p) => p.x), zs = points.map((p) => p.z);
    this.box = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    this.center = { x: (this.box.x0 + this.box.x1) / 2, z: (this.box.z0 + this.box.z1) / 2 };
  }

  get area(): number { return (this.box.x1 - this.box.x0 + 2 * MARGIN) * (this.box.z1 - this.box.z0 + 2 * MARGIN); }

  /** Distancia de la pista a un rectángulo de esos semilados; con ceros, a un punto. */
  gap(x: number, z: number, w = 0, d = 0): number {
    let least = Infinity;
    for (const p of this.points) least = Math.min(least, exact.hypot(Math.max(0, Math.abs(p.x - x) - w), Math.max(0, Math.abs(p.z - z) - d)));
    return least;
  }

  /** Un punto cualquiera de la caja de la pista, con ese margen alrededor. */
  anywhere(random: Random, margin: number): Spot {
    const { x0, x1, z0, z1 } = this.box;
    return { x: between(random, x0 - margin, x1 + margin), z: between(random, z0 - margin, z1 + margin) };
  }

  /** El primero que cumpla, o nada. */
  find(random: Random, margin: number, fits: (spot: Spot) => boolean, tries = 400): Spot | null {
    for (let i = 0; i < tries; i++) {
      const spot = this.anywhere(random, margin);
      if (fits(spot)) return spot;
    }
    return null;
  }
}

const apart = (a: Spot, b: Spot): number => exact.hypot(a.x - b.x, a.z - b.z);

/** Pirámides alrededor de la pista, en direcciones repartidas: cada una tan cerca como cabe viniendo desde lejos. */
function arcologiesAround(random: Random, ground: Ground, count: number, tall: number): Arcology[] {
  const { center, box } = ground, turn = random() * Math.PI * 2, far = exact.hypot(box.x1 - box.x0, box.z1 - box.z0) / 2 + 12000;
  return Array.from({ length: count }, (_, i) => {
    const base = between(random, 5400, 6800), a = turn + ((i + between(random, -0.22, 0.22)) / count) * Math.PI * 2, room = between(random, 1700, 3600);
    let r = far;
    while (r > 0 && ground.gap(center.x + exact.cos(a) * (r - 300), center.z + exact.sin(a) * (r - 300), base / 2, base / 2) > room) r -= 300;
    return { x: center.x + exact.cos(a) * r, z: center.z + exact.sin(a) * r, base, top: between(random, 1500, 1850), height: base * tall * between(random, 0.94, 1.06) };
  });
}

/** Tramos rectos por los que se llega sin nada que mirar: ahí van los hologramas, repartidos por la vuelta. */
function hologramsAlong(random: Random, track: Track, count: number): number[] {
  const f = createFrame();
  return Array.from({ length: count }, (_, i) => {
    for (let tries = 0; tries < 20; tries++) {
      const at = (i + between(random, 0.1, 0.9)) / count, { curvature, bend, basis } = track.sample(at * track.length, f);
      if (Math.abs(curvature) < 1 / 4000 && bend === 0 && basis.up.y > 0.8 && !track.isCovered(at * track.length)) return at;
    }
    return (i + 0.5) / count;
  });
}

type Route = SeaPlan['routes'][number];
/** Lo que queda libre a cada lado de una ruta de cargueros, y lo que levanta uno cargado, con su mástil. */
const SHIPPING = { aside: 420, hull: 330, mast: 540, lanes: 2600 } as const;
/** ¿Pasa la ruta a menos de `room` de ese rectángulo? */
const crossesRoute = (routes: readonly Route[], { x, z, w, d }: Island, room: number): boolean =>
  routes.some(({ alongX, at }) => Math.abs((alongX ? z : x) - at) < (alongX ? d : w) / 2 + room);
/** El zócalo de una pirámide (islands.ts). */
const plinth = ({ x, z, base }: Arcology): Island => ({ x, z, w: base + 700, d: base + 700 });

/** Rutas de los cargueros: navegan en línea recta sin chocar con las pirámides, y solo cruzan la pista por donde pasa alta. */
function routesAcross(random: Random, ground: Ground, arcologies: readonly Arcology[]): Route[] {
  const routes: Route[] = [];
  for (let tries = 0; tries < 300 && routes.length < 5; tries++) {
    const alongX = chance(random, 0.5), spot = ground.anywhere(random, 6000), at = alongX ? spot.z : spot.x;
    const route: Route = { alongX, at, start: between(random, 0.35, 0.7), speed: (chance(random, 0.5) ? 1 : -1) * between(random, 60, 95) };
    if (arcologies.some((a) => crossesRoute([route], plinth(a), SHIPPING.aside)) || routes.some((r) => r.alongX === alongX && Math.abs(r.at - at) < SHIPPING.lanes)) continue;
    if (ground.points.some(({ x, z, y }) => Math.abs((alongX ? z : x) - at) < SHIPPING.hull && y < SHIPPING.mast)) continue;
    routes.push(route);
  }
  return routes;
}

/** Islas donde levantar la ciudad en mitad del mar, dentro y fuera de la pista. Primero las más grandes. */
function islandsAround(random: Random, ground: Ground, arcologies: readonly Arcology[], routes: readonly Route[]): Island[] {
  const islands: Island[] = [], quay = 330, channel = 1100;
  const free = ({ x, z }: Spot, w: number, d: number): boolean =>
    islands.every((i) => Math.abs(i.x - x) > (i.w + w) / 2 + channel || Math.abs(i.z - z) > (i.d + d) / 2 + channel)
    && arcologies.every((a) => Math.max(Math.abs(a.x - x) - w / 2, Math.abs(a.z - z) - d / 2) > a.base / 2 + 350 + channel)
    && !crossesRoute(routes, { x, z, w, d }, SHIPPING.aside) && ground.gap(x, z, w / 2, d / 2) > quay;
  for (const scale of [1, 1, 0.86, 0.86, 0.72, 0.72, 0.58, 0.5]) {
    if (islands.length >= 6) break;
    const long = scale * between(random, 8200, 10600), short = scale * between(random, 4000, 5600), alongX = chance(random, 0.5), w = alongX ? long : short, d = alongX ? short : long;
    const spot = ground.find(random, 4500, (p) => free(p, w, d), 260);
    if (spot) islands.push({ ...spot, w, d });
  }
  return islands;
}

/** A qué distancia de la pista van las cosas del mar. */
const SEA_ROOM = { lighthouse: [760, 2400], rig: [1500, 4600], mill: 1300, whale: 900 } as const;

function seaAround(random: Random, ground: Ground, { islands = [], arcologies }: CitySpec, routes: readonly Route[]): SeaPlan {
  const land = [...islands, ...arcologies.map(plinth)], taken: Spot[] = [];
  const ashore = ({ x, z }: Spot, room: number): boolean => land.some((i) => Math.abs(x - i.x) < i.w / 2 + room && Math.abs(z - i.z) < i.d / 2 + room);
  const scatter = (count: number, [near, far]: readonly [number, number], spacing: number): Array<readonly [number, number]> => {
    const out: Array<readonly [number, number]> = [];
    for (let i = 0; i < count; i++) {
      const spot = ground.find(random, far, (p) => {
        if (ashore(p, 420) || crossesRoute(routes, { ...p, w: 0, d: 0 }, 1150) || taken.some((q) => apart(p, q) < spacing)) return false;
        const gap = ground.gap(p.x, p.z);
        return gap > near && gap < far;
      });
      if (!spot) continue;
      taken.push(spot);
      out.push([spot.x, spot.z]);
    }
    return out;
  };
  const lighthouses = scatter(3, SEA_ROOM.lighthouse, 5200), rigs = scatter(4, SEA_ROOM.rig, 4200);

  // El parque eólico, entero: si no cabe el grande, se prueba con menos molinos.
  let windFarm: SeaPlan['windFarm'] = { x: 0, z: 0, dx: 2300, dz: 1700, columns: 0, rows: 0 };
  for (const [columns, rows] of [[6, 3], [5, 2], [4, 2], [3, 1], [2, 1]] as const) {
    const { dx, dz } = windFarm, w = (columns - 1) * dx + (rows > 1 ? dx / 2 : 0) + 300, d = (rows - 1) * dz + 300;
    const clear = ({ x, z }: Spot): boolean => ground.gap(x, z, w / 2, d / 2) > SEA_ROOM.mill && !land.some((i) => Math.abs(x - i.x) < (i.w + w) / 2 + 900 && Math.abs(z - i.z) < (i.d + d) / 2 + 900)
      && !taken.some((q) => Math.abs(x - q.x) < w / 2 + 1500 && Math.abs(z - q.z) < d / 2 + 1500) && !crossesRoute(routes, { x, z, w, d }, 1000);
    const spot = ground.find(random, 7500, clear, 260);
    if (!spot) continue;
    windFarm = { x: spot.x - w / 2 + 150, z: spot.z - d / 2 + 150, dx, dz, columns, rows };
    break;
  }

  // La ballena nada en el aire: basta con que no se meta en la pista ni en las torres.
  const swims = (radius: number, far: number) => (p: Spot): boolean => !ashore(p, radius + 500) && ground.gap(p.x, p.z) > radius + SEA_ROOM.whale && ground.gap(p.x, p.z) < radius + far;
  const pool = ground.find(random, 5000, swims(2100, 3200)) ?? ground.find(random, 6000, swims(1600, 6000)) ?? { x: ground.box.x1 + 5200, z: ground.center.z };
  return { lighthouses, rigs, windFarm, routes, whale: { ...pool, radius: ground.gap(pool.x, pool.z) > 3000 ? 2100 : 1600, height: 1500 } };
}

/** Lo que hay que dejar libre alrededor de un arco de roca: detrás y delante de un salto, y a los lados de lo que no es carretera llana. */
const ARCH = { count: 8, spacing: 3600, before: 2600, flight: 7000, slope: 0.055, start: 2600, other: 1500 } as const;
const GORGE = { count: 7, spacing: 5200, reach: [1100, 1500], squeeze: [0.8, 1.4] } as const;

function rocksAlong(random: Random, ground: Ground): CanyonRocks {
  const { track, points } = ground, { length: L, zones } = track, f = createFrame();
  const calm = (s: number): boolean => {
    if (s < ARCH.start || s > L - ARCH.start || track.isLoop(s)) return false;
    if (zones.jumps.some(({ start, lip }) => track.wrap(s - start + ARCH.before) < lip - start + ARCH.before + ARCH.flight)) return false;
    if (zones.tunnels.some((t) => track.wrap(s - t.start + 900) < t.length + 1800) || zones.open.some((o) => track.wrap(s - o.start + 500) < o.length + 1000)) return false;
    for (let d = -1500; d <= 500; d += 250) {
      const { bend, basis } = track.sample(track.wrap(s + d), f);
      if (bend !== 0 || Math.abs(basis.forward.y) > ARCH.slope || basis.up.y < 0.9) return false;
    }
    // Otro tramo que pase cerca, por encima o al lado, se encontraría con el arco.
    const { pos: { x, z } } = track.sample(s, f), here = Math.round(s / STEP), n = points.length;
    return points.every((p, i) => { const away = Math.abs(i - here); return Math.min(away, n - away) * STEP < ARCH.other * 1.7 || exact.hypot(p.x - x, p.z - z) > ARCH.other; });
  };
  const scatter = (count: number, spacing: number, fits: (s: number) => boolean): number[] => {
    const out: number[] = [];
    for (let tries = 0; tries < 500 && out.length < count; tries++) {
      const s = random() * L;
      if (fits(s) && out.every((o) => Math.min(track.wrap(s - o), track.wrap(o - s)) > spacing)) out.push(s);
    }
    return out.sort((a, b) => a - b).map((s) => s / L);
  };
  return {
    arches: scatter(ARCH.count, ARCH.spacing, calm),
    gorges: scatter(GORGE.count, GORGE.spacing, (s) => !track.isLoop(s)).map((at) => [at, between(random, ...GORGE.reach), between(random, ...GORGE.squeeze)] as const),
  };
}

/** Campamentos, agujas y montañas de un glaciar: lo que ocupa cada cosa y lo que se deja hasta la pista. */
const ICE = { camp: [1150, 1000, 420], crystals: [430, 780], crystalRoom: [500, 2300], mountain: [900, 2100], mountainRoom: 1100, spacing: 2600 } as const;

function iceAround(random: Random, ground: Ground): IcefieldPlan {
  const scale = clamp(ground.track.length / 80000, 0.6, 2), taken: Array<Spot & { readonly radius: number }> = [], free = (p: Spot, radius: number): boolean => taken.every((q) => apart(p, q) > radius + q.radius + 300);
  const scatter = (count: number, margin: number, radius: () => number, fits: (p: Spot, radius: number) => boolean): Array<Spot & { readonly radius: number }> => {
    const out: Array<Spot & { readonly radius: number }> = [];
    for (let i = 0; i < count; i++) {
      const r = radius(), spot = ground.find(random, margin, (p) => free(p, r) && fits(p, r), 200);
      if (!spot) continue;
      const one = { ...spot, radius: r };
      taken.push(one);
      out.push(one);
    }
    return out;
  };
  const [w, d, aside] = ICE.camp, [near, far] = ICE.crystalRoom;
  const camps = scatter(Math.round(6 * scale), 4500, () => 1500, ({ x, z }) => { const gap = ground.gap(x, z, w, d); return gap > aside && gap < 4200; });
  const crystals = scatter(Math.round(15 * scale), 3000, () => between(random, ...ICE.crystals), ({ x, z }, r) => { const gap = ground.gap(x, z); return gap > r * 1.4 + near && gap < r + far; });
  const mountains = scatter(Math.round(12 * scale), 6500, () => between(random, ...ICE.mountain), ({ x, z }, r) => ground.gap(x, z) > r * 1.4 + ICE.mountainRoom);
  return { camps: camps.map(({ x, z }) => [x, z, random() * Math.PI * 2] as const), crystals: crystals.map((c) => ({ ...c, tall: c.radius * between(random, 1.9, 3.3) })), mountains };
}

/** Lo que ocupa la esfera con los aros de tráfico que le dan vueltas, y lo que se deja hasta la pista. */
const SPHERE = { sizes: [2050, 1750, 1450, 1200], around: 1.5, room: 350, far: 5200 } as const;

/** La ciudad esférica, dentro de la vuelta si cabe y, si no, justo al lado. La más grande que se pueda. */
function sphereIn(random: Random, ground: Ground, arcologies: readonly Arcology[]): Sphere {
  for (const margin of [0, 6000]) for (const radius of SPHERE.sizes) {
    const wide = radius * SPHERE.around, near = wide + SPHERE.room;
    const spot = ground.find(random, margin, (p) => { const gap = ground.gap(p.x, p.z); return gap > near && gap < near + SPHERE.far && arcologies.every((a) => apart(a, p) > a.base * 0.7 + wide); }, 300);
    if (spot) return { ...spot, radius };
  }
  const [radius] = SPHERE.sizes, { box, center } = ground;
  return { x: center.x, z: box.z0 - 30000, radius };
}

const CITIES: Partial<Record<Theme['place'], { readonly like: CitySpec; readonly arcologies: number; readonly tall: number }>> = {
  city: { like: METRO_CITY, arcologies: 3, tall: 0.8 }, district: { like: DISTRICT_CITY, arcologies: 3, tall: 0.82 },
  clouds: { like: CLOUD_CITY, arcologies: 3, tall: 0.85 },
  ocean: { like: OCEAN_CITY, arcologies: 3, tall: 0.85 }, abyss: { like: ABYSS_CITY, arcologies: 4, tall: 1.05 },
};

/** Coloca el decorado alrededor de una pista generada. @param random azar sacado de su código: el mismo sitio, siempre igual */
export function surround(track: Track, place: Theme['place'], random: Random): Surroundings {
  const ground = new Ground(track);
  if (place === 'canyon') return { rocks: rocksAlong(random, ground) };
  if (place === 'glacier') return { ice: iceAround(random, ground) };
  const kind = CITIES[place];
  if (!kind) return {};
  const { like, tall } = kind, scale = clamp(ground.area / USUAL_AREA, 0.7, 1.9), arcologies = arcologiesAround(random, ground, kind.arcologies, tall);
  const routes = place === 'ocean' ? routesAcross(random, ground, arcologies) : [], sphere = place === 'clouds' ? sphereIn(random, ground, arcologies) : undefined;
  // Donde está la esfera no asoman torres: para buscar sitio a la ciudad, cuenta como una pirámide más.
  const landmarks = sphere ? [...arcologies, { x: sphere.x, z: sphere.z, base: sphere.radius * SPHERE.around * 2, top: 0, height: 0 }] : arcologies;
  const city: CitySpec = {
    ...like, buildings: Math.round(like.buildings * scale), infill: Math.round(like.infill * scale), arcologies, holograms: hologramsAlong(random, track, pick(random, [5, 6])), airship: { ...ground.anywhere(random, -3500), radius: between(random, 2600, 4400) },
    islands: like.islands && islandsAround(random, ground, landmarks, routes),
  };
  return place === 'ocean' ? { city, sea: seaAround(random, ground, city, routes) } : { city, sphere };
}
