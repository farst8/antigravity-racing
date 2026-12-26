import { describe, expect, it, vi } from 'vitest';
import { findInvite, isAddress, packInvite, unpackInvite } from '../src/net/invite';
import type { Link, Message } from '../src/net/link';
import type { Match, NetPilot, Terms } from '../src/net/room';
import { Room, cleanName } from '../src/net/room';
import { weightOf, writeDesign } from '../src/shipyard/blueprint';
import { MODELS } from '../src/shipyard/drafts';
import { shipAt } from '../src/shipyard/fleet';

const FINGERPRINT = Array.from({ length: 32 }, (_, i) => (i * 7 + 3).toString(16).padStart(2, '0').toUpperCase()).join(':');
/** Como lo escribe Chrome: las claves, dentro del canal, y las direcciones de casa, escondidas. */
const CHROME = [
  'v=0', 'o=- 4611731400430051336 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=msid-semantic: WMS', 'm=application 51000 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 203.0.113.9',
  'a=candidate:1 1 udp 2113937151 1b2c3d4e-0011-2233-4455-66778899aabb.local 51000 typ host generation 0 network-cost 999', 'a=candidate:2 1 udp 1677729535 203.0.113.9 51000 typ srflx raddr 0.0.0.0 rport 0 generation 0 network-cost 999',
  'a=candidate:3 1 tcp 1518280447 192.168.1.20 9 typ host tcptype active generation 0', 'a=ice-ufrag:Ab1+', 'a=ice-pwd:0123456789abcdefghijKLMN', 'a=ice-options:trickle', `a=fingerprint:sha-256 ${FINGERPRINT}`, 'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000', '',
].join('\r\n');
/** Como lo escribe Firefox: la huella, al principio, y con IPv6. */
const FIREFOX = [
  'v=0', 'o=mozilla...THIS_IS_SDPARTA-99.0 123 0 IN IP4 0.0.0.0', 's=-', 't=0 0', `a=fingerprint:sha-256 ${FINGERPRINT}`, 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
  'a=candidate:0 1 UDP 2122252543 192.168.1.30 40123 typ host', 'a=candidate:2 1 UDP 2122187007 2001:db8::7:21 40124 typ host', 'a=candidate:4 1 TCP 2105524479 192.168.1.30 9 typ host tcptype active',
  'a=candidate:1 1 UDP 1686052863 198.51.100.4 40123 typ srflx raddr 192.168.1.30 rport 40123', 'a=sendrecv', 'a=ice-pwd:fedcba98765432100123456789abcdef', 'a=ice-ufrag:9f8e7d6c', 'a=mid:0', 'a=setup:active', 'a=sctp-port:5000', '',
].join('\r\n');

const places = (sdp: string): string[] => [...sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+ \d+ typ \S+)/gim)].map(([, place]) => place);

describe('la invitación que se copia a mano', () => {
  it('lleva lo que hace falta para conectar, venga del navegador que venga', () => {
    const offer = unpackInvite(packInvite('offer', CHROME)), answer = unpackInvite(packInvite('answer', FIREFOX));
    expect([offer.type, answer.type]).toEqual(['offer', 'answer']);
    expect(places(offer.sdp)).toEqual(['1b2c3d4e-0011-2233-4455-66778899aabb.local 51000 typ host', '203.0.113.9 51000 typ srflx']);
    expect(places(answer.sdp)).toEqual(['192.168.1.30 40123 typ host', '2001:0db8:0000:0000:0000:0000:0007:0021 40124 typ host', '198.51.100.4 40123 typ srflx']);
    for (const { sdp } of [offer, answer]) expect(sdp).toContain(`a=fingerprint:sha-256 ${FINGERPRINT}`);
    expect(offer.sdp).toMatch(/a=ice-ufrag:Ab1\+\r\na=ice-pwd:0123456789abcdefghijKLMN/);
    expect(answer.sdp).toMatch(/a=ice-ufrag:9f8e7d6c\r\na=ice-pwd:fedcba98765432100123456789abcdef/);
  });

  it('lleva también la dirección de una red privada, con la misma puerta', () => {
    const { sdp } = unpackInvite(packInvite('offer', CHROME, '100.64.0.5'));
    expect(places(sdp)).toEqual(['1b2c3d4e-0011-2233-4455-66778899aabb.local 51000 typ host', '100.64.0.5 51000 typ host', '203.0.113.9 51000 typ srflx']);
    expect(packInvite('offer', CHROME, 'no es una dirección')).toBe(packInvite('offer', CHROME));
    expect(['100.64.0.5', '100.64.0', '100.64.0.256', '1..2.3', 'pc.local'].map(isAddress)).toEqual([true, false, false, false, false]);
  });

  it('se encuentra entre otras palabras y aunque el mensaje la parta en líneas', () => {
    const invite = packInvite('offer', CHROME);
    expect(invite.length).toBeLessThan(160);
    expect(findInvite('offer', `[20:31] Ana: ¡vente! ${invite} ¿puedes?`)).toBe(invite);
    expect(findInvite('offer', `${invite.slice(0, 60)}\n${invite.slice(60)}\n`)).toBe(invite);
    expect(findInvite('answer', invite)).toBeNull();
  });

  it('a medias, cambiada o inventada no vale', () => {
    const invite = packInvite('offer', CHROME), other = invite[50] === 'x' ? 'y' : 'x';
    expect(findInvite('offer', invite.slice(0, -5))).toBeNull();
    expect(findInvite('offer', invite.slice(0, 50) + other + invite.slice(51))).toBeNull();
    expect(findInvite('offer', `AGR-${'A'.repeat(120)}`)).toBeNull();
    expect(findInvite('offer', 'AGR-hola')).toBeNull();
  });
});

