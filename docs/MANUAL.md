# Antigravity Racing: manual

Todo lo que hace el juego, con detalle. La presentación, en inglés, está en el [README](../README.md).

**Jugar:** en la web, o abriendo con doble clic (Chrome o Firefox) el `index.html` que sale en la carpeta del juego al generarlo. No hace falta instalar nada.

**Desarrollo** (Node 20.19 o superior):

```
npm install
npm run dev     # servidor con recarga
npm test        # física, pista, cámara, carreras completas y sonido
npm run build   # vuelve a generar index.html
```

`src/index.html` es solo la plantilla de desarrollo: no se abre directamente.

**Portada y menú:** la portada enseña la ilustración `Rotulos/Inicio menu.jpeg` del jugador, si la hay, y toca `01. Title`; Start (o A, Intro o un
clic) no vale hasta que ha sonado la primera frase, unos cuatro segundos. En el menú se elige con la cruceta, la palanca, las flechas o el ratón;
B o Esc vuelve atrás. El orden es siempre el mismo: menú, nave, pista y carrera. Ninguna de esas pantallas carga un circuito: se construye al
elegirlo, y si se repite en el mismo ya está listo.

**En el teléfono o la tableta:** se juega en el navegador, con el teléfono tumbado (de pie sale un aviso, y en Android basta con tocar la pantalla para que se ponga sola a lo ancho).
- **Mandos:** la palanca de la izquierda está siempre en el mismo sitio: apunta hacia donde esté el pulgar, aunque se salga de ella, y muy arriba o muy abajo mueve el morro. A la derecha están Boost, Spin, Brake y los dos Slide; dos toques
  seguidos a un Slide dan el golpe lateral, y un pulgar entre dos botones aprieta los dos. Arriba, la pausa.
- **Gas:** va solo, también para encender la nave en la salida; frenar lo suelta. En Options o en la pausa, *Touch controls*, Accelerate, *Gas button* pone un botón Gas y la nave ya no acelera sola.
- **Turbo con un golpecito:** desde la vuelta 2, un golpe con un dedo en el teléfono (por detrás, en un lado o en un hueco de la pantalla) da el turbo, igual que el botón Boost. En *Touch controls* se elige
  lo fuerte que hay que darlo (*Light*, *Medium*, *Firm*) o se quita, y se prueba allí mismo: la barra tiene que pasar de la raya. Tocar los mandos, inclinar el teléfono o su propia vibración no cuentan.
  Hace falta que el navegador dé los datos del sensor de movimiento: Chrome y Samsung Internet los dan si no se han quitado en sus ajustes, Brave los tapa y en un iPhone hay que encenderlo ahí y dar permiso.
- **Imagen:** con Graphics en *Automatic* empieza según el teléfono y baja la resolución, el suavizado o los reflejos si no llega a 60 imágenes por segundo; si bajar no
  sirve (porque el teléfono está ahorrando batería), devuelve lo quitado. *High*, *Medium* y *Low* la dejan fija. En un ordenador esta fila no sale y nada cambia.
- **Menús:** el primer toque señala una nave, una pista o una copa, y el segundo, o el botón de abajo a la derecha, sigue. Con el dedo se gira la nave, y en el editor dos dedos acercan y corren el plano.
- **Vibración:** vibra el teléfono con los golpes. Los iPhone no dejan que lo haga una web.
- **Pantalla completa:** en Android, sola al primer toque (Options, Full screen). En un iPhone hay que añadirlo a la pantalla de inicio: Compartir, Añadir a pantalla de inicio. En los iPhone el
  volumen de la música tampoco se puede cambiar desde una web: solo quitarla.
- **Tu pack:** copia la carpeta al teléfono y elígela en Options, Your own pack. Si el navegador no abre carpetas (Samsung Internet, por ejemplo), *Choose the files* coge los archivos sueltos y los coloca
  por su nombre.
- **Código:** `src/input/touch.ts` (lo que se toca), `src/input/knock.ts` (el golpecito), `src/hud/touchPad.ts` y `touchBar.ts` (lo que se ve), `src/hud/small.css` (pantallas bajas) y `src/rendering/quality.ts` (nivel gráfico).

**Idioma:** todo lo que se ve en el juego está en inglés, también los nombres de las naves y de las pistas (en las tablas de abajo va entre
paréntesis el que tenían antes). Las marcas y los ajustes guardados son los de siempre.

**Modos del menú**

| Cartel | Qué es |
| --- | --- |
| GP Race | Campeonatos de seis carreras (Titan Cup, Spade Cup, Jade Cup, las cuatro copas del original, pistas al azar o tuyas), para uno o para dos, o una carrera suelta en la pista que elijas: tres vueltas contra 29 rivales, saliendo el último |
| Time Attack | La pista para uno solo, a tres vueltas, con su propio récord y contra el fantasma de tu mejor carrera |
| Death Race | Tú contra 29 rivales en Kill Box, sin vueltas ni puestos: gana quien los destruye a todos, y cuenta el tiempo |
| VS Battle | Dos jugadores a pantalla partida, cada uno en su mitad, y 28 rivales |
| Online Race | Contra alguien que está en otro ordenador, con 28 rivales y sin servidor: uno crea una sala y le pasa su código al otro |
| Practice | Vueltas sin fin entre 29 rivales, con el boost abierto desde la salida. No guarda marcas |
| Course Editor | Tus propias pistas: hacerlas, cambiarlas, probarlas y correr en ellas |
| Ship Builder | Tus propias naves: montarlas por piezas, pintarlas y correr con ellas en cualquier modo |
| Options | Volumen, cámara, reflejos, imagen, vibración, físicas, aspecto de las pistas originales y controles |

**Death Race:** el marcador grande dice cuántos rivales quedan y debajo salen los cuatro que tienes más a mano, con los metros que faltan (en negativo si van
justo detrás). Como en el original, el boost está abierto desde la salida, los rivales llevan la mitad de energía y motores tranquilos, y evitan la zona de
recarga: es toda para ti. Vale que caigan solos o entre ellos, pero los que derribas tú devuelven energía. Los seis últimos dejan de huir y van a por ti. Se
acaba cuando no queda ninguno (se guarda el mejor tiempo) o cuando caes tú.

**Campeonato (GP Race):** seis carreras seguidas y gana quien suma más puntos: 100 al primero, 93 al segundo, 87, 81, 76... hasta 15 al trigésimo, los del
original. Quien no llega a la meta no suma. Se sale al revés de como se llegó en la carrera anterior. Primero se elige la nave y luego la copa, por su escudo,
con sus seis pistas a la vista y el nivel de los rivales. Después de cada carrera van los puntos, la clasificación general con la cara de cada piloto, la
pista que toca y el ajuste de la nave; al final, el podio.
- **Naves de repuesto:** 5, 4, 3 o 2 según el nivel (Novice, Standard, Expert, Master), como en el original. Quedarte fuera, o repetir la carrera o volver al ajuste de la nave desde la pausa, gasta
  una; sin ninguna, se acaba la copa. Con cinco derribos en una carrera ganas otra.
- **En la pista:** el mapa y la lista de la izquierda marcan en rojo al rival más cercano a ti en puntos.
- **A dos:** cada uno suma lo suyo y las naves de repuesto son de los dos. Si solo se queda fuera uno, la carrera cuenta y él no puntúa; si caen los dos, se repite.
- **Se guarda sola:** al salir a mitad de copa, GP Race ofrece seguirla (Continue the cup).
- **Copas del original:** Jack, Queen, King y Joker, cada una con sus seis pistas y en su orden, si el juego tiene las pistas de tu cartucho (más abajo). Están las
  cuatro abiertas desde el principio.
