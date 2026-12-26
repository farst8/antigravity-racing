/**
 * Lo que hay en el astillero: las piezas de cada parte de una nave y lo que pesan, las medidas, los dibujos y los colores. Como en el
 * original, donde una nave propia es un frontal, una trasera y unas alas, y cada pieza suma su peso (fzx_machine.h, CustomMachine;
 * racer.c, sCustomFrontWeights y compañía): la proa y la popa hacen el casco entre las dos, y casan todas con todas. Las piezas, el
 * reparto en seis partes y los kilos son nuestros.
 *
 * El orden de estas listas va en los códigos de las naves: lo nuevo se añade al final.
 */
export interface Part {
  readonly name: string;
  /** Lo que pesa en su medida normal. */
  readonly kilos: number;
  readonly note: string;
  /** Cómo se la nombra al describir la nave entera; sin decirlo, por su nombre. */
  readonly phrase?: string;
}

/** Las partes en las que siempre hay una pieza, y solo una. */
export type Slot = 'hull' | 'nose' | 'cockpit' | 'wings' | 'fins' | 'engines';

export const PARTS: Readonly<Record<Slot, readonly Part[]>> = {
  hull: [
    { name: 'Wedge', kilos: 420, note: 'Broad shoulders that close towards the back' },
    { name: 'Spine', kilos: 380, note: 'A tall, narrow ridge down the middle' },
    { name: 'Shoulders', kilos: 500, note: 'Wider than the front, with an air intake on each side' },
    { name: 'Shell', kilos: 470, note: 'A dome of flat plates' },
    { name: 'Slab', kilos: 560, note: 'Low, wide and square' },
    { name: 'Barge', kilos: 680, note: 'Tall and solid. The heaviest there is' },
    { name: 'Waist', kilos: 360, note: 'Narrow in the middle, open at the back' },
    { name: 'Hump', kilos: 440, note: 'A tall block right behind the pilot' },
    { name: 'Delta', kilos: 340, note: 'Thin, and almost all wing' },
    { name: 'Three-body', kilos: 540, note: 'A slim centre and a drum on each side' },
    { name: 'Twin hull', kilos: 450, note: 'Two bodies and a bridge between them' },
  ],
  nose: [
    { name: 'Lance', kilos: 80, note: 'A long box that narrows to the tip' },
    { name: 'Arrow', kilos: 60, note: 'Straight to a point' },
    { name: 'Shovel', kilos: 130, note: 'Low, wide and blunt' },
    { name: 'Fork', kilos: 135, note: 'Two long prongs, and the bonnet sunk between them' },
    { name: 'Plough', kilos: 150, note: 'A wide lip under a tall back' },
    { name: 'Whiskers', kilos: 100, note: 'A slim nose with a small wing on each side' },
    { name: 'Hammer', kilos: 120, note: 'A bar across the tip, with upright ends' },
    { name: 'Bow', kilos: 140, note: 'Rounded and deep' },
    { name: 'Snub', kilos: 50, note: 'Short: the cockpit is almost at the tip' },
    { name: 'Grille', kilos: 160, note: 'A box with an open mouth' },
    { name: 'Trident', kilos: 125, note: 'One long point and two short ones' },
  ],
  cockpit: [
    { name: 'Blade', kilos: 60, note: 'Long, narrow and pointed' },
    { name: 'Fastback', kilos: 75, note: 'A short windscreen and a long slope behind it' },
    { name: 'Visor', kilos: 70, note: 'A low pane from side to side' },
    { name: 'Cab', kilos: 100, note: 'Upright and square, with a flat roof' },
    { name: 'Bubble', kilos: 55, note: 'Glass all round' },
    { name: 'Slit', kilos: 130, note: 'Plate all over, with a slot to look through' },
    { name: 'Side by side', kilos: 90, note: 'Two small ones, for a crew of two' },
    { name: 'Dorsal', kilos: 85, note: 'It runs on in a ridge all the way to the back' },
  ],
  wings: [
    { name: 'None', kilos: 0, note: 'Nothing sticks out', phrase: 'no wings' },
    { name: 'Stubs', kilos: 90, note: 'Short, thick and square', phrase: 'stub wings' },
    { name: 'Delta', kilos: 150, note: 'Two big triangles', phrase: 'delta wings' },
    { name: 'Swept', kilos: 130, note: 'Swept well back', phrase: 'swept wings' },
    { name: 'Uprights', kilos: 200, note: 'A tall fin at the end of each wing', phrase: 'upright outer fins' },
    { name: 'Endplates', kilos: 170, note: 'Straight, with a plate at each tip', phrase: 'straight wings with endplates' },
    { name: 'Floats', kilos: 250, note: 'A long body on each side', phrase: 'side floats' },
    { name: 'Spears', kilos: 180, note: 'Two long points that lead the way', phrase: 'side spears' },
    { name: 'Crescent', kilos: 165, note: 'Two curved blades', phrase: 'crescent blades' },
    { name: 'Drooped', kilos: 160, note: 'Out, and then down', phrase: 'drooped wings' },
    { name: 'Skirt', kilos: 140, note: 'A shelf along the whole side', phrase: 'side skirts' },
  ],
  fins: [
    { name: 'None', kilos: 0, note: 'A clean back', phrase: 'no tail' },
    { name: 'Single', kilos: 45, note: 'One tall fin', phrase: 'a single fin' },
    { name: 'Twin', kilos: 60, note: 'Two upright fins', phrase: 'twin fins' },
    { name: 'Canted', kilos: 60, note: 'Two fins that lean out', phrase: 'canted fins' },
    { name: 'Hoop', kilos: 95, note: 'An arch over the back', phrase: 'a hoop' },
    { name: 'Spoiler', kilos: 80, note: 'A wing across the back', phrase: 'a spoiler' },
    { name: 'T-tail', kilos: 75, note: 'A fin with a wing on top', phrase: 'a T-tail' },
    { name: 'Triple', kilos: 90, note: 'A tall fin between two short ones', phrase: 'three fins' },
    { name: 'Tower', kilos: 110, note: 'A block with an air intake', phrase: 'a tower' },
    { name: 'Winglets', kilos: 65, note: 'One fin at the end of each wing', phrase: 'winglets' },
  ],
  engines: [
    { name: 'Single', kilos: 210, note: 'One big jet', phrase: 'one big jet' },
    { name: 'Twin', kilos: 240, note: 'Two jets, side by side', phrase: 'twin jets' },
    { name: 'Triple', kilos: 290, note: 'Three jets in a triangle', phrase: 'three jets' },
    { name: 'Quad', kilos: 320, note: 'Four jets, two over two', phrase: 'four jets' },
    { name: 'Slot', kilos: 250, note: 'One wide flame', phrase: 'a slot jet' },
    { name: 'Nacelles', kilos: 340, note: 'A pod on each side', phrase: 'two nacelles' },
    { name: 'Drum', kilos: 400, note: 'One huge drum, as wide as the back', phrase: 'a drum engine' },
    { name: 'Row', kilos: 300, note: 'Four small ones in a line', phrase: 'a row of jets' },
  ],
};

