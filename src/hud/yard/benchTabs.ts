import type { Slot } from '../../shipyard/catalogue';
import { COLOURS, EMBLEMS, EXTRAS, FINISHES, FLAMES, GLASSES, NOTCHES, PARTS, PATTERNS, SIZES } from '../../shipyard/catalogue';
import type { Blueprint, Rated, Trait } from '../../shipyard/blueprint';
import { BALLASTS, COSTS, GRADES, NO_NUMBER, hasExtra, isSound, kilosOf } from '../../shipyard/blueprint';
import { emblemPicture } from '../../rendering/shipyard/emblems';
import type { Shot } from '../../rendering/showroom';
import { REAR_YAW } from '../../rendering/showroom';
import { hex } from '../shipCard';
import type { BoardLine, Choice, Grid, Strip } from './pickBoard';

/** Lo que las pestañas necesitan del banco: el plano que hay encima, y cambiarlo. */
export interface Bench {
  readonly plan: () => Blueprint;
  readonly change: (next: Partial<Blueprint>) => void;
  /** Enseña cómo quedaría, sin cambiar la nave; con nada, la nave tal como está. */
  readonly tryOn: (next: Partial<Blueprint> | null) => void;
  /** Los puntos no llegan para esa letra. */
  readonly refuse: (trait: Rated, grade: number) => void;
  readonly name: () => string;
  readonly nameNote: () => string;
  readonly rename: () => void;
  readonly suggest: () => void;
  readonly shuffle: (what: 'parts' | 'paint' | 'all') => void;
}

export interface Tab {
  readonly name: string;
  /** Qué se hace en ella, en una frase. */
  readonly about: (plan: Blueprint) => string;
  /** La parte que se cambia, para señalar lo que pesa. */
  readonly slot?: Slot | 'extras' | 'ballast';
  readonly rear?: boolean;
  readonly lines: readonly BoardLine[];
}

const PLACES = ['Far back', 'Back', 'Middle', 'Forward', 'Far forward'] as const satisfies { readonly length: typeof NOTCHES };
const TILTS = ['Down', 'Drooping', 'Level', 'Raised', 'Up'] as const satisfies { readonly length: typeof NOTCHES };

// Las miniaturas enseñan la pieza, no la nave: se acercan a ella y dejan fuera lo que la tapa. La nave entera, con la pieza puesta, ya está al lado y en grande.
const NO_WINGS = { wings: 0 } as const satisfies Partial<Blueprint>;
const BARE = { ...NO_WINGS, extras: 0 } as const satisfies Partial<Blueprint>;
const bare = (slot: Slot): Partial<Blueprint> => (slot === 'hull' ? { ...BARE, fins: 0 } : slot === 'wings' ? { extras: 0 } : BARE);
const CLOSE_UPS: Partial<Record<Slot, Shot>> = {
  nose: { zoom: 2.1, aim: [1, -17] },
  cockpit: { zoom: 2.2, aim: [6, 1] },
  fins: { zoom: 1.9, aim: [6, 15], yaw: REAR_YAW },
  engines: { zoom: 1.9, aim: [3, 18], yaw: REAR_YAW },
};

const plain = (labels: readonly string[]) => (): readonly Choice[] => labels.map((label) => ({ label }));
const signed = (part: number): string => (part === 0 ? 'None' : `${part > 0 ? '+' : '\u2212'}${Math.abs(Math.round(part * 100))}%`);
const kilos = (weight: number): string => (weight < 1 ? '0 kg' : `${Math.round(weight)} kg`);