- **Copas nuestras:** dieciocho pistas hechas a mano, seis en cada una. *Titan Cup* (Blue Tide, Neon Eight, Silent Ribbon, Scarlet Canyon, Abyss Leap y Dark Mainframe), *Spade Cup*
  (Midnight Metro, Hourglass Dunes, Broken Causeway, Twin Helix, Ember Caldera y Catapult Bay) y *Jade Cup*, la de la selva (Canopy Run, Thunder Falls, Serpent Temple, Firefly Hollow,
  Monsoon Flume y Worldroot). Titan's Hand no está en ninguna: se corre suelta.
- **Cambiar sus pistas:** están en una lista en `src/game/cups.ts`; hay que volver a generar el juego con `npm run build`. Al cambiarla, la copa a medias se pierde.

**Fantasma (Time Attack):** al acabar una carrera se guarda entera si es la más rápida de esa pista, y en las siguientes corre a tu lado un
holograma violeta de la nave con la que la hiciste. No choca con nadie y se desvanece cuando lo tienes encima. Arriba a la derecha va la diferencia en el
punto en el que estás (en verde y con menos, vas por delante) y sale también en cada vuelta. Se quita al elegir la pista, con izquierda y derecha.

**Dos jugadores (VS Battle):** quien elige el cartel con su mando es el jugador 1, a la izquierda; el otro se sienta pulsando A en el suyo (o Intro, si
juega con el teclado). Cada uno busca su nave en la misma rejilla, a la vez, y la prepara; cuando los dos están listos se elige la pista. Salen a la
par, los últimos. Quien se queda fuera sigue la carrera de un rival hasta que acaba el otro. La pantalla se divide a los lados o arriba y abajo (Options o
la pausa, fila Two-player split). Si se desconecta un mando, el juego se para. A dos no hay cámara de cabina, la carrera solo se repite desde la pausa y
de los récords cuenta únicamente la mejor vuelta.

**A distancia (Online Race):** dos jugadores, cada uno en su ordenador y a pantalla completa, y 28 rivales. No hay servidor: los dos juegos hablan directamente.
1. Uno elige *Create a room* y le salen seis letras. Se las manda al otro por WhatsApp o por donde sea, y deja esa pantalla abierta.
2. El otro elige *Join with a code* y las escribe (o las pega). En unos segundos están los dos en la sala.
3. Cada uno pone su nave y su ajuste; quien ha creado la sala escoge la pista, el nivel de los rivales y las físicas. Cuando los dos marcan *Ready to race*, empieza.
- **Los dos necesitan el mismo juego**, con el mismo número de versión, que sale abajo a la izquierda. Lo más seguro es copiar la carpeta entera de un ordenador al otro.
  Si no coincide, el juego lo dice.
- **Si los códigos no funcionan** (hay redes que no dejan llegar a los repetidores públicos), *Invite with a text* da un texto de una línea para mandar; el otro lo pega en *Answer an
  invitation*, devuelve el que le sale, y al pegarlo quedan unidos. No hay prisa: la invitación aguanta un cuarto de hora.
- **Si se encuentran pero no conectan**, es que una de las dos redes no admite que la llamen directamente (pasa con los datos del móvil, algunas empresas y las operadoras que
  reparten una dirección entre muchos clientes). El juego dice en cada pantalla si es la tuya o la del otro. Hay tres arreglos:
  - Probar con otra red en el lado que bloquea.
  - Poner un **puente** (más abajo): entonces no hay que hacer nada más, el juego lo usa solo.
  - Una red privada gratuita como Tailscale, instalada en los dos equipos: uno de los dos pone en *Private address* la dirección que le da Tailscale (cuatro números que
    empiezan por 100) y es él quien invita con un texto; con un código no vale. Tiene que ser con Chrome o Brave en los dos lados. En Brave, además, *WebRTC IP handling policy*
    (Ajustes, Privacidad) tiene que estar en *Default*.
- **En la misma casa** suele bastar el código. Si no, vale lo mismo que con Tailscale, poniendo la dirección del ordenador en la red de casa (las que empiezan por 192.168).
- **En carrera:** tu nave responde al momento, como siempre. La del otro se dibuja donde debería estar, y si resulta que ha hecho otra cosa se corrige en unas centésimas; cuanto más
  lejos estéis, más se nota (la sala dice a cuántos milisegundos). La pausa no para la carrera, solo enseña el menú. Si uno se va o se le corta la conexión, su nave la lleva el piloto automático y el
  otro termina la carrera.
- **Pistas:** valen las nuestras y las del generador. Las de tu cartucho y las que has hecho en el editor, de momento, no.
- **Qué ve cada uno del otro:** su nombre (*Your name*), su nave y, si sabe buscarla, la dirección de internet de su casa, como en cualquier conexión directa. Para encontrarse, el juego pregunta tu
  dirección a un servicio público (de Google o de Cloudflare) y deja un mensaje cifrado con el código en unos repetidores públicos (Nostr). La carrera no pasa por ninguno de ellos. Para usar otro repetidor Nostr, los dos: `?repetidor=wss://…` en la dirección.

**El puente (carpeta `bridge/`):** es un programa pequeño para Cloudflare Workers que pasa los mensajes de un jugador al otro cuando sus redes no se dejan llamar. Cabe en el plan
gratuito: al llegar al límite del día (unas ocho horas de carrera) deja de atender hasta el siguiente, no cobra. No guarda nada ni sabe nada de la carrera, y si la conexión
directa sale en siete segundos no se usa. El de esta página ya está puesto (`antigravity-bridge.farst8.workers.dev`). Para instalar otro, con una cuenta de Cloudflare: `cd bridge && npm install && npx wrangler login && npx wrangler deploy`. La dirección que da, con
`wss://` delante en vez de `https://`, va en `BRIDGE`, en `src/net/bridge.ts`; para probar otra sin tocar nada, `?puente=wss://…` en la dirección del juego. Si publicas el juego en
otra página, ponla en `PAGES`, en `bridge/wrangler.jsonc`: el puente solo atiende a la que diga ahí y a las copias abiertas desde el disco.

**Elegir nave:** están todas en una rejilla y, en grande y de cara a ti, la que señalas, con sus barras. La palanca derecha la gira para verla por todos lados
(a dos, cada mando mueve la suya) y también desde más arriba. L y R (Q y E) le cambian el color sin salir de la rejilla. Con
A se escoge y se pasa a elegir la pista o la copa.

**Naves propias (Ship Builder):** hasta 24, hechas combinando piezas. Se entra desde el menú o desde la propia rejilla de elegir nave, en la casilla *New ship*; ahí mismo, Y (G en el
teclado) cambia la que tengas señalada si es tuya. Se parte de uno de los diez modelos, de una al azar (*Surprise me*, que no cambia hasta que pides *Another surprise*) o del código de otra, y todo lo que se toca se ve puesto al momento y se
guarda solo.
- **Moverse:** en las rejillas de piezas, moverse solo enseña cómo quedaría cada una; A (Intro) la pone, y la puesta lleva una marca verde. Al salir de la rejilla, abajo hacia las medidas o a otra sección, la nave sigue
  como estaba. A sobre la pieza puesta baja directamente a sus medidas. Con el ratón o con el dedo se elige al pulsar.
