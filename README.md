# Antigravity Racing

A futuristic racing game that runs in your browser: 30 ships on the track at once, with loops, tubes and long jumps. Race alone, with a friend on a split screen, or against someone on another computer or phone.

### [▶ Play it now](https://farst8.github.io/antigravity-racing/)

Nothing to install. On a computer, play with a keyboard or a controller. On a phone, hold it sideways and play with your thumbs.

![Three ships light up on a boost pad at the foot of the Neon Eight loop](docs/img/loop.jpg)

| | |
| --- | --- |
| ![A tight pack of ships side by side on a wide purple track](docs/img/pack.jpg) | ![A blue ship in the air above the landing strip of a spaceport](docs/img/jump.jpg) |
| **Neon Eight.** Thirty ships, and all of them can hit you | **Catapult Bay.** The ramp throws you 360 metres up |
| ![A grey ship crosses a frozen track under the northern lights](docs/img/ice.jpg) | ![Three ships dive into a red canyon at sunset](docs/img/canyon.jpg) |
| **Titan's Hand.** Ice, mud and hairpins with no walls | **Scarlet Canyon.** A roller coaster at sunset |
| ![Ships race inside a giant hollow root, with glowing sap showing through the gaps](docs/img/root.jpg) | ![Ships race along the face of a stone dam, almost on their side, under jets of water](docs/img/flume.jpg) |
| **Worldroot.** Up around a colossal tree, down inside its root | **Monsoon Flume.** Over a giant dam, down its spillway and along its face |
| ![Ships in a tunnel of leaves, following a trail of fireflies](docs/img/hollow.jpg) | ![A ship on a boost starts the drop towards a lake, with the track turning far below](docs/img/falls.jpg) |
| **Firefly Hollow.** The jungle closes over the track. Follow the fireflies | **Thunder Falls.** Down the face of a waterfall, back up on a geyser |

## What you can do

- **GP Race:** three championships of six courses each, and another one drawn at random every time, with points, spare ships and a podium, for one or two players.
- **Time Attack:** the course all to yourself, against the ghost of your best race.
- **Death Race:** you against 29 rivals inside the Kill Box. It ends when nobody else is left.
- **VS Battle:** two players on a split screen, with 28 rivals.
- **Online Race:** make a room, send its six-letter code to a friend and race. The two devices talk to each other directly, with no game server; if your networks refuse that, a small bridge (the `bridge/` folder, a free Cloudflare Worker) passes the race along.
- **Course Generator and Course Editor:** a new course every time, shared with a short code, or one built by you. Ask for leap bands to cut corners through the air, for more or fewer boosts, easy or hard to chain, and for as many energy zones as you like.
- **Ship Builder:** your own ship, part by part, to race in any mode.

| | |
| --- | --- |
| ![Two players inside a tunnel of lit hexagons, side by side](docs/img/split-screen.jpg) | ![The track climbs a wall under a red sky, with 29 rivals left](docs/img/death-race.jpg) |
| **VS Battle** | **Death Race** |
| ![The Course Generator, with a new course and its code](docs/img/generator.jpg) | ![The Course Editor, with a course seen from above](docs/img/editor.jpg) |
| **Course Generator** | **Course Editor** |

There are 50 ships to choose from. Each has its own body, boost, grip and weight, and you set the engine before every race.

![The ship picker: the Storm Manta, a blue ray with two jets, and the other 49](docs/img/ships.jpg)

You can also build your own in the Ship Builder: eleven fronts, eleven rears, and cockpits, wings, tails, engines and extras that fit any of them, with patterns, emblems and colours to make it yours. Start from one of ten racers or from a random one. The weight comes from the parts, and there are only so many points for body, boost and grip, so nothing gets an A in everything. A short code is all it takes to share one.

![The Ship Builder: a red and yellow racer with a spoiler, and the eleven rears it could have](docs/img/builder.jpg)

## Controls

