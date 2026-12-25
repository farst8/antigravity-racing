import type { GameAudio } from '../audio/gameAudio';
import { VIEW_NAMES } from '../camera/chaseCamera';
import { INTRO_STEPS } from '../camera/showCamera';
import { Hud } from '../hud/hud';
import type { Outcome } from '../hud/screens';
import type { Signs } from '../hud/signs';
import { ordinal } from '../hud/signs';
import type { Status } from '../hud/status';
import type { PadState } from '../hud/touchPad';
import type { DriveInput } from '../input/driveInput';
import { neutralInput } from '../input/driveInput';
import type { Hands } from '../input/hands';
import type { InputManager } from '../input/inputManager';
import type { Dice } from '../math/random';
import { rollDice } from '../math/random';
import type { Link } from '../net/link';
import { NetRace } from '../net/netRace';
import type { Match } from '../net/room';
import { Wire } from '../net/wire';
import { computeStats } from '../physics/machine';
import type { Rules } from '../physics/rules';
import { RULES } from '../physics/rules';
import type { Vehicle } from '../physics/vehicle';
import type { Difficulty } from '../race/difficulty';
import { DIFFICULTIES, HUNTED } from '../race/difficulty';
import type { RaceEvent, RaceView } from '../race/race';
import { COUNTDOWN_STEPS, Race } from '../race/race';
import { RIVALS } from '../race/roster';
import { arrivalsOf } from '../race/standings';
import { GameRenderer } from '../rendering/gameRenderer';
import { ARRIVAL_STEPS, DEPARTURE, LIFT_OFF } from '../rendering/startScreen';
import { shipAt } from '../shipyard/fleet';
import type { Landmark } from '../track/landmarks';
import { placeLandmarks } from '../track/landmarks';
import type { Championship, TimedArrival } from './championship';
import { KOS_FOR_SPARE } from './championship';
import type { Course, CourseSpec } from './courses';
import { trackOf } from './courses';
import { FrameLog } from './frameLog';
import type { Ghost } from './ghost';
import { GhostRecorder } from './ghost';
import type { Marks } from './marks';
import { marksOf } from './marks';
import type { Plan } from './modes';
import type { BestTime } from './records';
import { fastest, formatGap, formatTime } from './records';
import { Seat } from './seat';
import type { Settings } from './settings';
import { saveSettings } from './settings';

/** intro: presentación de la parrilla · race: cuenta atrás y carrera · over: no queda ningún jugador en la pista. */
type Phase = 'intro' | 'race' | 'over';

/** Lo que la carrera comparte con los menús y dura más que una pista. */
export interface Desk {
  readonly input: InputManager;
  readonly hands: Hands;
  readonly audio: GameAudio;
  readonly settings: Settings;
  readonly status: Status;
  readonly signs: Signs;
  /** Conduce el piloto automático y no se guardan marcas. */
  readonly auto: boolean;
  /** Número de rivales. */
  readonly rivals: number;
}

/** Una carrera que se corre a la vez en el equipo de otro jugador. */
export interface Remote {
  readonly match: Match;
  readonly link: Link;
  /** Cómo se llama cada jugador, en el orden de la carrera. */
  readonly names: readonly string[];
  /** Ha llegado algo del otro. */
  readonly heard: () => void;
}

/** Tamaño de la explosión al fondo del vacío: se ve desde muy arriba (racer.c, Effects_SpawnFallExplosion). */
const FALL_EXPLOSION = 3.4;
/** Pasos desde el final en los que aún no vale adelantar la clasificación. */
const SKIP_FROM = 40;
/** La mitad de cada jugador, según el reparto elegido (settings.ts, SPLITS). */
const HALVES = [['left', 'right'], ['top', 'bottom']] as const;
/** La cabina ocupa toda la pantalla: a dos no se ofrece. */
const SHARED_VIEWS = VIEW_NAMES.length - 1;

/** Pasos de la cuenta atrás que se deja apagada la nave de quien lleva el gas automático. */
const WAKE_AFTER = 70;
/** Velocidad a la que se empieza una vuelta de prueba: hay sitio para acabar de coger la de la pista. */
const TRY_OUT_KMH = 700;