- **Secciones** (L y R, o Q y E): *Front* (11 morros, con su tamaño), *Rear* (11 traseras, con largo, ancho y alto), *Cockpit* (8 cabinas), *Wings* (10 alas, o ninguna, con envergadura, sitio e inclinación), *Tail* (9
  colas, o ninguna), *Engines* (8 motores, cada uno con su sonido, más grave cuanto mayores son, y el color de la llama), *Extras* (8, de quita y pon), *Paint* (20 dibujos, 30 colores para el casco, el segundo color y los detalles, 10 cristales y 6 acabados: brillo, mate, metalizado, cromado, perlado y
  gastado), *Emblem* (14 emblemas, o ninguno, en los costados, el lomo y las alas), *Name* (nombre y dorsal, que salen pintados) y *Performance*.
- **Estilo:** las piezas son volúmenes limpios y de pocas caras, como las naves de serie, y todas encajan entre sí. La personalidad la ponen la mezcla y la pintura.
- **Naves de antes:** las guardadas y los códigos de cualquier versión anterior siguen valiendo, con sus colores, medidas, puntos, nombre y dorsal. Cada pieza que ya no está pasa a la de ahora que más se le parece, así que el peso puede cambiar algo.
- **Puntos:** en *Performance* se reparten 13 entre cuerpo, turbo y agarre. De la E a la A, el cuerpo cuesta 0, 1, 2, 4 y 5, y el turbo y el agarre, 0, 1, 2, 6 y 8 cada uno. Con dos A, la
  otra letra se queda en E, y turbo y agarre no pueden ser A a la vez. Son los costes y el tope del original para sus naves a medida, y ninguna de sus treinta naves se los salta.
- **Peso:** sale del diseño. Cada pieza pesa lo suyo, más cuanto más grande, y la barra *Weight* enseña qué parte se lleva cada una. En *Performance* solo se puede ajustar un poco, con *Ballast*: de un 10 % menos a
  un 20 % más. Va de 780 a 2.340 kg, como en el original. Las ligeras arrancan antes y giran mejor; las pesadas corren algo más y aguantan mejor los golpes.
- **Probarla:** *Test drive* (Y, o G) sale a dar vueltas en solitario por Midnight Metro, con el boost abierto; desde la pausa se vuelve al banco. *Undo* (X, o U) deshace, y con la tecla Y se rehace.
- **Compartirla:** cada nave cabe en un código de 32 letras y números; los de antes, también los de 24, siguen valiendo. *Copy its code* lo copia con el nombre delante y *Enter a code* lo lee, aunque se pegue el mensaje entero. Un código que se salte los puntos no vale.
- **En las carreras** son una más: en copas, contrarreloj, a pantalla partida y online, donde la otra persona la ve tal como es. Un fantasma guarda la nave con la que se hizo, aunque luego la cambies o la borres.
- **Código:** `src/shipyard` (catálogo, planos, códigos y flota), `src/rendering/shipyard` (las piezas) y `src/hud/yardScreen.ts` con `src/hud/yard` (la pantalla). En `catalogue.ts` y `blueprint.ts` están los kilos y los
  puntos. Las piezas nuevas se añaden al final de su lista, porque el orden va en los códigos; para quitar alguna hace falta otra versión del código, con la tabla de qué queda en su lugar (`moved`).

**Ajustar la nave:** antes de cada carrera, en todos los modos y con la pista ya elegida, como en el original. Se cambia el motor, de más aceleración a más
velocidad punta (las barras dicen en el momento qué punta alcanza y cuánto tarda en llegar a 700 km/h), y el color, con la maqueta de la pista al lado para
decidir. Cada pista recuerda el motor que usaste en ella con cada nave, y cada jugador tiene los suyos; en una pista nueva sale el último que pusiste a esa nave.
Con A se corre y con B se vuelve atrás. También se llega desde la pausa y desde los resultados, en *Set up your ship*.

**Elegir pista:** arriba y abajo cambian de pista y enseñan su maqueta, su longitud y tus marcas; en rosa van las zonas de energía y en amarillo los paneles.
Izquierda y derecha cambian la dificultad de los rivales o, en Time Attack, si se corre contra el fantasma. Start enseña los controles.

**Niveles de los rivales:** Novice, Standard, Expert y Master, los cuatro del original. Master es el que hasta ahora se llamaba Expert, con los mismos rivales; sus
récords y copas siguen con él. El Expert nuevo queda entre Standard y Master, algo más cerca de Master: gana la carrera unos 5 segundos antes que Standard, y
Master, unos 9 o 10.

Las letras y los pesos son los del original siempre que hay original: 30 naves llevan los datos de las 30 de F-Zero X, 11 los de las que añadió
F-Zero GX y las cuatro primeras, que no salen de ninguna, unos nuestros en la misma escala. Las cinco últimas siguen láminas del jugador, con las letras y los pesos que traen. Entre paréntesis, el nombre en español.

