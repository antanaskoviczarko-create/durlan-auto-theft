// Download the OpenStreetMap data the bake reads, from the Overpass API:
//   node scripts/fetch_osm.mjs   → data/raw.json, data/rail.json, data/leisure.json
// Names are converted to Latin (scripts/latin.mjs) and contact details (phone, e-mail) are dropped, since the game
// does not use them. Then run `node scripts/bake.mjs`.
import fs from 'node:fs';
import { latin } from './latin.mjs';

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const TOWN = '43.3238,21.9125,43.3372,21.9415'; // south,west,north,east: Durlan, Nis - from the Nisava up to Somborski bulevar (Bulevar Svetog Pantelejmona)
const RAIL = '43.318,21.900,43.345,21.955'; // any railway around Durlan
const QUERIES = {
  raw: `[out:json][timeout:120];
(
  way["building"](${TOWN});
  way["highway"~"^(primary|secondary|tertiary|unclassified|residential|service|track|footway|path|steps|living_street)$"](${TOWN});
  way["landuse"~"^(forest|grass)$"](${TOWN});
  way["natural"="wood"](${TOWN});
  way["leisure"~"^(park|pitch|sports_centre)$"](${TOWN});
  way["waterway"~"^(river|stream|ditch|dam)$"](${TOWN});
);
out geom;`,
  rail: `[out:json][timeout:120];
(
  way["railway"="rail"](${RAIL});
  node["railway"~"^(level_crossing|crossing|station|halt)$"](${RAIL});
);
out geom;`,
  leisure: `[out:json][timeout:120];
way["leisure"~"^(swimming_pool|pitch|sports_centre|stadium)$"](${TOWN});
out geom;`,
};
// Durlan fork: shops, cafes, pharmacies... for scripts/osm_shops.mjs
QUERIES.poi = `[out:json][timeout:120];
(
  nwr["shop"](${TOWN});
  nwr["amenity"~"^(cafe|bar|pub|restaurant|fast_food|pharmacy|bank|dentist|clinic|doctors|hospital|school|kindergarten|fuel|police|post_office|car_repair|car_wash|gambling|nightclub)$"](${TOWN});
  nwr["craft"](${TOWN});
  nwr["office"](${TOWN});
  nwr["leisure"="fitness_centre"](${TOWN});
);
out center tags;`;
const DROP = /^(phone|email|fax|contact:(phone|email|fax|mobile))$/;

for (const [name, q] of Object.entries(QUERIES)) {
  // already downloaded files are kept (the map stays stable); REFETCH=1 downloads everything again
  if (!process.env.REFETCH && fs.existsSync(new URL(`../data/${name}.json`, import.meta.url))) { console.log(`data/${name}.json: kept`); continue; }
  let res;
  for (let attempt = 1; ; attempt++) { // the public Overpass servers are often busy: rotate servers and retry
    const ENDPOINT = ENDPOINTS[(attempt - 1) % ENDPOINTS.length];
    try {
      res = await fetch(ENDPOINT, { method: 'POST', signal: AbortSignal.timeout(180000), headers: { 'User-Agent': 'durlan-auto-theft (fork of github.com/comanjoni/svrljig-auto-theft)' }, body: new URLSearchParams({ data: q }) });
      if (res.ok) break;
      console.log(`${name}: ${ENDPOINT} ${res.status}`);
    } catch (e) { console.log(`${name}: ${ENDPOINT} ${e.cause?.code || e.name}`); }
    if (attempt === 9) throw new Error(`${name}: Overpass failed`);
    await new Promise(r => setTimeout(r, 15000 * attempt));
  }
  const json = JSON.parse(latin(await res.text()));
  for (const e of json.elements) if (e.tags) for (const k of Object.keys(e.tags)) if (DROP.test(k)) delete e.tags[k];
  fs.writeFileSync(new URL(`../data/${name}.json`, import.meta.url), JSON.stringify(json));
  console.log(`data/${name}.json: ${json.elements.length} elements`);
}