/** Deja que el navegador dibuje lo que se haya cambiado en la página antes de seguir con algo pesado. */
const breathe = (): Promise<void> => new Promise((done) => {
  // Con la ventana tapada no hay fotogramas, y quien juega a distancia puede estar en otra cosa mientras carga.
  const late = setTimeout(done, 250);
  requestAnimationFrame(() => {
    clearTimeout(late);
    setTimeout(done);
  });
});

/** Una pista cargada y lo que se corre en ella: simulación, cámaras, imagen y marcadores. Sirve para tantas carreras como se quiera. */
export class RaceSession {
  /** Ya no queda nada que ver de la carrera: toca la clasificación. */
  settled = false;
  /** Cómo estaba la carrera al terminar para el último jugador: lo que cuenta en el campeonato. Vacío hasta entonces. */
  arrivals: readonly TimedArrival[] = [];
  readonly frames = new FrameLog();
  private readonly renderer: GameRenderer;
  /** La carrera, tal como se ve desde aquí. */
  private race: RaceView;
  /** La simulación. Si se corre a la vez en otro equipo, solo la toca `online.net`. */
  private sim: Race;
  private online: { readonly match: Match; readonly net: NetRace; readonly wire: Wire } | null = null;
  /** El jugador está en otra cosa, con la carrera en marcha: su nave va sola. */
  distracted = false;
  private plan: Plan = { mode: 'race', players: 1 };
  /** El campeonato al que pertenece la carrera, si es de alguno. */
  private cup: Championship | null = null;
  /** Los puestos de los dos jugadores. El segundo solo se usa a pantalla partida. */
  private readonly seats: readonly Seat[];
  private readonly recorder = new GhostRecorder();
  /** Fantasma contra el que se corre esta vez: aunque se le gane, sigue siendo el mismo hasta empezar otra. */
  private chased: Ghost | null = null;
  private phase: Phase = 'race';
  private phaseSteps = 0;
  /** Mandos que estaban enchufados en el paso anterior. */
  private readonly plugged = [true, true];
  private readonly idleInput = neutralInput();

  private constructor(private readonly layer: HTMLElement, readonly course: Course, private readonly landmarks: readonly Landmark[], private readonly desk: Desk) {
    const { settings, rivals, signs, input, hands } = desk, [{ ship, livery }] = settings.pilots;
    this.renderer = new GameRenderer(layer, course, landmarks, [{ ship, livery }, ...RIVALS.slice(0, Math.max(1, rivals))]);
    this.race = this.sim = this.gather();
    this.seats = [0, 1].map((id) => new Seat(id, course.track, new Hud(layer, course.track, id, signs), this.renderer, () => (this.plan.players > 1 ? hands.of(id) : input.all)));
  }

  /**
   * Construye una pista entera. Tarda unos segundos, a trozos para que la pantalla de carga siga viva.
   * @param layer donde se ponen la imagen y los marcadores; @param progress avance, de 0 a 1
   */
  static async load(layer: HTMLElement, spec: CourseSpec, desk: Desk, progress: (done: number) => void): Promise<RaceSession> {
    progress(0.04);
    await breathe();
    const track = trackOf(spec);
    progress(0.12);
    await breathe();
    const session = new RaceSession(layer, { ...spec, track }, placeLandmarks(track), desk);
    let done = 0.45;
    progress(done);
    await breathe();
    session.prepare('race');
    const [{ chase }] = session.seats;
    chase.reset(session.race.ships[0]);
    session.cut();
    for (const _ of session.renderer.warmUp(session.race, [chase.pose])) {
      progress(done += (0.98 - done) * 0.3);
      await breathe();
    }
    progress(1);
    return session;
  }

  /** Suelta la pista entera, para cargar otra en su lugar. */
  dispose(): void {
    this.hangUp();
    for (const { hud } of this.seats) hud.dispose();
    this.renderer.dispose();
  }

  set visible(visible: boolean) { this.layer.hidden = !visible; }

  /** Corriendo, con el reloj en marcha. */
  get running(): boolean { return this.phase === 'race' && this.race.started; }
  get over(): boolean { return this.phase === 'over'; }

  /** Naves que llevan los jugadores de este equipo. */
  get ships(): readonly Vehicle[] { return this.race.ships.slice(0, this.plan.players); }