const ANA: NetPilot = { name: 'Ana', ship: 5, livery: 1, engine: 0.7 }, LEO: NetPilot = { name: '', ship: 9, livery: 0, engine: 0.5 }, TERMS: Terms = { course: 'metro', difficulty: 1, physics: 0 };

/** Dos salas unidas por un cable: lo que manda una llega a la otra al vaciar el buzón. */
function rooms({ versions = ['1', '1'] }: { versions?: readonly string[] } = {}) {
  const mail: Array<() => void> = [], links: Link[] = [];
  for (const me of [0, 1]) {
    links.push({
      bridged: false, delay: 40, onMessage: () => undefined, onPacket: () => undefined, onClose: () => undefined, sendPacket: () => undefined, close: () => undefined,
      send: (message: Message) => { const text = JSON.stringify(message); mail.push(() => links[1 - me].onMessage(JSON.parse(text) as Message)); },
    });
  }
  const news = [0, 1].map(() => ({ changed: vi.fn(), start: vi.fn<(match: Match) => void>(), go: vi.fn(), quit: vi.fn(), closed: vi.fn<(reason: string) => void>() }));
  const [host, guest] = [ANA, LEO].map((pilot, me) => new Room(links[me], me === 0, pilot, me === 0 ? TERMS : { ...TERMS, course: 'marea' }, { version: versions[me], liveries: 9, physics: 2, allows: (course) => ['metro', 'marea'].includes(course) }, news[me]));
  const deliver = (): void => { while (mail.length > 0) mail.shift()?.(); };
  deliver();
  return { host, guest, news, links, deliver };
}

