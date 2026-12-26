import { GameAudio } from '../audio/gameAudio';
import { VOICE_FILES } from '../audio/localAudio';
import { Cover } from '../hud/cover';
import { recordFacts } from '../hud/courseFacts';
import { CourseSelect } from '../hud/courseSelect';
import { loadCrests } from '../hud/crests';
import { CupBrief } from '../hud/cupBrief';
import { CupSelect } from '../hud/cupSelect';
import { EditorScreen } from '../hud/editorScreen';
import { GeneratorScreen } from '../hud/generatorScreen';
import { Hangar } from '../hud/hangar';
import { KNOWN_NOTICES } from '../hud/hud';
import { prepareLettering } from '../hud/lettering';
import { LoadingScreen } from '../hud/loading';
import type { Choice } from '../hud/modeMenu';
import { ModeMenu } from '../hud/modeMenu';
import { OnlineScreen } from '../hud/onlineScreen';
import { OriginalScreen } from '../hud/originalScreen';
import { OwnScreen } from '../hud/ownScreen';
import { Podium } from '../hud/podium';
import type { Editing, GrandPrix } from '../hud/screens';
import { KNOCK_MARK, Screens } from '../hud/screens';
import { Signs } from '../hud/signs';
import { Standing } from '../hud/standing';
import { Status } from '../hud/status';
import { TitleScreen } from '../hud/titleScreen';
import { TouchBar } from '../hud/touchBar';
import { markTouch } from '../hud/touchMode';
import { TouchPad } from '../hud/touchPad';
import { YardScreen } from '../hud/yardScreen';
import '../hud/small.css';
import { Hands } from '../input/hands';
import { InputManager } from '../input/inputManager';
import { isHandheld } from '../input/touch';
import type { Places } from '../net/meeting';
import type { Match, Terms } from '../net/room';
import type { PackFile } from '../pack/pack';
import { chooseFiles, chooseFolder, homeOf, pack, readDropped } from '../pack/pack';
import { STEPS_PER_SECOND } from '../physics/constants';
import { computeStats } from '../physics/machine';
import { RULES } from '../physics/rules';
import { FLEET, RIVALS } from '../race/roster';
import { LIVERY_NAMES, liveryOf } from '../rendering/shipModel';
import { Showroom } from '../rendering/showroom';
import { isShip, ownShips, shipAt } from '../shipyard/fleet';
import type { CupMark, Mount } from './championship';
import { Championship, forget, markOf } from './championship';
import { copyText } from './copyText';
import type { CourseSpec } from './courses';
import { COURSES, DEATH_COURSE, findCourse, isShared, rememberCourse, trackOf } from './courses';
import type { Cup } from './cups';
import { GeneratorLog } from './generatorLog';
import { forgetOriginals, importFrom, originalCourses, originalIndexOf } from './originalCourses';
import { addOwn, findOwn, ownIdOf, ownSpec, provenPace, sketchFrom } from './ownCourses';
import { KeepAwake } from './keepAwake';
import type { Plan } from './modes';
import { TRY_ALONE } from './modes';
import { Online } from './online';
import { PhoneScreen } from './phoneScreen';
import type { Desk } from './session';
import { RaceSession } from './session';
import type { Settings } from './settings';
import { KNOCK_OFF, PACES, PHYSICS, REFLECTIONS, RUMBLE_GAINS, loadSettings, saveSettings } from './settings';
import { keepEngines, recallEngines } from './tunes';

/**
 * title: portada · menu: menú principal · ships: elección de nave · courses: elección de pista · originals: las del cartucho · generator: pistas generadas · own: las propias ·
 * editor: el editor de una de ellas · yard: el astillero, con las naves propias · setup: con la pista elegida, ajuste de la nave · loading: se está construyendo · race: en ella. En el campeonato, además, cups: elección de
 * copa · cup: entre carrera y carrera · standing: la general, después de cada una · podium: el final. A distancia, online: quedar con el otro, y la sala.
 */
type Stage = 'title' | 'menu' | 'ships' | 'yard' | 'courses' | 'originals' | 'generator' | 'own' | 'editor' | 'setup' | 'cups' | 'cup' | 'loading' | 'race' | 'standing' | 'podium' | 'online';

const STEP_MS = 1000 / STEPS_PER_SECOND;
/**
 * Con el límite de 60 FPS, un fotograma que llega antes de esto se deja pasar: en una pantalla de 120 Hz se dibuja
 * justo uno de cada dos, y todos duran lo mismo.
 */
const SHORTEST_FRAME = STEP_MS * 0.7;
/** Tras un parón largo se descarta tiempo en vez de simular a saltos. */
const MAX_STEPS_PER_FRAME = 5;
/** Fotogramas seguidos que pueden fallar antes de salir al menú. */
const MOST_FAILURES = 20;
const RESULTS_REFRESH = 30;
/** Pasos desde que sale la clasificación en los que no se elige nada. */
const RESULTS_GUARD = 25;
/** Naves expuestas a la vez, como mucho: las tres del podio. */
const SHOWN = 3;
/** Cada cuánto se mira, con la ventana tapada, si hay que seguir corriendo, en ms. */
const HIDDEN_BEAT = 50;
/** Lo que se ve que un golpecito ha contado, al probarlo, en ms. */
const FELT_MS = 900;
/** Lo que se juega con cada cartel del menú, y el campeonato para uno o para dos. */
const PLANS: Record<Exclude<Choice, 'options' | 'editor' | 'yard'> | 'cup' | 'sharedCup', Plan> = {
  race: { mode: 'race', players: 1 },
  cup: { mode: 'cup', players: 1 },
  sharedCup: { mode: 'cup', players: 2 },
  duel: { mode: 'race', players: 2 },
  online: { mode: 'race', players: 1, online: true },
  trial: { mode: 'trial', players: 1 },
  practice: { mode: 'practice', players: 1 },
  death: { mode: 'death', players: 1 },
};

export interface GameOptions {
  /** Pista en la que empieza la elección. */
  readonly course: CourseSpec;
  /** La dirección ya nombra una pista: se salta la portada y el menú. */
  readonly direct: boolean;
  /** Conduce el piloto automático y no se guardan marcas. */
  readonly auto: boolean;
  /** Número de rivales. */
  readonly rivals: number;
  /** Dónde quedar para correr a distancia. */
  readonly places: Places;
}