  /** Tarjeta gráfica y tamaño real de imagen, para el medidor. */
  get description(): string { return this.renderer.description; }
  /** @param work lo que ha tardado el juego en preparar el fotograma, en ms */
  adaptResolution(elapsed: number, work: number): void { this.renderer.adaptResolution(elapsed, work); }

  /** Qué mandos tocan en la pantalla de un teléfono: ninguno en la presentación, y al acabar un toque cuenta como seguir. @param gas si el gas lleva botón */
  touchPad(gas: boolean): PadState | null {
    if (this.phase === 'intro' || this.settled) return null;
    if (this.seats[0].over) return 'watch';
    const { boostUnlocked, boostKind } = this.race.ships[0];
    return { boost: boostKind === 'energy' ? 'on' : boostUnlocked ? 'ready' : 'locked', gas };
  }

  private get active(): readonly Seat[] { return this.seats.slice(0, this.plan.players); }

  /** Hay una carrera a distancia preparada o en marcha. */
  get matched(): boolean { return this.online !== null; }

  /** A qué ritmo debe pasar aquí el tiempo: algo más despacio si el otro equipo se está quedando atrás. */
  get tempo(): number { return this.online && this.phase !== 'intro' ? this.online.wire.tempo : 1; }

  /** Físicas elegidas para la próxima carrera. */
  private get rules(): Rules { return RULES[this.desk.settings.physics]; }
  /** Marcas de esta pista con las físicas con que se está corriendo. */
  private get marks(): Marks { return marksOf(this.course, this.race.rules); }

  /** Marca de la carrera entera que toca batir. */
  private get record(): BestTime { return this.marks.race(this.plan.mode, this.desk.settings.difficulty); }

  /** Death Race tiene la suya, y no se elige. */
  private get level(): Difficulty { return this.plan.mode === 'death' ? HUNTED : DIFFICULTIES[this.desk.settings.difficulty]; }

  /** Forma la carrera del plan: sus naves y nada más. @param match lo acordado con el otro equipo, si es una carrera a distancia; @param dice su azar */
  private gather(match?: Match, dice?: Dice): Race {
    const { course, renderer, plan: { mode, from }, desk: { settings, rivals } } = this, rules = match ? RULES[match.physics] : this.rules;
    const stats = match ? match.pilots.map(({ ship, engine }) => computeStats(shipAt(ship), engine)) : settings.pilots.slice(0, this.plan.players).map(({ ship, engines }) => computeStats(shipAt(ship), engines[ship]));
    const race = new Race(course.track, stats, match ? DIFFICULTIES[match.difficulty] : this.level, {
      rules, ...(dice ? { random: dice } : {}),
      rivals: mode === 'trial' || from !== undefined ? 0 : Math.max(0, rivals + 1 - stats.length), pace: course.pace, ...(course.laps && mode !== 'practice' && mode !== 'death' ? { laps: course.laps } : {}), endless: mode === 'practice' || mode === 'death', hunt: mode === 'death',
    });
    race.obstacles = renderer.obstacles;
    renderer.shipSize = rules.shipSize;
    renderer.setField(race.ships.length, race.players);
    return race;
  }

  /** Se va a jugar a esto en esta pista, con las naves y los ajustes que haya elegidos. @param remote la carrera se corre también en otro equipo, con lo que se haya acordado */
  begin(plan: Plan, cup: Championship | null = null, remote: Remote | null = null): void {
    const { audio } = this.desk;
    this.hangUp();
    this.cup = cup;
    const { mode, players, from } = this.plan;
    const same = !remote && this.race === this.sim && plan.mode === mode && plan.players === players && (plan.from === undefined) === (from === undefined) && this.race.rules === this.rules;
    this.plan = plan;
    if (remote) this.connect(remote);
    else if (!same) this.race = this.sim = this.gather();
    for (const { hud } of this.seats) hud.setMode(plan.from === undefined ? plan.mode : 'trial');
    audio.setCourse(this.landmarks, this.course.music);
    audio.setPlayers(plan.players);
    this.applySettings();
  }

