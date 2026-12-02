// Durlan fork: graffiti on the walls along Knjaževačka. Painted procedurally (bubble letters, outlines, drips,
// throw-ups and simple tags) on canvas and stuck to building walls that face the street, between knee and head height.
import * as THREE from 'three';

const WORDS = ['DURLAN', 'NIŠ', '018', 'ANTA', 'ŽARE', 'ŠONE', 'MARTA', 'LEO', 'LJUBICA', 'DURLAN 018', 'KNJAŽ', 'NIŠAVA', 'ĆAO', 'DAT'];
// Durlan fork: the Red Star supporters' pieces (Delije, Nišlije 1986), red and white
export const NCZ_WORDS = ['NCZ', "NCZ '86", 'NIŠLIJE 1986', 'KRALJEVI GRADA', 'DELIJE', 'ZVEZDA', 'NIŠLIJE', 'NCZ 1986', 'DELIJE NIŠ'];
export const NCZ_PAL = [['#d0101e', '#ffffff'], ['#ffffff', '#d0101e'], ['#e3141f', '#1a0204'], ['#ffffff', '#b00010']];
const PAL = [['#ff3b6b', '#2a0a12'], ['#3ec1ff', '#04202e'], ['#ffd23f', '#2b1f00'], ['#6bff8a', '#062b10'], ['#c77dff', '#1d0730'], ['#ff8c2b', '#2e1200'], ['#f2f2f2', '#111111']];

