# Global Collapse: 2180

A persistent, real-time, province-based global strategy game on a 3D Earth. 198 real countries, 2,566 provinces, 837 cities.

**Play it: https://drewsaffur14.github.io/global-collapse-2180/**

The website is the `gh-pages` branch, a copy of the `game` folder.

## Run it

Needs Node 18 or newer.

    npm install
    npm start

Open http://localhost:2180. From this server the title screen also offers **Multiplayer**. People on your network use your computer's address in place of `localhost`. To play over the internet, put the folder on any host that runs Node and keeps a disk (set `PORT`, and `GC_DATA` for the save folder). Use HTTPS in front of it.

Solo play needs no server logic, so the `game` folder also works on any static web host.

    npm test        # plays the required steps headless, then a two-player session with a restart

## Layout

| Folder | What it holds |
| --- | --- |
| `game/sim` | The simulation. No graphics, no browser code. `rules.js` holds every number: units, buildings, research, speeds, victory goals. |
| `game/js` | Rendering, interface, models, characters, sound. It only draws what the simulation sends. |
| `game/data` | Baked world, terrain mesh, flags, photo-scanned surface textures, HDRI sky and tree cards. |
| `game/models` | Units, buildings and mountains as `.glb`, built by `tools/models`. |
| `game/sounds` | Recorded sounds and `sounds.json`. To change a sound, replace its file and adjust its line there. |
| `server` | Multiplayer server. It runs the same simulation and sends each player only what their nation can see. |
| `tests` | `acceptance.mjs`, `multiplayer.mjs`, and `warpath.mjs`, a scripted player for balance checks. |
| `tools` | Scripts that rebuild the assets. Not needed to play. `models/build.py` models every unit and building in Blender (`pip install bpy`); `models/bake_trees.py`, `bake_textures.py` and `bake_sky.py` process Poly Haven scans; `bake_sounds.py` trims and levels the recordings. The map scripts expect Natural Earth GeoJSON in `geo/` and the `three-globe` and `flag-icons` npm packages. |
| `docs` | The gameplay reference matrix, used as the development checklist. |

## Multiplayer notes

- Each seat is held by a random token kept in the player's browser. Clearing browser data loses the seat, because there are no accounts yet.
- Campaigns save every minute and on shutdown. After downtime they catch up, to a limit of 14 game days.
- There is no moderation, ranking or matchmaking.

## Sources

Natural Earth (public domain), NASA Blue Marble elevation and land cover (public domain), flag-icons (MIT), three.js (MIT), ws (MIT). Everything else was made for this project. Borders are Natural Earth's present-day lines with Crimea assigned to Ukraine.

## Graphics quality

The campaign menu has Low, Medium, High and Ultra. Auto picks Medium on phones and High on most PCs, and lowers the resolution if the frame rate drops.

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Photo-scanned textures, HDRI sky light, modelled units, particles, sound | Yes | Yes | Yes | Yes |
| Soft shadows, glow, color grading | | Yes | Yes | Sharper |
| Ambient occlusion, light shafts, sea reflections, orbital clouds | | | Yes | Finer |

Rendering code: `pbr.js` (materials and lighting), `post.js` (shadows, reflections, occlusion, light shafts, glow, grade), `particles.js`, `globe.js` (terrain, sea, cities, forests, units), `audio.js`.