  /** Forma una carrera nueva como la del otro equipo, y la enlaza con ella. */
  private connect({ match, link, names, heard }: Remote): void {
    const { status } = this.desk, { me } = match, dice = rollDice(match.seed), other = 1 - me;
    this.sim = this.gather(match, dice);
    const net = new NetRace(this.sim, this.course.track, dice, match.seed, me, names), wire = new Wire(net, match.round, [{ player: other, link }], {
      heard,
      left: () => {
        const { finishSteps, vehicle } = net.racers[1];
        if (finishSteps === 0 && vehicle.present) status.announce(`${net.nameOf(1)} is gone: the autopilot has their ship`);
      },
      split: () => {
        console.error(`Round ${match.round}: the two races are not the same any more`);
        wire.lose(other);
      },
    });
    this.race = net;
    this.online = { match, net, wire };
  }

  /** El otro jugador ha dejado la carrera: su nave la lleva el piloto automático. */
  partWithOther(): void { if (this.online) this.online.wire.lose(1 - this.online.match.me); }

  /** Deja de mandar y de escuchar: aquí ya no se corre. */
  hangUp(): void {
    this.online?.wire.hangUp();
    this.online = null;
    this.distracted = false;
  }

  applySettings(): void {
    const { sim, renderer, online, plan: { players }, desk: { settings: { pilots, reflections, graphics }, audio } } = this;
    renderer.graphics = graphics;
    renderer.fullReflections = reflections === 0;
    this.share();
    if (online) {
      // Lo acordado no se toca: solo cambia lo que se ve y se oye aquí.
      const { me, pilots: all } = online.match;
      [all[me], all[1 - me]].forEach((look, i) => renderer.setLook(i, look));
      this.seats[0].chase.view = pilots[0].view;
      audio.setShip(0, all[me].ship, false);
      return;
    }
    sim.level = this.level;
    pilots.forEach(({ ship, livery, engines, view }, i) => {
      // El sitio del segundo jugador es el del primer rival cuando no juega.
      if (i >= players) {
        renderer.setLook(i, RIVALS[i - 1]);
        return;
      }
      this.seats[i].chase.view = players > 1 ? view % SHARED_VIEWS : view;
      sim.ships[i].stats = computeStats(shipAt(ship), engines[ship]);
      renderer.setLook(i, { ship, livery });
      audio.setShip(i, ship, false);
    });
  }

  /** @param intro presenta la parrilla antes de la cuenta atrás; al repetir se va directo a la llegada de la pantalla */
  start(intro: boolean): void {
    this.prepare(intro ? 'intro' : 'race');
    for (const { id, chase, show, hud } of this.active) {
      const v = this.race.ships[id];
      chase.reset(v);
      show.begin();
      if (intro) show.stepIntro(v, chase.pose);
      hud.setRacing(!intro);
    }
    this.cut();
    this.desk.audio.playGrid(intro);
  }

  private prepare(phase: 'intro' | 'race'): void {
    const { sim, renderer, cup, online, plan: { mode, from, making }, desk: { settings } } = this, lead = phase === 'race' ? ARRIVAL_STEPS : 0;
    this.phase = phase;
    this.phaseSteps = 0;
    this.settled = false;
    this.arrivals = [];
    // En la presentación la pantalla llega al final del recorrido; sin ella, con la cámara ya en su sitio.
    if (online) online.net.reset(lead);
    else sim.reset(lead, cup?.line);
    if (from !== undefined) sim.launch(from, TRY_OUT_KMH);
    this.frames.clear();
    this.recorder.reset();
    // Se comprueba aunque no se quiera ver: uno de otro trazado no debe impedir que se guarde el de esta carrera.
    const best = mode === 'trial' ? this.marks.ghosts.on(this.course.track.length) : null;
    // Una pista que se está haciendo se prueba a solas de verdad: el fantasma se guarda, pero no sale.
    this.chased = settings.ghost === 0 && !making ? best : null;
    renderer.ghost.shown = this.chased;
    this.seats.forEach((seat, i) => {
      seat.reset();
      seat.hud.setGhost(i === 0 ? this.chased : null);
      seat.hud.setCup(cup);
    });
    this.share();
    renderer.clear();
    if (from === undefined) renderer.startScreen.begin(this.ships);
    else renderer.startScreen.hide();
  }

