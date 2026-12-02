// 3D map of Durlan: a free drone camera over the whole baked town with labels for streets, places (shops, cafes,
// schools, pharmacies...), rivers, the station, the player and the jobs; search by street, place or house address;
// compass, zoom, tilt, fly-to and teleport. B in game (or the 🧭 button), "3D mapa" in the title menu, or ?map.
// Data: public/map3d.json from scripts/map_labels.mjs (OpenStreetMap, ODbL).
import { lang, onLangChange } from './i18n.js';

const STR = {
  en: { title: 'DURLAN 3D MAP', search: 'Search street, place or address…', streets: 'Streets', food: 'Food & drink', shop: 'Shops', health: 'Health', edu: 'Schools',
    service: 'Services', car: 'Cars', fun: 'Betting & gym', landmark: 'Buildings', jobs: 'Jobs', overview: 'Overview', me: 'Me', north: 'North up', close: 'Close map',
    teleport: 'Go there', you: 'YOU', addr: 'Address', floors: 'floors', hint: 'Drag: move · Right drag / Shift: rotate & tilt · Wheel: zoom · WASD QE · Esc closes',
    hintTouch: 'One finger: move · Two fingers: zoom & rotate', stats: '{b} buildings · {s} streets · {p} places · {a} addresses', none: 'Nothing found', street: 'Street', river: 'River' },
  sr: { title: 'DURLAN 3D MAPA', search: 'Traži ulicu, mesto ili adresu…', streets: 'Ulice', food: 'Hrana i piće', shop: 'Prodavnice', health: 'Zdravlje', edu: 'Škole',
    service: 'Usluge', car: 'Auto', fun: 'Kladionice i teretane', landmark: 'Zgrade', jobs: 'Poslovi', overview: 'Pregled', me: 'Ja', north: 'Sever gore', close: 'Zatvori mapu',
    teleport: 'Idi tamo', you: 'TI', addr: 'Adresa', floors: 'sprat(a)', hint: 'Prevuci: pomeranje · Desni klik / Shift: rotacija i nagib · Točkić: zum · WASD QE · Esc zatvara',
    hintTouch: 'Jedan prst: pomeranje · Dva prsta: zum i rotacija', stats: '{b} zgrada · {s} ulica · {p} mesta · {a} adresa', none: 'Nema rezultata', street: 'Ulica', river: 'Reka' },
};
const T = (k, v) => { let s = (STR[lang] || STR.en)[k] ?? STR.en[k] ?? k; if (v) for (const [a, b] of Object.entries(v)) s = s.replace(`{${a}}`, b); return s; };
const CATS = [['streets', '🛣'], ['food', '☕'], ['shop', '🛒'], ['health', '💊'], ['edu', '🏫'], ['service', '🏦'], ['car', '🔧'], ['fun', '🎲'], ['landmark', '🏢'], ['jobs', '💰']];
const CAT_COL = { safe: '#3ee06b', food: '#ff9f43', shop: '#4dabf7', health: '#51cf66', edu: '#ffd43b', service: '#b197fc', car: '#adb5bd', fun: '#ff6b6b', landmark: '#e9ecef' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fold = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'dj');
const ease = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

