// Durlan fork: shop and place markers in the game world, GTA-style. A small icon + name board floats above
// every place from public/map3d.json (OSM shops, cafes, pharmacies, schools...), so you can see from down the
// street what is there. Shown within ~180 m, fading with distance; hidden under the 3D map, which has its own labels.
import * as THREE from 'three';

const COL = { food: '#ff9f43', shop: '#4dabf7', health: '#51cf66', edu: '#ffd43b', service: '#b197fc', car: '#adb5bd', fun: '#ff6b6b', landmark: '#e9ecef' };

function board(icon, name, kind, col) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const F = 'bold 34px "Trebuchet MS", Arial, sans-serif', F2 = '22px "Trebuchet MS", Arial, sans-serif';
  g.font = F; const tw = Math.min(520, g.measureText(name).width); g.font = F2; const kw = kind ? Math.min(520, g.measureText(kind).width) : 0;
  const W = Math.ceil(84 + Math.max(tw, kw) + 26), H = kind ? 92 : 76;
  c.width = W; c.height = H + 18;
  // pin: rounded board + a small pointer underneath
  g.fillStyle = 'rgba(14,16,20,0.86)'; g.strokeStyle = col; g.lineWidth = 4;
  const r = 18; g.beginPath(); g.moveTo(r, 2); g.lineTo(W - r, 2); g.quadraticCurveTo(W - 2, 2, W - 2, r); g.lineTo(W - 2, H - r); g.quadraticCurveTo(W - 2, H, W - r, H);
  g.lineTo(W / 2 + 12, H); g.lineTo(W / 2, H + 16); g.lineTo(W / 2 - 12, H); g.lineTo(r, H); g.quadraticCurveTo(2, H, 2, H - r); g.lineTo(2, r); g.quadraticCurveTo(2, 2, r, 2); g.closePath();
  g.fill(); g.stroke();
  g.fillStyle = col; g.beginPath(); g.arc(42, H / 2 + 1, 28, 0, Math.PI * 2); g.fill();
  g.font = '32px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(icon, 42, H / 2 + 3);
  g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = F; g.fillText(name, 84, kind ? 34 : H / 2 + 2, 520);
  if (kind) { g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = F2; g.fillText(kind, 84, 68, 520); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { t, w: W, h: H + 18 };
}

export async function createPoiMarkers({ scene, base, H, data }) {
  let places = [];
  try { places = (await (await fetch(base + 'map3d.json')).json()).places || []; } catch { return { update() {} }; }
  // roof height of the building under each place, so the marker floats just above it
  const bh = (x, z) => {
    let best = null, bd = 18;
    for (const b of data.buildings) { const d = Math.hypot(b.o[0] - x, b.o[1] - z); if (d < bd) { bd = d; best = b; } }
    return best ? best.l * 3 + 2.6 : 4;
  };
  const items = [];
  for (const p of places) {
    if (!p.named || p.c === 'safe') continue; // the safehouse has its own sign
    const { t, w, h } = board(p.i, p.n, p.k && p.k !== p.n ? p.k : '', COL[p.c] || '#fff');
    const m = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false });
    const s = new THREE.Sprite(m); s.center.set(0.5, 0);
    const k = p.big ? 0.05 : 0.022; s.userData = { w: w * k, h: h * k, far: p.big ? 650 : 180 }; // landmarks: bigger, seen from far
    s.scale.set(w * k, h * k, 1);
    s.position.set(p.x, H(p.x, p.z) + (p.top || Math.max(4.5, Math.min(26, bh(p.x, p.z)))), p.z);
    s.visible = false; s.renderOrder = 3; scene.add(s); items.push(s);
  }
  return {
    count: items.length,
    update(cam, hidden) {
      for (const s of items) {
        const d = cam.position.distanceTo(s.position);
        const far = s.userData.far, on = !hidden && d < far && d > 6;
        s.visible = on; if (!on) continue;
        s.material.opacity = Math.min(1, (far - d) / 50);
        const k = 0.75 + Math.min(far > 200 ? 3 : 1.6, d / 70); // grow with distance a little, so far ones stay readable
        s.scale.set(s.userData.w * k, s.userData.h * k, 1);
      }
    },
  };
}