  /** Reparte la pantalla entre quienes juegan. */
  private share(): void {
    const { active, desk: { settings: { split } } } = this;
    this.renderer.stacked = split === 1;
    this.seats.forEach(({ hud }, i) => { hud.side = i >= active.length ? null : active.length === 1 ? 'whole' : HALVES[split][i]; });
  }

  /** Cambio de plano en todas las pantallas: a la cámara de persecución en carrera, y a la de presentación en lo demás. */
  private cut(): void {
    this.renderer.capture(this.race.ships);
    for (const seat of this.active) seat.cut(this.phase === 'race' ? seat.chase.pose : seat.show.pose);
  }

  /** @param t fracción entre el paso anterior (0) y el actual (1) */
  draw(t: number): void {
    const { race, active, marks } = this;
    this.renderer.draw(race, active.map((seat) => seat.pose), t);
    for (const seat of active) seat.updateHud(race, race.hunt ? this.record.steps : race.endless ? fastest(race.racers[seat.id].lapSteps) : marks.lap.steps);
  }

  /** Un paso de 1/60 s. */
  step(): void {
    const { race, renderer, active, online } = this;
    if (!this.distracted) for (const seat of active) if (seat.hand()?.wasPressed('view') && this.phase !== 'over') this.changeView(seat);
    if (online) {
      online.net.rewind();
      renderer.shift(online.net.drift);
    }
    renderer.capture(race.ships);
    for (const seat of active) renderer.captureView(seat.id, seat.pose);
    this.phaseSteps++;
    if (this.phase === 'intro') this.stepIntro();
    else this.stepRace();
  }

  /** Pasa a la siguiente cámara de un jugador. */
  private changeView({ id, chase }: Seat): void {
    const { settings, status, auto } = this.desk, pilot = settings.pilots[id], shared = this.active.length > 1;
    chase.view = pilot.view = (chase.view + 1) % (shared ? SHARED_VIEWS : VIEW_NAMES.length);
    if (!auto) saveSettings(settings);
    status.announce(`${shared ? `Player ${id + 1}, camera` : 'Camera'}: ${VIEW_NAMES[pilot.view]}`);
  }

  /** Jugador al que se le acaba de ir el mando, o -1: hay que parar el juego. */
  lostPad(): number {
    let lost = -1;
    if (this.plan.players > 1) {
      for (const { id, hand } of this.seats) {
        const connected = hand()?.connected ?? true;
        if (!connected && this.plugged[id]) lost = id;
        this.plugged[id] = connected;
      }
    }
    return lost;
  }

  /** Mueve la pantalla de la salida. Depende solo de lo que falta para salir: no hay botón que la adelante. */
  private stepStartScreen(left: number): void {
    const { active, renderer, desk: { audio } } = this;
    renderer.stepStartScreen(left, active.map(({ chase }) => chase.pose));
    if (left === COUNTDOWN_STEPS + Math.round(ARRIVAL_STEPS * 0.62)) audio.playStartScreen(true);
    else if (left === -LIFT_OFF) audio.playStartScreen(false);
  }

  private stepIntro(): void {
    const { race, renderer, active } = this;
    for (const { id, chase, show } of active) {
      chase.step(race.ships[id]);
      show.stepIntro(race.ships[id], chase.pose);
    }
    renderer.step(race.ships, active.map(() => 0));
    this.stepStartScreen(COUNTDOWN_STEPS + INTRO_STEPS - this.phaseSteps);
    if (this.phaseSteps < INTRO_STEPS) return;
    this.phase = 'race';
    this.phaseSteps = 0;
    this.online?.wire.begin();
    for (const seat of active) {
      seat.hud.setRacing(true);
      seat.pose = seat.chase.pose;
    }
  }

  /** Órdenes de un jugador para este paso. */
  private driveOf(seat: Seat): DriveInput {
    if (this.distracted) return this.idleInput;
    if (this.desk.auto) return seat.robot.drive(this.race.ships[seat.id]);
    return seat.hand()?.drive ?? this.idleInput;
  }