/** Lo que se puede añadir o quitar, sin límite de cuántos. */
export const EXTRAS: readonly Part[] = [
  { name: 'Canards', kilos: 30, note: 'Small wings at the front' },
  { name: 'Side intakes', kilos: 60, note: 'Air boxes on the flanks' },
  { name: 'Roof scoop', kilos: 35, note: 'An air box behind the pilot' },
  { name: 'Skids', kilos: 55, note: 'Two runners under the hull' },
  { name: 'Exhausts', kilos: 45, note: 'Pipes along the sides' },
  { name: 'Spark gap', kilos: 40, note: 'An arc that jumps between two posts' },
  { name: 'Lamps', kilos: 20, note: 'Headlamps and a strip of light' },
  { name: 'Underglow', kilos: 15, note: 'Neon under the belly' },
];

/** El piloto, los mandos y el reactor, que lleva cualquier nave. */
export const CORE_KILOS = 290;

/** Medidas de una pieza, de la más pequeña a la más grande: letra, y cuánto crece. */
export const SIZES = ['XS', 'S', 'M', 'L', 'XL'] as const;
export const SIZE_FACTORS: readonly number[] = [0.8, 0.9, 1, 1.11, 1.22];
/** Lo que pesa cada medida de una pieza que crece a lo largo y a lo ancho. */
export const SIZE_KILOS: readonly number[] = [0.7, 0.84, 1, 1.18, 1.38];
/** Lo que se pone más adelante o más atrás, o apunta más arriba o más abajo: cinco sitios, y en medio el normal. */
export const NOTCHES = 5;