export function createMap3D({ THREE, scene, camera, renderer, H, base, getPlayer, getJobs, teleport, onEnter, onExit, mobile }) {
  let data = null, active = false, closeRes = null;
  const filt = Object.fromEntries(CATS.map(([k]) => [k, true]));
  // camera rig: orbit around a target on the ground
  const rig = { x: 0, z: 0, d: 1400, yaw: -Math.PI / 2, pitch: 0.75 }; // yaw -90°: looking north
  let fly = null, sel = null;
  const keys = {};

  // ---------- DOM
  const root = document.createElement('div'); root.id = 'map3d'; root.className = 'hidden';
  root.innerHTML = `
    <div class="m3labels"></div>
    <div class="m3panel">
      <div class="m3title"></div><div class="m3stats"></div>
      <div class="m3search"><input type="search" autocomplete="off" spellcheck="false"><div class="m3res hidden"></div></div>
      <div class="m3chips"></div>
    </div>
    <div class="m3tools">
      <button class="m3close" data-a="close">✕</button>
      <button class="m3compass" data-a="north"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="rgba(14,16,20,.75)" stroke="rgba(255,255,255,.25)"/><g class="m3needle"><path d="M20 5 L25 20 L15 20Z" fill="#ff4d4f"/><path d="M20 35 L25 20 L15 20Z" fill="#e9ecef"/><text x="20" y="4.2" font-size="6" text-anchor="middle" fill="#fff" font-weight="bold">N</text></g></svg></button>
      <button data-a="in">＋</button><button data-a="out">－</button>
      <button data-a="tiltup" title="tilt">⤒</button><button data-a="tiltdn" title="tilt">⤓</button>
      <button data-a="me" class="m3me"></button><button data-a="all" class="m3all"></button>
    </div>
    <div class="m3scale"><i></i><span></span></div>
    <div class="m3card hidden"></div>
    <div class="m3hint"></div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const labelsEl = $('.m3labels'), input = $('.m3search input'), resEl = $('.m3res'), card = $('.m3card');

  function drawUi() {
    $('.m3title').textContent = T('title');
    if (data) $('.m3stats').textContent = T('stats', { b: data.stats.buildings.toLocaleString('sr'), s: data.stats.streets, p: data.stats.places, a: data.stats.addresses.toLocaleString('sr') });
    input.placeholder = T('search');
    $('.m3chips').innerHTML = CATS.map(([k, i]) => `<button data-c="${k}" class="${filt[k] ? 'on' : ''}" ${CAT_COL[k] ? `style="--c:${CAT_COL[k]}"` : ''}>${i} ${T(k)}${data ? `<small>${count(k)}</small>` : ''}</button>`).join('');
    $('.m3me').textContent = '📍 ' + T('me'); $('.m3all').textContent = '🗺 ' + T('overview');
    $('.m3close').title = T('close'); $('.m3compass').title = T('north');
    $('.m3hint').textContent = mobile ? T('hintTouch') : T('hint');
    if (sel) showCard(sel);
  }
  const count = k => k === 'streets' ? data.streets.length : k === 'jobs' ? '' : data.places.filter(p => p.c === k).length;
  onLangChange?.(drawUi);

  // ---------- 3D helpers: a beam over the player and a pin for the selected place
  const beamGeo = new THREE.CylinderGeometry(1.2, 1.2, 1, 12, 1, true).translate(0, 0.5, 0);
  const mkBeam = col => { const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.visible = false; m.renderOrder = 5; scene.add(m); return m; };
  const meBeam = mkBeam('#f5c542'), selBeam = mkBeam('#3ee06b');
  const ringGeo = new THREE.RingGeometry(0.75, 1, 40).rotateX(-Math.PI / 2);
  const selRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#3ee06b', transparent: true, opacity: 0.8, depthWrite: false, fog: false })); selRing.visible = false; scene.add(selRing);

  // ---------- labels (pooled divs, decluttered on screen)
  const pool = []; let used = 0;
  function label(html, cls, x, y, rot, onClick) {
    let el = pool[used];
    if (!el) { el = document.createElement('div'); el.addEventListener('click', e => { e.stopPropagation(); el._click?.(); }); labelsEl.appendChild(el); pool.push(el); }
    used++;
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
    if (el.className !== cls) el.className = cls;
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)${rot ? ` rotate(${rot.toFixed(3)}rad)` : ''}`;
    el.style.display = '';
    el._click = onClick;
  }
  const _v = new THREE.Vector3(), _w = new THREE.Vector3();
  function project(x, y, z) {
    _v.set(x, y, z).project(camera);
    if (_v.z > 1 || _v.z < -1) return null;
    const sx = (_v.x * 0.5 + 0.5) * innerWidth, sy = (-_v.y * 0.5 + 0.5) * innerHeight;
    if (sx < -60 || sx > innerWidth + 60 || sy < -30 || sy > innerHeight + 30) return null;
    return [sx, sy];
  }
  const boxes = [];
  const free = (x, y, w, h) => { for (const b of boxes) if (Math.abs(b[0] - x) * 2 < b[2] + w && Math.abs(b[1] - y) * 2 < b[3] + h) return false; boxes.push([x, y, w, h]); return true; };

  function drawLabels() {
    used = 0; boxes.length = 0;
    // keep labels out from under the panel, the tool column and the card
    for (const el of [root.querySelector('.m3panel'), root.querySelector('.m3tools'), card]) {
      if (!el || el.classList.contains('hidden')) continue;
      const r = el.getBoundingClientRect(); boxes.push([r.left + r.width / 2, r.top + r.height / 2, r.width + 8, r.height + 8]);
    }
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    const dist = (x, z) => Math.hypot(x - cx, (H(x, z) || 0) - cy, z - cz);
    const reach = rig.d * 1.9 + 250; // how far from the camera labels are shown
    const cand = [];
    // the player and the selected place first: never hidden by others
    const pl = getPlayer?.();
    if (pl) cand.push({ p: 0, x: pl.x, z: pl.z, y: 9, html: `<b>${T('you')}</b>`, cls: 'm3l m3me', w: 40, h: 22, click: () => flyTo(pl.x, pl.z, Math.min(rig.d, 260)) });
    if (sel) cand.push({ p: 0.5, x: sel.x, z: sel.z, y: 16, html: `<span class="ic">${sel.i || '📍'}</span>${esc(sel.n)}`, cls: 'm3l m3sel', w: 12 + sel.n.length * 8, h: 24, click: () => showCard(sel) });
    for (const a of data.areas) cand.push({ p: rig.d > 900 ? 1 : 9, x: a.x, z: a.z, y: 60, html: a.n, cls: 'm3l m3area', w: a.n.length * 16, h: 30 });
    for (const w of data.water) { const d = dist(w.x, w.z); if (d < reach * 1.3) cand.push({ p: 2, x: w.x, z: w.z, y: 2, html: `〰 ${esc(w.n)}`, cls: 'm3l m3water', w: w.n.length * 8 + 20, h: 18, click: () => select({ n: w.n, k: T('river'), i: '〰', x: w.x, z: w.z }) }); }
    for (const s of data.stations) cand.push({ p: 3, x: s.x, z: s.z, y: 6, html: `🚉 ${esc(s.n)}`, cls: 'm3l m3poi', w: s.n.length * 7 + 26, h: 20, click: () => select({ ...s, k: '', i: '🚉' }) });
    if (filt.jobs) for (const j of getJobs?.() || []) { const d = dist(j.x, j.z); if (d < reach) cand.push({ p: j.ring ? 0.8 : 4, x: j.x, z: j.z, y: 5, html: j.pay ? `💰 ${j.pay}` : '🎯', cls: 'm3l m3job', w: 52, h: 20, col: j.col }); }
    for (const pc of data.places) {
      if (!filt[pc.c] && pc.c !== 'safe') continue;
      const d = dist(pc.x, pc.z); if (d > reach * (pc.named ? 1 : 0.6)) continue;
      cand.push({ p: pc.big ? 1.5 : 5 + d / 1000 + (pc.named ? 0 : 1), x: pc.x, z: pc.z, y: 7, html: `<span class="ic">${pc.i}</span><span class="tx">${esc(pc.n)}</span>`, cls: `m3l m3poi ${rig.d > 1100 ? 'dot' : ''}`, w: rig.d > 1100 ? 22 : pc.n.length * 7 + 30, h: 20, col: CAT_COL[pc.c], click: () => select(pc) });
    }
    if (filt.streets) for (const s of data.streets) {
      if (s.r >= 5 && rig.d > 500) continue; // paths only up close
      if (s.r >= 3 && rig.d > 1300) continue;
      for (const a of s.at) {
        const d = dist(a.x, a.z); if (d > reach * (s.r <= 2 ? 1.2 : 0.8)) continue;
        cand.push({ p: 6 + s.r + d / 800, x: a.x, z: a.z, y: 1.5, street: a, html: esc(s.n), cls: `m3l m3street r${s.r}`, w: s.n.length * 7 + 8, h: 16, click: () => select({ n: s.n, k: T('street'), i: '🛣', x: a.x, z: a.z, len: s.len }) });
      }
    }
    cand.sort((a, b) => a.p - b.p);
    let n = 0;
    for (const c of cand) {
      if (n > 170) break;
      const y = (H(c.x, c.z) || 0) + c.y;
      const s = project(c.x, y, c.z); if (!s) continue;
      let rot = 0;
      if (c.street) { // follow the street on screen, never upside down
        const s2 = project(c.x + Math.cos(c.street.a) * 12, y, c.z + Math.sin(c.street.a) * 12);
        if (s2) { rot = Math.atan2(s2[1] - s[1], s2[0] - s[0]); if (rot > Math.PI / 2) rot -= Math.PI; if (rot < -Math.PI / 2) rot += Math.PI; }
      }
      const ww = c.street ? Math.abs(Math.cos(rot)) * c.w + Math.abs(Math.sin(rot)) * c.h : c.w, hh = c.street ? Math.abs(Math.sin(rot)) * c.w + Math.abs(Math.cos(rot)) * c.h : c.h;
      if (c.p > 1 && !free(s[0], s[1], ww, hh)) continue;
      if (c.p <= 1) boxes.push([s[0], s[1], c.w, c.h]);
      label(c.html, c.cls, s[0], s[1], rot, c.click);
      if (c.col) pool[used - 1].style.setProperty('--c', c.col);
      n++;
    }
    for (let i = used; i < pool.length; i++) pool[i].style.display = 'none';
  }

  // ---------- search
  function search(q) {
    q = fold(q.trim()); if (q.length < 2) return [];
    const out = [];
    const hit = (s, score) => { const f = fold(s), i = f.indexOf(q); return i < 0 ? -1 : score + (i === 0 ? 0 : 5) + f.length / 100; };
    for (const p of data.places) { const s = Math.min(...[hit(p.n, 0), hit(p.k, 8), p.ad ? hit(p.ad, 10) : -1].filter(v => v >= 0)) + (p.named ? 0 : 3); if (isFinite(s)) out.push([s, { ...p, t: 'place' }]); }
    for (const s of data.streets) { const v = hit(s.n, 2); if (v >= 0) out.push([v, { n: s.n, k: T('street'), i: '🛣', x: s.at[0].x, z: s.at[0].z, len: s.len, t: 'street' }]); }
    // addresses: "Vizantijski bulevar 9", also "vizantijski 9"
    const m = q.match(/^(.*?)[\s,]+(\d+[a-z]?)$/);
    for (const [ad, x, z, l] of data.addr) {
      const f = fold(ad);
      const ok = m ? f.startsWith(m[1]) && f.endsWith(' ' + m[2]) || f.includes(m[1]) && f.split(' ').pop() === m[2] : f.includes(q) && /\d/.test(q);
      if (ok) out.push([m ? 1 : 12, { n: ad, k: T('addr'), i: '🏠', x, z, l, t: 'addr' }]);
    }
    for (const w of data.water) { const v = hit(w.n, 4); if (v >= 0) out.push([v, { n: w.n, k: T('river'), i: '〰', x: w.x, z: w.z }]); }
    const seen = new Set();
    return out.sort((a, b) => a[0] - b[0]).map(o => o[1]).filter(o => { const k = o.n + '|' + o.t; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 9);
  }
  let results = [], resIdx = 0;
  function drawResults() {
    if (!input.value.trim()) { resEl.classList.add('hidden'); return; }
    resEl.classList.remove('hidden');
    resEl.innerHTML = results.length ? results.map((r, i) => `<div class="m3r ${i === resIdx ? 'on' : ''}" data-i="${i}"><span class="ic">${r.i}</span><b>${esc(r.n)}</b><small>${esc(r.k || '')}${r.ad ? ' · ' + esc(r.ad) : ''}</small></div>`).join('') : `<div class="m3r none">${T('none')}</div>`;
  }
  input.addEventListener('input', () => { results = search(input.value); resIdx = 0; drawResults(); });
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.code === 'ArrowDown') { resIdx = Math.min(results.length - 1, resIdx + 1); drawResults(); e.preventDefault(); }
    if (e.code === 'ArrowUp') { resIdx = Math.max(0, resIdx - 1); drawResults(); e.preventDefault(); }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && results[resIdx]) pick(results[resIdx]);
    if (e.code === 'Escape') { input.value = ''; drawResults(); input.blur(); }
  });
  input.addEventListener('keyup', e => e.stopPropagation());
  resEl.addEventListener('click', e => { const r = e.target.closest('[data-i]'); if (r) pick(results[+r.dataset.i]); });
  function pick(r) { input.value = ''; drawResults(); input.blur(); select(r, true); }

  // ---------- selection card
  function select(p, fly = true) {
    sel = p; showCard(p);
    if (fly) flyTo(p.x, p.z, p.t === 'street' ? Math.max(380, Math.min(900, (p.len || 400) * 0.9)) : 170);
  }
  function showCard(p) {
    const canGo = !!teleport && !!getPlayer?.();
    const lines = [p.k, p.ad && p.ad !== p.n ? `${T('addr')}: ${p.ad}` : '', p.l ? `${p.l} ${T('floors')}` : '', p.h ? `🕒 ${p.h}` : ''].filter(Boolean);
    card.innerHTML = `<button class="x" data-a="unsel">✕</button><div class="ci">${p.i || '📍'}</div><div class="cb"><b>${esc(p.n)}</b><small>${lines.map(esc).join(' · ')}</small></div>${canGo ? `<button class="go" data-a="go">🚶 ${T('teleport')}</button>` : ''}`;
    card.classList.remove('hidden');
  }
  card.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'unsel') { sel = null; card.classList.add('hidden'); }
    if (a === 'go' && sel) { const p = sel; close(); teleport(p.x, p.z); }
  });

  // ---------- camera motion
  function flyTo(x, z, d = rig.d, yaw = rig.yaw, pitch = rig.pitch) {
    fly = { t: 0, dur: 1.1, from: { ...rig }, to: { x, z, d, yaw: rig.yaw + Math.atan2(Math.sin(yaw - rig.yaw), Math.cos(yaw - rig.yaw)), pitch } };
  }
  const box = () => data?.box || [-1200, -800, 1250, 800];
  function overview() { const [a, b, c, d] = box(); flyTo((a + c) / 2, (b + d) / 2 + 150, Math.max(c - a, d - b) * 0.78, -Math.PI / 2, 0.82); }
  function clampRig() {
    const [a, b, c, d] = box();
    rig.x = Math.max(a - 600, Math.min(c + 600, rig.x)); rig.z = Math.max(b - 600, Math.min(d + 600, rig.z));
    rig.d = Math.max(35, Math.min(3200, rig.d)); rig.pitch = Math.max(0.18, Math.min(1.45, rig.pitch));
  }
  function pan(dx, dy) { // screen pixels → metres on the ground
    const k = rig.d / innerHeight * 1.25;
    const fx = Math.cos(rig.yaw), fz = Math.sin(rig.yaw); // forward on the ground
    rig.x += (-dx * -fz + dy * fx) * k; rig.z += (-dx * fx + dy * fz) * k;
    fly = null;
  }

  // mouse / touch
  const cv = renderer.domElement, ptrs = new Map(); let lastPinch = null;
  const down = e => {
    if (!active) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, sh: e.shiftKey });
    cv.setPointerCapture?.(e.pointerId); lastPinch = null; e.preventDefault();
  };
  const move = e => {
    if (!active || !ptrs.has(e.pointerId)) return;
    const p = ptrs.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      if (p.b === 2 || p.sh || e.shiftKey || p.b === 1) { rig.yaw += dx * 0.005; rig.pitch += dy * 0.004; fly = null; }
      else pan(dx, dy);
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), my = (a.y + b.y) / 2;
      if (lastPinch) { rig.d *= lastPinch.d / d; rig.yaw += (ang - lastPinch.ang); rig.pitch += (my - lastPinch.my) * 0.004; fly = null; }
      lastPinch = { d, ang, my };
    }
    clampRig();
  };
  const up = e => { ptrs.delete(e.pointerId); lastPinch = null; };
  cv.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', e => { if (active) e.preventDefault(); });
  cv.addEventListener('wheel', e => {
    if (!active) return; e.preventDefault();
    // zoom towards the cursor: move the target a little towards the point under the mouse
    const f = Math.exp(e.deltaY * 0.0012), nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
    if (f < 1) pan(-nx * innerHeight * 0.5 * (1 - f) * 2, -ny * innerHeight * 0.5 * (1 - f) * 2);
    rig.d *= f; fly = null; clampRig();
  }, { passive: false });
  cv.addEventListener('dblclick', e => { if (active) { rig.d *= 0.5; clampRig(); } });

  root.addEventListener('click', e => {
    const c = e.target.closest('[data-c]');
    if (c) { filt[c.dataset.c] = !filt[c.dataset.c]; drawUi(); return; }
    const a = e.target.closest('.m3tools [data-a]')?.dataset.a;
    if (a === 'close') close();
    if (a === 'north') flyTo(rig.x, rig.z, rig.d, -Math.PI / 2, rig.pitch);
    if (a === 'in') flyTo(rig.x, rig.z, rig.d * 0.55);
    if (a === 'out') flyTo(rig.x, rig.z, Math.min(3200, rig.d * 1.8));
    if (a === 'tiltup') flyTo(rig.x, rig.z, rig.d, rig.yaw, Math.max(0.18, rig.pitch - 0.3));
    if (a === 'tiltdn') flyTo(rig.x, rig.z, rig.d, rig.yaw, Math.min(1.45, rig.pitch + 0.3));
    if (a === 'me') { const p = getPlayer?.(); if (p) flyTo(p.x, p.z, 220); }
    if (a === 'all') overview();
  });

  // keyboard: in capture phase, so the game's keys (Q quality, M map, E car...) don't fire under the map
  addEventListener('keydown', e => {
    if (!active) return;
    if (e.target === input) return;
    if (e.code === 'Escape' || e.code === 'KeyB') close();
    else if (e.code === 'Slash' || e.code === 'KeyF' && (e.ctrlKey || e.metaKey)) { input.focus(); e.preventDefault(); }
    else keys[e.code] = true;
    e.stopImmediatePropagation();
  }, true);
  addEventListener('keyup', e => { keys[e.code] = false; }, true);

  // ---------- open / close
  async function load() {
    if (data) return;
    data = await (await fetch(base + 'map3d.json')).json();
    drawUi();
  }
  async function open(opts = {}) {
    if (active) return;
    await load();
    active = true; root.classList.remove('hidden'); document.body.classList.add('map3d-on');
    if (document.pointerLockElement) document.exitPointerLock?.();
    onEnter?.();
    const p = getPlayer?.();
    if (p && !opts.overview) { Object.assign(rig, { x: p.x, z: p.z, d: 900, yaw: rig.yaw, pitch: 0.8 }); flyTo(p.x, p.z, 420); }
    else { const [a, b, c, d] = box(); Object.assign(rig, { x: (a + c) / 2, z: (b + d) / 2, d: 3000, yaw: -Math.PI / 2, pitch: 1.2 }); overview(); }
    drawUi();
    return new Promise(res => { closeRes = res; });
  }
  function close() {
    if (!active) return;
    active = false; root.classList.add('hidden'); document.body.classList.remove('map3d-on');
    meBeam.visible = selBeam.visible = selRing.visible = false;
    for (const k in keys) keys[k] = false; ptrs.clear();
    onExit?.();
    closeRes?.(); closeRes = null;
  }

  // ---------- per frame (called by the game loop instead of the follow camera)
  function update(dt) {
    if (!active || !data) return;
    // keys: WASD / arrows move, Q E rotate, R F tilt, Z X zoom
    const sp = rig.d * 0.9 * dt;
    const kx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), ky = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (kx || ky) pan(-kx * sp / (rig.d / innerHeight * 1.25), -ky * sp / (rig.d / innerHeight * 1.25));
    if (keys.KeyQ) { rig.yaw -= 1.4 * dt; fly = null; } if (keys.KeyE) { rig.yaw += 1.4 * dt; fly = null; }
    if (keys.KeyR) rig.pitch += 0.9 * dt; if (keys.KeyF) rig.pitch -= 0.9 * dt;
    if (keys.KeyZ || keys.Equal || keys.NumpadAdd) rig.d *= Math.exp(-1.6 * dt); if (keys.KeyX || keys.Minus || keys.NumpadSubtract) rig.d *= Math.exp(1.6 * dt);
    if (fly) {
      fly.t += dt; const k = ease(Math.min(1, fly.t / fly.dur));
      for (const key of ['x', 'z', 'yaw', 'pitch']) rig[key] = fly.from[key] + (fly.to[key] - fly.from[key]) * k;
      rig.d = Math.exp(Math.log(fly.from.d) + (Math.log(fly.to.d) - Math.log(fly.from.d)) * k); // zoom evenly
      if (k >= 1) fly = null;
    }
    clampRig();
    const gy = H(rig.x, rig.z) || 0, cp = Math.cos(rig.pitch);
    camera.position.set(rig.x - Math.cos(rig.yaw) * rig.d * cp, gy + Math.sin(rig.pitch) * rig.d, rig.z - Math.sin(rig.yaw) * rig.d * cp);
    camera.position.y = Math.max(camera.position.y, (H(camera.position.x, camera.position.z) || 0) + 8);
    camera.lookAt(rig.x, gy, rig.z); camera.updateMatrixWorld();
    // compass: north is -Z; heading 0 = looking north
    const heading = rig.yaw + Math.PI / 2;
    $('.m3needle').setAttribute('transform', `rotate(${(-heading * 180 / Math.PI).toFixed(1)} 20 20)`);
    // scale bar: metres per 100 px at the target
    const mpp = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * rig.d / innerHeight;
    const nice = [10, 20, 50, 100, 200, 500, 1000].find(v => v / mpp >= 60) || 1000;
    $('.m3scale i').style.width = (nice / mpp).toFixed(0) + 'px'; $('.m3scale span').textContent = nice >= 1000 ? `${nice / 1000} km` : `${nice} m`;
    // beams: tall enough to see from far, thin up close
    const bw = Math.max(0.6, rig.d / 220), bh = Math.max(40, rig.d * 0.18);
    const p = getPlayer?.();
    meBeam.visible = !!p; if (p) { meBeam.position.set(p.x, H(p.x, p.z) || 0, p.z); meBeam.scale.set(bw, bh, bw); }
    selBeam.visible = selRing.visible = !!sel;
    if (sel) { const y = H(sel.x, sel.z) || 0; selBeam.position.set(sel.x, y, sel.z); selBeam.scale.set(bw, bh, bw); selRing.position.set(sel.x, y + 0.4, sel.z); selRing.scale.setScalar(Math.max(8, rig.d / 40) * (1 + 0.15 * Math.sin(performance.now() / 250))); }
    drawLabels();
  }

  return { get box() { return data?.box; }, get active() { return active; }, open, close, toggle: o => active ? close() : open(o), update, get far() { return Math.max(2500, rig.d * 3.5); } };
}