| Nave | Datos de | Cuerpo, turbo, agarre | Peso | Cómo es |
| --- | --- | --- | --- | --- |
| Kestrel (Alcotán) | propios | B, C, B | 1260 | Equilibrada |
| Mastiff (Mastín) | propios | A, C, D | 2100 | Rápida y pesada: la que más pega, la que antes derrapa |
| Manta | propios | B, D, A | 1560 | Ala volante con seis escapes en ranura: mucho agarre para su peso, poco turbo |
| Stinger (Aguijón) | propios | D, B, E | 1720 | Dragster de un solo reactor: la que más corre en recta, la que peor gira |
| Marlin (Marlín) | F-Zero X, n.º 7 | B, C, B | 1260 | Cuña azul con cabina larga, collar de cobre y dos aletas altas a franjas |
| Hawksbill (Carey) | F-Zero X, n.º 3 | D, A, D | 1420 | Casco amarillo, bajo y ancho, con dos puntas a proa y alerón de cajón |
| Ermine (Armiño) | F-Zero X, n.º 2 | C, C, A | 1150 | Cápsula blanca entre dos bloques motores malva y alerón delantero |
| Heron (Garza) | F-Zero X, n.º 10 | E, B, B | 1390 | Caza de combate gris, de morro largo y con dos alerones verticales en las puntas de las alas |
| Ibex (Íbice) | F-Zero X, n.º 11 | B, B, C | 1490 | Oro viejo, con dos cascos remachados, cuernos hacia atrás y un solo reactor |
| Mantis | F-Zero GX, n.º 33 | C, C, A | 1100 | Bloque rosa con tres módulos de cristal entre dos hoces de acero |
| Gemini (Géminis) | F-Zero X, n.º 22 | E, A, C | 780 | Dos agujas gemelas unidas por una pasarela, cada una con su cabina |
| Armadillo | F-Zero X, n.º 24 | A, C, C | 2110 | Casco naranja en forma de almendra con cuatro lomos en cuña |
| Lobster (Bogavante) | F-Zero X, n.º 27 | C, A, D | 950 | Verde, con cabina entre dos pinzas y un brazo largo a cada lado |
| Carnival (Verbena) | F-Zero GX, n.º 38 | B, D, B | 1280 | Taxi volador amarillo, con cúpula de cristal, dos aletas y ribete de cuadros |
| Bunker (Búnker) | F-Zero X, n.º 29 | A, B, E | 2220 | Furgón blindado de planchas remachadas y motor de hierro |
| Noctule (Nóctula) | F-Zero GX, n.º 00 | A, B, D | 2080 | Murciélago morado de alas plegadas, garras y cresta larga |
| Macaw (Guacamaya) | F-Zero GX, n.º 40 | B, B, C | 1080 | Ave de combate roja de cuatro alas y dos motores a la espalda |
| Blue Shark (Tintorera) | F-Zero GX, n.º 31 | A, B, E | 2490 | Escualo azul de dos cabezas y tres motores |
| Porpoise (Marsopa) | F-Zero GX, n.º 32 | E, A, C | 900 | Pico larguísimo con el motor en la cola |
| Scarab (Escarabajo) | F-Zero X, n.º 6 | B, B, C | 1620 | Caparazón verde y dorado con un cañón propulsor a la espalda |
| Salamander (Salamandra) | F-Zero X, n.º 5 | A, D, B | 1960 | Lancha rosa con llamas y una aleta torcida |
| Barn Owl (Lechuza) | F-Zero GX, n.º 34 | B, A, E | 1330 | Ala volante blanca de filos lila |
| Ocelot (Ocelote) | F-Zero X, n.º 4 | B, D, A | 1780 | Piel de tigre sobre chapa atornillada |
| Coral Snake (Coralillo) | F-Zero X, n.º 8 | B, B, C | 990 | Roja, con dos colmillos anillados por delante de las alas |
| Hippo (Hipopótamo) | F-Zero X, n.º 9 | E, A, D | 1870 | Caja violeta sobre dos patines anchos |
| Cardinal (Cardenal) | F-Zero X, n.º 1 | E, A, C | 1330 | Dardo rojo de morro plano, cabina atrás y tres derivas con filo naranja |
| Axolotl (Ajolote) | F-Zero X, n.º 12 | B, C, B | 1010 | Medio disco verde agua con el cuerpo rosa y un arco por alerón |
| Barracuda | F-Zero X, n.º 13 | E, A, C | 1620 | Azul noche con rayos y una cola de tres planos |
| Badger (Tejón) | F-Zero X, n.º 14 | B, D, A | 1050 | Coche de carreras sin ruedas, azul con franja amarilla y alerón doble |
| Stag Beetle (Ciervo volante) | F-Zero X, n.º 15 | B, D, A | 1520 | Verde militar con dos mandíbulas de acero |
| Hammerhead (Pez martillo) | F-Zero X, n.º 16 | C, A, D | 1010 | Azul con costillas blancas y una plancha en flecha en cada punta |
| Chameleon (Camaleón) | F-Zero X, n.º 17 | A, B, D | 2060 | Blindado de camuflaje, bajo y muy ancho |
| Osprey (Águila pescadora) | F-Zero X, n.º 18 | C, C, A | 1460 | Caza verde petróleo de lomo amarillo, boca pintada y tres derivas |
| Narwhal (Narval) | F-Zero X, n.º 19 | C, C, A | 910 | Casco panzudo azul con dos derivas largas como colmillos |
| Fox (Zorro) | F-Zero X, n.º 20 | E, B, B | 860 | Granate, de morro largo y alas en delta |
| Jackal (Chacal) | F-Zero X, n.º 21 | E, B, B | 1140 | Hermano del Fox con dos cajones de empuje en vez de alas |
| Panther (Pantera) | F-Zero X, n.º 23 | B, A, E | 1530 | Casi negra, con cuatro rayos amarillos y una garra en cada esquina |
| Hamster (Hámster) | F-Zero GX, n.º 35 | D, A, D | 880 | Cápsula corta blanca y tostada con un solo motor |
| Viper (Víbora) | F-Zero GX, n.º 36 | B, C, B | 1630 | Lima y naranja, con el cuerpo trenzado y dos cohetes |
| Rooster (Gallo) | F-Zero X, n.º 25 | B, A, E | 1170 | Deportivo rojo con el morro en llamas y un parabrisas enorme |
| Water Strider (Zapatero) | F-Zero X, n.º 26 | D, A, D | 900 | Dos patines larguísimos y una cabina en gota entre ellos |
| Kingfisher (Martín pescador) | F-Zero X, n.º 28 | E, B, B | 1780 | Dardo turquesa entre dos motores largos con anillas naranja |
| Pufferfish (Pez globo) | F-Zero GX, n.º 37 | D, B, A | 1414 | Flotador rosa con una burbuja blanca y dos motores |
| Hermit Crab (Cangrejo ermitaño) | F-Zero GX, n.º 39 | A, D, B | 999 | Chasis gris con corazas verdes, torreta, antena y motores apilados |
| Raven (Cuervo) | F-Zero X, n.º 30 | A, E, A | 2340 | Carbón con dos picos de acero y la cabina verde |
| Storm Manta (Manta de la Tormenta) | diseño del jugador, n.º 34 | D, B, A | 1180 | Raya azul y plata con aletas verde azulado y dos reactores enormes en los costados |
| Quantum Speeder (Velocista Cuántico) | diseño del jugador, n.º 47 | B, B, A | 1280 | Dos cascos blancos de bandas celestes con la cabina colgada entre ellos |
| Rotor Disc (Disco Rotor) | diseño del jugador, n.º 48 | B, B, A | 1420 | Anillo volador azul acero con cuatro rotores, burbuja delantera y filos naranja |
| Offset Drift (Deriva Descentrada) | diseño del jugador, n.º 53 | C, A, B | 1340 | Un caza y un motor el doble de grande, unidos por una viga de celosía |
| Prism Matrix (Matriz de Prismas) | diseño del jugador, n.º 52 | A, B, B | 1780 | Ariete de grafito tallado en facetas, con bandas amarillas |