describe('la sala', () => {
  it('cada uno ve al otro, y vale la pista de quien la ha creado', () => {
    const { host, guest } = rooms();
    expect(host.other).toEqual(LEO);
    expect(guest.other).toEqual(ANA);
    expect([host.otherName, guest.otherName]).toEqual(['Player 2', 'Ana']);
    expect(guest.terms).toEqual(TERMS);
  });

  it('empieza cuando los dos están listos, con lo mismo en los dos', () => {
    vi.useFakeTimers();
    const { host, guest, news: [a, b], deliver } = rooms();
    guest.setReady(true);
    deliver();
    expect(host.otherIsReady).toBe(true);
    expect(a.start).not.toHaveBeenCalled();
    host.setReady(true);
    deliver();
    const [[mine]] = a.start.mock.calls, [[theirs]] = b.start.mock.calls;
    expect({ ...mine, me: 1 }).toEqual(theirs);
    expect(mine.pilots).toEqual([ANA, LEO]);
    // No se sale hasta que la pista está cargada en los dos, y quien avisa espera lo que tarda el aviso.
    guest.loaded();
    deliver();
    expect(b.go).not.toHaveBeenCalled();
    host.loaded();
    deliver();
    expect(b.go).toHaveBeenCalledTimes(1);
    expect(a.go).not.toHaveBeenCalled();
    vi.advanceTimersByTime(25);
    expect(a.go).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('si se cambia de pista, hay que volver a decir que se está listo', () => {
    const { host, guest, news: [a], deliver } = rooms();
    guest.setReady(true);
    deliver();
    host.setTerms({ ...TERMS, course: 'marea' });
    host.setReady(true);
    deliver();
    expect(a.start).not.toHaveBeenCalled();
    expect(guest.ready).toBe(false);
    expect(guest.terms.course).toBe('marea');
    guest.setTerms(TERMS);
    expect(guest.terms.course).toBe('marea');
  });

  it('tras una carrera se puede correr otra, aunque uno vuelva antes que el otro', () => {
    const { host, guest, news: [a, b], deliver } = rooms();
    const both = (act: (room: Room) => void): void => { for (const room of [host, guest]) act(room); deliver(); };
    both((room) => room.setReady(true));
    guest.quit();
    deliver();
    expect(a.quit).toHaveBeenCalledTimes(1);
    guest.setReady(true);
    deliver();
    expect(a.start).toHaveBeenCalledTimes(1);
    host.quit();
    host.setReady(true);
    deliver();
    expect(a.start).toHaveBeenCalledTimes(2);
    expect(b.start.mock.calls.map(([{ round }]) => round)).toEqual([1, 2]);
  });

  it('con versiones distintas se dice y se acaba', () => {
    const { news } = rooms({ versions: ['1', '2'] });
    for (const { closed } of news) expect(closed.mock.calls[0]?.[0]).toMatch(/Different versions/);
  });

  it('si el otro se va, se sabe', () => {
    const { guest, news: [a, b], deliver } = rooms();
    guest.leave();
    deliver();
    expect(a.closed).toHaveBeenCalledWith('Player 2 has left the room');
    expect(b.closed).not.toHaveBeenCalled();
  });

  it('una nave hecha por el otro llega con su plano, y si el plano hace trampa no llega', () => {
    const { host, guest, news: [a, b], deliver, links } = rooms(), [{ about, ...plan }] = MODELS, design = { code: writeDesign(plan), name: plan.name };
    expect(about).toBeTruthy();
    guest.setPilot({ ...LEO, ship: 100, design });
    deliver();
    const { ship } = host.other!;
    // El número es el que le da este equipo, y no el que tiene en el suyo.
    expect([ship >= 200, shipAt(ship).name, shipAt(ship).weight]).toEqual([true, plan.name, weightOf(plan)]);
    for (const room of [host, guest]) { room.setReady(true); deliver(); }
    const [[mine]] = a.start.mock.calls, [[theirs]] = b.start.mock.calls;
    expect(mine.pilots[1].ship).toBe(ship);
    expect([shipAt(mine.pilots[1].ship), shipAt(theirs.pilots[1].ship)]).toEqual([shipAt(ship), shipAt(ship)]);
    for (const wrong of [{ ...design, code: writeDesign({ ...plan, body: 4, boost: 4, grip: 4 }) }, { ...design, code: 'ABCD' }, { code: design.code }, 'x', null]) links[0].onMessage({ type: 'pilot', ...LEO, ship: 5, ready: 0, where: 'room', design: wrong } as unknown as Message);
    expect(host.other!.ship).toBe(ship);
  });

  it('no hace caso a nada que no cuadre', () => {
    const { host, guest, news: [a, b], links } = rooms(), odd = (to: number, message: object): void => links[to].onMessage(message as Message);
    for (const wrong of [{ ship: 999 }, { ship: 1.5 }, { livery: -1 }, { engine: 'x' }, { engine: null }, { name: 7 }, { where: 'luna' }]) odd(0, { type: 'pilot', ...LEO, ready: 0, where: 'room', ...wrong });
    expect(host.other).toEqual(LEO);
    odd(0, { type: 'pilot', ...LEO, name: '<b>Leo</b>\n con un nombre larguísimo', engine: 40, ready: -1, where: 'room' });
    expect(host.other).toEqual({ ...LEO, name: cleanName('bLeob con un nombre'), engine: 1 });
    odd(1, { type: 'terms', course: 'original-3', difficulty: 1, physics: 0, revision: 4 });
    odd(1, { type: 'terms', course: 'metro', difficulty: 9, physics: 0, revision: 4 });
    odd(0, { type: 'terms', course: 'marea', difficulty: 0, physics: 0, revision: 4 });
    expect([host.terms, guest.terms]).toEqual([TERMS, TERMS]);
    odd(1, { type: 'start', ...TERMS, round: 1, seed: 5, pilots: [ANA] });
    odd(0, { type: 'start', ...TERMS, round: 1, seed: 5, pilots: [ANA, LEO] });
    odd(1, { type: 'go', round: 0 });
    odd(1, { type: 'otra cosa' });
    for (const { start, go } of [a, b]) for (const call of [start, go]) expect(call).not.toHaveBeenCalled();
  });
});
