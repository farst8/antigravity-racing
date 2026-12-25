import { STUN } from './link';

/**
 * Cómo es la red de este equipo para que lo llamen directamente:
 * open: su router usa la misma puerta para todos, y quien la conozca puede llamar · strict: abre una puerta distinta para cada destino, así que la que
 * se le da al otro no vale; lo hacen casi todas las redes de móvil y las que reparten una dirección entre muchos clientes · shut: no deja salir estas
 * llamadas, como muchas redes de empresas · unknown: no se ha podido mirar.
 */
export type Outlook = 'open' | 'strict' | 'shut' | 'unknown';

/** Lo que tardan en contestar, de sobra, los servicios que dicen con qué dirección se nos ve. */
const PATIENCE_MS = 4000;

/** Una dirección vista desde fuera. */
export interface Door { readonly address: string; readonly port: number }

/** @param doors con qué dirección y puerta nos ve cada servicio, llamándolos a todos desde la misma puerta de aquí */
export function judge(doors: readonly Door[]): Outlook {
  const houses = doors.filter(({ address }) => address.includes('.'));
  // Con IPv6 no hay puertas que cambiar, pero solo sirve si el otro también lo tiene: manda lo que pase con IPv4.
  if (houses.length === 0) return doors.length > 0 ? 'open' : 'shut';
  return houses.some(({ address, port }) => houses.some((other) => other.address === address && other.port !== port)) ? 'strict' : 'open';
}

/** Mira cómo es la red preguntando a dos servicios distintos desde la misma puerta. */
export async function lookOut(): Promise<Outlook> {
  let peer: RTCPeerConnection;
  try { peer = new RTCPeerConnection({ iceServers: STUN.map((urls) => ({ urls })) }); } catch { return 'unknown'; }
  try {
    const doors: Door[] = [], asked = new Promise<void>((done) => {
      setTimeout(done, PATIENCE_MS);
      peer.onicecandidate = ({ candidate }) => {
        if (!candidate) done();
        else if (candidate.type === 'srflx' && candidate.address && candidate.port) doors.push({ address: candidate.address, port: candidate.port });
      };
    });
    peer.createDataChannel('look');
    await peer.setLocalDescription(await peer.createOffer());
    await asked;
    return judge(doors);
  } catch {
    return 'unknown';
  } finally {
    peer.close();
  }
}

/** Lo que conviene contar cuando los dos se han encontrado pero no hay manera de que hablen. */
export const REASONS: Readonly<Record<Outlook, string>> = {
  open: 'Your network is fine, so it is probably your friend’s that refuses direct calls. Mobile data often does: try another network there',
  strict: 'Your network is the one that refuses direct calls, as mobile data often does. Try another network here',
  shut: 'Your network blocks direct calls. Try another network here',
  unknown: 'One of your networks refuses direct calls, as mobile data often does. Try another network',
};