| Pista | Carácter |
| --- | --- |
| Midnight Metro (Metro Medianoche) | Homenaje a Mute City: ciudad de noche, tubo cerrado y saltos |
| Blue Tide (Marea Azul) | Homenaje a Big Blue: sobre el mar, con un cilindro que se rodea por fuera, un medio tubo y dos tramos sin muros |
| Silent Ribbon (Cinta Silente) | Homenaje a Silence: óvalo ancho sobre las nubes que da una vuelta entera sobre sí mismo, 17 paneles en secuencia, túnel de luz y una cresta en la que se despega si no se baja el morro |
| Neon Eight (Ocho de Neón) | Homenaje al ocho de Mute City: dos lóbulos que se cruzan a distinta altura, un looping y un salto antes de meta |
| Scarlet Canyon (Cañón Escarlata) | Homenaje a Red Canyon como montaña rusa, al atardecer: caídas de casi cuatro mil unidades, tres saltos encadenados, espiral que pasa por debajo de sí misma, looping en el fondo y horquillas que piden derrapar con L/R o soltar gas. Las cuestas frenan al subir y empujan al bajar |
| Abyss Leap (Salto al Abismo) | Homenaje a Jumps of Doom: por las azoteas de la ciudad, con bandas verdes que lanzan la nave por el aire y tres atajos de una orilla a otra; quien llega sin la velocidad o la puntería justas cae al vacío |
| Titan's Hand (Mano del Titán) | Homenaje a Big Hand: el contorno de una mano abierta alrededor de un coloso mecánico caído en un lago helado, bajo la aurora. Llana de principio a fin, sin peraltes: una horquilla en cada yema y otra entre dedo y dedo, y cinco de las nueve, como la muñeca, no tienen muros. A todo gas y sin L o R, ahí se cae al lago. No está en ninguna copa. Es la única de esta lista con **hielo**, que desliza (la nave gira pero el rumbo no cambia, y L y R casi no empujan), y con **barro**, que frena |
| Catapult Bay (Bahía Catapulta) | Homenaje a Port Town (High Jump), en un puerto espacial de noche: una primera sección estrecha y cuesta abajo, con una chicane de dos ángulos casi rectos y tres horquillas, y una rampa de 30 grados en la que solo caben tres naves en paralelo, con 16 turbos seguidos. Se despega a unos 1.100 km/h y a 360 metros de altura (con el morro un poco bajo se llega antes y más rápido), se cae en una explanada y espera una curva a izquierdas enorme, la única con peralte, que se pasa entre 1.250 y 1.350 km/h; más deprisa, o girando de más, se derrapa. La recarga está a los dos lados de la recta de vuelta |
| Dark Mainframe (Ordenador Central) | Doce ángulos completamente rectos y todo llano, sin un solo peralte: una espiral cuadrada alrededor de un procesador del tamaño de un barrio, un túnel que pasa por debajo de ella y una escalera de esquinas seguidas. En cada esquina hay que derrapar con L o R, o soltar gas. Dos zonas de energía y dos tramos sin muros |
| Hourglass Dunes (Dunas del Reloj) | Un reloj de arena, en el dibujo y en la anchura: la calzada se abre hasta que caben veinte naves y se cierra hasta tres. Los turbos van por fuera y la energía, por dentro, en tres zonas. Se cae por el primer cuello, cuesta abajo y con cuatro turbos en fila, y se vuelve a subir por el otro, que no tiene muros. Solo está peraltada la curva grande de abajo |
| Broken Causeway (Viaducto Roto) | Un puente colgante al que un temporal le ha arrancado cinco trozos, de 130 a 320 metros: ahí no hay pista, y se pasa volando. Con el morro muy abajo y poca velocidad no se llega. Entre salto y salto, una chicane estrecha; tres zonas de energía |
| Twin Helix (Hélice Gemela) | La ida se enrosca alrededor de un eje, aplastado contra el suelo o de canto; al fondo, medio looping y medio giro para ponerse derecho, y la vuelta cruza a toda velocidad el hueco de la hélice, con los rivales de la ida girando alrededor. Ahí la pista serpentea lo justo: quien clava la línea recta coge los cuatro turbos seguidos. Dos zonas de energía, una en la hélice y otra durante el medio giro |
| Ember Caldera (Caldera de Ascuas) | Vuelta y media en espiral hacia el fondo de un volcán en erupción, por un canal como el de un trineo: cuanto más deprisa, más arriba de la pared, que es donde están los turbos. Se sale por un túnel que pasa bajo la espiral y se sube por fuera en curvas llanas, una de ellas con el peralte al revés. Dos zonas de energía |
| Canopy Run (Carrera de las Copas) | Motocross por encima de la selva, al atardecer: trece saltos dobles. De montículo en montículo hay uno en medio: quien llega con velocidad (de 650 km/h en adelante) lo pasa entero por el aire y cae en la bajada del siguiente, ya colocado para otro; quien va lento o suelta el gas se lo come. Con el morro algo abajo se cae antes, justo en la bajada; con el morro recto se pasa de largo. La pista pasa por la rotura de un carguero estrellado |
| Thunder Falls (Cataratas del Trueno) | Arriba, dos saltos por los escalones del río. Luego la pista se tira en picado por la cara de la catarata grande, casi 270 metros, da la vuelta sobre el lago a toda velocidad, atraviesa la cortina de agua y sube por dentro de la roca hasta salir disparada entre los chorros de un géiser |
| Worldroot (Raíz del Mundo) | Vuelta y media alrededor de un árbol gigante, tumbada hacia el tronco, hasta la copa; y de ahí, por dentro de una raíz hueca, cuesta abajo y con turbos en espiral. Lo que se tarda en subir se baja en seis segundos |
| Serpent Temple (Templo de la Serpiente) | Una pirámide que se sube en zigzag por horquillas llanas, donde manda el freno, y se baja de una vez por la escalinata, con cinco turbos en fila. Abajo, una curva inmensa a fondo alrededor del lago |
| Firefly Hollow (Hondonada de las Luciérnagas) | Lo hondo de la selva, cerrada por encima de la pista. Una galería de hojas con seis curvas enlazadas, a oscuras, en la que las luciérnagas dibujan la trazada y llevan a los turbos; un claro, un tronco hueco que se corre entero por dentro y, de su boca, un salto sobre un cenote con cascadas. Al otro lado, una segunda galería de raíces, con la calzada en cuna y los turbos en lo alto de la pared |
| Monsoon Flume (Torrente del Monzón) | Una presa gigante en plena tormenta, corrida de todas las maneras: por la coronación, con el embalse a un lado y el abismo al otro; aliviadero abajo, por un canal que cae 285 metros; de canto por su cara, con el agua de los mascarones pasando por encima; y de vuelta arriba por una tubería que se corre por dentro, entre dos colosos |

En las seis de la selva hay hojas que se levantan al paso de las naves, luciérnagas, pájaros y agua que salpica y suena al cruzar la catarata. Es solo ambiente: a la conducción no le cambia nada.

Aparte está **Kill Box**, la de Death Race, que no se elige: un cuadrado de pie con las esquinas redondeadas, de 4,2 km, que se corre por la cara de
dentro. Suelo, pared, techo boca abajo y la otra pared, alrededor de un reactor. Hay tres tramos sin muros (la pared que sube, el techo y la pared que baja),
donde quien se sale cae a la calle, y dos zonas de recarga: una en el suelo, protegida, y otra en el borde abierto del techo.

El juego recuerda la última pista. Con
`?pista=metro`, `?pista=marea`, `?pista=cinta`, `?pista=ocho`, `?pista=canon`, `?pista=abismo`, `?pista=mano` o `?pista=puerto` en la dirección se salta la portada y el menú, y esa sale ya elegida; `?pista=caja` arranca directamente en Death Race y `?pista=pruebas` es la pista de pruebas. Añade `?auto=1` para ver una carrera con piloto automático
(no guarda marcas) y `?rivales=10` para reducir la parrilla en un equipo lento; se combinan con `&`.

**Generador de pistas:** casi al final de la elección de pista, *Course Generator*. *New course* saca una pista nueva cada vez y la enseña en
maqueta; *Settings* abre los parámetros:

| Parámetro | Valores |
| --- | --- |
| Setting (escenario) | Metropolis, Old quarter, Open sea, Rooftops, Canyon, Frozen lake, Above the clouds |
| Layout (dibujo) | Free form (vuelta irregular), Speedway (pocas curvas y enormes), Long straights (dos rectas larguísimas), Right angles (esquinas de noventa grados), Hairpins (filas de horquillas), Spikes (estrella de puntas), Slalom (eses encadenadas), Knot (nudo con pasos elevados) |
| Length (longitud) | Sprint (desde 3 km), Short, Medium, Long y Marathon (de 16 km en adelante). Si se piden muchas cosas en una corta, crece lo justo para que quepan |
| Width (anchura) | Narrow (unos 48 m), Normal (70 m), Wide (95 m), Huge (130 m) |
| Speed (velocidad) | Technical (curvas cerradas), Balanced, Fast (curvas abiertas y muchos turbos) |
| Hills y Banking (desnivel y peralte) | Nada, suave o fuerte; el desnivel llega además a Extreme, de montaña rusa |
| Jumps y Loops (saltos y loopings) | Hasta ocho saltos, en series, y hasta tres loopings |
| Leap bands (bandas de salto) | Ninguna, algunas o muchas. Lanzan la nave por el aire, como las de Abyss Leap: las de un lado de la calzada dejan atajar la curva que viene, y las que la cruzan entera las salta todo el mundo |
| Boost pads (turbos) | None, Few, Normal, Many o Tons |
| Boost chains (cómo se encadenan) | Easy (en fila), Mixed (cada uno donde caiga, como siempre) o Hard (de un borde al otro) |
| Energy zones y Energy width (recarga) | De una a cinco zonas, o Standard: la del final y, en las vueltas largas, alguna más. Y su anchura: Narrow, Normal, Wide o Whole road, de lado a lado |
| Tubes | Tubo, cilindro, medio tubo o *Many of them*: varios de todas clases |
| Open edges (sin muros), Ice (hielo) y Mud (barro) | Nada, algo o mucho; sin muros, además, *Everywhere* |

