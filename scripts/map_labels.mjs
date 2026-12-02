// Labels for the 3D map (B in game, or ?map): street names, places from OSM (shops, cafes, schools...),
// named buildings, house addresses for search, rivers and the station.
//   node scripts/map_labels.mjs   (after scripts/bake.mjs) → public/map3d.json
// Reads public/svrljig.json (roads, buildings, water, origin) and data/poi.json (OSM POIs, names already Latin).
import fs from 'node:fs';

const read = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));
const town = read('../public/svrljig.json');
const poi = fs.existsSync(new URL('../data/poi.json', import.meta.url)) ? read('../data/poi.json').elements : [];
const [LAT0, LON0] = town.origin;
const R = 6378137, kx = Math.cos(LAT0 * Math.PI / 180) * R * Math.PI / 180, kz = R * Math.PI / 180;
const r1 = v => Math.round(v * 10) / 10;
const P = (lat, lon) => [r1((lon - LON0) * kx), r1(-(lat - LAT0) * kz)];

// ---------- streets: one anchor per ~350 m of named street, on its longest stretch, with the street's direction
const byName = new Map();
for (const r of town.roads) {
  if (!r.n || r.p.length < 2) continue;
  if (!byName.has(r.n)) byName.set(r.n, []);
  byName.get(r.n).push(r);
}
const RANK = { primary: 1, secondary: 1, tertiary: 2, unclassified: 3, residential: 3, living_street: 3, service: 4, track: 4, footway: 5, path: 5, steps: 5, pedestrian: 4 };
const streets = [];
for (const [n, rs] of byName) {
  let total = 0, best = 9;
  const segs = [];
  for (const r of rs) {
    best = Math.min(best, RANK[r.t] ?? 4);
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], l = Math.hypot(bx - ax, bz - az);
      if (l > 0.5) { segs.push({ ax, az, bx, bz, l }); total += l; }
    }
  }
  if (!segs.length) continue;
  // spread anchors: sort segments long → short, take the longest ones that are at least 300 m apart
  const want = Math.max(1, Math.min(5, Math.round(total / 350)));
  const picks = [];
  for (const s of segs.sort((a, b) => b.l - a.l)) {
    const mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2;
    if (picks.some(p => Math.hypot(p.x - mx, p.z - mz) < 300)) continue;
    let a = Math.atan2(s.bz - s.az, s.bx - s.ax); // screen-friendly angle is computed in the client
    picks.push({ x: r1(mx), z: r1(mz), a: Math.round(a * 1000) / 1000 });
    if (picks.length >= want) break;
  }
  streets.push({ n, r: best, len: Math.round(total), at: picks });
}

// ---------- places (OSM POIs)
const CAT = t => {
  const a = t.amenity, s = t.shop;
  if (['cafe', 'bar', 'pub', 'restaurant', 'fast_food', 'nightclub'].includes(a) || ['bakery', 'confectionery', 'butcher', 'pastry', 'alcohol', 'beverages'].includes(s)) return 'food';
  if (['pharmacy', 'dentist', 'clinic', 'doctors', 'hospital'].includes(a) || ['chemist', 'optician', 'medical_supply'].includes(s)) return 'health';
  if (['school', 'kindergarten', 'college', 'university'].includes(a)) return 'edu';
  if (['bank', 'post_office', 'police', 'atm'].includes(a) || t.office) return 'service';
  if (['fuel', 'car_repair', 'car_wash'].includes(a) || ['car', 'car_repair', 'car_parts', 'tyres'].includes(s)) return 'car';
  if (a === 'gambling' || s === 'bookmaker' || s === 'lottery' || t.leisure === 'fitness_centre') return 'fun';
  if (s) return 'shop';
  if (t.craft) return 'service';
  return 'shop';
};
const ICON = t => {
  const a = t.amenity, s = t.shop;
  return ({ cafe: '☕', bar: '🍸', pub: '🍺', restaurant: '🍽', fast_food: '🍔', nightclub: '🎵', pharmacy: '💊', dentist: '🦷', clinic: '🏥', doctors: '🩺', hospital: '🏥',
    school: '🏫', kindergarten: '🧸', bank: '🏦', post_office: '📮', police: '🚓', fuel: '⛽', car_repair: '🔧', car_wash: '🚿', gambling: '🎰' })[a]
    || ({ supermarket: '🛒', convenience: '🛒', bakery: '🥐', confectionery: '🍰', bookmaker: '🎲', kiosk: '📰', car: '🚗', car_repair: '🔧', greengrocer: '🥕', butcher: '🥩',
      hairdresser: '💇', beauty: '💅', clothes: '👕', shoes: '👟', florist: '💐', hardware: '🔨', doityourself: '🔨', mobile_phone: '📱', chemist: '🧴', pet: '🐾', variety_store: '🛍', baby_goods: '🍼' })[s]
    || (t.leisure === 'fitness_centre' ? '🏋' : t.craft ? '🛠' : t.office ? '🏢' : '🛍');
};
const KIND_SR = t => {
  const a = t.amenity, s = t.shop;
  return ({ cafe: 'Kafić', bar: 'Bar', pub: 'Pab', restaurant: 'Restoran', fast_food: 'Brza hrana', nightclub: 'Klub', pharmacy: 'Apoteka', dentist: 'Zubar', clinic: 'Klinika', doctors: 'Ordinacija',
    hospital: 'Bolnica', school: 'Škola', kindergarten: 'Vrtić', bank: 'Banka', post_office: 'Pošta', police: 'Policija', fuel: 'Pumpa', car_repair: 'Auto servis', car_wash: 'Perionica', gambling: 'Kladionica' })[a]
    || ({ supermarket: 'Supermarket', convenience: 'Prodavnica', bakery: 'Pekara', confectionery: 'Poslastičarnica', bookmaker: 'Kladionica', kiosk: 'Kiosk', car: 'Auto salon', car_repair: 'Auto servis',
      greengrocer: 'Piljarnica', butcher: 'Mesara', hairdresser: 'Frizer', beauty: 'Salon lepote', clothes: 'Odeća', chemist: 'Drogerija', variety_store: 'Prodavnica', baby_goods: 'Bebi oprema' })[s]
    || (t.leisure === 'fitness_centre' ? 'Teretana' : t.craft ? 'Zanatska radnja' : t.office ? 'Kancelarija' : 'Radnja');
};
const places = [];
for (const e of poi) {
  const t = e.tags || {}; const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
  if (lat == null) continue;
  const [x, z] = P(lat, lon);
  const ad = t['addr:street'] ? `${t['addr:street']}${t['addr:housenumber'] ? ' ' + t['addr:housenumber'] : ''}` : '';
  places.push({ n: t.name || KIND_SR(t), k: KIND_SR(t), c: CAT(t), i: ICON(t), x, z, ad, h: t.opening_hours || '', named: !!t.name });
}
// named buildings that are not already a POI (schools, the market, office blocks...)
for (const b of town.buildings) {
  if (!b.n || /^\d{5}\b/.test(b.n)) continue; // "18103 Niš" is a post code, not a name
  const [x, z] = b.o;
  if (places.some(p => p.n === b.n || Math.hypot(p.x - x, p.z - z) < 12 && p.named)) continue;
  const c = /škola|vrtić/i.test(b.n) ? 'edu' : /pijaca|robna/i.test(b.n) ? 'shop' : /banka/i.test(b.n) ? 'service' : 'landmark';
  places.push({ n: b.n, k: c === 'edu' ? 'Škola' : c === 'landmark' ? 'Zgrada' : '', c, i: c === 'edu' ? '🏫' : /pijaca/i.test(b.n) ? '🥕' : '🏢', x: r1(x), z: r1(z), ad: b.ad || '', h: '', named: true });
}

