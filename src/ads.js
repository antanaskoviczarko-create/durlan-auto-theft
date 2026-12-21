// Durlan fork: ads in the world. Big murals on street-facing walls near the start, painted on canvas, so local
// brands can be placed in the city the way billboards are in big open-world games. Edit ADS to change them.
import * as THREE from 'three';

const BASE = import.meta.env.BASE_URL;
export const ADS = [
  { id: 'aicc', bg: '#F0E6D4', fg: '#1C1814', accent: '#C9946E', kicker: 'MEETUP · 21.12. · 18H', title: ['AI for', 'Content Creators.'], sub: 'Space Station HUB, Niš', logos: ['ads/kadra-dark.png', 'ads/ss-dark.svg'], msg: { sr: 'AI for Content Creators · 21.12. od 18h · Space Station HUB, Niš', en: 'AI for Content Creators · 21 Dec, 6 pm · Space Station HUB, Niš' } },
  { id: 'kadra', bg: '#1C1814', fg: '#F0E6D4', accent: '#C9946E', kicker: 'POWERED BY', logo: 'ads/kadra-light.png', sub: 'kadra.rs', msg: { sr: 'Kadra Production · kadra.rs', en: 'Kadra Production · kadra.rs' } },
  { id: 'ss', bg: '#0B0B0D', fg: '#FFFFFF', accent: '#FF4F00', kicker: 'HOSTED AT', logo: 'ads/ss-white.svg', sub: 'Učitelj Tasina 20, Niš', msg: { sr: 'Space Station HUB · Učitelj Tasina 20, Niš', en: 'Space Station HUB · Učitelj Tasina 20, Niš' } },
  { id: 'bgr', bg: '#0F1A3C', fg: '#F3F5F7', accent: '#FFCA32', kicker: 'PS5 I DRUŠTVENE IGRE', title: ['Iznajmi PS5 u Beogradu.', 'Igraj već večeras.'], sub: 'belgradegamerentals.com', msg: { sr: '🎮 PS5 za vikend? belgradegamerentals.com', en: '🎮 PS5 for the weekend? belgradegamerentals.com' } },
  { id: 'ant', bg: '#0A0A0B', fg: '#F3F3F5', accent: '#4EEB9F', kicker: 'ZARKO.ANT', title: ['NO BUGS.', 'JUST ANTS.'], sub: 'zarkoant.com', ant: true, msg: { sr: '🐜 Igru je napravio zarko.ant uz AI · zarkoant.com', en: '🐜 Game made by zarko.ant with AI · zarkoant.com' } },
];

function loadImg(src) {
  return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = BASE + src; });
}

function antHead(g, cx, cy, s, mint, ink) {
  g.save(); g.translate(cx, cy); g.scale(s, s);
  g.strokeStyle = mint; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-16, -38); g.quadraticCurveTo(-24, -64, -46, -68); g.stroke();
  g.beginPath(); g.moveTo(16, -38); g.quadraticCurveTo(26, -56, 40, -54); g.quadraticCurveTo(52, -52, 58, -68); g.stroke();
  g.fillStyle = mint; g.beginPath(); g.arc(-48, -68, 7, 0, 7); g.arc(58, -69, 7, 0, 7); g.fill();
  g.beginPath(); g.arc(0, 0, 44, 0, 7); g.fill();
  g.fillStyle = ink;
  const lens = (x) => { g.beginPath(); g.moveTo(x - 16, -14); g.lineTo(x + 16, -14); g.quadraticCurveTo(x + 17, 12, x, 12); g.quadraticCurveTo(x - 17, 12, x - 16, -14); g.fill(); };
  lens(-22); lens(22);
  g.strokeStyle = ink; g.lineWidth = 4; g.beginPath(); g.moveTo(-14, 28); g.quadraticCurveTo(0, 34, 14, 22); g.stroke();
  g.restore();
}