/** Las secciones del banco, en el orden en el que se monta una nave: las piezas de proa a popa, la pintura y, con el peso ya a la vista, las características. */
export function benchTabs(bench: Bench): readonly Tab[] {
  const { plan, change } = bench;
  const parts = (slot: Slot): Grid => ({
    kind: 'grid', label: slot, shot: CLOSE_UPS[slot], value: () => plan()[slot], choose: (i) => change({ [slot]: i }), tryOn: (i) => bench.tryOn(i === null ? null : { [slot]: i }), sample: (i) => ({ ...plan(), ...bare(slot), [slot]: i }),
    choices: () => PARTS[slot].map(({ name }, i) => ({ label: name, detail: kilos(kilosOf({ ...plan(), [slot]: i }, slot)) })),
  });
  const strip = (label: string, trait: Trait, labels: readonly string[], rest: Pick<Strip, 'hidden' | 'note'> = {}): Strip =>
    ({ kind: 'strip', label, choices: plain(labels), value: () => plan()[trait], choose: (i) => change({ [trait]: i }), ...rest });
  const colours = (label: string, trait: 'paint' | 'second' | 'trim' | 'glass'): Strip => {
    const list = trait === 'glass' ? GLASSES : COLOURS, swatches = list.map(({ name, value }) => ({ label: name, swatch: hex(value) }));
    return { kind: 'strip', label, choices: () => swatches, value: () => plan()[trait], choose: (i) => change({ [trait]: i }), note: () => list[plan()[trait]].name };
  };
  const rating = (label: string, trait: Rated, note: string): Strip => ({
    kind: 'strip', label, note: () => note, value: () => plan()[trait],
    choices: () => GRADES.map((grade, i) => ({ label: grade, detail: `${COSTS[trait][i]} pt${COSTS[trait][i] === 1 ? '' : 's'}`, barred: !isSound({ ...plan(), [trait]: i }) })),
    choose: (i) => {
      if (isSound({ ...plan(), [trait]: i })) change({ [trait]: i });
      else bench.refuse(trait, i);
    },
  });
  const fires = FLAMES.map(({ name, value }) => ({ label: name, swatch: value === null ? 'linear-gradient(135deg, #5fa4ff 48%, #ff7a4d 52%)' : hex(value) }));
  const flames: Strip = { kind: 'strip', label: 'Engine fire', choices: () => fires, value: () => plan().flame, choose: (flame) => change({ flame }), note: () => FLAMES[plan().flame].name };
  const wingless = { hidden: () => plan().wings === 0 }, numberless = (): boolean => plan().number === NO_NUMBER;
  const noteOf = (slot: Slot) => (p: Blueprint): string => PARTS[slot][p[slot]].note;
  return [
    { name: 'Front', slot: 'nose', about: noteOf('nose'), lines: [parts('nose'), strip('Size', 'noseSize', SIZES)] },
    { name: 'Rear', slot: 'hull', about: noteOf('hull'), lines: [parts('hull'), strip('Length', 'length', SIZES), strip('Width', 'width', SIZES), strip('Height', 'height', SIZES)] },
    { name: 'Cockpit', slot: 'cockpit', about: noteOf('cockpit'), lines: [parts('cockpit'), strip('Position', 'seat', PLACES)] },
    { name: 'Wings', slot: 'wings', about: noteOf('wings'), lines: [parts('wings'), strip('Span', 'span', SIZES, wingless), strip('Position', 'wingPlace', PLACES, wingless), strip('Angle', 'wingTilt', TILTS, wingless)] },
    { name: 'Tail', slot: 'fins', about: noteOf('fins'), lines: [parts('fins'), strip('Size', 'finSize', SIZES, { hidden: () => plan().fins === 0 })] },
    { name: 'Engines', slot: 'engines', rear: true, about: (p) => `${noteOf('engines')(p)}. They also change how it sounds`, lines: [parts('engines'), strip('Size', 'engineSize', SIZES), flames] },
    {
      name: 'Extras', slot: 'extras', about: () => 'Put on as many as you like, or none',
      lines: [{
        kind: 'grid', label: 'extra', value: () => -1, on: (i) => hasExtra(plan(), i), choose: (i) => change({ extras: plan().extras ^ (1 << i) }), sample: (i) => ({ ...plan(), ...NO_WINGS, extras: 1 << i }),
        choices: () => EXTRAS.map(({ name, kilos: weight }) => ({ label: name, detail: kilos(weight) })),
      }],
    },
    {
      name: 'Paint', about: () => 'A pattern, four colours and how it shines',
      lines: [
        { kind: 'grid', label: 'pattern', value: () => plan().pattern, choose: (pattern) => change({ pattern }), tryOn: (pattern) => bench.tryOn(pattern === null ? null : { pattern }), sample: (pattern) => ({ ...plan(), pattern }), choices: plain(PATTERNS) },
        colours('Main colour', 'paint'), colours('Second colour', 'second'), colours('Details', 'trim'), colours('Glass', 'glass'), strip('Finish', 'finish', FINISHES),
      ],
    },
    {
      name: 'Emblem', about: () => 'On the sides, on the back and on the wings',
      lines: [
        { kind: 'grid', label: 'emblem', value: () => plan().emblem, choose: (emblem) => change({ emblem }), tryOn: (emblem) => bench.tryOn(emblem === null ? null : { emblem }), sample: () => null, picture: emblemPicture, choices: plain(EMBLEMS) },
      ],
    },
    {
      name: 'Name', about: () => 'It is painted on the sides, next to the number',
      lines: [
        { kind: 'action', label: 'Name', value: bench.name, note: bench.nameNote, accept: bench.rename },
        { kind: 'action', label: 'Suggest another name', accept: bench.suggest },
        // Las dos cifras del dorsal, cada una en su fila.
        { kind: 'strip', label: 'Number', note: () => 'First digit', choices: plain(['None', '\u2013', '1', '2', '3', '4', '5', '6', '7', '8', '9']), value: () => (numberless() ? 0 : Math.floor(plan().number / 10) + 1), choose: (i) => change({ number: i === 0 ? NO_NUMBER : (i - 1) * 10 + (numberless() ? 0 : plan().number % 10) }) },
        { kind: 'strip', label: '', note: () => 'Second digit', hidden: numberless, choices: plain(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']), value: () => plan().number % 10, choose: (i) => change({ number: plan().number - (plan().number % 10) + i }) },
        { kind: 'action', label: 'Shuffle the parts', note: () => 'Undo brings back what you had', accept: () => bench.shuffle('parts') },
        { kind: 'action', label: 'Shuffle the paint', accept: () => bench.shuffle('paint') },
        { kind: 'action', label: 'Shuffle everything', accept: () => bench.shuffle('all') },
      ],
    },
    {
      name: 'Performance', slot: 'ballast', about: () => 'You cannot afford an A in everything. The weight comes from the parts',
      lines: [
        rating('Body', 'body', 'More energy, and stronger in a knock'),
        rating('Boost', 'boost', 'How hard the boost pushes'),
        rating('Grip', 'grip', 'How fast it can corner without sliding'),
        { ...strip('Ballast', 'ballast', BALLASTS.map(signed)), note: () => 'Light ships start and turn better. Heavy ones are faster flat out' },
      ],
    },
  ];
}