// Durlan fork: landmarks
for (const [ads, n, k, i] of [[['Knjaževačka 103', 'Knjaževačka 105', 'Knjaževačka 107'], 'Tri solitera', 'Simbol Durlana, 15 spratova', '🏙'],
  [['Knjaževačka 156'], 'OŠ „Miroslav Antić”', 'Škola (Mika Antić)', '🏫'], [['Knjaževačka 118ž'], 'Slatka kuća', 'Poslastičarnica', '🍰']]) {
  let bs = town.buildings.filter(b => ads.includes(b.ad)); if (!bs.length) continue;
  const tallest = Math.max(...bs.map(b => b.l)); bs = bs.filter(b => b.l >= tallest - 1); // the towers, not the kiosk at the same address
  const x = bs.reduce((s, b) => s + b.o[0], 0) / bs.length, z = bs.reduce((s, b) => s + b.o[1], 0) / bs.length;
  for (let j = places.length - 1; j >= 0; j--) if (places[j].n === n || (n === 'Slatka kuća' && places[j].n === 'Slatka kuća') || (n.startsWith('OŠ') && /Miroslav Anti/.test(places[j].n))) places.splice(j, 1);
  places.push({ n, k, c: 'landmark', i, x: r1(x), z: r1(z), ad: ads.join(', '), h: '', named: true, big: true, top: tallest * 3 + 4 });
}
// Durlan fork: the safehouse (src/safehouse.js)
{ const sh = town.buildings.find(b => b.ad === 'Žikice Jovanovića Španca 48');
  if (sh) places.push({ n: 'Safehouse', k: 'Safehouse', c: 'safe', i: '🏠', x: r1(sh.o[0]), z: r1(sh.o[1]), ad: sh.ad, h: '', named: true }); }

// ---------- house addresses (search)
const addr = [];
const seen = new Set();
for (const b of town.buildings) {
  if (!b.ad || seen.has(b.ad)) continue; seen.add(b.ad);
  addr.push([b.ad, r1(b.o[0]), r1(b.o[1]), b.l]);
}

// ---------- rivers, rail station, the neighbourhood itself
// rivers run far past the town: label each named river at its points inside the town, ~800 m apart
const water = [];
for (const w of town.water) {
  if (!w.n || !w.p || w.p.length < 2) continue;
  for (const [x, z] of w.p) {
    if (Math.abs(x) > 1300 || Math.abs(z) > 1100) continue;
    if (water.some(o => o.n === w.n && Math.hypot(o.x - x, o.z - z) < 800)) continue;
    water.push({ n: w.n, x: r1(x), z: r1(z) });
  }
}
const areas = [{ n: 'DURLAN', x: 0, z: 0 }];
const stations = (town.railStations || []).map(s => ({ n: `Stanica ${s.n}`, x: r1(s.x), z: r1(s.z) }));

// extent of the baked town, for the map camera
let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
for (const b of town.buildings) for (const [x, z] of b.p) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }

const out = { origin: town.origin, box: [Math.round(minX), Math.round(minZ), Math.round(maxX), Math.round(maxZ)], streets, places, addr, water, stations, areas,
  stats: { buildings: town.buildings.length, roads: town.roads.length, streets: streets.length, places: places.length, addresses: addr.length, trees: (town.sattrees || []).length } };
fs.writeFileSync(new URL('../public/map3d.json', import.meta.url), JSON.stringify(out));
console.log('public/map3d.json:', out.stats);