export const PATTERNS = ['Plain', 'Two-tone', 'Stripe', 'Twin stripes', 'Side flash', 'Chevrons', 'Flames', 'Tiger', 'Lightning', 'Checkers', 'Camouflage', 'Patchwork',
  'Pinstripes', 'Bands', 'Heat tiles', 'Circuit', 'Stars', 'Harlequin', 'Dazzle', 'Splinter'] as const;

/** Lo que se pinta en los costados y en el lomo. */
export const EMBLEMS = ['None', 'Star', 'Roundel', 'Skull', 'Spade', 'Heart', 'Crown', 'Anchor', 'Wings', 'Moon', 'Eye', 'Paw', 'Horseshoe', 'Atom', 'Clover'] as const;

/** Cómo brilla la pintura. El orden lo conoce también el sombreador del casco (rendering/shipView.ts). */
export const FINISHES = ['Gloss', 'Matte', 'Metallic', 'Chrome', 'Pearl', 'Worn'] as const;

export interface Colour { readonly name: string; readonly value: number }
/** Los mismos para el casco, para el segundo color y para los detalles. */
export const COLOURS: readonly Colour[] = [
  { name: 'Racing red', value: 0xd9261f }, { name: 'Crimson', value: 0x8f1526 }, { name: 'Orange', value: 0xf26a1b }, { name: 'Amber', value: 0xf5a81c },
  { name: 'Yellow', value: 0xf6d62a }, { name: 'Lime', value: 0x9ad42c }, { name: 'Green', value: 0x2a9d4a }, { name: 'Forest', value: 0x1c5238 },
  { name: 'Teal', value: 0x14a39c }, { name: 'Sky', value: 0x4fb7f0 }, { name: 'Blue', value: 0x2462e0 }, { name: 'Navy', value: 0x1c2a66 },
  { name: 'Violet', value: 0x7a3fd6 }, { name: 'Magenta', value: 0xd62fa8 }, { name: 'Pink', value: 0xf58ab8 }, { name: 'Copper', value: 0xb4673a },
  { name: 'Gold', value: 0xc99a3a }, { name: 'Sand', value: 0xd8c394 }, { name: 'Brown', value: 0x5f3c28 }, { name: 'White', value: 0xf2f3f5 },
  { name: 'Silver', value: 0xb4bccb }, { name: 'Steel', value: 0x6a7488 }, { name: 'Graphite', value: 0x343947 }, { name: 'Black', value: 0x1b1d26 },
  { name: 'Seafoam', value: 0x8fdcc4 }, { name: 'Cream', value: 0xf1e3bd }, { name: 'Olive', value: 0x6a7032 }, { name: 'Burgundy', value: 0x5e1226 },
  { name: 'Lavender', value: 0xb7a2ea }, { name: 'Brass', value: 0xa8823a },
];
/** Cristales. */
export const GLASSES: readonly Colour[] = [
  { name: 'Clear blue', value: 0x3f9fd0 }, { name: 'Ice', value: 0x9fd8ea }, { name: 'Amber', value: 0xd98a28 }, { name: 'Gold', value: 0xcaa040 },
  { name: 'Ruby', value: 0xb02c38 }, { name: 'Emerald', value: 0x2c9a68 }, { name: 'Violet', value: 0x7c50c0 }, { name: 'Smoke', value: 0x39404f },
  { name: 'Rose', value: 0xe07a9a }, { name: 'Black', value: 0x12141c },
];
/** De qué color sale el fuego. El primero es el de siempre: azul el propio y cálido el de los rivales. */
export const FLAMES: ReadonlyArray<{ readonly name: string; readonly value: number | null }> = [
  { name: 'Standard', value: null }, { name: 'White hot', value: 0xd8e6ff }, { name: 'Ion blue', value: 0x3f7dff }, { name: 'Turquoise', value: 0x2fe0d0 }, { name: 'Violet', value: 0x9a55ff },
  { name: 'Magenta', value: 0xff45c8 }, { name: 'Crimson', value: 0xff2c3c }, { name: 'Orange', value: 0xff7a22 }, { name: 'Ice', value: 0x9fe4ff }, { name: 'Rose', value: 0xff8fb0 },
];
