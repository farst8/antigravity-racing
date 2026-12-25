/**
 * Constantes de conducción. Referencia: decompilación inspectredc/fzerox (CC0).
 * Unidades: distancia en unidades de juego (~10 cm) y tiempo en pasos de 1/60 s.
 */

export const STEPS_PER_SECOND = 60;
/** 1 unidad/paso = 21,6 km/h (macros.h, SPEED_CONVERSION en NTSC). */
export const KMH_PER_UNIT = 21.6;

// --- Rozamiento por paso (racer.c, Racer_UpdateFromControls) ---
export const DRAG_FORWARD = 0.997;
export const DRAG_LATERAL = 0.996;
export const DRAG_VERTICAL = 0.94;
export const DRAG_BRAKE = 0.987;
/** Tope absoluto de velocidad (racer.c, 138.9 = 3000 km/h). */
export const MAX_SPEED = 138.9;

// --- Agarre (racer.c, unk_1F8 / unk_1FC / unk_204) ---
/** Pasos de agarre pleno garantizado tras pulsar el acelerador. */
export const GRIP_TAP_STEPS = 30;

// --- Empuje lateral L/R (racer.c, driftAttackForce) ---
export const STRAFE_FORCE = 1;
/** Velocidad lateral a la que el empuje L/R se anula. */
export const STRAFE_MAX_LATERAL = 8;
/** Empuje de motor que se pierde al derrapar y al girar. */
export const STRAFE_THRUST_LOSS = 0.16;
export const TURN_THRUST_LOSS = 0.5;

// --- Suelos especiales (racer.c, COURSE_EFFECT_ICE / COURSE_EFFECT_DIRT) ---
/** Sobre hielo L y R apenas empujan, y no hay rozamiento lateral ninguno: la nave sigue hacia donde iba. */
export const ICE_STRAFE = 0.2;
/** El barro frena como el pedal de freno, salvo con el turbo puesto. */
export const DRAG_MUD = 0.987;

// --- Turbo por derrape (racer.c, unk_200 / unk_20C) ---
export const SLIDE_CHARGE_LATERAL = 8;
export const SLIDE_CHARGE_STEPS = 100;

// --- Boost (racer.c, sInitialBoostTimer) ---
export const BOOST_STEPS = 100;
/** Fracción de la energía máxima que gasta el boost en cada paso (15 % en total). */
export const BOOST_ENERGY_COST = 0.0015;
/** Por debajo de esta energía no hay boost: gastarlo nunca deja la nave a cero. */
export const BOOST_MIN_ENERGY = 1;

// --- Energía (racer.c, zonas de recarga y Racer_HitWall) ---
export const PIT_RECHARGE = 0.008;
export const WALL_DAMAGE = 0.7;
/** Sección a partir de la cual la gravedad sigue a la superficie también en el aire. */
export const TUBE_GRAVITY_BEND = 1.2;
/** Altura sobre la pista a la que se pasa por encima de sus muros, volando libre (racer.c, func_8008EC38). */
export const WALL_TOP = 40;
/** Altura sobre un cilindro a la que la pista deja de atraer (racer.c, func_8008F550: radio + 200). */
export const CYLINDER_HOLD = 200;
/** Lo mismo en una carretera puesta de canto o boca abajo. Es mayor, para que dé tiempo a bajar el morro y volver. */
export const STEEP_HOLD = 340;
/** Y lo que puede alejarse de lado, más allá del borde, en un tramo sin muros puesto de canto o boca abajo (propio). */
export const STEEP_STRAY = 60;

// --- Suspensión y gravedad (racer.c, unk_17C / unk_198 / func_8008E54C) ---
export const GRAVITY = 1;
export const HOVER_HEIGHT = 13;
export const HOVER_SPRING = 0.2;
/** Con el motor apagado la nave se posa: la suspensión la sostiene esto más abajo (racer.c, D_800F80A4: 7 en vez de 13). */
export const PARKED_DROP = 6;
/** Al encenderlo se eleva, en cada paso, esta parte de lo que le falta (racer.c, unk_17C). */
export const WAKE_RATE = 0.05;
export const AIRBORNE_HEIGHT = 15;
export const AIR_BLEND_HEIGHT = 30;
/** Fracción con la que la gravedad vuelve a la vertical del mundo en el aire. */
export const AIR_GRAVITY_LERP = 0.5;
export const AIR_PITCH = 0.15;
/** Lo que se baja el morro respecto a la superficie al despegarse por fuera de un cilindro o de un lomo, con la palanca a tope. */
export const RIDGE_PITCH = 0.4;
/** Velocidad con la que la nave se alinea con la pista. */
export const ALIGN_RATE = 0.19;