Lo que se deja en *Any* sale al azar, pero no por separado: cada pista nueva tira de un **carácter** que la lleva a un extremo (rapidísima, de horquillas, de saltos,
montaña rusa, de tubos, pista de hielo, barrizal, sin muros, un nudo…), y se procura que no se repitan los últimos ni el escenario de antes. Están en `CHARACTERS`,
en `src/generator/traits.ts`. Las carreras son a tres vueltas; en las pistas de menos de 5 km, a cuatro, cinco o seis, y en las de más de 21 km, a dos.

Cada pista tiene un **código de ocho letras** que lleva dentro los parámetros; si algo de bandas, turbos o energía no es lo de siempre, tiene **diez**. Quien lo escriba en *Enter a code*
tendrá la misma pista, y con él se guardan sus récords y su fantasma. Cualquier combinación de ocho letras y cifras vale (las dos últimas de los de diez, no todas), y un código da
la misma pista en cualquier navegador y ordenador: los cálculos que la deciden no usan los senos y cosenos del navegador, que cambian en la última cifra de uno a otro, sino
unos propios (`src/math/exact.ts`). Los de siete letras, de la primera versión, ya no son de ninguna. Antes de enseñar una pista, cuatro pilotos de pruebas le dan una vuelta: si alguno no llega, se dibuja otra. Con `?pista=x-CÓDIGO` en la
dirección se va directo a una. En GP Race está la **X Cup**, como en el original: seis pistas generadas distintas cada vez, cada una de un carácter y
en un escenario, con una corta en algún momento y una larga para acabar.

**Editor de pistas:** en el cartel *Course Editor* del menú, o en *My Courses* al final de la elección de pista. *New course* empieza una desde el
generador (se pide lo que se quiera en *Settings* y se pulsa *Edit this course*) o desde un óvalo llano. A la derecha está la pista vista desde arriba, a escala, y
debajo su perfil; a la izquierda, los valores de lo que hay cogido. La primera fila, *Editing*, elige qué se toca:

| Editing | Qué se cambia |
| --- | --- |
| Corners | Las curvas: dónde están, su radio y su peralte. Se añaden, se quitan y se meten chicanes |
| Heights y Width | Puntos de altura y de anchura a lo largo de la vuelta. También se puede allanar todo o dejar el mismo ancho en toda la pista |
| Pieces | Saltos, loopings, tubos, cilindros, medios tubos, túneles y tramos sin muros, cada uno con sus medidas |
| Boosts and leaps | Turbos, bandas de salto, recarga, hielo y barro: sitio, carril, largo y ancho |
| The whole course | Nombre, escenario, música, color, peralte general y línea de salida. También reparte de una vez los turbos (cuántos y si se encadenan fácil o difícil) y las zonas de energía (cuántas y cómo de anchas) por toda la vuelta |

| Acción | Mando | Teclado y ratón |
| --- | --- | --- |
| Coger otra cosa | LB y RB | Q y E, o un clic en ella |
| Moverla | Palanca derecha | Arrastrarla, o Mayúsculas y flechas |
| Añadir | Fila *Add* | Fila *Add*, o doble clic en la pista |
| Quitar | Fila *Remove* | Lo mismo, o Supr |
| Acercar y alejar | RT y LT | Rueda, o + y −. Arrastrar el fondo mueve la vista, y V encuadra todo |
| Deshacer y rehacer | X | Ctrl+Z y Ctrl+Y, o U e Y |
| Probarla | Y | G |

**Bandas de salto:** en *Boosts and leaps*, con *Leap band* en la fila *Add*. La nueva se pone sola antes de la primera curva que se pueda cortar volando, por el lado que toca, y una
línea verde enseña dónde se cae. La fila *Shortcut* dice a qué velocidad sale bien, probado en vuelo con la nave equilibrada, y con izquierda y derecha lleva la banda a la curva
anterior o a la siguiente que se pueda atajar. Si pone *None*, solo es un salto hacia delante. Los rivales también usan los atajos.

*Test drive* sale ya lanzado un poco antes de lo que se está tocando; si te caes, se vuelve al mismo sitio, y al volver al editor (Start y A) queda cogido lo que
haya donde dejaste la nave. La fila *Ship* cambia la nave con la que se prueba: a izquierda y derecha, o con A en la rejilla. También se cambia desde la pausa de la prueba (*Change ship*, *Set up your
ship*), y se sigue por el mismo sitio. Tras cada cambio los pilotos de pruebas dan una vuelta: si no llegan, o hay una curva imposible, una cuesta exagerada o dos tramos que
se tocan, sale en rojo en el sitio. Son avisos: la pista se puede correr igual.

**Correrla mientras se hace:** entrando por *Course Editor*, *Race this course* deja elegir la nave y ajustarla, y sale a solas, con sus vueltas y sus tiempos. La fila *Rivals* está en *None*: cambiándola se corre contra
los demás, en el nivel que se elija. *Back to the editor*, lo primero de la pausa y de los resultados, vuelve a la pista tal como estaba. Con una generada es *Edit this course*, que la hace tuya; también sale en una carrera
suelta por una pista propia o generada.

Todo se guarda solo, en el navegador. Desde *My Courses* cada pista se corre, se copia, se borra o se guarda en un **archivo** (`.course.json`), que es como se
comparte o se pasa a otro navegador: se abre con *Open a file*, o soltándolo encima. Las marcas son de cada trazado: al cambiar la pista empiezan de cero. En GP Race
está también la **Maker Cup**: una copa con las seis últimas que hayas tocado y que los pilotos de pruebas terminen; si hay menos, el resto son generadas.

**Pistas originales:** *Original Courses*, al final de la elección de pista (modo carrera, contrarreloj, práctica o a dos), lee las 24 pistas del F-Zero X de
Nintendo 64 del archivo que cada uno haya copiado de su propio cartucho (`.z64`, `.n64` o `.v64`; probado con la versión de Estados Unidos). Se elige una vez con el
ratón o el teclado, o se suelta encima, y salen por copas: Jack, Queen, King y Joker. Solo se leen los trazados (puntos, anchos, peraltes, alturas y lo que hay sobre el
asfalto), que se guardan en este navegador: ni el archivo ni las pistas van dentro del juego, y en otro ordenador hay que volver a elegirlo.
**Aspecto:** la fila *Look* de esa pantalla, u *Original courses look* en Options, elige entre **Faithful** (de fábrica) y **Our own**. El primero lleva los colores del
original: el cielo de cada pista, el suelo y el horizonte de sus diez sitios, cada clase de asfalto con su bordillo, los túneles, y las puertas, edificios y carteles donde
los pone el cartucho. Los dibujos y las formas son nuestros: del cartucho solo se lee qué va en cada sitio, nunca sus imágenes. El segundo pone nuestro decorado de noche.
**Sin elegir nada:** si tu copia está en la carpeta que contiene la del juego, `jugar-con-nvidia.sh` saca de ella los trazados, los deja a su lado en
`pistas-originales.js` y el juego los coge solo al abrirse, también con doble clic en `index.html`. Hace falta ese paso porque un navegador no deja que una página
lea un cartucho por su cuenta; `./jugar-con-nvidia.sh pistas` lo hace sin abrir el juego. Ese archivo sale de tu cartucho, así que no lo compartas.
Tienen dos cosas poco vistas en las demás: **huecos**, tramos sin asfalto que se cruzan volando (de las nuestras, solo en Broken Causeway), y **minas**, que revientan al tocarlas, quitan energía y lanzan la
nave por el aire. *Forget these courses* las borra del navegador; las marcas se quedan.

