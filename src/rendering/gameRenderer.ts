import * as THREE from 'three';
import type { CameraPose } from '../camera/chaseCamera';
import { createPose } from '../camera/chaseCamera';
import type { Lens } from '../camera/lens';
import { lensOf } from '../camera/lens';
import type { Course } from '../game/courses';
import { randomOf } from '../generator/courseCode';
import type { FrameLoad } from '../game/frameLog';
import { Vec3, lerp } from '../math/vec3';
import { nearest } from './nearest';
import type { Vehicle } from '../physics/vehicle';
import type { RaceView } from '../race/race';
import { LAPS } from '../race/race';
import type { Landmark } from '../track/landmarks';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import { installAtmosphere } from './atmosphere';
import { classicTheme } from './classic/look';
import { createClassicTrack } from './classic/road';
import { createClassicScenery } from './classic/scenery';
import { Effects } from './effects';
import { Cockpit } from './cockpit';
import { QualityKeeper } from './quality';
import { captureCity } from './reflections';
import { lakeMirrorMaterial, seaMirrorMaterial, wetRoadMaterial } from './wetRoad';
import { Wrecks } from './wrecks';
import type { Scenery } from './scenery';
import { createScenery } from './scenery';
import { surround } from './surroundings';
import type { ShipLook } from './shipModel';
import { ShipShadows, ShipView, glowEmbers, reflectOnHulls } from './shipView';
import type { TrackView } from './trackView';
import { createTrackView } from './trackView';
import type { ZonesView } from './zonesView';
import { createZonesView } from './zonesView';
import { Stage } from './stage';
import { StartScreen } from './startScreen';
import { GhostView } from './ghostView';

/** Puntos de la vuelta que se dibujan al cargar, cuántos seguidos y tiempo máximo que se les dedica. */
const PREVIEW_VIEWS = 48;
const PREVIEW_RUN = 6;
const PREVIEW_BUDGET_MS = 1500;

/**
 * La escena se dibuja en una imagen aparte, así que el lienzo no necesita profundidad, suavizado ni
 * transparencia: pedirlos solo daría trabajo de más al navegador.
 */
function createRenderer(): THREE.WebGLRenderer {
  const canvas = document.createElement('canvas');
  canvas.style.display = 'block';
  const context = canvas.getContext('webgl2', { alpha: false, depth: false, stencil: false, antialias: false, powerPreference: 'high-performance' });
  return new THREE.WebGLRenderer({ canvas, context: context ?? undefined, powerPreference: 'high-performance' });
}

