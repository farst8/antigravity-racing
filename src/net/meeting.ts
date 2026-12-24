import { getRelaySockets, joinRoom } from 'trystero';
import { SYMBOLS } from '../generator/courseCode';
import { PeerLink } from './link';

/**
 * Dos equipos se encuentran con un código corto. Los dos se apuntan con él en unos repetidores públicos de mensajes (Nostr, con la biblioteca
 * Trystero), se intercambian por ahí la invitación y su respuesta, y desde que la conexión directa está hecha se marchan. Los repetidores no
 * guardan nada ni ven lo que se dicen: va cifrado con el propio código.
 */
const APP = 'carrera-antigravedad';
export const ROOM_CODE_LENGTH = 6;
/** Se sigue apuntado un momento más, para que al otro le dé tiempo a terminar. */
const FAREWELL_MS = 3000;
/** Si la conexión no sale, se vuelve a probar unas cuantas veces, dejando este rato en medio. */
const MOST_ATTEMPTS = 3;
const RETRY_MS = 600;

/** Un código al azar que nadie más vaya a tener a la vez. */
export const newRoomCode = (): string => Array.from(crypto.getRandomValues(new Uint32Array(ROOM_CODE_LENGTH)), (n) => SYMBOLS[n % SYMBOLS.length]).join('');

/** Repetidores que han contestado. Si pasa un rato y no hay ninguno, toca invitar a mano. */
export const relaysUp = (): number => Object.values(getRelaySockets()).filter(({ readyState }) => readyState === WebSocket.OPEN).length;

type Letter = { readonly invite: string } | { readonly reply: string };

export interface Meeting {
  /** Se cumple con el enlace ya hecho, y falla si se han encontrado pero no pueden hablarse directamente. */
  readonly link: Promise<PeerLink>;
  cancel(): void;
}

/** Se han encontrado, pero no hay manera de que se hablen directamente. */
export const UNREACHABLE = 'You found each other, but your networks do not let you connect directly';

/** @param host quien ha creado la sala, que es quien invita; @param trouble algo va mal, aunque se sigue intentando; @param relays otros repetidores en vez de los de siempre */
export function meet(code: string, host: boolean, trouble: (text: string) => void, relays: readonly string[] = []): Meeting {
  const config = { appId: APP, password: code, ...(relays.length > 0 ? { relayConfig: { urls: [...relays] } } : {}) };
  let mine: PeerLink | null = null, done = false, leave = (): void => undefined, retry = 0;

  const link = new Promise<PeerLink>((resolve, reject) => {
    const finish = (): void => {
      done = true;
      window.clearTimeout(retry);
    };
    const settle = (made: PeerLink): void => {
      made.ready.then(() => {
        if (done) return;
        finish();
        setTimeout(leave, FAREWELL_MS);
        resolve(made);
      }, (error: unknown) => {
        if (done || made !== mine) return;
        finish();
        leave();
        reject(error instanceof Error ? error : new Error(String(error)));
      });
    };
    /** Se apunta en los repetidores con el código, y espera al otro. */
    const enter = (attempt: number): void => {
      const room = joinRoom(config, `${APP}-${code}`), post = room.makeAction<Letter>('letter');
      /** De quien está al otro lado, para no hacer caso a un tercero que escriba el mismo código. */
      let partner = '', gone = false;
      leave = () => {
        gone = true;
        void room.leave().catch(() => undefined);
      };
      const drop = (): void => {
        const failed = mine;
        mine = null;
        failed?.close();
      };
      /** Se vuelve a empezar. Los nombres con que los navegadores esconden las direcciones de la red de casa no siempre se resuelven a la primera. */
      const again = (why: unknown): void => {
        if (done || gone) return;
        console.warn(`Attempt ${attempt} to meet failed:`, why);
        drop();
        leave();
        if (attempt === 1) trouble('You found each other. Trying to connect…');
        if (attempt === MOST_ATTEMPTS) trouble(UNREACHABLE);
        else retry = window.setTimeout(() => enter(attempt + 1), RETRY_MS);
      };
      room.onError((error) => { if (error.code === 'peer-connect-failed') again(error.message); });
      if (host) {
        room.onPeerJoin(({ peerId }) => {
          if (mine || done || gone) return;
          const made = mine = new PeerLink();
          partner = peerId;
          settle(made);
          made.invite().then((invite) => post.send({ invite }, { target: peerId })).catch(again);
        });
      }
      post.onMessage((letter, { peerId }) => {
        if (done || gone || typeof letter !== 'object' || letter === null) return;
        if (!host && 'invite' in letter && !mine) {
          const made = mine = new PeerLink();
          partner = peerId;
          settle(made);
          made.reply(String(letter.invite)).then((reply) => post.send({ reply }, { target: peerId })).catch(again);
        } else if (host && 'reply' in letter && mine && peerId === partner) mine.accept(String(letter.reply)).catch(again);
      });
      room.onPeerLeave(({ peerId }) => {
        // Se fue antes de terminar: la sala sigue abierta para quien venga.
        if (!done && !gone && peerId === partner) drop();
      });
    };
    enter(1);
  });
  link.catch(() => undefined);
  return {
    link,
    cancel: () => {
      if (done) return;
      done = true;
      window.clearTimeout(retry);
      mine?.close();
      leave();
    },
  };
}
