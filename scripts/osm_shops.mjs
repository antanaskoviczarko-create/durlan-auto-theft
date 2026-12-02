// Durlan fork: shopfronts from OpenStreetMap instead of hand entry.
//   node scripts/osm_shops.mjs   (after fetch_osm.mjs, before bake.mjs)
// Reads data/poi.json (shops, cafes, pharmacies... as nodes or building ways) and data/raw.json (buildings),
// puts each POI on the building it stands in (or the nearest one within 20 m) and writes data/shops.json in the
// format bake.mjs expects. Durlan fork: the sign shows the business name from OSM (ODbL) with the kind of shop under it,
// or just the kind when OSM has no name; default sign colours per kind come from data/shop_kinds.json.
import fs from 'node:fs';
import { latin } from './latin.mjs';

const rd = f => JSON.parse(latin(fs.readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8')));
const raw = rd('raw.json'), poi = rd('poi.json'), KINDS = rd('shop_kinds.json');

function kindOf(t) {
  const s = t.shop, a = t.amenity;
  if (s === 'supermarket') return 'supermarket';
  if (['convenience', 'general', 'greengrocer', 'deli', 'beverages', 'alcohol', 'frozen_food', 'dairy', 'farm'].includes(s)) return 'market';
  if (s === 'kiosk' || s === 'newsagent' || s === 'tobacco') return 'kiosk';
  if (s === 'bakery' || s === 'pastry' || s === 'confectionery') return 'bakery';
  if (s === 'butcher') return 'butcher';
  if (['hardware', 'doityourself', 'paint', 'building_materials', 'trade'].includes(s)) return 'hardware';
  if (s === 'florist' || s === 'garden_centre') return 'flowers';
  if (s === 'agrarian') return 'agro';
  if (s === 'car_repair' || a === 'car_repair' || s === 'car_parts' || s === 'car' || a === 'car_wash' || s === 'motorcycle') return 'carservice';
  if (s === 'tyres') return 'tyres';
  if (s === 'hairdresser' || s === 'beauty' || s === 'cosmetics') return 'hair';
  if (s === 'clothes' || s === 'boutique' || s === 'fashion' || s === 'tailor') return 'clothes';
  if (s === 'shoes') return 'shoes';
  if (['electronics', 'mobile_phone', 'computer', 'appliance'].includes(s)) return 'electronics';
  if (s === 'furniture') return 'furniture';
  if (s === 'funeral_directors') return 'funeral';
  if (s === 'bookmaker' || s === 'lottery' || a === 'gambling') return 'betting';
  if (a === 'pharmacy' || s === 'chemist' || s === 'medical_supply') return 'pharmacy';
  if (a === 'cafe') return 'cafe';
  if (a === 'bar' || a === 'pub' || a === 'nightclub') return 'bar';
  if (a === 'restaurant') return /pizza/.test(t.cuisine || '') ? 'pizza' : 'restaurant';
  if (a === 'fast_food') return /pizza/.test(t.cuisine || '') ? 'pizza' : 'fastfood';
  if (a === 'bank' || a === 'atm' && t.building) return 'bank';
  if (a === 'dentist') return 'dentist';
  if (['clinic', 'doctors', 'hospital', 'health_post'].includes(a) || t.healthcare) return 'health';
  if (['school', 'kindergarten', 'college'].includes(a)) return 'school';
  if (a === 'fuel') return 'fuel';
  if (a === 'police') return 'police';
  if (a === 'post_office') return 'office';
  if (t.leisure === 'fitness_centre' || t.leisure === 'sports_centre' && t.building) return 'gym';
  if (t.office || a === 'insurance') return 'office';
  if (s) return 'other';
  return null;
}

// buildings in local metres around the median, as polygons
const bld = raw.elements.filter(e => e.type === 'way' && e.tags?.building && e.geometry);
const LAT0 = bld[bld.length >> 1].geometry[0].lat, kx = Math.cos(LAT0 * Math.PI / 180) * 111320, kz = 111320;
const P = g => [g.lon * kx, g.lat * kz];
const B = bld.map(e => ({ id: e.id, p: e.geometry.map(P), tags: e.tags }));
for (const b of B) { let x = 0, z = 0; for (const q of b.p) { x += q[0]; z += q[1]; } b.c = [x / b.p.length, z / b.p.length]; }
const inside = ([x, z], p) => { let ins = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins; } return ins; };
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };

