import { getRelaySockets, joinRoom } from 'trystero';
import { SYMBOLS } from '../generator/courseCode';
import type { Letter } from './bridge';
import { Bridge, seatAt } from './bridge';
import type { Link } from './link';
import { PeerLink } from './link';

/**
 * Dos equipos se encuentran con un código corto. Los dos se apuntan con él en unos repetidores públicos de mensajes (Nostr, con la biblioteca
 * Trystero), se intercambian por ahí la invitación y su respuesta, y desde que la conexión directa está hecha se marchan. Los repetidores no
 * guardan nada ni ven lo que se dicen: va cifrado con el propio código.
 *
 * Si hay un puente (bridge.ts) se encuentran primero en él, que además sirve para correr cuando sus redes no dejan que se hablen directamente.
 */
const APP = 'carrera-antigravedad';
export const ROOM_CODE_LENGTH = 6;
/** Se sigue apuntado un momento más, para que al otro le dé tiempo a terminar. */
const FAREWELL_MS = 3000;
/** Si la conexión no sale, se vuelve a probar unas cuantas veces, dejando este rato en medio. */
const MOST_ATTEMPTS = 3;
const RETRY_MS = 600;
/** Lo que se le da de ventaja al puente antes de probar también con los repetidores. */
const BRIDGE_FIRST_MS = 2500;
/** Lo que se intenta la conexión directa antes de correr por el puente. Entre dos redes que se dejan sale en uno o dos segundos. */
export const DIRECT_MS = 7000;

/** Un código al azar que nadie más vaya a tener a la vez. */
export const newRoomCode = (): string => Array.from(crypto.getRandomValues(new Uint32Array(ROOM_CODE_LENGTH)), (n) => SYMBOLS[n % SYMBOLS.length]).join('');

/** Repetidores que han contestado. */
const relaysUp = (): number => Object.values(getRelaySockets()).filter(({ readyState }) => readyState === WebSocket.OPEN).length;

export interface Meeting {
  /** Se cumple con el enlace ya hecho, y falla si se han encontrado pero no pueden hablarse. */
  readonly link: Promise<Link>;
  /** Hay algún sitio donde encontrarse. Si pasa un rato y no lo hay, toca invitar a mano. */
  readonly reachable: boolean;
  cancel(): void;
}

/**
 * Cómo va el intento: searching: se han visto y se está probando · refused: tras varias veces no hay manera, aunque se sigue por si acaso ·
 * full: ese código lo están usando otros dos.
 */
export type Trouble = 'searching' | 'refused' | 'full';

export interface Places {
  /** Otros repetidores en vez de los de siempre. */
  readonly relays?: readonly string[];
  /** Dirección del puente; vacía, no hay. */
  readonly bridge?: string;
}

/** Lo que comparten las dos maneras de quedar: un solo intento a la vez, y un solo enlace al final. */
interface Table {
  mine: PeerLink | null;
  done: boolean;
  /** Se están entendiendo por el puente: lo que digan los repetidores ya no cuenta. */
  bridged: boolean;
  /** Ya está el enlace. */
  readonly finish: (link: Link) => void;
  readonly fail: (error: unknown) => void;
  readonly trouble: (what: Trouble) => void;
}

function drop(table: Table): void {
  const failed = table.mine;
  table.mine = null;
  failed?.close();
}

/** Queda en los repetidores. @returns cómo marcharse */
function meetAtRelays(table: Table, code: string, host: boolean, relays: readonly string[]): () => void {
  const config = { appId: APP, password: code, ...(relays.length > 0 ? { relayConfig: { urls: [...relays] } } : {}) };
  let leave = (): void => undefined, retry = 0;
  const settle = (made: PeerLink): void => {
    made.ready.then(() => {
      if (table.done || made !== table.mine) return;
      setTimeout(leave, FAREWELL_MS);
      table.finish(made);
    }, (error: unknown) => {
      if (table.done || made !== table.mine) return;
      leave();
      table.fail(error);
    });
  };
  /** Se apunta con el código, y espera al otro. */
  const enter = (attempt: number): void => {
    const room = joinRoom(config, `${APP}-${code}`), post = room.makeAction<Letter>('letter');
    /** De quien está al otro lado, para no hacer caso a un tercero que escriba el mismo código. */
    let partner = '', gone = false;
    leave = () => {
      gone = true;
      void room.leave().catch(() => undefined);
    };
    const off = (): boolean => table.done || table.bridged || gone;
    /** Se vuelve a empezar. Los nombres con que los navegadores esconden las direcciones de la red de casa no siempre se resuelven a la primera. */
    const again = (why: unknown): void => {
      if (off()) return;
      console.warn(`Attempt ${attempt} to meet failed:`, why);
      drop(table);
      leave();
      table.trouble(attempt === 1 ? 'searching' : 'refused');
      if (attempt < MOST_ATTEMPTS) retry = window.setTimeout(() => enter(attempt + 1), RETRY_MS);
    };
    const open = (peerId: string): PeerLink => {
      partner = peerId;
      const made = table.mine = new PeerLink();
      settle(made);
      return made;
    };
    room.onError((error) => { if (error.code === 'peer-connect-failed') again(error.message); });
    if (host) {
      room.onPeerJoin(({ peerId }) => {
        if (table.mine || off()) return;
        open(peerId).invite().then((invite) => post.send({ invite }, { target: peerId })).catch(again);
      });
    }
    post.onMessage((letter, { peerId }) => {
      if (off() || typeof letter !== 'object' || letter === null) return;
      if (!host && 'invite' in letter && !table.mine) open(peerId).reply(String(letter.invite)).then((reply) => post.send({ reply }, { target: peerId })).catch(again);
      else if (host && 'reply' in letter && table.mine && peerId === partner) table.mine.accept(String(letter.reply)).catch(again);
    });
    room.onPeerLeave(({ peerId }) => {
      // Se fue antes de terminar: la sala sigue abierta para quien venga.
      if (!off() && peerId === partner) drop(table);
    });
  };
  enter(1);
  return () => {
    window.clearTimeout(retry);
    leave();
  };
}

