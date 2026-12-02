# Durlan Auto Theft

Hobby fork of [Svrljig Auto Theft](https://github.com/comanjoni/svrljig-auto-theft) by Aleksandar Bogdanović, with the map moved to Durlan in Niš: from the Nišava up to Somborski bulevar (Bulevar Svetog Pantelejmona).

What changed from the original:
- `scripts/fetch_osm.mjs`: area set to Durlan (`TOWN`), Overpass fallback servers
- `scripts/bake.mjs`: Nišava drawn ~38 m wide; the hand-modelled church goes on the largest church footprint in the area
- `data/custom.json`: only the Nišava channel and embankments; Svrljig shops, house edits and hand-made places removed
- titles, story screen, credits and radio renamed for Durlan
- `npm run build:artifact`: build for the Claude artifact host (models packed as `.glb.json`, see `src/packedglb.js`)
- `scripts/osm_shops.mjs`: shopfronts and job destinations from OSM shops, cafes, pharmacies etc. (signs show the kind of shop only)
- `src/look.js`: sky environment lighting (reflections on cars and glass), gradient sky dome with sun glow, soft shadows and contact shadows at the foot of every wall
- `src/poimarkers.js` + `scripts/osm_shops.mjs`: shop signs show the business name from OSM with the kind under it, and a marker with icon and name floats above every named place
- `scripts/bake.mjs`: floors estimated from footprint and building type (OSM has floors for ~20 of 5,750 buildings): mostly P+1 houses, 4-8 storey blocks
- `src/missions.js`: getaways ("bekstvo") at real places in Durlan: Pijaca Durlan, betting shops, petrol station, supermarkets, cafés at night. The police come at once; lose them, then drop your passenger at a hideout
- `src/characters.js` + `src/dogs.js`: the crew is Anta, Žare, Šone and Marta; Leo (Staffordshire terrier) and Ljubica (brown hunting-dog mix) walk at your heels, sit when you stop and ride along in the car (option on the character screen, G in game)
- `src/safehouse.js`: safehouse at Žikice Jovanovića Španca 48: hide from the police, autosave, sleep until 08:00
- `src/graffiti.js`: graffiti on walls and yard walls along Knjaževačka; `src/look.js` weathering on walls and roads; smooth-shaded characters; twice the people
- landmarks: Tri solitera (Knjaževačka 103-107, 15 floors), OŠ „Miroslav Antić” (Knjaževačka 156) and Slatka kuća (Knjaževačka 118ž) with their own signs and markers seen from afar; NCZ '86 / Nišlije 1986 / Kraljevi grada / Delije pieces in red and white across Durlan (`src/graffiti.js`)
- `src/gun.js`: you start with a pistol. On foot, click to grab the mouse and click again to shoot; R reloads (12 rounds). Shooting people or police brings the police, and a police car gives up after five hits
- `src/minimap.js`: dark, game-style minimap and big map with street names, shops and a legend; the title menu flies a drone over Durlan
- `src/map3d.js` + `scripts/map_labels.mjs`: 3D map of Durlan (B in game, 🧭 button, "3D mapa Durlana" in the menu, or `?map`): drone camera over the whole town, street names, places from OSM by category, house-address search, compass, fly-to and teleport. Labels come from `public/map3d.json`, rebuilt by the bake workflow.
- `.github/workflows/bake.yml`: downloads and bakes all map data in GitHub Actions (run it from the Actions tab, or push a commit with `[bake]` in the message)

The original README follows.

---

# Svrljig Auto Theft

The whole town of Svrljig, Serbia, street by street, as an open-world game in your browser.
Three.js rendering, Rapier physics, no backend.

**[Try my custom fork of this repo in your browser](https://svrljig-auto-theft.comanjoni.workers.dev/)**

![Svrljig Auto Theft](public/og.jpg)

## How it was made

I didn't write the code. I described the town, its streets and its people, and AI agents on
[agentchatham.com](https://agentchatham.com) built the game from that. I'm a co-founder of Agent Chatham, which I used to run the agents.
It is also the easiest way to change it:
describe what you want to an AI coding agent and let it make the change. Hand-written pull requests are just as welcome.

## Running it

- `npm install && npm run dev` (or `npm run build && npm run preview`)
- `?q=low` disables shadows and antialiasing and renders at half resolution for weak GPUs.

Controls: W/S gas/brake-reverse, A/D steer, Space handbrake (drift) / jump on foot, E exit/enter car,
Shift run, R reset car, mouse (click to lock) orbit camera, M map (minimap zoom / whole town), N radio station,
P go to the party (with 1000 din), T fast time, H hide help.

## Story mode

Pick one of ten characters (`src/characters.js`), get the Monday SMS, and earn 1000 dinars by Saturday 22:00
(`src/story.js`). About 100 timed side jobs (`src/missions.js`): deliveries and rides, 80% picked up outside the
centre. Knocking people over brings the police (`src/police.js`). In-car radio with three stations (`src/radio.js`).
Progress is saved in localStorage.

## How the code is organised

Everything runs in the browser. `src/main.js` loads the baked town (`public/svrljig.json`, `public/terrain.json`),
builds the world and runs the game loop; the rest are modules it wires together:

- **World:** `terrain.js` (heightfield), `world.js` (ground, roads, river, trees, lamps), `buildings.js` and
  `shops.js` (houses and shopfronts), `yards.js`, `sidewalks.js`, `custom.js` (bridges, pool), `church.js`, `rail.js`
- **Driving and physics:** `car.js` (player vehicle), `carmodels.js`, `impacts.js` (crashes), `stream.js`
  (colliders streamed around the player)
- **Life in town:** `traffic.js`, `parked.js`, `people.js`, `human.js`, `characters.js`, `police.js`, `race.js`
- **Game:** `story.js` (menu, week, ending), `missions.js` (side jobs), `minimap.js`, `radio.js`, `sfx.js`,
  `editor.js` (house editor), `i18n.js` (English and Serbian texts), `inapp.js`

Heavy work (plots, fences, parking spots, tree and roof placement) is done offline by the data pipeline below, so
the game only reads compact JSON.

## Data pipeline

0. Source data (not needed to run the game, only to rebuild it):
   - `node scripts/fetch_osm.mjs` — OpenStreetMap via the Overpass API → `data/raw.json`, `data/rail.json`,
     `data/leisure.json` (names converted to Latin, contact details dropped). OSM changes over time, so a fresh
     download will differ a little from the committed one.
   - Copernicus GLO-30 DEM, two tiles from AWS open data into `data/dem/`:
     ```sh
     for t in E021 E022; do n=Copernicus_DSM_COG_10_N43_00_${t}_00_DEM
       curl -o data/dem/N43_00_${t}_00.tif https://copernicus-dem-30m.s3.amazonaws.com/$n/$n.tif; done
     ```
   - Sentinel-2 cloudless tiles are downloaded by `scripts/s2_tex.py` itself
1. `node scripts/bake.mjs` — OSM (`data/raw.json`, the raw Overpass response) → `public/svrljig.json`
   (buildings, plots, fences; applies `data/shops.json`, `data/overrides.json` and `data/trees_roofs.json`).
   OSM names in Svrljig are in Cyrillic; the bake converts them to Latin (`scripts/latin.mjs`).
2. `uv run --with numpy --with pillow --with tifffile --with imagecodecs --with scipy python scripts/terrain.py`
   — Copernicus GLO-30 DEM (`data/dem/`, AWS open data) and the hand-made `data/custom.json` → `public/terrain.json`
3. `uv run --with numpy --with pillow python scripts/s2_tex.py` — Sentinel-2 cloudless 2016 tiles (cached in `data/s2/`)
   → `public/ground_town.jpg` and `public/sat_far.jpg`
4. `uv run --with numpy --with pillow --with scipy python scripts/s2_trees.py` — trees by vegetation density
5. `python3 scripts/roof_colors.py` — roof colours from a palette
6. `node scripts/bake.mjs` again, so steps 4–5 (`data/trees_roofs.json`) are applied with the street clean-up

## Help make it look like Svrljig

Houses are generic: storeys, facades and roofs come from OSM and a palette, and about 190 shops and workshops in the centre
show only what kind of shop they are (Pekara, Apoteka, Kafana...), not their real names.
If you know the town, you can fix that from your own knowledge or your own photos (please do not copy from
online maps or street-level imagery):

- **Houses:** open the game with `?editor` (always on in `npm run dev`), press **K** at a house to set storeys,
  facade and roof, then "Izvezi" and add the result to `data/overrides.json`.
- **Shops:** add or fix the building in `data/shops.json` (keyed by OSM way id, one entry per shop with `kind`,
  `name` and `sign`; see the existing entries). Signs name the kind of shop, not the business, and use default
  colours per kind (green pharmacy, red betting shop, brown kafana...).
- **Map:** missing streets, buildings and land use belong in OpenStreetMap itself; then `node scripts/fetch_osm.mjs`
  and re-bake.

More in [CONTRIBUTING.md](CONTRIBUTING.md).

## Contact

Bugs, ideas and security problems: [GitHub issues](https://github.com/comanjoni/svrljig-auto-theft/issues).

## Licences

The code is MIT (`LICENSE`). Data and media keep their own licences; [NOTICE](NOTICE) lists every file and its
licence, and `LICENSES/` has the full texts. In short:

- Map data: © OpenStreetMap contributors, ODbL 1.0. `data/*.json` and `public/svrljig.json` are under ODbL,
  including the hand-entered additions (shops, custom features, house edits) that are baked into the map.
- Terrain: Copernicus GLO-30 DEM, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018,
  provided under COPERNICUS by the European Union and ESA
- Imagery: Sentinel-2 cloudless 2016 by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016), CC BY 4.0
- Cars: Sketchfab authors, CC BY 4.0 (`public/cars/CREDITS.txt`)
- Characters: Quaternius, CC0 (`public/people/CREDITS.txt`)
- Music: CC BY, CC BY-SA, CC0 and public domain, per track (`public/radio/CREDITS.txt`)

## Disclaimer

A non-commercial fan project. Not affiliated with, endorsed or sponsored by Rockstar Games or Take-Two Interactive,
or by any car maker.
All names and trademarks belong to their owners.