// --- Bandas de salto (course_gadgets.c, Course_JumpsInit; racer.c, jumpBoost) ---
/** Fondo y alto de la banda. */
export const LEAP_PAD_LENGTH = 60;
export const LEAP_PAD_HEIGHT = 30;
/** Empujón hacia arriba al pisarla: una parte de la velocidad más un mínimo, que mengua paso a paso hasta apagarse. */
export const LEAP_PER_SPEED = 0.3;
export const LEAP_BASE = 0.5;
export const LEAP_DECAY = 0.8;
export const LEAP_END = 0.5;
/** Altura a la que un salto pasa ya por encima de los muros. */
export const LEAP_CLEARANCE = 26;
/**
 * Quien vuelve de un vuelo tiene margen: hasta esta distancia por fuera del borde la pista lo recoge con un golpe, en vez de
 * dejarlo pasar de largo (racer.c, func_8008E54C: radio + 57,5 y 2 de daño).
 */
export const LANDING_MARGIN = 57.5;
export const LANDING_DAMAGE = 2;
/** Lo mismo por debajo del asfalto. El original perdona hasta 100; aquí, el canto de la losa, que es lo que se ve. */
export const LANDING_DEPTH = 58;
/** Fuerza con la que suenan y saltan chispas al caer en el borde, como un choque lateral a esa velocidad. */
export const LANDING_BUMP = 4;
/** Hasta dónde se mira si queda asfalto al que llegar: por debajo del más hondo, es una caída. */
export const LEAP_REACH = 1500;

// --- Minas (racer.c, RACER_STATE_TOUCHING_LANDMINE) ---
/** Distancia a la que estalla, golpe hacia arriba y daño. */
export const MINE_REACH = 30;
export const MINE_KICK = 15;
export const MINE_DAMAGE = 12.5;

// --- Muros (racer.c, Racer_HitWall) ---
/** Se resta 1,7 veces la velocidad lateral: rebote del 70 %. */
export const WALL_BOUNCE = 1.7;
export const WALL_FRICTION = 0.998;

// --- Ataques (racer.c, attackState y driftAttackForce) ---
/** Pasos máximos entre dos toques de L o R para que cuenten como doble. */
export const DOUBLE_TAP_STEPS = 15;
/** Golpe lateral: empuje que cae a cero al alcanzar la velocidad lateral indicada. */
export const SIDE_ATTACK_FORCE = 5;
export const SIDE_ATTACK_LATERAL = 6;
export const SIDE_ATTACK_STEPS = 16;
export const SPIN_ATTACK_FORCE = 0.5;
export const SPIN_ATTACK_LATERAL = 2;
/** Giro: empieza a 1/16 de vuelta por paso, frena poco a poco y acaba al cerrar vuelta ya lento. */
export const SPIN_RATE = (Math.PI * 2) / 16;
export const SPIN_SLOWDOWN = (Math.PI * 2) / 2048;
export const SPIN_END_RATE = (Math.PI * 2 * 50) / 4096;
/** Durante un ataque se gira algo más cerrado que con agarre. */
export const ATTACK_TURN_MIX = 0.4;

// --- Choques entre naves (racer.c, Racer_Update) ---
export const SHIP_CONTACT = 46;
export const CONTACT_DAMAGE = 1.1;
/** El golpe del jugador hace diez veces más daño al rival, como en las carreras de un jugador. */
export const PLAYER_ATTACK_DAMAGE = 10;
export const ATTACK_PUSH = 3;
export const ATTACK_MIN_OVERLAP = 3;
/** Pasos que la nave golpeada pasa sin agarre. */
export const ATTACKED_SLIP_STEPS = 60;
/** Margen tras el contacto en el que la destrucción se atribuye a quien golpeó. */
export const KO_CREDIT_STEPS = 60;
/** Energía recuperada por cada rival destruido, en fracción del máximo. */
export const KO_ENERGY = 0.125;

// --- Final de carrera ---
/** Pasos en trompo antes de explotar; el original usa 150 y aquí se acorta un poco la espera. */
export const SPIN_OUT_STEPS = 110;
/** Los rivales explotan antes: con la espera del jugador, el final quedaba muy atrás y no se veía. */
export const RIVAL_SPIN_OUT_STEPS = 40;
/** Con cuánta firmeza endereza el trompo hacia el sentido de la pista. */
export const WRECK_STEERING = 6;
/** Pasos del trompo en los que revienta una parte de la nave, cada vez más seguidos. */
export const SPIN_OUT_BLASTS = [5, 32, 56, 75, 90, 101] as const;
/**
 * Arrastre de los restos tras la explosión: con qué parte de la velocidad de la nave sale el casco, los pasos que va por el aire y lo que
 * conserva después en cada uno. Lo usan la imagen (rendering/wrecks.ts) y la carrera, para saber si cruza la meta (race/standings.ts).
 */
export const WRECK_PACE = 0.85;
export const WRECK_FLIGHT = 28;
export const WRECK_DRAG = 0.968;
/** Hundimiento bajo el borde a partir del cual ya no se puede volver a la pista. */
export const FALL_DEPTH = 30;
/** Peso durante la caída: menor que en la pista, para que dé tiempo a oír al piloto (el original cae mucho más hondo, hasta y = -2750). */
export const FALL_GRAVITY = 0.68;
/** Altura sobre el suelo a la que se estrella, y pasos máximos de caída. */
export const CRASH_HEIGHT = 14;
export const FALL_STEPS = 240;
/** Parte de la velocidad con la que rebotan los restos al reventar contra una fachada (propio). */
export const CRASH_REBOUND = 0.12;