| | Keyboard | Controller |
| --- | --- | --- |
| Accelerate | <kbd>↑</kbd> or <kbd>Space</kbd> | <kbd>A</kbd> |
| Steer | <kbd>←</kbd> <kbd>→</kbd> | Left stick |
| Brake | <kbd>↓</kbd> | <kbd>X</kbd> |
| Boost, from lap 2 (it costs energy) | <kbd>Shift</kbd> | <kbd>B</kbd> |
| Side slide | <kbd>Q</kbd> and <kbd>E</kbd> | <kbd>LB</kbd> and <kbd>RB</kbd> |
| Side attack | <kbd>Q</kbd> or <kbd>E</kbd> twice | <kbd>LB</kbd> or <kbd>RB</kbd> twice |
| Spin attack | <kbd>G</kbd> | <kbd>Y</kbd> |
| Nose down, nose up | <kbd>W</kbd>, <kbd>S</kbd> | Stick up, down |
| Camera | <kbd>V</kbd> | Right stick press |
| Pause | <kbd>P</kbd> | <kbd>Start</kbd> |

### On a phone

![A race at sunset on a phone, with the thumb stick on the left and the buttons on the right](docs/img/phone.jpg)

The stick on the left steers and stays in its place: it points to wherever your thumb is. Push it well up to keep the nose down, or well down to glide. The buttons under your right thumb are the boost, the brake, the two side slides (tap one twice for a side attack) and the spin attack.

*Touch controls*, in *Options* and in the pause menu, has two choices of yours:

- **Accelerate:** the ship does it on its own, or you hold down a Gas button.
- **Tap the phone to boost:** from lap 2, knock on the phone with a finger, on its back or its side, and you get a boost. You choose how hard, and try it right there. It needs the phone's motion sensor: Brave blocks it, and an iPhone asks for your permission.

The picture adjusts itself to keep 60 frames per second, or you can fix it in *Options*, *Graphics*. For a full screen on an iPhone, tap Share and then Add to Home Screen. A controller connected to the phone works too.

### On the track

The pink strips refill your energy and the yellow pads give you a free boost. If you run out of energy, the ship blows up; if you go over an edge with no wall, it falls.

## Build it yourself

You need [Node.js](https://nodejs.org) 20.19 or later.

```sh
npm install
npm run dev     # development server
npm test        # physics, courses, whole races, sound and online play
npm run build   # writes index.html: the whole game in one file, opens with a double click
```

It is written in TypeScript with [three.js](https://threejs.org) and [Vite](https://vite.dev). Physics, track, input, camera, rendering and on-screen display live in separate folders under `src`. The code comments and the [full manual](docs/MANUAL.md) are in Spanish.

To play online, both players need the same version: it is the six-character number at the bottom left of the menu.

## Your own music and pictures

The game comes with its sound effects, but without music, voices or menu pictures. In *Options*, *Your own pack*, you can choose a folder of your own with them. On a phone whose browser cannot open folders, *Choose the files* takes them one by one or all at once. They stay in your browser and are never uploaded. The game can also read the course layouts from a copy of your own Nintendo 64 cartridge of F-Zero X; nothing from it is included here.

## Licence and credits

Copyright (C) 2026 farst8. Free software under the [GNU Affero General Public License, version 3](LICENSE): you can use it, change it and share it, and if you publish a changed version, also on a web page, you have to offer its source code under the same licence.

Some parts come from other people and keep their own licences, all of them compatible:

| What | Licence |
| --- | --- |
| [three.js](https://threejs.org) | MIT |
| [Trystero](https://github.com/dmotz/trystero) and [noble-secp256k1](https://github.com/paulmillr/noble-secp256k1), for the room codes | MIT, [text](src/net/LICENCIAS.txt) |
| New Rocker typeface, by Pablo Impallari, Brenda Gallo and Rodrigo Fuenzalida | SIL OFL 1.1, [text](src/hud/letras/LICENCIA-New-Rocker.txt) |
| Sound recordings, from Endless Sky, SFX Kit and Sonic Pi | Public domain and CC0, [full list](src/audio/grabaciones/CREDITOS.md) |

This is a fan tribute to F-Zero X, made from scratch: its ships, courses, drawings and code are its own. The handling was tuned using the [fzerox decompilation](https://github.com/inspectredc/fzerox) (CC0) as a technical reference. It is not affiliated with or endorsed by Nintendo, and F-Zero is their trademark.
