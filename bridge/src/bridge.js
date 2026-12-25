import { DurableObject } from 'cloudflare:workers';

/**
 * Puente para correr a distancia cuando las redes de los dos jugadores no se dejan llamar directamente. Es un programa de Cloudflare Workers: cada
 * código de sala es un objeto (Durable Object) con dos asientos, y todo lo que dice uno se le pasa al otro tal cual. No sabe nada de la carrera,
 * no guarda nada, y el juego solo lo usa cuando la conexión directa no sale.
 *
 * Lo que dice el propio puente empieza por «!»: «!1» o «!2» es cuántos hay en la sala, y «!pong» contesta a «!ping» sin despertar al objeto.
 */
const ROOM = /^\/room\/([A-Z0-9]{6})$/;
const SEATS = ['host', 'guest'];
/** Un asiento sin señales de vida en este rato se puede ocupar: quien estaba ha cerrado de golpe. El juego llama cada cuatro segundos. */
const STALE_MS = 15_000;
/** Lo que mide como mucho un mensaje, y cuántos se admiten por segundo a cada uno: a la carrera le sobra con la cuarta parte. */
const MOST_BYTES = 16 * 1024;
const MOST_PER_SECOND = 200;
/** Con qué se cuelga a quien llega a una sala llena. */
const TAKEN = 4001;

/** Solo se atiende al juego: su página, una copia abierta desde el disco (su origen es «null») y el propio equipo de quien lo desarrolla. */
function isWelcome(origin, pages) {
  if (origin === null || origin === 'null') return true;
  return pages.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url), code = ROOM.exec(pathname)?.[1];
    if (pathname === '/') return new Response('The bridge is up.\n');
    if (!code || !SEATS.includes(searchParams.get('seat'))) return new Response('There is nothing here.\n', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('This is only for the game.\n', { status: 426 });
    if (!isWelcome(request.headers.get('Origin'), env.PAGES)) return new Response('This bridge belongs to another page.\n', { status: 403 });
    return env.ROOMS.getByName(code).fetch(request);
  },
};

export class Room extends DurableObject {
  /** Mensajes de cada uno en el segundo en curso. */
  pace = new WeakMap();

  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('!ping', '!pong'));
  }

  async fetch(request) {
    const seat = new URL(request.url).searchParams.get('seat'), { 0: theirs, 1: ours } = new WebSocketPair();
    const sitting = this.ctx.getWebSockets(seat).filter(({ readyState }) => readyState === WebSocket.OPEN);
    if (sitting.some((socket) => this.isAlive(socket))) {
      ours.accept();
      ours.close(TAKEN, 'taken');
      return new Response(null, { status: 101, webSocket: theirs });
    }
    for (const socket of sitting) socket.close(1001, 'replaced');
    this.ctx.acceptWebSocket(ours, [seat]);
    ours.serializeAttachment({ since: Date.now() });
    this.tell(sitting);
    return new Response(null, { status: 101, webSocket: theirs });
  }

  isAlive(socket) {
    const heard = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0;
    return Date.now() - Math.max(heard, socket.deserializeAttachment()?.since ?? 0) < STALE_MS;
  }

  /** Los que están en la sala. @param gone los que se acaban de ir, que aún salen en la lista */
  present(gone) { return this.ctx.getWebSockets().filter((socket) => socket.readyState === WebSocket.OPEN && !gone.includes(socket)); }

  /** Dice a todos cuántos son. */
  tell(gone) {
    const here = this.present(gone);
    for (const socket of here) socket.send(`!${here.length}`);
  }

  webSocketMessage(from, message) {
    const second = Math.floor(Date.now() / 1000), pace = this.pace.get(from), count = pace?.second === second ? pace.count + 1 : 1;
    this.pace.set(from, { second, count });
    if (count > MOST_PER_SECOND || (typeof message === 'string' ? message.length : message.byteLength) > MOST_BYTES) {
      from.close(1008, 'too much');
      this.tell([from]);
      return;
    }
    for (const socket of this.present([from])) socket.send(message);
  }

  webSocketClose(socket) { this.tell([socket]); }

  webSocketError(socket) { this.tell([socket]); }
}