  private stepRace(): void {
    const { race, renderer, renderer: { effects }, active, desk: { audio, input, settings } } = this;
    // Con el gas automático la nave se enciende a mitad de la cuenta, para que se la vea despertar.
    input.touch.cruise = settings.throttle === 0 && (race.started || race.countdown < COUNTDOWN_STEPS - WAKE_AFTER);
    const drives = active.map((seat) => this.driveOf(seat)), before = active.map(({ id }) => ({ s: race.ships[id].s, energy: race.ships[id].energy }));
    if (this.plan.mode === 'trial' && race.started) this.recorder.note(race.clock, race.ships[0], race.racers[0].distance);
    // Esperando al otro equipo no pasa el tiempo: la imagen se queda como estaba.
    if (this.advance(drives)) {
      // Un paso de más: así la última posición guardada ya es la de haberse ido.
      if (race.clock <= DEPARTURE + 1 && this.plan.from === undefined) this.stepStartScreen(race.started ? -race.clock : race.countdown);
      for (const seat of active) seat.follow(race);
      renderer.step(race.ships, active.map(({ id }, i) => (race.racers[id].finishSteps > 0 ? race.ships[id].turnLoad : drives[i].steer)));
      if (race.started) active.forEach(({ id }, i) => audio.step(race, id, before[i].s));
    }
    audio.playEvents(race);
    for (const e of race.events) {
      this.react(e);
      for (const seat of active) seat.react(e, race);
      if (e.type === 'ko' && race.racers[e.player].kos === KOS_FOR_SPARE) this.awardSpare(e.player);
    }
    for (const ship of race.ships) if (ship.wallHit > 0.25) effects.wall(ship);
    active.forEach((seat, i) => {
      const me = race.racers[seat.id];
      if (me.finishSteps === 0) seat.feel(me.vehicle, before[i].energy);
      if (seat.warn(me)) audio.playAlarm(seat.id);
      if (!seat.over && (this.online ? this.online.net.out[seat.id] && me.finishSteps === 0 : me.retiredAt > 0 && !me.vehicle.present)) this.end(seat);
      else if (seat.over && !this.settled) seat.stepOver(race);
    });
    if (this.phase === 'over' && !this.settled) this.settle();
  }

  /** Da un paso de la carrera. @returns falso si no se puede hasta saber algo del otro equipo */
  private advance(drives: readonly DriveInput[]): boolean {
    const { sim, online, renderer, seats: [{ hud, over }] } = this;
    if (!online) {
      sim.step(drives);
      return true;
    }
    const { net, wire } = online, went = net.step(drives[0]);
    wire.flush();
    for (const ship of net.revived) renderer.restore(ship);
    if (!over) hud.watching = wire.awaited < 0 ? '' : `Waiting for ${net.nameOf(1)}…`;
    return went;
  }

  /** Acaba la carrera de un jugador; cuando no queda ninguno en la pista, se espera a la clasificación. */
  private end(seat: Seat): void {
    const { race, active, desk: { audio } } = this, me = race.racers[seat.id];
    seat.end(me);
    const last = active.every(({ over }) => over);
    if (me.finishSteps > 0) audio.playFinish(seat.id, race.racers.length === 1 || race.hunt ? null : me.position, seat.record, last);
    else audio.playRetire(!last ? null : active.some(({ id }) => race.racers[id].finishSteps > 0) ? 'results' : 'retire');
    if (!last) return;
    if (!this.online) this.arrivals = arrivalsOf(this.sim, this.course.track.length);
    this.phase = 'over';
    this.phaseSteps = 0;
  }

  /** Espera a que se haya visto el final de cada uno, o a que alguien lo adelante. */
  private settle(): void {
    const { race, active, desk: { input } } = this;
    const skip = this.phaseSteps > SKIP_FROM && input.all.wasPressed('accept');
    if (!skip && !active.every((seat) => seat.settled(race.racers[seat.id]))) return;
    for (const { hud } of active) {
      hud.showEnding(null);
      hud.watching = '';
    }
    this.settled = true;
  }

  /** Se acabaron las naves de repuesto: se dice en grande, encima de los restos. */
  showGameOver(): void { for (const { hud } of this.active) hud.showEnding({ text: 'Game over', tone: 'fire' }); }