/** Suelta de la tarjeta gráfica todo lo que cuelga de una escena: mallas, materiales y las imágenes que usan. */
function release(root: THREE.Object3D): void {
  const free = (thing: unknown): void => { if (thing instanceof THREE.Texture || thing instanceof THREE.Material || thing instanceof THREE.BufferGeometry) thing.dispose(); };
  root.traverse((object) => {
    const { geometry, material } = object as THREE.Mesh;
    free(geometry);
    for (const one of [material].flat()) {
      if (!one) continue;
      for (const value of Object.values(one)) free(value);
      if (one instanceof THREE.ShaderMaterial) for (const { value } of Object.values(one.uniforms)) free(value);
      free(one);
    }
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
}

/** Bruma normal: dónde empieza y dónde lo tapa todo. */
const CLEAR_AIR = [5000, 19000] as const;
/** De dónde viene la luz del cielo. */
const SKYLIGHT = new THREE.Vector3(0.4, 1, 0.55);

/** Más arriba, quien revienta no ha llegado al agua: se ha estrellado contra un edificio. */
const SPLASH_HEIGHT = 60;

export class GameRenderer {
  readonly effects: Effects;
  readonly startScreen = new StartScreen();
  readonly ghost = new GhostView();
  private readonly course: Track;
  private readonly looks: ShipLook[];
  private readonly ships: readonly ShipView[];
  private readonly shadows: ShipShadows;
  private readonly wrecks: Wrecks;
  private readonly cockpit: Cockpit;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly stage: Stage;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(75, 1, 4, 24000);
  private readonly track: TrackView;
  private readonly scenery: Scenery;
  private readonly zones: ZonesView;
  /** Cámara de cada jugador en el paso anterior, y desde dónde mira en este dibujo. */
  private readonly previous = [createPose(), createPose()];
  private readonly eyes = [new Vec3(), new Vec3()];
  /** Cámaras en uso. */
  private views = 1;
  /** A pantalla partida, un jugador arriba y otro abajo en vez de a los lados. */
  stacked = false;
  private readonly target = new Vec3();
  private readonly up = new Vec3();
  private readonly still = new Vec3();
  private readonly frame = createFrame();
  private readonly keeper = new QualityKeeper();
  /** El jugador quiere los reflejos completos. */
  private wantsMirror = true;
  private readonly gpu: string;

  /** Edificios de la ciudad contra los que una nave puede estrellarse. */
  get obstacles(): Scenery['solid'] { return this.scenery.solid; }
  /** Dónde cruza la pista una cascada, en distancia desde la meta. */
  get veils(): readonly number[] { return this.scenery.wayside?.veils ?? []; }

  constructor(container: HTMLElement, { track, name, theme: own, look: classic, seed, monument, laps = LAPS }: Course, landmarks: readonly Landmark[], looks: readonly ShipLook[]) {
    const theme = classic ? classicTheme(classic) : own;
    this.course = track;
    installAtmosphere(theme, track.ground);
    this.looks = [...looks];
    this.effects = new Effects(this.looks, theme.dust);
    this.ships = looks.map((look) => new ShipView(look));
    this.wrecks = new Wrecks(track, this.looks);
    this.shadows = new ShipShadows([...this.ships.map((ship) => ship.shadow), ...this.wrecks.shadows]);
    this.renderer = createRenderer();
    this.stage = new Stage(this.renderer);
    container.appendChild(this.renderer.domElement);
    const gl = this.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 60);
    this.scene.fog = new THREE.Fog(theme.haze, ...(theme.air ?? CLEAR_AIR));
    this.scenery = classic ? createClassicScenery(track, classic) : createScenery(track, name, theme, landmarks, seed ? surround(track, theme.place, randomOf(seed, 'scenery')) : undefined, monument);
    const { core } = this.scenery;
    // Con un foco en medio de la pista, la luz llega a todas partes igual de fuerte: del suelo al techo.
    const sun = core ? new THREE.PointLight(theme.sun, theme.keyLight, 0, 0) : new THREE.DirectionalLight(theme.sun, theme.keyLight);
    sun.position.copy(core ?? SKYLIGHT);
    // El sol bajo entra de lado, algo más alto que el que se ve para que no deje a oscuras lo que está tumbado.
    if (theme.dusk) sun.position.set(theme.dusk.sun[0], 0.42, theme.dusk.sun[2]);
    this.scene.add(sun, new THREE.HemisphereLight(theme.ambientTop, theme.ambientGround, theme.ambient));
    this.zones = createZonesView(track);
    this.track = classic ? createClassicTrack(track, name, classic) : createTrackView(track, name, theme, landmarks, laps);
    if (theme.smog) this.addReflections();
    this.scene.add(this.scenery.group, this.track.group, this.zones.group, this.effects.group);
    for (const ship of this.ships) this.scene.add(ship.group);
    this.cockpit = new Cockpit(this.looks[0]);
    this.scene.add(this.shadows, this.wrecks.group, this.cockpit.group, this.startScreen.group, this.ghost.mesh);
    this.sortLayers();
    window.addEventListener('resize', this.resize);
    this.resize();
  }

  /** Guarda la ciudad en un mapa de entorno, que reflejan el asfalto mojado, el mar y los cascos. */
  private addReflections(): void {
    this.scenery.animate(0, this.camera);
    this.scene.add(this.scenery.group);
    this.scenery.sky.position.copy(this.scenery.lookout);
    const city = captureCity(this.renderer, this.scene, this.scenery.sky.position);
    const { sea, lake } = this.scenery, wet = wetRoadMaterial(this.stage.mirror, city);
    const cover = (geometry: THREE.BufferGeometry, material: THREE.Material): void => {
      const sheet = new THREE.Mesh(geometry, material);
      sheet.matrixAutoUpdate = false;
      this.stage.wet.add(sheet);
    };
    if (sea) cover(sea.mesh.geometry, seaMirrorMaterial(this.stage.mirror, city, sea.swell));
    if (lake) cover(lake.mesh.geometry, lakeMirrorMaterial(this.stage.mirror, city, lake.ice));
    for (const geometry of this.track.surface) cover(geometry, wet);
    reflectOnHulls(city);
  }

  /**
   * Orden de lo opaco, de lo que suele estar delante a lo que suele quedar tapado: así la gráfica descarta los
   * píxeles ocultos en vez de pintarlos varias veces. La imagen no cambia.
   */
  private sortLayers(): void {
    const layer = (root: THREE.Object3D, order: number): void => root.traverse((o) => {
      const { material } = o as THREE.Mesh;
      if (material && !Array.isArray(material) && !material.transparent) o.renderOrder = order;
    });
    layer(this.scenery.group, 3);
    layer(this.track.group, 1);
    layer(this.zones.group, 1);
    this.scenery.ground.renderOrder = 4;
    layer(this.scenery.sky, 5);
  }

  /** Falso: el asfalto solo devuelve el resplandor de la ciudad, y la tarjeta gráfica trabaja menos. */
  set fullReflections(full: boolean) {
    this.wantsMirror = full;
    this.stage.mirror.follow.value = full && this.keeper.now.mirror ? 1 : 0;
  }

  /** Nivel gráfico elegido en un teléfono (game/settings.ts, GRAPHICS). */
  set graphics(choice: number) { if (this.keeper.choose(choice)) this.resize(); }

  /** Lo que costó el último fotograma dibujado. */
  get load(): FrameLoad {
    const { info, domElement } = this.renderer;
    return { draws: this.stage.draws, gpu: this.stage.gpuMs, programs: info.programs?.length ?? 0, height: domElement.height };
  }

  /** Tarjeta gráfica y tamaño real de imagen, para el medidor. */
  get description(): string {
    const { width, height } = this.renderer.domElement;
    const { samples } = this.keeper.now;
    return `${this.gpu}, ${width}×${height}${this.keeper.handheld ? `, ${samples} samples, ${this.stage.mirror.follow.value ? 'full' : 'soft'} reflections` : ''}`;
  }

  /** Tamaño de todas las naves respecto al de siempre. */
  set shipSize(size: number) {
    if (size === this.ghost.size) return;
    this.ghost.size = size;
    this.looks.forEach((look, i) => this.setLook(i, look));
  }

  setLook(ship: number, { ship: design, livery }: ShipLook): void {
    const look: ShipLook = { ship: design, livery, size: this.ghost.size };
    this.looks[ship] = look;
    this.ships[ship].setLook(look);
    this.effects.refresh(ship);
    if (ship === 0) this.cockpit.setLook(look);
  }

  /** Naves que corren, las demás no se dibujan, y cuántas de ellas llevan los jugadores. */
  setField(ships: number, players: number): void {
    for (const ship of this.ships.slice(ships)) ship.group.visible = ship.shadow.visible = false;
    this.effects.setPlayers(players);
  }

  /** Guarda el estado anterior de las naves; se llama justo antes de cada paso. */
  capture(vehicles: readonly Vehicle[]): void { vehicles.forEach((v, i) => this.ships[i].capture(v)); }

  /** Lo mismo con la cámara de un jugador. */
  captureView(view: number, pose: CameraPose): void {
    const previous = this.previous[view];
    previous.eye.copy(pose.eye);
    previous.target.copy(pose.target);
    previous.up.copy(pose.up);
    previous.fov = pose.fov;
  }

  /**
   * Dibuja una vez todo lo que existe, visible o no, y después recorre la vuelta entera con una explosión
   * en marcha. Sin esto la tarjeta gráfica prepara cada tramo de pista y cada efecto la primera vez que
   * aparece, y se nota como un tirón. Se detiene cada poco para que quien espera vea avanzar la carga.
   */
  *warmUp(race: RaceView, poses: readonly CameraPose[]): Generator<void> {
    const vehicles = race.ships;
    this.wrecks.prepare();
    this.draw(race, poses, 1);
    this.cockpit.draw(this.camera, race, poses[0].fov, 0);
    const changed: Array<{ readonly object: THREE.Object3D; readonly visible: boolean; readonly culled: boolean }> = [];
    this.scene.traverse((object) => {
      changed.push({ object, visible: object.visible, culled: object.frustumCulled });
      object.visible = true;
      object.frustumCulled = false;
    });
    this.stage.paint(this.scene, this.camera);
    for (const { object, visible, culled } of changed) {
      object.visible = visible;
      object.frustumCulled = culled;
    }
    yield;
    yield* this.previewLap(vehicles);
  }

  private *previewLap(vehicles: readonly Vehicle[]): Generator<void> {
    const { camera, renderer, frame } = this, gl = renderer.getContext(), pixel = new Uint8Array(4), start = performance.now();
    const [player] = vehicles;
    this.effects.explode(player.pos, this.still, 0);
    this.effects.contact(player.pos, this.still, 1, true);
    this.effects.step(vehicles, [player.pos]);
    for (let i = 0; i < PREVIEW_VIEWS && performance.now() - start < PREVIEW_BUDGET_MS; i++) {
      const s = (i / PREVIEW_VIEWS) * this.course.length;
      this.course.sample(s, frame);
      const { pos, basis: { up } } = frame;
      camera.up.set(up.x, up.y, up.z);
      camera.position.set(pos.x + up.x * 60, pos.y + up.y * 60, pos.z + up.z * 60);
      this.course.sample(s + 260, frame);
      camera.lookAt(frame.pos.x, frame.pos.y, frame.pos.z);
      this.scenery.sky.position.copy(camera.position);
      camera.updateMatrixWorld();
      this.effects.draw(camera, vehicles, this.ships, 1);
      this.stage.paint(this.scene, camera);
      // Leer un píxel obliga a que la tarjeta termine de verdad.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      if (i % PREVIEW_RUN === PREVIEW_RUN - 1) yield;
    }
    this.effects.clear();
  }

  /** Animaciones a paso fijo. @param steers mando de cada jugador; las demás naves se inclinan según su giro */
  step(vehicles: readonly Vehicle[], steers: readonly number[]): void {
    const eyes = this.eyes.slice(0, this.views);
    vehicles.forEach((v, i) => this.ships[i].step(v, steers[i] ?? v.turnLoad));
    this.effects.step(vehicles, eyes);
    this.scenery.wayside?.step(vehicles, eyes, this.effects);
    this.wrecks.step(this.effects, eyes);
  }

  /**
   * Un paso de la pantalla de la salida.
   * @param left pasos que faltan para salir, negativos después; @param poses cámara de persecución de cada jugador, para encuadrarla en su vista
   */
  stepStartScreen(left: number, poses: readonly CameraPose[]): void { this.startScreen.step(left, poses, this.stage.split(poses.length, this.stacked)); }

  /** Explosión final de una nave. Si no ha caído al vacío, quedan sus restos en la pista. */
  destroy(ship: number, v: Vehicle, vel: Vec3, scale: number): void {
    const { up } = v.surface.basis, grounded = v.status === 'destroyed';
    if (grounded) this.wrecks.spawn(ship, v, this.ships[ship]);
    this.effects.explode(v.pos, vel, ship, scale, grounded ? { up, at: v.surface.pos } : undefined);
    if (!grounded && this.scenery.sea && v.pos.y < this.course.ground + SPLASH_HEIGHT) this.effects.splash(v.pos);
  }

  /** Una nave que se había dado por perdida sigue en la carrera. */
  restore(ship: number): void { this.wrecks.remove(ship); }

  /** Lo que se ha apartado cada nave de donde se la estaba viendo: su dibujo va hasta allí poco a poco, sin salto. */
  shift(drift: readonly Vec3[]): void { drift.forEach((away, i) => this.ships[i].shift(away)); }

  /** Restos de una nave, para que la cámara los siga. */
  wreckOf(ship: number): ReturnType<Wrecks['hullOf']> { return this.wrecks.hullOf(ship); }

  /** Borra efectos y restos al empezar de nuevo. */
  clear(): void {
    this.effects.clear();
    this.scenery.wayside?.clear();
    this.wrecks.clear();
    this.wrecks.prepare();
  }

  /** Baja el detalle si el equipo no llega de forma sostenida. @param work lo que ha tardado el juego en preparar el fotograma, en ms */
  adaptResolution(frameMs: number, work: number): void { if (this.keeper.note(frameMs, work)) this.resize(); }

  /** @param poses cámara de cada jugador, de izquierda a derecha o de arriba abajo; @param t fracción entre el paso anterior (0) y el actual (1) */
  draw(race: RaceView, poses: readonly CameraPose[], t: number): void {
    const { camera, stage, eyes, ships } = this, vehicles = race.ships, seconds = performance.now() / 1000;
    this.views = poses.length;
    camera.aspect = stage.split(poses.length, this.stacked);
    poses.forEach((pose, k) => eyes[k].lerpVectors(this.previous[k].eye, pose.eye, t));
    const seen = eyes.slice(0, poses.length);
    vehicles.forEach((v, i) => ships[i].draw(v, t, nearest(v.pos, seen)));
    this.ghost.draw(race, t, ships[0].pos, eyes[0], seconds);
    this.track.animate(seconds);
    this.zones.animate(seconds);
    this.scenery.wayside?.draw(seen, t);
    glowEmbers(seconds);
    stage.begin();
    poses.forEach((pose, k) => {
      const previous = this.previous[k], { x, y, z } = eyes[k], fov = lerp(previous.fov, pose.fov, t);
      this.target.lerpVectors(previous.target, pose.target, t);
      this.up.lerpVectors(previous.up, pose.up, t);
      camera.position.set(x, y, z);
      camera.up.set(this.up.x, this.up.y, this.up.z);
      camera.lookAt(this.target.x, this.target.y, this.target.z);
      this.project(lensOf(fov, camera.aspect, pose));
      this.cockpit.group.visible = pose.cockpit;
      if (pose.cockpit) this.cockpit.draw(camera, race, fov, seconds);
      vehicles.forEach((_, i) => ships[i].reveal(i !== k || !pose.cockpit));
      this.shadows.update();
      this.scenery.sky.position.copy(camera.position);
      this.scenery.animate(seconds, camera);
      this.startScreen.draw(camera, t, k);
      this.effects.draw(camera, vehicles, ships, t);
      this.wrecks.draw(camera.position, t);
      stage.paint(this.scene, camera, k);
    });
    stage.end();
  }

  private project({ tanY, shift }: Lens): void {
    const { camera } = this;
    camera.fov = (Math.atan(tanY) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9] += shift;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  private readonly resize = (): void => {
    this.renderer.setPixelRatio(this.keeper.ratio(window.devicePixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.stage.samples = this.keeper.now.samples;
    this.stage.resize();
    this.fullReflections = this.wantsMirror;
  };

  /**
   * Se deja esta pista. Lo que comparten todas, como las mallas de las naves, también se suelta aquí: quien lo use después lo
   * vuelve a subir a su propia tarjeta. Sin esto cada pista visitada se quedaría en la memoria.
   */
  dispose(): void {
    window.removeEventListener('resize', this.resize);
    reflectOnHulls(null);
    release(this.scene);
    release(this.stage.wet);
    this.stage.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