**Bandas de salto:** cuanto más rápido se pisan, más alto y más lejos se vuela. En el aire, morro abajo acorta el salto y morro arriba lo
alarga. Aterrizar en otro tramo de la pista es un atajo y cuenta igual para la vuelta; no llegar, o pasarse, es caerse.

**Salida:** tras la presentación, una pantalla voladora baja delante de la parrilla con el 3, 2, 1 y se aparta con el GO. No se puede saltar. A dos jugadores cada uno ve la suya
delante de su nave, entera en su mitad de la pantalla.
Al repetir la carrera se va directo a la llegada de la pantalla. Las naves esperan posadas en el asfalto y apagadas: la tuya se enciende y se eleva al
pulsar el acelerador, y las de los rivales, cada una en su momento de la cuenta. Quien no la haya encendido con el GO sale desde el suelo.

**Físicas:** la fila *Physics* de Options elige entre **Our own** (de fábrica) y **Original**. Vale en todas las pistas y modos, para los rivales también, y
se aplica a la carrera siguiente. Cada una tiene sus propios récords y fantasmas; en la ficha de la pista se avisa cuando se corre con las originales. En
esas:

| Qué | Con las originales |
| --- | --- |
| Tamaño | Las naves miden un 14 % menos, como allí. La distancia a la que chocan es la misma en las dos |
| Palanca | Gira en proporción desde el centro y llega al tope antes del final |
| L y R | Giran algo menos que un derrape mientras empujan de lado; a la vez, o ya de costado, giran del todo |
| Golpes | El golpe lateral y el giro no quitan el agarre si no se mantiene L o R. A dos jugadores hacen el mismo daño que los de los rivales |
| Boost | Puede dejar la energía a cero: el siguiente toque destruye la nave. Un panel de la pista ocupa su sitio, y deja de gastar |
| Saltos | Por encima de los muros la nave vuela libre: puede salirse, caer en otro tramo o soltarse del techo de un looping. Bajar el morro importa más |
| Bordes | Sin muros, el borde no perdona al aterrizar. En la caída pesa más |
| Cuestas | No frenan ni empujan (solo cambia Scarlet Canyon) |
| Final | Sin energía, el trompo dura dos segundos y medio, también el de los rivales |

**Cámaras:** la tecla V o R3 pasa de normal a media, cerca, lejos y cabina; también se elige en la pausa, y se recuerda. En la cabina los
instrumentos marcan energía, velocidad, puesto y vuelta, y la tira de luz del salpicadero avisa de recarga, turbo y poca energía.

**Turbos:** los motores se sobrecargan, con descargas eléctricas por el casco y el asfalto. En amarillo, el que dan los paneles de la pista; en
verde, el boost que se paga con la energía de la nave (desde la vuelta 2).

**Llama de los motores:** su largo va en proporción a la velocidad, se dé gas o no: mirando la nave se sabe a cuánto se va.

**Recarga:** una envoltura de energía rodea la nave mientras está en la zona, con el nivel subiendo por ella. Da un fogonazo cuando la barra se llena, y sigue ahí
hasta que se sale.

**En el aire:** se oye el viento por el casco. Crece con la velocidad, sube de tono al picar y baja al levantar el morro, se va hacia el lado
al que se inclina la nave y se agita al girar.

**Vibración:** el mando vibra con golpes, turbos, aterrizajes, derrapes, barro, hielo, recarga y energía baja. La fuerza se elige en la fila
Vibration de Options y de la pausa (Full, Soft u Off). Funciona en Brave, Chrome, Edge y Safari; Firefox no sabe hacer vibrar un mando.

**Naves destruidas:** quedan en la pista, quemadas y humeando, hasta que acaba la carrera. Son solo imagen: no estorban. Cada rival
que destruyes suma una estrella bajo los tiempos.

**Pantalla siempre encendida:** mientras juegas, el navegador pide al escritorio que no atenúe la pantalla ni suspenda el equipo, también con
mando. Tras cinco minutos sin tocar nada, o al minimizar o cerrar el juego, vuelve el ahorro de energía normal.

**Volumen:** general, música, efectos, motores y voces tienen cada uno su mando, del 0 al 10, en la fila Volume de Options
y de la pausa. Se recuerdan de una vez para otra. La tecla M silencia todo.

**Música y voces:** el juego lee `../Audio/Music` y `../Audio/Voice` si existen junto a esta carpeta. No van
incluidas en el juego; sin ellas se usan los avisos propios. La tecla N activa o quita la música.
El grito de la caída es sintetizado; para usar uno propio, guárdalo como `../Audio/Voice/Caida.mp3`.

**Carteles del menú:** son los dibujos de `../Rotulos`: `GP Race.png`, `Time Attack.png`, `Death Race.png`, `VS Battle.png`, `Online Race.png`,
`Practice.png`, `Course Editor.png`, `Ship Builder.png`, `Options.png` y `Select mode.png`. El juego separa las letras y las enciende como tubos de neón (`src/hud/boardArt.ts`, donde están las medidas de
cada imagen: si cambias un dibujo por otro con el letrero en distinto sitio, hay que ajustarlas ahí). El que falte se dibuja por código.

**Escudos de las copas:** `Titan Cup.png`, `Spade Cup.png`, `Jade Cup.png`, `Jack Cup.png`, `Queen Cup.png`, `King Cup.png`, `Joker Cup.png`, `X Cup.png` y `Maker Cup.png`, también en `../Rotulos`,
y `Select course.png` para el título de la elección de pista. Los escudos comparten plantilla: 1728 × 2304, fondo transparente y el marco siempre en el mismo sitio
(`src/hud/crests.ts`). El que falte se dibuja por código.

**Rótulos propios:** el juego usa las imágenes de `../Rotulos` si existen: `Go.png`, `Boost power.png`, `Final Lap.png`, `Lap record.png`, `Wrong way.png`,
`Finish.png`, `First Place.png`, `New record.png`, `Destroyed.png` y `Game Over.png`. Son PNG transparentes, con el texto centrado y casi a todo el ancho. Vale escribir el nombre
con guiones o espacios, en minúsculas, con mayúscula inicial en la primera palabra o en todas, o entero en mayúsculas. El puesto final, el número de vuelta y el tiempo del final se montan con las piezas de `../Rotulos/cifras`:
`0.png` a `9.png`, `st.png`, `nd.png`, `rd.png`, `th.png`, `lap.png`, `colon.png` y `point.png`, todas igual de altas y con la misma línea de base. En lugar de lo que falte sale el rótulo dibujado por código.
Destruir a un rival, ponerse primero, ganar una nave de repuesto y caer al vacío no llevan rótulo: ya lo dicen la estrella, los sonidos y la voz.

**Tu pack (música, voces, rótulos y cartucho):** abierto desde el disco, el juego lee solo las carpetas `Audio` y `Rotulos` que haya junto a la suya, y las pistas que saca el lanzador.
Desde una web no puede mirar en el disco: en *Options*, *Your own pack* se elige una vez la carpeta que las contiene (o se suelta encima de la página) y el navegador guarda una copia.
Vale la misma carpeta de siempre, con el cartucho suelto dentro. No se sube nada a ningún sitio, aunque el navegador lo llame así, y desde la misma pantalla se borra.

**Publicarlo en una web (GitHub Pages):** `npm run build` y después `node web/prepara.mjs https://usuario.github.io/repositorio` dejan en `web/sitio` lo que hay que subir: la página de
entrada, el juego (en `play/`) y las licencias. Nada del pack va ahí. Eso se sube a la rama `gh-pages`, que es la que se publica (*Settings*, *Pages*); el código va en `main`. Con una cuenta gratuita el repositorio
tiene que ser público. Al cambiar el juego hay que repetirlo, y quien corra a distancia con el de disco necesita la misma versión que la web.