  /** Cómo va quedando la carrera, para la clasificación. */
  get outcome(): Outcome {
    const { race, marks, chased, active: [first] } = this;
    return { race, seats: this.plan.players, arrivals: this.arrivals, code: this.course.code, lap: marks.lap.steps, best: this.record.steps, record: first.record, gap: chased?.gapAfter(race.racers[0].lapSteps) ?? null };
  }

  /** Lo que un suceso cambia en la pista, en los récords y en la marcha de la partida. */
  private react(e: RaceEvent): void {
    const { race, renderer, renderer: { effects }, desk: { auto, status } } = this;
    switch (e.type) {
      case 'lap': if (e.player < this.active.length) this.completeLap(e.player, e.lap, e.steps); break;
      case 'finish': {
        if (e.player >= this.active.length) {
          status.announce(`${race.nameOf(e.player)} has finished: ${ordinal(e.position)}`);
          break;
        }
        const seat = this.seats[e.player];
        // El récord de la carrera es de quien corre solo contra los rivales, o contra nadie.
        seat.record = !auto && race.players === 1 && this.record.offer(race.racers[e.player].finishSteps);
        if (!auto && this.plan.mode === 'trial') this.saveGhost();
        this.end(seat);
        break;
      }
      case 'explosion': renderer.destroy(e.ship, race.ships[e.ship], e.vel, e.fallen ? FALL_EXPLOSION : 1); break;
      case 'blast': effects.blast(e.pos, e.vel, e.ship, e.stage); break;
      case 'contact': effects.contact(e.pos, e.vel, e.strength, e.attack); break;
      default: break;
    }
  }

  /** Cinco derribos en una carrera del campeonato dan una nave de repuesto (racer.c, gRacersKOd). */
  private awardSpare(player: number): void {
    const { cup, active } = this;
    if (!cup) return;
    cup.award();
    for (const { hud } of active) hud.setCup(cup);
    this.seats[player].hud.proclaim({ text: 'Extra ship!', tone: 'gold', detail: `${KOS_FOR_SPARE} KOs in one race` }, true);
  }

  private saveGhost(): void {
    const [{ finishSteps, lapSteps }] = this.race.racers;
    this.marks.ghosts.offer(this.recorder.finish(finishSteps, lapSteps, this.desk.settings.pilots[0]));
  }

  private completeLap(player: number, lap: number, steps: number): void {
    const { audio, auto } = this.desk, { hunt, endless, standings: { laps } } = this.race, { hud } = this.seats[player];
    // En Death Race las vueltas no cuentan para nada, y no se dicen (hud.c: solo enseña cuántos quedan).
    if (hunt) return;
    if (endless) {
      hud.proclaim({ text: `Lap ${lap + 1}`, tone: 'steel', detail: formatTime(steps) });
      audio.playLap(player, false, false, false);
      return;
    }
    const best = !auto && this.marks.lap.offer(steps);
    if (lap >= laps) return;
    const final = lap === laps - 1;
    const time = formatTime(steps) + (this.chased ? `, ghost ${formatGap(this.chased.gapAfter(this.race.racers[player].lapSteps))}` : '');
    if (final) hud.proclaim({ text: 'Final lap!', tone: 'fire', sign: 'final-lap', detail: time });
    else if (lap === 1) hud.proclaim({ text: 'Boost power!', tone: 'steel', sign: 'boost-power', detail: `Lap 2. ${time}` });
    else hud.proclaim({ text: `Lap ${lap + 1}`, tone: 'steel', detail: time });
    if (best) hud.proclaim({ text: 'Lap record!', tone: 'gold', sign: 'lap-record', detail: formatTime(steps) }, true);
    audio.playLap(player, best, lap === 1, final);
  }

  /** Enseña en el minimapa dónde han sido los tirones, o deja de hacerlo. */
  showHitches(shown: boolean): void { this.seats[0].hud.hitches = shown ? this.frames.hitches : []; }

  /** Lo que tarda cada fotograma, si se está corriendo. @param own parte que ocupó el propio juego, en ms */
  time(elapsed: number, own: number): void {
    if (!this.running) return;
    const [{ vehicle, lap }] = this.race.racers;
    this.frames.add(elapsed, own, vehicle.s / this.course.track.length, lap, this.renderer.load);
  }
}