/** Lleva de la portada a los menús y de ellos a la carrera. Las pistas se cargan al elegirlas; de una en una, para no llenar la memoria. */
export class Game {
  private readonly input = new InputManager(window);
  private readonly hands = new Hands();
  private readonly audio = new GameAudio(window);
  private readonly settings: Settings;
  private readonly desk: Desk;
  private readonly world: HTMLElement;
  private readonly cover: Cover;
  private readonly title: TitleScreen;
  private readonly modes: ModeMenu;
  private readonly hangar: Hangar;
  private readonly courses: CourseSelect;
  private readonly originals: OriginalScreen;
  private readonly generator: GeneratorScreen;
  /** Las pistas generadas que se han visto y corrido. */
  private readonly drawn = new GeneratorLog();
  private readonly own: OwnScreen;
  private readonly editor: EditorScreen;
  private readonly yard: YardScreen;
  /** A dónde se vuelve desde el astillero, desde las pistas propias, desde el generador y desde las originales. */
  private yardFrom: 'menu' | 'ships' = 'menu';
  private ownFrom: 'menu' | 'courses' = 'courses';
  private generatorFrom: 'courses' | 'own' = 'courses';
  private originalsFrom: 'cups' | 'courses' = 'courses';
  /** La pista que se ha elegido para correr, y a dónde se vuelve desde el ajuste de la nave. */
  private chosen: CourseSpec | null = null;
  private setupBack: () => void = () => this.openCourses();
  /** A qué se jugaba antes de la vuelta de prueba que se está dando, si se está dando alguna, y desde dónde se ha salido. */
  private home: { readonly plan: Plan; readonly from: 'editor' | 'yard'; readonly chosen: CourseSpec | null } | null = null;
  /** A elegir nave se ha venido desde el editor, o desde su prueba: qué se hace con la elegida, y a dónde se vuelve sin elegir. */
  private errand: { readonly chosen: () => void; readonly back: () => void } | null = null;
  private readonly cups: CupSelect;
  private readonly brief: CupBrief;
  private readonly standing: Standing;
  private readonly podium: Podium;
  private readonly online: Online;
  private readonly lobby: OnlineScreen;
  /** La carrera a distancia que se está cargando o corriendo. */
  private match: Match | null = null;
  private readonly loading: LoadingScreen;
  private readonly screens: Screens;
  private readonly status: Status;
  private readonly awake = new KeepAwake();
  /** Los mandos de la pantalla, en la carrera y en los menús. */
  private readonly pad: TouchPad;
  private readonly bar: TouchBar;
  private readonly phone = new PhoneScreen(() => this.settings.fullscreen === 0 && !this.browsing);
  /** El teléfono está de pie. */
  private readonly upright = matchMedia('(orientation: portrait)');
  /** La pista cargada, si hay alguna. */
  private session: RaceSession | null = null;
  private plan: Plan = PLANS.race;
  /** El campeonato que se está jugando. */
  private cup: Championship | null = null;
  /** La mejor copa que había al empezar la última carrera de esta. */
  private bestCup: CupMark | null = null;
  private stage: Stage = 'title';
  private paused = false;
  private muted = false;
  private metering = false;
  /** Pasos con la clasificación puesta. */
  private resultsSteps = 0;
  /** Lo que tardó el fotograma anterior en prepararse, en ms. */
  private work = 0;
  private last = performance.now();
  private accumulator = 0;
  /** Fotogramas seguidos que han fallado. */
  private failures = 0;

