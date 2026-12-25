/**
 * Lo que hay en el astillero: las piezas de cada parte de una nave y lo que pesan, las medidas, los dibujos y los colores. Como en el
 * original, donde una nave propia combina frontal, trasera y alas, y cada pieza suma su peso (fzx_machine.h, CustomMachine;
 * racer.c, sCustomFrontWeights y compañía); las piezas, su reparto en seis partes y sus kilos son nuestros.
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
    { name: 'Dart', kilos: 270, note: 'Slim and low, all length' },
    { name: 'Arrowhead', kilos: 350, note: 'A flat wedge, broad at the back' },
    { name: 'Barrel', kilos: 400, note: 'A round fuselage, like a jet' },
    { name: 'Brick', kilos: 620, note: 'Straight plates and square corners' },
    { name: 'Shell', kilos: 520, note: 'A tall, broad dome' },
    { name: 'Twin hull', kilos: 440, note: 'Two bodies and a bridge between them' },
    { name: 'Ray', kilos: 330, note: 'A thin disc with sharp edges' },
    { name: 'Wasp', kilos: 360, note: 'Broad shoulders and a narrow waist' },
    { name: 'Hauler', kilos: 700, note: 'As big and heavy as they come' },
    { name: 'Speedboat', kilos: 430, note: 'A low deck between two raised sides' },
  ],
  nose: [
    { name: 'Needle', kilos: 60, note: 'Long and as thin as it gets' },
    { name: 'Wedge', kilos: 90, note: 'A flat chisel' },
    { name: 'Duckbill', kilos: 110, note: 'Broad and rounded' },
    { name: 'Ram', kilos: 200, note: 'A riveted plate to knock on doors' },
    { name: 'Fork', kilos: 130, note: 'Two long prongs' },
    { name: 'Fangs', kilos: 120, note: 'A short snout with two teeth' },
    { name: 'Hammerhead', kilos: 150, note: 'A bar across the front' },
    { name: 'Intake', kilos: 105, note: 'An open mouth that feeds the engine' },
    { name: 'Drill', kilos: 140, note: 'A ridged cone' },
    { name: 'Beak', kilos: 95, note: 'A hooked tip that points at the road' },
    { name: 'Trident', kilos: 135, note: 'One long point and two short ones' },
    { name: 'Formula', kilos: 85, note: 'A thin nose over a front wing' },
  ],
  cockpit: [
    { name: 'Bubble', kilos: 60, note: 'A clear dome' },
    { name: 'Fighter', kilos: 75, note: 'A long framed canopy' },
    { name: 'Visor', kilos: 55, note: 'A low pane that wraps around' },
    { name: 'Open top', kilos: 40, note: 'A windscreen and nothing else' },
    { name: 'Turret', kilos: 110, note: 'Eight armoured panes' },
    { name: 'Slit', kilos: 130, note: 'Plate all over, with a slot to look through' },
    { name: 'Side by side', kilos: 95, note: 'Two small domes' },
    { name: 'Long glass', kilos: 85, note: 'Glass all the way to the tail' },
  ],
  wings: [
    { name: 'None', kilos: 0, note: 'Nothing sticks out', phrase: 'no wings' },
    { name: 'Delta', kilos: 150, note: 'Two big triangles', phrase: 'delta wings' },
    { name: 'Swept', kilos: 130, note: 'Thin and swept back', phrase: 'swept wings' },
    { name: 'Straight', kilos: 120, note: 'Short and square', phrase: 'straight wings' },
    { name: 'Forward swept', kilos: 140, note: 'The tips lead the way', phrase: 'forward-swept wings' },
    { name: 'Gull', kilos: 150, note: 'Up, and then down', phrase: 'gull wings' },
    { name: 'Cross', kilos: 210, note: 'Four thin wings in an X', phrase: 'crossed wings' },
    { name: 'Crescent', kilos: 170, note: 'Two curved blades', phrase: 'crescent blades' },
    { name: 'Outriggers', kilos: 260, note: 'A float on each side', phrase: 'outriggers' },
    { name: 'Blades', kilos: 180, note: 'Upright plates at arm\u2019s length', phrase: 'upright blades' },
    { name: 'Rotors', kilos: 230, note: 'Two rings of light', phrase: 'rotor rings' },
    { name: 'Claws', kilos: 200, note: 'Two arms that reach forward', phrase: 'claws' },
  ],
  fins: [
    { name: 'None', kilos: 0, note: 'A clean back', phrase: 'no fins' },
    { name: 'Single', kilos: 40, note: 'One tall fin', phrase: 'a single fin' },
    { name: 'Twin', kilos: 60, note: 'Two upright fins', phrase: 'twin fins' },
    { name: 'Canted', kilos: 60, note: 'Two fins that lean out', phrase: 'canted fins' },
    { name: 'T-tail', kilos: 75, note: 'A fin with a wing on top', phrase: 'a T-tail' },
    { name: 'Wingtips', kilos: 65, note: 'One fin at the end of each wing', phrase: 'wingtip fins' },
    { name: 'Shark', kilos: 50, note: 'A curved dorsal fin', phrase: 'a shark fin' },
    { name: 'Spoiler', kilos: 80, note: 'A wing across the back', phrase: 'a spoiler' },
    { name: 'Fifties', kilos: 90, note: 'Tail fins with their lamps', phrase: 'fifties tail fins' },
    { name: 'Crest', kilos: 70, note: 'Three blades, one behind the other', phrase: 'a crest' },
  ],
  engines: [
    { name: 'Single', kilos: 210, note: 'One big jet', phrase: 'one big jet' },
    { name: 'Twin', kilos: 240, note: 'Two jets, side by side', phrase: 'twin jets' },
    { name: 'Triple', kilos: 290, note: 'A big one between two small ones', phrase: 'three jets' },
    { name: 'Quad', kilos: 320, note: 'Four jets, two over two', phrase: 'four jets' },
    { name: 'Slot', kilos: 250, note: 'One wide flame', phrase: 'a slot jet' },
    { name: 'Nacelles', kilos: 340, note: 'A pod on each side', phrase: 'two nacelles' },
    { name: 'Rocket', kilos: 400, note: 'A huge drum, and the pilot in front', phrase: 'a rocket' },
    { name: 'Stacked', kilos: 260, note: 'One jet on top of the other', phrase: 'two stacked jets' },
    { name: 'Turbines', kilos: 370, note: 'Two open turbines on the back', phrase: 'two turbines' },
    { name: 'Battery', kilos: 300, note: 'Four small ones in a row', phrase: 'a battery of jets' },
  ],
};

/** Lo que se puede añadir o quitar, sin límite de cuántos. */
export const EXTRAS: readonly Part[] = [
  { name: 'Canards', kilos: 30, note: 'Small wings at the front' },
  { name: 'Side intakes', kilos: 60, note: 'Air boxes on the flanks' },
  { name: 'Skids', kilos: 55, note: 'Two runners under the hull' },
  { name: 'Cannons', kilos: 70, note: 'For show: nobody gets shot here' },
  { name: 'Roof scoop', kilos: 35, note: 'An air box behind the pilot' },
  { name: 'Exhausts', kilos: 45, note: 'Pipes along the sides' },
  { name: 'Aerials', kilos: 10, note: 'Whips and a dish' },
  { name: 'Armour', kilos: 140, note: 'Riveted plates on the sides' },
  { name: 'Spark gap', kilos: 40, note: 'An arc that jumps between two posts' },
  { name: 'Lamps', kilos: 20, note: 'Headlamps and a strip of light' },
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

export const PATTERNS = ['Plain', 'Two-tone', 'Stripe', 'Twin stripes', 'Side flash', 'Chevrons', 'Flames', 'Tiger', 'Lightning', 'Checkers', 'Camouflage', 'Patchwork'] as const;

export interface Colour { readonly name: string; readonly value: number }
/** Los mismos para el casco, para el segundo color y para los detalles. */
export const COLOURS: readonly Colour[] = [
  { name: 'Racing red', value: 0xd9261f }, { name: 'Crimson', value: 0x8f1526 }, { name: 'Orange', value: 0xf26a1b }, { name: 'Amber', value: 0xf5a81c },
  { name: 'Yellow', value: 0xf6d62a }, { name: 'Lime', value: 0x9ad42c }, { name: 'Green', value: 0x2a9d4a }, { name: 'Forest', value: 0x1c5238 },
  { name: 'Teal', value: 0x14a39c }, { name: 'Sky', value: 0x4fb7f0 }, { name: 'Blue', value: 0x2462e0 }, { name: 'Navy', value: 0x1c2a66 },
  { name: 'Violet', value: 0x7a3fd6 }, { name: 'Magenta', value: 0xd62fa8 }, { name: 'Pink', value: 0xf58ab8 }, { name: 'Copper', value: 0xb4673a },
  { name: 'Gold', value: 0xc99a3a }, { name: 'Sand', value: 0xd8c394 }, { name: 'Brown', value: 0x5f3c28 }, { name: 'White', value: 0xf2f3f5 },
  { name: 'Silver', value: 0xb4bccb }, { name: 'Steel', value: 0x6a7488 }, { name: 'Graphite', value: 0x343947 }, { name: 'Black', value: 0x1b1d26 },
];
/** Cristales. */
export const GLASSES: readonly Colour[] = [
  { name: 'Clear blue', value: 0x3f9fd0 }, { name: 'Ice', value: 0x9fd8ea }, { name: 'Amber', value: 0xd98a28 }, { name: 'Gold', value: 0xcaa040 },
  { name: 'Ruby', value: 0xb02c38 }, { name: 'Emerald', value: 0x2c9a68 }, { name: 'Violet', value: 0x7c50c0 }, { name: 'Smoke', value: 0x39404f },
];