**Efectos de sonido:** motores, turbos, choques y explosiones son grabaciones de dominio público o CC0. El origen y la licencia
de cada una están en `src/audio/grabaciones/CREDITOS.md`. La alarma, el grito, el viento y los avisos se generan por código.

**Conexión a distancia:** los códigos de sala usan Trystero (Dan Motzenbecker) y noble-secp256k1 (Paul Miller), los dos con licencia MIT (`src/net/LICENCIAS.txt`).

**Rótulos:** la letra es New Rocker, de Pablo Impallari, Brenda Gallo y Rodrigo Fuenzalida, con licencia SIL OFL 1.1
(`src/hud/letras/LICENCIA-New-Rocker.txt`). El acabado metálico se dibuja por código en `src/hud/lettering.ts`.

**Imagen:** por defecto va a 60 FPS, con todos los fotogramas igual de largos aunque la pantalla admita más. En la pausa se puede quitar el límite.

**Reflejos:** en la pausa se puede elegir entre completos (el asfalto refleja lo que hay en pantalla) y suaves (solo el
resplandor de la ciudad, con menos trabajo para la tarjeta gráfica).

**Portátiles con dos gráficas (Linux):** el navegador suele usar la integrada. `./jugar-con-nvidia.sh` abre el juego con la
NVIDIA en una ventana propia (Brave o Chrome; `./jugar-con-nvidia.sh firefox` para Firefox). Las marcas y ajustes de esa ventana
van aparte. Con la tecla T se ve qué gráfica está dibujando.

**Medidor de tirones:** la tecla T, durante la carrera, enseña el ritmo de imagen y apunta cada fotograma que baja
de 60 FPS: en qué vuelta y en qué punto (también con un punto rojo en el mapa), cuánto tardó, qué parte fue del juego y cuánto trabajó la tarjeta gráfica (si el navegador lo permite). La tecla L copia el registro completo para pegarlo donde haga falta;
se conserva hasta que empieza otra carrera.

| Carpeta | Contenido |
| --- | --- |
| `src/math` | Vectores, azar con semilla, ruido y las funciones exactas que hacen que una pista sea igual en todos los navegadores (`exact`): `generator`, `track` y `physics` solo pueden usar esas |
| `src/physics` | Nave: agarre, derrape, motor, boost, suspensión, muros, energía, ataques y caída, y lo que cambia con las físicas originales (`rules`) |
| `src/track` | Curva cerrada con sección variable (carretera, medio tubo, tubo, cilindro), circuitos, zonas, piloto automático y pilotaje de los atajos por el aire (`leapPilot`) y dónde se cae con ellos (`leapAim`) |
| `src/original` | Lector del cartucho del jugador: el archivo (`cartridge`), los datos de cada pista (`courseData`) y su paso a circuito de este juego (`layout`) |
| `src/generator` | Generador de pistas: parámetros (`traits`), códigos (`courseCode`), dibujo en planta (`layout`, `lap`), alturas, anchos, cruces y lo que lleva encima (`blueprint`; las bandas de salto, en `bands`, y los turbos y la energía a la carta, en `supplies`), y la inspección que comprueba que se puede correr (`inspector`) |
| `src/editor` | Editor de pistas, sin nada de pantalla: lo que se guarda de una pista (`sketch`, `sketchFile`), cómo se convierte en circuito (`compile`) y al revés (`convert`), los cambios (`edit`), los avisos (`checker`) y la mesa que lo une todo, con lo que se puede deshacer (`workbench`). `relay` reparte turbos y energía por toda la vuelta |
| `src/game` | De la portada a la carrera (`game`), una pista cargada y lo que se corre en ella (`session`), pistas (`courses`, `generatedCourses`, `ownCourses`, `originalCourses`), copas (`cups`), motor de cada nave en cada pista (`tunes`), quedar con alguien a distancia (`online`), modos, puesto de cada jugador (`seat`), alarma de energía, lo que se nota en el mando (`haptics`), marcas y ajustes |
| `src/race` | Rivales con IA, dificultades, clasificación, choques, ataques y derribos |
| `src/net` | Correr a distancia: conexión directa (`link`, `invite`), quedar con un código (`meeting`), la sala (`room`), la misma carrera en los dos equipos, que se rehace cuando una orden llega tarde (`netRace`, `memento`, `orders`), y su ida y vuelta (`wire`) |
| `src/shipyard` | Naves propias, sin nada de pantalla: las piezas y lo que pesan (`catalogue`), el plano, su código y sus límites (`blueprint`), modelos y azar (`drafts`) y las que hay (`fleet`) |
| `src/pack` | Los archivos del jugador que el juego no trae: dónde está cada uno, o la copia guardada en el navegador |
| `web` | La página de entrada para publicarlo y lo que la prepara (`prepara.mjs`) |
| `src/audio` | Mezcla de grabaciones (`grabaciones/`) y sonido generado por código; `engineVoices.ts` da a cada nave su motor; `localAudio.ts` lee la música y las voces del jugador |
| `src/input` | Teclado y mandos, cuál lleva cada jugador (`hands`) y su vibración (`rumble`) |
| `src/camera` | Cámara de persecución con inercia y FOV dinámico, cabina y plano de los restos; planos de presentación y de meta |
| `src/rendering` | Three.js: pista, sobrecarga de los turbos (`overcharge`), envoltura de recarga (`chargeShell`), ciudad (`city`, `cityLife`), mar e islas (`sea`, `seaLife`, `islands`), nubes y ciudad esférica (`clouds`, `sphereCity`), aros y túnel de luz (`ringGates`, `lightTunnel`), el aspecto fiel de las pistas originales (`classic`: colores en `look`, cielo, horizonte, suelos, calzada, bordillos y lo que hay a los lados), cañón (`canyon`, `canyonTerrain`, `rock`), su estructura de montaña rusa (`trestle`) y su atardecer (`sunset`), looping, rampas y bandas de salto (`loopFrame`, `jumpRamps`, `leapBands`), bruma del abismo (`abyssMist`), hielo y barro (`groundView`), lago helado, coloso, excavación y aurora (`frozenLake`, `titan`, `glacier`, `icefield`, `aurora`), pantalla de salida (`startScreen`), hangar de la elección (`showroom`), ambiente, asfalto mojado (`wetRoad`, `stage`), naves (`ships/`), cabina, restos (`wreckModel`, `wrecks`), fuego, estelas y explosiones |
| `src/hud` | Indicadores de carrera, rótulos, minimapa, portada (`cover`, `titleScreen`), menú principal (`modeMenu`, con los carteles del jugador en `boardArt` y los de repuesto en `neon` y `pilotArt`), elección y ajuste de la nave (`hangar`, `shipCard`), elección de pista (`courseSelect`, `courseArt`) y de copa (`cupSelect`, con los escudos en `crests`), generador de pistas (`generatorScreen`, `codeEntry`), pistas originales (`originalScreen`), correr a distancia (`onlineScreen`), pistas propias y su editor (`ownScreen`, `editorScreen`, `planView`, `heightStrip`), carga (`loading`) y pantallas con opciones (`screens`) |

**Licencia:** el código, los modelos, las pistas y los dibujos son AGPL-3.0 ([LICENSE](../LICENSE)): quien publique una versión cambiada tiene que dar también su código. Las bibliotecas, la letra
y los sonidos conservan la suya.

Las constantes citan el archivo de la decompilación `inspectredc/fzerox` (CC0) que sirvió de
referencia. Los modelos, las pistas y los dibujos son propios. El aspecto *Faithful* de las pistas del cartucho sigue los colores y la disposición del original.