async function paint(ad) {
  const W = 1536, H = 768, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = ad.bg; g.fillRect(0, 0, W, H);
  // a big flat circle in the accent colour, top right, like the invite
  g.fillStyle = ad.accent; g.globalAlpha = 0.92; g.beginPath(); g.arc(W - 250, 190, 300, 0, 7); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = ad.accent; g.lineWidth = 3; g.globalAlpha = 0.5; g.beginPath(); g.arc(W - 250, 190, 350, 0, 7); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = ad.fg; g.textBaseline = 'alphabetic';
  g.font = '700 40px Arial, Helvetica, sans-serif'; g.fillText(ad.kicker, 90, 130);
  if (ad.title) {
    const big = ad.title.join('').length > 30 ? 96 : 150;
    g.font = `900 ${big}px "Arial Black", Arial, Helvetica, sans-serif`;
    ad.title.forEach((l, i) => g.fillText(l, 84, 300 + i * big * 1.05));
  }
  if (ad.logo) {
    const im = await loadImg(ad.logo);
    if (im) { const h = 300, w = Math.min(1100, im.width * h / im.height); g.drawImage(im, 90, 230, w, w * im.height / im.width); }
  }
  if (ad.ant) antHead(g, W - 250, 210, 3.2, ad.bg, ad.accent);
  g.font = '600 46px Arial, Helvetica, sans-serif'; g.fillStyle = ad.fg; g.fillText(ad.sub, 90, H - 90);
  if (ad.logos) {
    let x = W - 90;
    for (const src of [...ad.logos].reverse()) {
      const im = await loadImg(src); if (!im) continue;
      const h = 80, w = im.width * h / im.height; x -= w; g.drawImage(im, x, H - 250, w, h); x -= 60;
    }
  }
  // weather it a little so it sits in the street
  g.fillStyle = 'rgba(0,0,0,0.05)'; for (let i = 0; i < 260; i++) g.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 6, 2 + Math.random() * 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// street-facing walls of buildings with at least two floors, closest to the start first
export async function addAds({ scene, data, H, streets = ['Knjaževačka', 'Bulevar Svetog Pantelejmona'], near = [13.64, -0.56], per = 2 }) {
  const roads = data.roads.filter(r => streets.includes(r.n));
  const segs = []; for (const r of roads) for (let i = 1; i < r.p.length; i++) segs.push([r.p[i - 1], r.p[i]]);
  const dist = (x, z) => { let best = 1e9; for (const [[ax, az], [bx, bz]] of segs) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1; let k = ((x - ax) * dx + (z - az) * dz) / L2; k = Math.max(0, Math.min(1, k)); best = Math.min(best, Math.hypot(ax + dx * k - x, az + dz * k - z)); } return best; };
  const cand = [];
  for (const b of data.buildings) {
    const p = b.p; if (!p || p.length < 3 || (b.l || 1) < 2 || b.sp?.units?.length) continue;
    if (dist(b.o[0], b.o[1]) > 45) continue;
    let area = 0; for (let i = 0; i < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length]; area += x0 * z1 - x1 * z0; }
    const sg = area > 0 ? 1 : -1;
    for (let i = 0; i < p.length; i++) {
      const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length], L = Math.hypot(x1 - x0, z1 - z0); if (L < 8) continue;
      const nx = (z1 - z0) / L * sg, nz = -(x1 - x0) / L * sg, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const dIn = dist(mx, mz), dOut = dist(mx + nx * 3, mz + nz * 3);
      if (dIn > 20 || dOut >= dIn) continue;
      cand.push({ x0, z0, x1, z1, L, nx, nz, floors: b.l || 2, id: b.id, near: Math.hypot(mx - near[0], mz - near[1]) });
    }
  }
  cand.sort((a, b) => a.near - b.near);
  const used = new Set(), picked = [];
  for (const w of cand) { if (picked.length >= ADS.length * per) break; if (used.has(w.id)) continue; if (picked.some(q => Math.hypot((q.x0 + q.x1) / 2 - (w.x0 + w.x1) / 2, (q.z0 + q.z1) / 2 - (w.z0 + w.z1) / 2) < 25)) continue; used.add(w.id); picked.push(w); }
  const tex = await Promise.all(ADS.map(paint));
  const geo = new THREE.PlaneGeometry(1, 1), out = [];
  picked.forEach((w, i) => {
    const top = w.floors * 3; if (top < 5.5) return;
    const hd = Math.min((w.L - 1.2) / 2, 5, top - 3.4), wd = hd * 2;
    const x = (w.x0 + w.x1) / 2 + w.nx * 0.12, z = (w.z0 + w.z1) / 2 + w.nz * 0.12;
    const base = H(x - w.nx * 0.5, z - w.nz * 0.5), y = base + Math.min(top - 0.3 - hd / 2, 3 + hd / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex[i % ADS.length], roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.scale.set(wd, hd, 1); m.position.set(x, y, z); m.rotation.y = Math.atan2(w.nx, w.nz);
    m.renderOrder = 2; m.userData.ad = ADS[i % ADS.length].id; scene.add(m); out.push({ id: m.userData.ad, msg: ADS[i % ADS.length].msg, x, y, z, nx: w.nx, nz: w.nz });
  });
  return out;
}

// a short message the first time the player passes each brand (product placement, not a popup)
export function adsNear(list, pos, seen, show, lng = 'sr') {
  for (const a of list) {
    if (seen.has(a.id) || !a.msg) continue;
    if (Math.hypot(pos.x - a.x, pos.z - a.z) < 24) { seen.add(a.id); show(a.msg[lng] || a.msg.sr); return; }
  }
}
