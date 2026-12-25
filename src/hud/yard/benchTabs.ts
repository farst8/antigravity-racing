import type { Slot } from '../../shipyard/catalogue';
import { COLOURS, EXTRAS, GLASSES, NOTCHES, PARTS, PATTERNS, SIZES } from '../../shipyard/catalogue';
import type { Blueprint, Rated, Trait } from '../../shipyard/blueprint';
import { BALLASTS, COSTS, GRADES, NO_NUMBER, hasExtra, isSound, kilosOf } from '../../shipyard/blueprint';
import { hex } from '../shipCard';
import type { BoardLine, Choice, Grid, Strip } from './pickBoard';

/** Lo que las pestañas necesitan del banco: el plano que hay encima, y cambiarlo. */
export interface Bench {
  readonly plan: () => Blueprint;
  readonly change: (next: Partial<Blueprint>) => void;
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

const plain = (labels: readonly string[]) => (): readonly Choice[] => labels.map((label) => ({ label }));
const signed = (part: number): string => (part === 0 ? 'None' : `${part > 0 ? '+' : '\u2212'}${Math.abs(Math.round(part * 100))}%`);
const kilos = (weight: number): string => (weight < 1 ? '0 kg' : `${Math.round(weight)} kg`);

/** Las secciones del banco, en el orden en el que se monta una nave: las piezas de proa a popa, la pintura y, con el peso ya a la vista, las características. */
export function benchTabs(bench: Bench): readonly Tab[] {
  const { plan, change } = bench;
  const parts = (slot: Slot, rear = false): Grid => ({
    kind: 'grid', label: slot, rear, value: () => plan()[slot], choose: (i) => change({ [slot]: i }), sample: (i) => ({ ...plan(), [slot]: i }),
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
  const wingless = { hidden: () => plan().wings === 0 }, numberless = (): boolean => plan().number === NO_NUMBER;
  const noteOf = (slot: Slot) => (p: Blueprint): string => PARTS[slot][p[slot]].note;
  return [
    { name: 'Hull', slot: 'hull', about: noteOf('hull'), lines: [parts('hull'), strip('Length', 'length', SIZES), strip('Width', 'width', SIZES), strip('Height', 'height', SIZES)] },
    { name: 'Nose', slot: 'nose', about: noteOf('nose'), lines: [parts('nose'), strip('Size', 'noseSize', SIZES)] },
    { name: 'Cockpit', slot: 'cockpit', about: noteOf('cockpit'), lines: [parts('cockpit'), strip('Position', 'seat', PLACES)] },
    { name: 'Wings', slot: 'wings', about: noteOf('wings'), lines: [parts('wings'), strip('Span', 'span', SIZES, wingless), strip('Position', 'wingPlace', PLACES, wingless), strip('Angle', 'wingTilt', TILTS, wingless)] },
    { name: 'Fins', slot: 'fins', about: noteOf('fins'), lines: [parts('fins'), strip('Size', 'finSize', SIZES, { hidden: () => plan().fins === 0 })] },
    { name: 'Engines', slot: 'engines', rear: true, about: (p) => `${noteOf('engines')(p)}. They also change how it sounds`, lines: [parts('engines', true), strip('Size', 'engineSize', SIZES)] },
    {
      name: 'Extras', slot: 'extras', about: () => 'Put on as many as you like, or none',
      lines: [{
        kind: 'grid', label: 'extra', value: () => -1, on: (i) => hasExtra(plan(), i), choose: (i) => change({ extras: plan().extras ^ (1 << i) }), sample: (i) => ({ ...plan(), extras: plan().extras | (1 << i) }),
        choices: () => EXTRAS.map(({ name, kilos: weight }) => ({ label: name, detail: kilos(weight) })),
      }],
    },
    {
      name: 'Paint', about: () => 'A pattern, and four colours',
      lines: [
        { kind: 'grid', label: 'pattern', value: () => plan().pattern, choose: (pattern) => change({ pattern }), sample: (pattern) => ({ ...plan(), pattern }), choices: plain(PATTERNS) },
        colours('Main colour', 'paint'), colours('Second colour', 'second'), colours('Details', 'trim'), colours('Glass', 'glass'),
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