function paint(R, words = WORDS, pals = PAL, ncz = false) {
  const W = 512, Hh = 200, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d');
  const word = words[Math.floor(R() * words.length)], [fill, line] = pals[Math.floor(R() * pals.length)];
  // NCZ pieces: often on a red-white striped band, like the real ones
  if (ncz && R() < 0.45) {
    g.save(); g.globalAlpha = 0.92; const sw = 26;
    for (let x = -Hh; x < W + Hh; x += sw * 2) { g.fillStyle = '#d0101e'; g.beginPath(); g.moveTo(x, Hh); g.lineTo(x + sw, Hh); g.lineTo(x + sw + Hh * 0.6, 0); g.lineTo(x + Hh * 0.6, 0); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.0)'; g.restore();
  }
  const style = R();
  g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (style < (ncz ? 0.85 : 0.6)) {
    // bubble / throw-up letters: thick outline, fill, highlight, a few drips
    const fs = Math.min(150, 900 / Math.max(3, word.length));
    g.font = `900 ${fs}px "Arial Black", Impact, sans-serif`;
    g.save(); g.translate(W / 2, Hh / 2); g.rotate((R() - 0.5) * 0.18); g.transform(1, 0, (R() - 0.5) * 0.4, 1, 0, 0);
    g.lineWidth = fs * 0.32; g.strokeStyle = line; g.strokeText(word, 0, 0);
    g.lineWidth = fs * 0.12; g.strokeStyle = '#ffffff'; g.strokeText(word, 0, 0);
    g.fillStyle = fill; g.fillText(word, 0, 0);
    g.globalAlpha = 0.35; g.fillStyle = '#ffffff'; g.fillText(word, -fs * 0.04, -fs * 0.06); g.globalAlpha = 1; g.fillStyle = fill; g.fillText(word, 0, 0);
    g.restore();
    g.fillStyle = fill; for (let i = 0; i < 6; i++) { const x = W * 0.2 + R() * W * 0.6, y = Hh * 0.65, l = 10 + R() * 40; g.fillRect(x, y, 3, l); g.beginPath(); g.arc(x + 1.5, y + l, 3, 0, 7); g.fill(); }
  } else {
    // quick marker tag: thin, slanted, underlined
    g.font = `italic 900 ${Math.min(150, 760 / Math.max(3, word.length)) + R() * 20}px "Brush Script MT", "Segoe Script", cursive`;
    g.save(); g.translate(W / 2, Hh / 2); g.rotate(-0.12 + (R() - 0.5) * 0.1);
    g.lineWidth = 12; g.strokeStyle = line; g.strokeText(word, 0, 0); g.fillStyle = fill; g.fillText(word, 0, 0);
    g.strokeStyle = fill; g.lineWidth = 4; g.beginPath(); g.moveTo(-W * 0.3, 45); g.quadraticCurveTo(0, 60, W * 0.32, 38); g.stroke();
    g.restore();
  }
  // weather: a little fade and speckle so it sits in the wall
  const id = g.getImageData(0, 0, W, Hh), d = id.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const k = 0.85 + R() * 0.15; d[i + 3] *= k; }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function addGraffiti({ scene, data, H, street = 'Knjaževačka', count = 190, words = WORDS, pals = PAL, ncz = false, seed = 7, big = false }) {
  let s = seed; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const roads = street ? data.roads.filter(r => r.n === street) : data.roads.filter(r => r.d && ['primary', 'secondary', 'tertiary', 'residential', 'unclassified'].includes(r.t));
  const segs = []; for (const r of roads) for (let i = 1; i < r.p.length; i++) segs.push([r.p[i - 1], r.p[i]]);
  const G = 40, grid = new Map(); for (const sg of segs) { const [[ax, az], [bx, bz]] = sg; for (const [x, z] of [[ax, az], [bx, bz], [(ax + bx) / 2, (az + bz) / 2]]) { const k = Math.floor(x / G) + ',' + Math.floor(z / G); if (!grid.has(k)) grid.set(k, new Set()); grid.get(k).add(sg); } }
  const near = (x, z) => { const out = new Set(), gx = Math.floor(x / G), gz = Math.floor(z / G); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const sg of grid.get((gx + i) + ',' + (gz + j)) || []) out.add(sg); return out; };
  const dist = (x, z) => { let best = 1e9; for (const [[ax, az], [bx, bz]] of near(x, z)) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1; let k = ((x - ax) * dx + (z - az) * dz) / L2; k = Math.max(0, Math.min(1, k)); best = Math.min(best, Math.hypot(ax + dx * k - x, az + dz * k - z)); } return best; };
  // candidate walls: building edges near the street whose outside faces it
  const cand = [];
  for (const b of data.buildings) {
    const p = b.p; if (!p || p.length < 3 || dist(b.o[0], b.o[1]) > 40) continue;
    if (ncz && b.sp?.units?.length) continue; // not on shopfronts
    let area = 0; for (let i = 0; i < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length]; area += x0 * z1 - x1 * z0; }
    const sg = area > 0 ? 1 : -1;
    for (let i = 0; i < p.length; i++) {
      const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length], L = Math.hypot(x1 - x0, z1 - z0); if (L < 4.5) continue;
      const nx = (z1 - z0) / L * sg, nz = -(x1 - x0) / L * sg, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const dIn = dist(mx, mz), dOut = dist(mx + nx * 3, mz + nz * 3);
      if (dIn > 16 || dOut >= dIn) continue; // must face the street, and be right on it
      cand.push({ x0, z0, x1, z1, L, nx, nz, d: dIn, shop: !!b.sp?.units?.length, block: b.k === 'a' && L > 10 });
    }
  }
  // yard walls and sheet-metal gates along the street: the favourite spot
  for (const pl of data.plots || []) {
    if (!pl.f || !pl.ft) continue;
    for (const [x0, z0, x1, z1, ti] of pl.f) {
      const type = pl.ft[ti]; if (type !== 'wall' && type !== 'sheet' && type !== 'wallbars') continue;
      const L = Math.hypot(x1 - x0, z1 - z0); if (L < 3.2) continue;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, dIn = dist(mx, mz); if (dIn > 18) continue;
      let nx = (z1 - z0) / L, nz = -(x1 - x0) / L; if (dist(mx + nx * 2, mz + nz * 2) > dIn) { nx = -nx; nz = -nz; } // the street side
      cand.push({ x0: x0 + nx * 0.08, z0: z0 + nz * 0.08, x1: x1 + nx * 0.08, z1: z1 + nz * 0.08, L, nx, nz, d: dIn, fence: true, top: type === 'wallbars' ? 0.62 : 1.7 });
    }
  }
  cand.sort(() => R() - 0.5);
  const geo = new THREE.PlaneGeometry(1, 1);
  let n = 0;
  for (const w of cand) {
    if (n >= count) break;
    const wd = w.fence ? Math.min(w.L - 0.6, 2.2 + R() * 1.8, (w.top - 0.18) / 0.39) : big && w.block ? Math.min(w.L - 1.5, 6 + R() * 5) : Math.min(w.L - 1, 2.6 + R() * 2.6), hd = wd * 0.39;
    const k = 0.5 + (R() - 0.5) * Math.max(0, 1 - wd / w.L);
    const x = w.x0 + (w.x1 - w.x0) * k + w.nx * 0.06, z = w.z0 + (w.z1 - w.z0) * k + w.nz * 0.06;
    const y = w.fence ? H(x, z) + 0.1 + hd / 2 + R() * Math.max(0, w.top - 0.3 - hd) : H(x - w.nx * 0.5, z - w.nz * 0.5) + (w.shop ? 2.9 : 0.35) + hd / 2 + R() * 0.3; // above shop windows on shopfronts
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: paint(R, words, pals, ncz), transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.scale.set(wd, hd, 1); m.position.set(x, y, z);
    m.rotation.y = Math.atan2(w.nx, w.nz); // plane faces +Z → turn to the wall normal
    m.renderOrder = 2; m.userData.graffiti = true; m.userData.ncz = ncz; m.userData.big = big && w.block; scene.add(m); n++;
  }
  return n;
}