/** Queda en el puente. Manda quien ha creado la sala: prueba la conexión directa y, si no sale pronto, dice de seguir por el puente. */
function meetAtBridge(table: Table, address: string, host: boolean): Bridge {
  let giveUp = 0;
  /** Quien ha creado la sala ha dicho que la conexión directa vale. */
  let agreed = false;
  const giveIn = (why: unknown): void => { if (!table.done) console.warn('No direct connection:', why); };
  /** Se queda con la conexión directa, y deja el puente. */
  const direct = (made: PeerLink): void => {
    if (table.done || made !== table.mine) return;
    window.clearTimeout(giveUp);
    table.finish(made);
  };
  const through = (): void => {
    window.clearTimeout(giveUp);
    const link = table.done ? null : bridge.link();
    if (!link) return;
    drop(table);
    table.finish(link);
  };
  const invite = (): void => {
    if (table.done) return;
    drop(table);
    table.bridged = true;
    const made = table.mine = new PeerLink();
    made.invite().then((text) => bridge.send({ invite: text })).catch(giveIn);
    made.ready.then(() => {
      if (table.done || made !== table.mine) return;
      bridge.send({ direct: true });
      direct(made);
    }, giveIn);
    giveUp = window.setTimeout(() => {
      if (table.done || made !== table.mine) return;
      bridge.send({ through: true });
      through();
    }, DIRECT_MS);
  };
  const answer = (text: string): void => {
    drop(table);
    table.bridged = true;
    agreed = false;
    const made = table.mine = new PeerLink();
    made.reply(text).then((reply) => bridge.send({ reply })).catch(giveIn);
    made.ready.then(() => { if (agreed) direct(made); }, giveIn);
  };
  const bridge = new Bridge(address, {
    partner: (here) => {
      if (table.done) return;
      window.clearTimeout(giveUp);
      if (!here) {
        if (table.bridged) drop(table);
        table.bridged = false;
        return;
      }
      table.trouble('searching');
      if (!host) return;
      // Si ya se estaban entendiendo por los repetidores, se les deja terminar.
      if (table.mine) giveUp = window.setTimeout(invite, DIRECT_MS);
      else invite();
    },
    letter: (letter) => {
      if (table.done) return;
      if (host) {
        if ('reply' in letter && table.bridged) table.mine?.accept(String(letter.reply)).catch(giveIn);
      } else if ('invite' in letter) answer(String(letter.invite));
      else if ('direct' in letter && table.bridged) {
        agreed = true;
        const { mine } = table;
        mine?.ready.then(() => direct(mine), giveIn);
      } else if ('through' in letter) through();
    },
    full: () => { if (!table.done) table.trouble('full'); },
  });
  return bridge;
}

/** @param host quien ha creado la sala, que es quien invita; @param trouble cómo va, cuando no sale a la primera */
export function meet(code: string, host: boolean, trouble: (what: Trouble) => void, { relays = [], bridge: address = '' }: Places = {}): Meeting {
  let bridge: Bridge | null = null, leaveRelays = (): void => undefined, wait = 0, table: Table | null = null;
  const link = new Promise<Link>((resolve, reject) => {
    const at: Table = table = {
      mine: null, done: false, bridged: false, trouble,
      finish: (made) => {
        at.done = true;
        window.clearTimeout(wait);
        // Lo que no se ha usado para quedar ya no hace falta.
        if (made.bridged) leaveRelays();
        else setTimeout(() => { leaveRelays(); bridge?.leave(); }, FAREWELL_MS);
        resolve(made);
      },
      fail: (error) => {
        at.done = true;
        bridge?.leave();
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    };
    const start = (): void => { if (!at.done) leaveRelays = meetAtRelays(at, code, host, relays); };
    if (address) {
      bridge = meetAtBridge(at, seatAt(address, code, host), host);
      wait = window.setTimeout(start, BRIDGE_FIRST_MS);
    } else start();
  });
  link.catch(() => undefined);
  return {
    link,
    get reachable() { return relaysUp() > 0 || (bridge?.open ?? false); },
    cancel: () => {
      if (!table || table.done) return;
      table.done = true;
      window.clearTimeout(wait);
      drop(table);
      leaveRelays();
      bridge?.leave();
    },
  };
}