const byB = new Map(); let placed = 0, skipped = 0;
const add = (id, k, name) => { if (!byB.has(id)) byB.set(id, []); const l = byB.get(id); if (l.length < 4 && !l.some(u => u.k === k && u.name === name)) l.push({ k, name: (name || '').trim() }); };
// building ways that carry a shop tag themselves
for (const b of B) { const k = kindOf(b.tags); if (k && b.tags.building !== 'yes' || k && (b.tags.shop || b.tags.amenity)) { add(b.id, k, b.tags.name); placed++; } }
const self = new Set(B.filter(b => kindOf(b.tags)).map(b => b.id));
for (const e of poi.elements) {
  if (!e.tags || self.has(e.id)) continue;
  const k = kindOf(e.tags); if (!k) continue;
  const c = e.type === 'node' ? [e.lon * kx, e.lat * kz] : e.center ? [e.center.lon * kx, e.center.lat * kz] : null; if (!c) continue;
  let best = null, bd = 20;
  for (const b of B) {
    if (Math.abs(b.c[0] - c[0]) > 120 || Math.abs(b.c[1] - c[1]) > 120) continue;
    if (inside(c, b.p)) { best = b; bd = 0; break; }
    for (let i = 0; i < b.p.length - 1; i++) { const d = segD(c[0], c[1], b.p[i], b.p[i + 1]); if (d < bd) { bd = d; best = b; } }
  }
  if (best) { add(best.id, k, e.tags.name); placed++; } else skipped++;
}
const out = {};
for (const [id, kinds] of byB) {
  const n = kinds.length;
  out[id] = { id, ok: true, units: kinds.map(({ k, name: name0 }, i) => {
    let name = name0;
    const d = KINDS[k] || KINDS.other || { name: 'Radnja', sign: { text: 'RADNJA', bg: '#f2f2ee', fg: '#222222' } };
    if (/^\d{5}\b/.test(name || '')) name = 'Pošta ' + name.match(/^\d{5}/)[0]; // post offices are named by their post code
    const real = name && name.toLowerCase() !== (d.name || '').toLowerCase() && name.length <= 28 ? name : '';
    const sign = real ? { ...d.sign, text: real.toUpperCase(), sub: d.sign.text } : d.sign;
    return { kind: k, x: [+(i / n).toFixed(2), +((i + 1) / n).toFixed(2)], name: real || d.name, sign: { ...sign, type: 'board', where: 'fascia' } };
  }) };
}
// Durlan fork: landmarks with their real signs (keyed by OSM way id)
const LANDMARKS = {
  839893264: u => u.name === 'Slatka kuća' && Object.assign(u, { kind: 'confectionery', sign: { ...u.sign, text: 'SLATKA KUĆA', sub: 'POSLASTIČARNICA', bg: '#e2557f', fg: '#ffffff' } }),
  1418387964: u => Object.assign(u, { name: 'OŠ „Miroslav Antić”', sign: { ...u.sign, text: 'OŠ „MIROSLAV ANTIĆ”', sub: 'OSNOVNA ŠKOLA', bg: '#f3efe3', fg: '#20406a' } }),
};
for (const [id, fix] of Object.entries(LANDMARKS)) for (const u of out[id]?.units || []) fix(u);
fs.writeFileSync(new URL('../data/shops.json', import.meta.url), JSON.stringify(out, null, 1));
const cnt = {}; for (const l of byB.values()) for (const { k } of l) cnt[k] = (cnt[k] || 0) + 1;
console.log(`data/shops.json: ${byB.size} buildings, ${placed} POIs placed, ${skipped} too far from a building`, cnt);