  constructor(container: HTMLElement, private readonly options: GameOptions) {
    const settings = this.settings = loadSettings(LIVERY_NAMES.length), { input, hands, audio } = this;
    const paints = { names: LIVERY_NAMES, of: liveryOf }, sound = (name: 'move' | 'accept'): void => audio.playMenu(name), help = (): void => this.screens.open('help');
    this.world = document.createElement('div');
    container.append(this.world);
    this.cover = new Cover(container);
    this.title = new TitleScreen(container, this.cover);
    this.modes = new ModeMenu(container, (choice) => this.pick(choice), sound);
    const shown = Array.from({ length: SHOWN }, (_, i) => settings.pilots[i % settings.pilots.length]);
    const showroom = new Showroom(shown, shown.map(({ ship, engines }) => computeStats(shipAt(ship), engines[ship])));
    this.hangar = new Hangar(container, showroom, settings, paints, hands, {
      chosen: () => this.leaveShips(),
      ready: () => this.leaveSetup(),
      leave: () => {
        if (this.online.room) {
          this.openOnline();
          return;
        }
        if (this.errand) {
          this.errand.back();
          return;
        }
        if (this.plan.making) {
          this.openListOf(this.chosen);
          return;
        }
        hands.give(0, null);
        hands.give(1, null);
        this.openMenu();
      },
      back: () => this.setupBack(),
      build: (ship) => this.openYard('ships', ship),
      help, sound,
      changed: (player, ship) => {
        if (ship) audio.setShip(player, settings.pilots[player].ship, true);
        this.save();
      },
    });
    if (options.course.code) this.drawn.code = options.course.code;
    const choosing = { race: (course: CourseSpec) => this.choose(course), planned: (plan: Plan) => { this.plan = plan; this.save(); }, changed: () => this.save(), help, sound };
    this.courses = new CourseSelect(container, options.course, this.drawn, settings, { ...choosing, back: () => (this.online.room ? this.openOnline() : this.openShips()), originals: () => { if (this.shareable('The original courses')) this.openOriginals(); }, generate: () => this.openGenerator('courses'), own: () => { if (this.shareable('Your own courses')) this.openOwn(null, 'courses'); } });
    this.originals = new OriginalScreen(container, settings, { ...choosing, back: () => (this.originalsFrom === 'cups' ? this.openCups() : this.openCourses()) });
    this.generator = new GeneratorScreen(container, this.drawn, settings, { ...choosing, back: () => (this.generatorFrom === 'own' ? this.openOwn() : this.openCourses()), edit: (course) => { if (this.shareable('Courses you change')) this.adopt(course); } });
    this.own = new OwnScreen(container, settings, {
      ...choosing, back: () => (this.ownFrom === 'menu' ? this.openMenu() : this.openCourses()), generate: () => this.openGenerator('own'), edit: (id) => this.openEditor(id),
    });
    this.editor = new EditorScreen(container, { tryOut: (id, from) => this.tryOut(id, from), back: () => this.openOwn(this.editor.course), sound, ship: { name: () => shipAt(settings.pilots[0].ship).name, step: (d) => this.nextShip(d), pick: () => this.runErrand(() => this.reopenEditor()) } });
    this.yard = new YardScreen(container, showroom, settings, paints, {
      leave: (ship) => this.leaveYard(ship), tryOut: (ship) => this.tryShip(ship), engine: (ship) => audio.setShip(0, ship, true), dropped: (ship) => this.forgetShip(ship), help, sound,
    });
    this.cups = new CupSelect(container, settings, { start: (cup) => this.startCup(cup), cartridge: () => this.openOriginals('cups'), back: () => this.openShips(), help, changed: () => this.save(), sound });
    this.brief = new CupBrief(container, settings, { race: () => this.nextRound(), back: () => this.openMenu(), help, sound });
    this.standing = new Standing(container, settings, paints, () => (this.cup?.finished ? this.openPodium() : this.openCup()), sound);
    this.podium = new Podium(container, showroom, settings, paints, () => this.openMenu(), sound);
    const rules = { version: options.rivals === RIVALS.length ? __BUILD__ : `${__BUILD__}-${options.rivals}`, liveries: LIVERY_NAMES.length, physics: PHYSICS.length, allows: isShared };
    this.online = new Online(settings.pilots[0], () => this.openingTerms(), rules, {
      changed: () => this.lobby.refresh(), start: (match) => this.startMatch(match), go: () => { if (this.match && this.stage === 'loading') this.startRace(true); },
      quit: () => this.loseOther(''), closed: (reason) => this.loseOther(reason),
    }, options.places);
    this.lobby = new OnlineScreen(container, this.online, paints, (ship, livery) => showroom.portrait(ship, livery), (key, to) => this.setTerms({ [key]: to }), {
      back: () => this.openMenu(), ships: () => this.openShips(), courses: () => this.openCourses(), help, sound,
      setup: () => { if (this.online.room) this.openSetup(findCourse(this.online.room.terms.course), () => this.openOnline()); },
    });
    this.loading = new LoadingScreen(container);
    this.screens = new Screens(container, settings, {
      resume: () => this.setPaused(false),
      retry: () => {
        // Tras quedarse fuera, la nave ya está gastada; repetir desde la pausa gasta otra.
        if (this.cup && !this.session?.settled) this.cup.spend();
        this.startRace(false);
      },
      setup: () => {
        const { chosen, cup, home } = this;
        if (!chosen) return;
        // Ajustar la nave es empezar otra vez, y cuesta lo mismo que repetir.
        if (cup && !this.session?.settled) cup.spend();
        this.openSetup(chosen, cup ? () => this.openCup() : home ? () => this.comeHome() : this.setupBack);
      },
      grandPrix: (choice) => this.pickCup(choice),
      standings: () => this.openStanding(),
      again: () => {
        this.cup = null;
        this.openCups();
      },
      courses: () => this.openListOf(this.chosen),
      edit: () => this.editRaced(),
      ships: () => this.changeShip(),
      leave: () => this.openMenu(),
      room: () => this.leaveMatch(),
      changed: () => this.applySettings(),
      tuned: (channel) => {
        // Tocar los volúmenes con el sonido o la música quitados los devuelve: si no, el mando parecería roto.
        if (this.muted) this.muted = audio.toggleMute();
        if (channel === 'music' && !audio.local.musicOn) audio.local.toggleMusic();
        this.applySettings();
        audio.preview(channel);
      },
      fullscreen: { offered: () => this.phone.offered, installable: () => this.phone.installable },
      knock: () => {
        const { touch: { knock: { peak, limit, felt } }, motion } = input;
        return { sensor: motion.state, force: Math.min(1, (peak / limit) * KNOCK_MARK), felt: performance.now() - felt < FELT_MS };
      },
      copyLog: () => this.copyLog(),
      pack: {
        offered: pack.served,
        contents: () => pack.describe(originalCourses().length),
        news: () => pack.news,
        choose: (what) => {
          const take = (files: readonly PackFile[]): void => void this.takePack(files);
          if (what === 'folder' ? chooseFolder(take) : chooseFiles((name) => homeOf(name, VOICE_FILES), take)) return;
          pack.news = `The browser only opens ${what === 'folder' ? 'folders' : 'files'} with the mouse or the keyboard`;
          this.screens.refreshPack();
        },
        forget: () => void this.forgetPack(),
      },
      sound,
    });
    this.pad = new TouchPad(container, input.touch);
    this.bar = new TouchBar(container, input.touch, this.phone.turns);
    markTouch(input.touch.active);
    this.status = new Status(container);
    const signs = new Signs();
    void signs.load();
    this.desk = { input, hands, audio, settings, status: this.status, signs, auto: options.auto, rivals: options.rivals };
    input.rumbleGain = RUMBLE_GAINS[settings.rumble];
    this.applySettings();
    if (pack.served) this.listenForPacks();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !options.auto && !this.plan.online && this.stage === 'race' && !this.session?.over) this.setPaused(true);
      if (isHandheld()) audio.rest(document.hidden);
    });
    // Mantener el dedo en un sitio no abre el menú del navegador.
    window.addEventListener('contextmenu', (event) => { if (input.touch.active && !(event.target instanceof HTMLInputElement)) event.preventDefault(); });
    setInterval(() => this.runHidden(), HIDDEN_BEAT);
    // Al cerrar el juego, el otro lo sabe en el acto.
    window.addEventListener('pagehide', () => this.online.back());
  }

  /** Empieza cuando están listos la letra de los rótulos y el fondo de la portada. */
  async start(): Promise<void> {
    const { auto, direct, course } = this.options;
    if (direct && course === DEATH_COURSE) this.plan = PLANS.death;
    const letters = prepareLettering(KNOWN_NOTICES).catch((error: unknown) => console.error('The lettering font could not be loaded:', error));
    await Promise.all([letters, this.cover.ready]);
    if (auto) void this.travel(course);
    else if (direct) this.openShips();
    else this.openTitle();
    this.last = performance.now();
    this.run();
  }

  /** El bucle no se para aunque falle un fotograma: si se parase, el juego se quedaría congelado y habría que recargar la página. */
  private run(): void {
    requestAnimationFrame((now) => {
      try {
        this.frame(now);
        this.failures = 0;
      } catch (error) { this.endure(error); } finally { this.run(); }
    });
  }

  /** Un fallo suelto se deja pasar, con un aviso; si se repite en todos los fotogramas, se sale al menú. */
  private endure(error: unknown): void {
    this.failures++;
    this.accumulator = 0;
    if (this.failures === 1) {
      console.error(error);
      this.status.announce(`Something went wrong: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (this.failures !== MOST_FAILURES) return;
    this.cup = null;
    this.openMenu();
  }

  /** Cambia de pantalla: enseña la que toca y esconde las demás. */
  private go(stage: Stage): void {
    if (this.stage === 'title' && stage !== 'title') this.title.end();
    this.stage = stage;
    this.paused = false;
    this.screens.show(null);
    this.modes.visible = stage === 'menu';
    if (stage !== 'title') this.cover.show(stage === 'menu' ? 'menu' : null);
    if (stage !== 'ships' && stage !== 'setup') this.hangar.close();
    if (stage !== 'courses') this.courses.close();
    if (stage !== 'originals') this.originals.close();
    if (stage !== 'generator') this.generator.close();
    if (stage !== 'own') this.own.close();
    if (stage !== 'editor') this.editor.close();
    if (stage !== 'yard') this.yard.close();
    if (stage !== 'cups') this.cups.close();
    if (stage !== 'cup') this.brief.close();
    if (stage !== 'standing') this.standing.close();
    if (stage !== 'podium') this.podium.close();
    if (stage !== 'online') this.lobby.close();
    if (stage !== 'loading') this.loading.close();
    if (this.session) this.session.visible = stage === 'race';
  }

  /** Portada: la música del título desde el principio. */
  private openTitle(): void {
    this.go('title');
    this.title.begin();
    this.loadArt();
    this.audio.playScene('title');
  }

  private openMenu(): void {
    this.home = this.errand = null;
    this.go('menu');
    this.screens.setPlan(PLANS.race);
    this.loadArt();
    this.audio.playScene('menu');
  }

  /** Los carteles del menú y los escudos de las copas se preparan mientras se ve la portada, y solo una vez. */
  private loadArt(): void { void this.modes.load().then(loadCrests); }

  /** Lo que se ha elegido en el menú principal. */
  private pick(choice: Choice): void {
    if (choice === 'options') {
      this.screens.open('options');
      this.modes.visible = false;
      return;
    }
    if (choice === 'race') {
      this.openGrandPrix();
      return;
    }
    if (choice === 'editor') {
      this.cup = null;
      this.plan = TRY_ALONE;
      this.openOwn(null, 'menu');
      return;
    }
    if (choice === 'yard') {
      this.cup = null;
      this.plan = PLANS.race;
      this.openYard('menu');
      return;
    }
    if (choice === 'duel') this.claimSeat();
    this.cup = null;
    this.plan = PLANS[choice];
    if (choice === 'online') {
      this.openOnline();
      return;
    }
    this.openShips();
  }

  /** Las opciones de GP Race, encima del menú principal. */
  private openGrandPrix(): void {
    if (this.stage !== 'menu') this.openMenu();
    this.screens.openGrandPrix(this.resumeCup());
    this.modes.visible = false;
  }

  /** Quien elige con su mando un modo de dos ya tiene sitio: es el primero. */
  private claimSeat(): void { this.hands.give(0, this.input.devices.slice(1).find((d) => d.wasPressed('accept') || d.wasPressed('pause')) ?? null); }

  /** Lo que se ha elegido en GP Race. */
  private pickCup(choice: GrandPrix): void {
    const { settings } = this, cup = this.cup = choice === 'continue' ? this.resumeCup() : null, shared = cup ? cup.players > 1 : choice === 'two';
    this.plan = choice === 'single' ? PLANS.race : shared ? PLANS.sharedCup : PLANS.cup;
    if (shared) this.claimSeat();
    if (!cup) {
      this.openShips();
      return;
    }
    settings.difficulty = cup.difficulty;
    cup.mounts.forEach((mount, i) => Object.assign(settings.pilots[i], mount));
    this.save();
    this.openCup();
  }

  private get entrants(): number { return Math.max(1, this.options.rivals) + 1; }
  private get mounts(): Mount[] { return this.settings.pilots.slice(0, this.plan.players).map(({ ship, livery }) => ({ ship, livery })); }
  /** La copa a medias. Si se corría con una nave propia que ya no está, se sigue con la primera de serie. */
  private resumeCup(): Championship | null {
    const cup = Championship.resume(this.entrants, ({ ship, livery }) => Number.isInteger(ship) && LIVERY_NAMES[livery] !== undefined);
    if (cup) cup.mounts = cup.mounts.map((mount) => (isShip(mount.ship) ? mount : { ship: 0, livery: 0 }));
    return cup;
  }

  /** Elección de copa, con la nave ya elegida. */
  private openCups(): void {
    const music = this.racing;
    this.cup = null;
    this.go('cups');
    this.cups.open(this.plan.players);
    if (music) this.audio.playScene('select');
  }

  private startCup(chosen: Cup): void {
    const { plan: { players }, entrants, settings: { difficulty }, mounts } = this, cup = this.cup = new Championship(chosen, players, entrants, difficulty, mounts);
    this.openSetup(findCourse(cup.course), () => this.openCups());
  }

  /** La pantalla del campeonato entre carrera y carrera. */
  private openCup(): void {
    const { cup } = this, music = this.stage !== 'setup';
    if (!cup) return;
    this.go('cup');
    this.audio.setPlayers(cup.players);
    this.brief.open(cup);
    if (music) this.audio.playScene('select');
  }

  /** A preparar la nave para la que toca. */
  private nextRound(): void { if (this.cup) this.openSetup(findCourse(this.cup.course), () => this.openCup()); }

  private openStanding(): void {
    const { cup } = this;
    if (!cup) return;
    this.go('standing');
    this.standing.open({ cup: cup.cup, players: cup.players, round: cup.round, table: cup.table() });
  }

  private openPodium(): void {
    const { cup, bestCup } = this;
    if (!cup) return;
    this.go('podium');
    this.podium.open(cup, bestCup);
    this.audio.playCupEnd(true);
  }

  /** Se acabó una carrera del campeonato: suma puntos o, si no ha llegado ningún jugador, cuesta una nave. */
  private closeRound(cup: Championship, session: RaceSession): void {
    const { screens } = this, { outcome, arrivals } = session, scored = arrivals.some(({ id, out }) => id < cup.players && !out);
    if (scored) cup.score(arrivals);
    const verdict = scored ? 'scored' : cup.spend() ? 'lost' : 'over';
    if (verdict === 'over') {
      forget();
      this.audio.playCupEnd(false);
      session.showGameOver();
    }
    screens.showResults(outcome, { verdict, championship: cup });
  }

  /** Quedar con alguien, o la sala en la que ya se está con él. */
  private openOnline(): void {
    const music = this.racing || this.stage === 'menu';
    this.match = null;
    this.go('online');
    this.online.refreshPilot();
    this.online.room?.goTo('room');
    this.lobby.open();
    if (music) this.audio.playScene('select');
  }

  /** Con qué se abre una sala: la última pista que valga para los dos, y los ajustes de siempre. */
  private openingTerms(): Terms {
    const { settings: { difficulty, physics }, lastCourse } = this;
    return { course: lastCourse && isShared(lastCourse) ? lastCourse : COURSES[0].id, difficulty, physics };
  }

  private setTerms(terms: Partial<Terms>): void {
    const { room } = this.online;
    room?.setTerms({ ...room.terms, ...terms });
  }

  /** Quien ha creado la sala ha elegido pista. */
  private proposeCourse(course: CourseSpec): void {
    this.setTerms({ course: course.id });
    this.openOnline();
  }

  /** ¿Se puede ir a por una pista de esas? En una sala, no: el otro no las tiene. */
  private shareable(what: string): boolean {
    if (!this.online.room) return true;
    this.status.announce(`${what} cannot be raced online`);
    return false;
  }

  /** Los dos están listos. */
  private startMatch(match: Match): void {
    this.match = match;
    this.plan = PLANS.online;
    this.cup = null;
    void this.travel(findCourse(match.course));
  }

  /** El otro ha dejado la carrera o, si hay motivo, la sala entera. Sin haber salido aún, no hay carrera; en marcha, sigue sin él. */
  private loseOther(reason: string): void {
    if (this.stage === 'race' && this.match) {
      this.session?.partWithOther();
      if (reason) this.status.announce(reason);
      return;
    }
    const { match } = this;
    this.match = null;
    // Si aún se está construyendo la pista, se vuelve cuando acabe.
    if (this.stage === 'loading') this.loading.tell(reason || 'The other player went back to the room');
    if (match && this.stage === 'loading' && this.session?.matched) this.openOnline();
    else if (reason && ['ships', 'yard', 'courses', 'generator', 'setup'].includes(this.stage)) this.openOnline();
  }

  /** Se deja la carrera, y se vuelve a la sala. */
  private leaveMatch(): void {
    this.session?.hangUp();
    this.online.room?.quit();
    this.applySettings();
    this.openOnline();
  }

  private openShips(): void {
    const music = this.racing || this.stage === 'menu' || this.stage === 'title';
    this.go('ships');
    this.online.room?.goTo('ship');
    void loadCrests();
    this.audio.setPlayers(this.plan.players);
    this.hangar.choose(this.plan.players);
    if (music) this.audio.playScene('select');
  }

  /** Pista elegida. Al hacer una en Course Editor aún no se ha pasado por la rejilla de naves, y se elige ahora. */
  private choose(course: CourseSpec): void {
    if (this.online.room) this.proposeCourse(course);
    else if (this.plan.making) {
      this.chosen = course;
      this.openShips();
    } else this.openSetup(course, () => this.openListOf(course));
  }

  /** Con la nave elegida: a escoger copa, a la pista de Death Race, que es una sola, o a escoger pista. Si la pista ya estaba, a ajustar la nave. */
  private leaveShips(): void {
    const { chosen, errand } = this;
    if (this.online.room) this.openOnline();
    else if (errand) errand.chosen();
    else if (this.plan.making && chosen) this.openSetup(chosen, () => this.openShips());
    else if (this.plan.mode === 'cup') this.openCups();
    else if (this.plan.mode === 'death') this.openSetup(DEATH_COURSE, () => this.openShips());
    else this.openCourses();
  }

  /**
   * Con la pista elegida, y antes de cada carrera de una copa, se ajusta la nave para ella, como en el original (game.c,
   * GAMEMODE_LX_MACHINE_SETTINGS). Cada pista recuerda el motor que se le puso.
   */
  private openSetup(course: CourseSpec, back: () => void): void {
    const music = this.racing, { plan: { mode, players }, cup, settings, online: { room } } = this;
    this.chosen = course;
    this.setupBack = back;
    // En la sala se sigue con el motor que ya ha visto el otro.
    if (!room) recallEngines(course.id, settings.pilots.slice(0, players));
    this.go('setup');
    room?.goTo('ship');
    this.audio.setPlayers(players);
    this.hangar.prepare(players, { course, round: cup ? `${cup.round + 1} of ${cup.cup.courses.length}, ${cup.cup.name}` : '', facts: recordFacts(course, room ? { ...settings, ...room.terms } : settings, cup ? null : mode) });
    if (music) this.audio.playScene('select');
  }

  /** Todo listo: a correr. */
  private leaveSetup(): void {
    const { chosen, cup, settings: { pilots }, plan: { players } } = this;
    if (!chosen) return;
    keepEngines(chosen.id, pilots.slice(0, players));
    if (this.online.room) {
      this.openOnline();
      return;
    }
    if (cup) {
      cup.mounts = this.mounts;
      cup.save();
      this.bestCup = markOf(cup.cup, cup.difficulty);
    }
    void this.travel(chosen);
  }

  /** La lista en la que está una pista: las propias, el generador, las del cartucho o la de siempre. */
  private openListOf(course: CourseSpec | null): void {
    const own = ownIdOf(course?.id ?? '');
    if (own) this.openOwn(own);
    else if (course?.code) this.openGenerator();
    else if (originalIndexOf(course?.id ?? '') !== null) this.openOriginals();
    else this.openCourses();
  }

  private openCourses(): void {
    const music = this.racing;
    this.go('courses');
    this.online.room?.goTo('ship');
    this.courses.open(this.plan, this.lastCourse);
    if (music) this.audio.playScene('select');
  }

  /** Se viene de una carrera, o de cargarla: hay que volver a poner la música de elegir. */
  /** El pack del jugador también se puede soltar encima, en los menús. */
  private listenForPacks(): void {
    window.addEventListener('dragover', (event) => event.preventDefault());
    window.addEventListener('drop', (event) => {
      // Otras pantallas tienen lo suyo: la de pistas propias abre las sueltas.
      if (event.defaultPrevented || !event.dataTransfer) return;
      event.preventDefault();
      if (this.stage !== 'title' && this.stage !== 'menu') return;
      const reading = readDropped(event.dataTransfer.items);
      this.openMenu();
      this.screens.open('pack');
      this.screens.refreshPack();
      reading.then((files) => this.takePack(files), (error: unknown) => {
        console.error('What was dropped could not be read:', error);
        pack.news = 'That could not be read. Use the button instead';
        this.screens.refreshPack();
      });
    });
  }

  /** Guarda lo elegido y vuelve a abrir el juego, que es cuando se cargan la música y los dibujos. */
  private async takePack(files: readonly PackFile[]): Promise<void> {
    if (await pack.take(files, importFrom, () => this.screens.refreshPack())) location.reload();
  }

  private async forgetPack(): Promise<void> {
    try {
      await pack.forget();
      forgetOriginals();
      location.reload();
    } catch (error) {
      console.error('The pack could not be removed:', error);
      pack.news = 'This browser would not remove it. You can do it by clearing the data of this site';
      this.screens.refreshPack();
    }
  }

  private get racing(): boolean { return this.stage === 'race' || this.stage === 'loading'; }

  /** La última pista que se ha elegido, o en la que se ha corrido. */
  private get lastCourse(): string | null { return this.chosen?.id ?? this.session?.course.id ?? null; }

  /** Las pistas del cartucho, abiertas por la última que se corrió. @param from de las copas solo se viene a elegir el archivo */
  private openOriginals(from: 'cups' | 'courses' = 'courses'): void {
    const music = this.racing;
    this.originalsFrom = from;
    this.go('originals');
    this.originals.open(this.plan, this.lastCourse, from === 'cups' ? () => this.openCups() : null);
    if (music) this.audio.playScene('select');
  }

  private openGenerator(from = this.generatorFrom): void {
    const music = this.racing;
    this.generatorFrom = from;
    this.go('generator');
    this.generator.open(this.plan);
    if (music) this.audio.playScene('select');
  }

  /** Las pistas propias. @param id la que se abre; sin decirlo, la lista */
  private openOwn(id: string | null = null, from = this.ownFrom): void {
    const music = this.racing || this.stage === 'menu';
    this.ownFrom = from;
    this.go('own');
    this.own.open(this.plan, id);
    if (music) this.audio.playScene('select');
  }

  /** Hace propia una pista generada, y la abre en el editor. */
  private adopt(course: CourseSpec): void {
    const id = addOwn(sketchFrom(course), provenPace(trackOf(course)));
    if (id) this.openEditor(id);
    else this.status.announce('There is no room for more courses: delete one of yours first');
  }

  private openEditor(id: string): void {
    const music = this.racing;
    this.ownFrom = this.plan.making ? 'menu' : 'courses';
    this.go('editor');
    if (!this.editor.open(id)) this.openOwn();
    if (music) this.audio.playScene('select');
  }

  /** Al editor, que sigue como estaba al salir a elegir nave. */
  private reopenEditor(): void {
    this.errand = null;
    this.go('editor');
    this.editor.reopen();
  }

  /** De correr en una pista, al editor con ella: por donde se dejó la nave si ya estaba abierta y, si es de las generadas, haciéndola propia. */
  private editRaced(): void {
    const { home, chosen, session, editor } = this, id = ownIdOf(chosen?.id ?? '');
    if (home) this.comeHome();
    else if (id !== null && id === editor.course && findOwn(id)) this.resumeEditor(session);
    else if (id !== null) this.openEditor(id);
    else if (chosen) this.adopt(chosen);
  }

  private resumeEditor(session: RaceSession | null): void {
    const music = this.racing;
    this.go('editor');
    this.editor.resume(session?.ships[0]?.s ?? 0);
    if (music) this.audio.playScene('select');
  }

  /** Va a la rejilla de naves sin salir de Course Editor. @param chosen qué se hace con la que se elija */
  private runErrand(chosen: () => void): void {
    this.errand = { chosen, back: () => this.reopenEditor() };
    this.openShips();
  }

  /** Otra nave, desde la pausa o los resultados. En una vuelta de prueba se sigue luego por el mismo sitio. */
  private changeShip(): void {
    const { home, chosen, plan: { from } } = this, id = ownIdOf(chosen?.id ?? '');
    if (home?.from !== 'editor' || id === null || from === undefined) {
      this.openShips();
      return;
    }
    this.home = null;
    this.plan = home.plan;
    this.runErrand(() => {
      this.errand = null;
      this.tryOut(id, from);
    });
  }

  /** Pasa a la nave siguiente, o a la anterior, por el orden de la rejilla. */
  private nextShip(direction: number): void {
    const fleet = [...FLEET, ...ownShips()], { length } = fleet;
    this.mount(fleet[(Math.max(0, fleet.indexOf(this.settings.pilots[0].ship)) + direction + length) % length]);
  }

  /** Una vuelta de prueba por la pista que se está editando. */
  private tryOut(id: string, from: number): void {
    const own = findOwn(id);
    if (!own) return;
    this.drill('editor', ownSpec(own), from);
  }

  /** Sale a probar algo: a solas, sin cuenta atrás y ya en marcha. */
  private drill(from: 'editor' | 'yard', course: CourseSpec, distance: number): void {
    this.home ??= { plan: this.plan, from, chosen: this.chosen };
    this.plan = { ...PLANS.practice, from: distance, ...(from === 'editor' ? { making: true } : {}) };
    this.chosen = course;
    recallEngines(course.id, this.settings.pilots.slice(0, 1));
    void this.travel(course);
  }

  /** Se acabó la prueba: de vuelta a donde se estaba montando lo que se probaba. */
  private comeHome(): void {
    const { home, session } = this, music = this.racing;
    this.home = null;
    if (home) this.plan = home.plan;
    if (home?.from !== 'yard') {
      this.resumeEditor(session);
      return;
    }
    this.chosen = home.chosen;
    this.go('yard');
    this.audio.setPlayers(1);
    this.yard.resume();
    if (music) this.audio.playScene('select');
  }

  /** El astillero. @param from de elegir nave se viene a hacer una y volver con ella; @param ship la que se va a cambiar */
  private openYard(from: 'menu' | 'ships', ship: number | null = null): void {
    const music = this.stage === 'menu';
    this.yardFrom = from;
    this.go('yard');
    this.audio.setPlayers(1);
    this.yard.open(from === 'ships', ship);
    if (music) this.audio.playScene('select');
  }

  /** @param ship la nave que se ha estado montando: se queda elegida */
  private leaveYard(ship: number | null): void {
    if (this.yardFrom === 'menu') {
      this.openMenu();
      return;
    }
    if (ship !== null) this.mount(ship);
    this.openShips();
  }

  private mount(ship: number): void {
    Object.assign(this.settings.pilots[0], { ship, livery: 0 });
    this.save();
  }

  /** Unas vueltas con una nave propia, en la pista que esté cargada o en la primera. */
  private tryShip(ship: number): void {
    if (this.online.room) {
      this.status.announce('No test drives while you are in a room');
      return;
    }
    const last = this.session?.course;
    this.mount(ship);
    this.drill('yard', last && last !== DEATH_COURSE ? last : COURSES[0], 0);
  }

  /** Una nave propia ya no existe: quien la llevara se queda con la primera de serie. */
  private forgetShip(ship: number): void {
    for (const pilot of this.settings.pilots) {
      if (pilot.ship === ship) Object.assign(pilot, { ship: 0, livery: 0 });
      pilot.engines[ship] = 0.5;
    }
    this.save();
  }

  /** Va a una pista, que se construye si no es la que ya está cargada, y empieza la carrera. */
  private async travel(chosen: CourseSpec): Promise<void> {
    // Las del cartucho van con el aspecto que se haya elegido: sin él, llevan nuestro decorado.
    const course = chosen.look && this.settings.scenery === 1 ? { ...chosen, look: undefined } : chosen;
    const { world, loading, cup, match } = this;
    if (!cup && this.plan.mode !== 'death' && !this.home) rememberCourse(course);
    if (course.code && !this.options.auto) this.drawn.race(course.code);
    const same = this.session?.course.id === course.id;
    if (match && same) {
      this.go('loading');
      loading.open(course);
      loading.progress(1);
    }
    if (!same || Boolean(this.session?.course.look) !== Boolean(course.look)) {
      this.go('loading');
      loading.open(course);
      this.session?.dispose();
      this.session = null;
      try {
        const layer = document.createElement('div');
        world.replaceChildren(layer);
        this.session = await RaceSession.load(layer, course, this.desk, (done) => loading.progress(done));
      } catch (error) {
        console.error(`${course.name} could not be loaded:`, error);
        if (match) this.leaveMatch();
        else if (this.home) this.comeHome();
        else if (cup) this.openCup();
        else if (this.plan.mode === 'death') this.openShips();
        else this.openListOf(course);
        this.status.announce(`${course.name} could not be loaded`);
        return;
      }
    }
    const { session } = this;
    if (!session) return;
    if (match) {
      this.await(session, match);
      return;
    }
    session.begin(this.plan, cup);
    this.screens.setPlan(this.plan, cup, this.editingOf(course));
    this.startRace(this.home === null);
  }

  /** Qué se ofrece del editor al correr en una pista: volver a ella si se está haciendo, abrirla si se puede cambiar, o nada. */
  private editingOf(course: CourseSpec): Editing {
    if (this.home) return 'back';
    const own = ownIdOf(course.id) !== null;
    if (this.cup || this.plan.players > 1 || !(own || course.code)) return null;
    return own && this.plan.making ? 'back' : 'open';
  }

  /** La pista de una carrera a distancia ya está: falta que la tenga el otro. */
  private await(session: RaceSession, match: Match): void {
    const { room } = this.online;
    // Se ha ido mientras se cargaba.
    if (!room || this.match !== match) {
      this.openOnline();
      return;
    }
    session.begin(this.plan, null, { match, link: room.link, names: match.pilots.map(({ name }, i) => name || `Player ${i + 1}`), heard: () => this.runHidden() });
    this.screens.setPlan(this.plan);
    this.applySettings();
    this.loading.tell(`Waiting for ${room.otherName}…`);
    room.loaded();
  }

  private startRace(intro: boolean): void {
    this.go('race');
    this.session?.start(intro);
    this.accumulator = 0;
  }

  /** Se está eligiendo un archivo o una carpeta: pedir la pantalla completa lo estropearía. */
  private get browsing(): boolean { return this.screens.shown === 'pack' || this.stage === 'own' || this.stage === 'originals'; }

  /** Enseña los mandos que toquen en una pantalla táctil, o ninguno. */
  private showTouch(): void {
    const { input: { touch }, stage, session, screens: { shown, nested }, settings } = this;
    markTouch(touch.active);
    this.screens.update();
    const driving = stage === 'race' && shown === null && session !== null;
    this.pad.update(touch.active && driving ? session.touchPad(settings.throttle === 1) : null);
    if (!touch.active) {
      this.bar.update(false, '');
      return;
    }
    const inMenus = !['title', 'loading', 'race', 'standing', 'podium'].includes(stage);
    this.bar.update(nested || (stage === 'race' ? shown === 'pause' : inMenus), nested || stage === 'race' ? '' : this.nextLabel);
    if (driving && !this.paused && this.upright.matches && !session.over) this.setPaused(true);
  }

  /** Qué hace el botón de seguir en las pantallas que no llevan el suyo. */
  private get nextLabel(): string {
    switch (this.stage) {
      case 'ships': return this.hangar.verbNow;
      case 'courses': return this.courses.verbNow;
      case 'originals': return this.originals.verbNow;
      case 'standing': return 'Continue';
      case 'podium': return 'Main menu';
      default: return '';
    }
  }

  private save(): void { if (!this.options.auto) saveSettings(this.settings); }

  private applySettings(): void {
    const { settings, audio, input } = this, gain = RUMBLE_GAINS[settings.rumble];
    // Al cambiarla se nota en la mano lo elegido.
    if (gain !== input.rumbleGain && gain > 0) input.all.rumble.hit(0.7, 0.7, 260);
    input.rumbleGain = gain;
    input.knocking = isHandheld() && settings.knock !== KNOCK_OFF ? settings.knock : null;
    input.directSteering = RULES[this.match?.physics ?? settings.physics].directSteering;
    audio.setVolumes(settings.volumes);
    if (settings.fullscreen === 1) this.phone.leave();
    this.session?.applySettings();
    this.save();
  }

  private setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.input.still();
    this.screens.show(paused ? 'pause' : null);
  }

  /** Con el otro jugador en su equipo no se puede parar nada: la pausa solo enseña el menú. */
  private get halted(): boolean { return this.paused && !this.plan.online; }

  /** Deja pasar el tiempo en el juego, a pasos fijos. @param elapsed lo que ha pasado en el reloj, en ms */
  private spend(elapsed: number): void {
    const tempo = this.stage === 'race' ? this.session?.tempo ?? 1 : 1;
    this.accumulator = Math.min(this.accumulator + elapsed * tempo, MAX_STEPS_PER_FRAME * STEP_MS);
    while (this.accumulator >= STEP_MS) {
      this.step();
      this.accumulator -= STEP_MS;
    }
  }

  /** Con la ventana tapada el navegador no da fotogramas: a distancia se sigue corriendo sin dibujar, para no dejar al otro esperando. */
  private runHidden(): void {
    if (!document.hidden || this.stage !== 'race' || !this.plan.online) return;
    const now = performance.now(), elapsed = Math.max(0, now - this.last);
    this.last = now;
    this.spend(elapsed);
  }

  private frame(now: number): void {
    if (this.settings.pace === 0 && now - this.last < SHORTEST_FRAME && now >= this.last) return;
    const start = performance.now(), elapsed = Math.max(0, now - this.last), { audio, status } = this;
    this.last = now;
    // Un fotograma llega tarde por lo que se hizo en el anterior: aún no se ha dibujado nada de este.
    if (this.stage === 'race' && !this.halted) this.session?.time(elapsed, this.work);
    this.spend(elapsed);
    const { stage, session } = this, racing = stage === 'race' && session !== null, t = this.halted ? 1 : this.accumulator / STEP_MS;
    if (racing) session.draw(t);
    else if (stage === 'ships' || stage === 'setup') this.hangar.draw(t, start / 1000);
    else if (stage === 'courses') this.courses.draw(start / 1000);
    else if (stage === 'originals') this.originals.draw(start / 1000);
    else if (stage === 'generator') this.generator.draw(start / 1000);
    else if (stage === 'own') this.own.draw(start / 1000);
    else if (stage === 'editor') this.editor.draw(start / 1000);
    else if (stage === 'yard') this.yard.draw(t, start / 1000);
    else if (stage === 'cups') this.cups.draw(start / 1000);
    else if (stage === 'cup') this.brief.draw(start / 1000);
    else if (stage === 'podium') this.podium.draw(t, start / 1000);
    else if (stage === 'online') this.lobby.draw(start / 1000);
    // En la portada y el menú sobra tiempo: se adelantan los retratos de las naves.
    else if (stage !== 'loading' && stage !== 'standing') this.hangar.drawPortrait();
    this.showTouch();
    this.cover.draw(start);
    audio.update(racing ? session.ships : [], this.halted, racing, this.screens.shown === 'volume');
    status.update();
    // La portada ya pide por su cuenta que se pulse algo.
    status.setSound(audio.blocked && stage !== 'title', this.muted, audio.failure);
    if (this.metering) this.showMeter();
    this.awake.update(start, this.input.lastUse);
    this.work = performance.now() - start;
    if (elapsed < 250) {
      status.countFrame(elapsed);
      if (racing && !this.halted) session.adaptResolution(elapsed, this.work);
    }
  }

  /** Un paso de 1/60 s. */
  step(): void {
    const { input: { all }, audio } = this;
    this.input.poll();
    // Hay navegadores que sí aceptan el mando como permiso para sonar: se intenta con cada pulsación.
    if (all.anyPressed && audio.blocked) audio.start();
    if (all.wasPressed('mute')) this.muted = audio.toggleMute();
    if (all.wasPressed('music')) this.status.announce(!audio.local.available ? 'Audio folder not found' : audio.local.toggleMusic() ? 'Music on' : 'Music off');
    if (all.wasPressed('meter')) {
      this.metering = !this.metering;
      this.showMeter();
    }
    if (all.wasPressed('copy')) this.copyLog();
    if (this.screens.nested) {
      this.stepNested();
      if (this.stage === 'race' && this.plan.online) this.runRace();
    }
    else if (this.stage === 'race') this.stepRace();
    else this.stepMenus();
  }

  /** Volumen, opciones y ayuda: se abren encima de cualquier otra pantalla. */
  private stepNested(): void {
    const { input: { all }, screens } = this;
    if (all.wasPressed('pause') || all.wasPressed('cancel')) screens.back();
    else screens.handle(all);
    if (this.stage === 'menu') this.modes.visible = screens.shown === null;
  }

  private stepMenus(): void {
    const { input, input: { all }, audio } = this;
    switch (this.stage) {
      case 'title':
        if (!this.title.step(all, audio.local.heard)) return;
        audio.playMenu('accept');
        this.openMenu();
        break;
      case 'menu':
        if (all.wasPressed('cancel')) this.openTitle();
        else this.modes.handle(all);
        break;
      case 'ships': case 'setup': this.hangar.step(input); break;
      case 'courses': this.courses.step(all); break;
      case 'originals': this.originals.step(all); break;
      case 'generator': this.generator.step(all); break;
      case 'own': this.own.step(all); break;
      case 'editor': this.editor.step(all); break;
      case 'yard': this.yard.step(all); break;
      case 'cups': this.cups.step(all); break;
      case 'cup': this.brief.step(all); break;
      case 'standing': this.standing.step(all); break;
      case 'podium': this.podium.step(all); break;
      case 'online': this.lobby.step(all); break;
      case 'loading': if (this.match && this.session?.matched && all.wasPressed('cancel')) this.leaveMatch(); break;
      default: break;
    }
  }

  private stepRace(): void {
    const { input: { all }, screens, session, plan, cup } = this;
    if (!session) return;
    if (screens.shown === 'results') {
      this.resultsSteps++;
      // Quien llega con el dedo en el acelerador no debe repetir la carrera sin querer.
      if (this.resultsSteps > RESULTS_GUARD) screens.handle(all);
      if (screens.shown !== 'results') return;
      session.step();
      if (!cup && this.resultsSteps % RESULTS_REFRESH === 0) screens.showResults(session.outcome);
      return;
    }
    const lost = session.lostPad();
    if (lost >= 0 && !this.paused) {
      this.setPaused(true);
      this.status.announce(`Player ${lost + 1}'s controller was disconnected`);
    }
    if (all.wasPressed('pause') || (this.paused && all.wasPressed('cancel'))) {
      this.setPaused(!this.paused);
      if (!plan.online) return;
    } else if (this.paused) {
      screens.handle(all);
      if (!plan.online || this.stage !== 'race') return;
    }
    // A dos, y en el campeonato, se repite desde la pausa: un botón suelto no debe estropear la carrera ni costar una nave.
    if (all.wasPressed('reset') && plan.players === 1 && !plan.online && !cup) {
      this.startRace(false);
      return;
    }
    this.runRace();
  }

  /** Un paso de la carrera y, si ya se ha visto todo lo que había que ver, la clasificación. */
  private runRace(): void {
    const { screens, session, cup } = this;
    if (!session) return;
    session.distracted = this.paused;
    session.step();
    if (!session.settled || screens.shown === 'results') return;
    // En una vuelta de prueba no hay nada que clasificar: se vuelve al mismo sitio.
    if (this.home) {
      this.startRace(false);
      return;
    }
    if (cup) this.closeRound(cup, session);
    else screens.showResults(session.outcome);
    screens.show('results');
    this.resultsSteps = 0;
  }

  /** Enseña el medidor de tirones, o lo quita, y marca en el minimapa dónde han sido. */
  private showMeter(): void {
    const { session, metering } = this;
    this.status.showMeter(metering ? session?.frames ?? null : null, session?.description ?? '');
    session?.showHitches(metering);
  }

  /** Deja el registro de tirones en el portapapeles, para pegarlo donde haga falta. */
  private copyLog(): void {
    const { session, status, settings, plan } = this;
    if (!session) return;
    this.metering = true;
    const heading = [`Stutter log, ${session.course.name}${plan.players > 1 ? ', two players' : ''}`, session.description, `Reflections: ${REFLECTIONS[settings.reflections]}. Frame rate: ${PACES[settings.pace]}`, navigator.userAgent];
    void copyText(session.frames.report(heading)).then((copied) => {
      status.meterNote = copied ? 'Log copied: you can paste it now' : 'The browser does not allow copying: take a screenshot';
      this.showMeter();
    });
  }
}
