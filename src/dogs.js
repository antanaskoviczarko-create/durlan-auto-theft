// Durlan fork: your two dogs. Leo, a Staffordshire terrier (stocky, broad chest, big head, short legs, rose ears)
// and Ljubica, a brown hunting-dog mix (lean, long legs, floppy ears, long tail). They walk at your heels on foot,
// trot to keep up, sit when you stand still, ride along in the car, and get out with you. G whistles them to
// you or sends them home; the choice is remembered. Built from simple shapes, low-poly like the rest of the town.
import * as THREE from 'three';

const KEY = 'dat.dogs';
export const dogsWanted = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export const setDogsWanted = on => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {} };

const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true });

// one dog; sizes in metres; +X is forward, feet at y = 0
function buildDog(o) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const coat = mat(o.coat), light = mat(o.light || o.coat), dark = mat(o.dark || '#1b1512'), nose = mat('#111');
  const add = (parent, geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; parent.add(me); return me; };
  const L = o.leg, bh = o.leg + o.bodyH / 2; // body centre height
  // torso: chest + belly + rump
  add(body, new THREE.BoxGeometry(o.bodyL, o.bodyH, o.bodyW), coat, 0, bh, 0);
  add(body, new THREE.BoxGeometry(o.bodyL * 0.42, o.bodyH * 1.08, o.bodyW * o.chest), coat, o.bodyL * 0.3, bh + 0.01, 0);
  add(body, new THREE.BoxGeometry(o.bodyL * 0.3, o.bodyH * 0.5, o.bodyW * 0.8), light, o.bodyL * 0.33, bh - o.bodyH * 0.38, 0); // chest patch
  // head on a neck group, so it can look around
  const neck = new THREE.Group(); neck.position.set(o.bodyL * 0.5, bh + o.bodyH * 0.35, 0); body.add(neck);
  add(neck, new THREE.BoxGeometry(o.neckL, o.headH * 0.8, o.headW * 0.8), coat, o.neckL * 0.35, o.headH * 0.15, 0).rotation.z = 0.6;
  const head = new THREE.Group(); head.position.set(o.neckL * 0.75, o.headH * 0.55, 0); neck.add(head);
  add(head, new THREE.BoxGeometry(o.headL, o.headH, o.headW), coat, 0, 0, 0);
  add(head, new THREE.BoxGeometry(o.snoutL, o.headH * 0.55, o.headW * o.snoutW), light, o.headL / 2 + o.snoutL / 2 - 0.01, -o.headH * 0.18, 0);
  add(head, new THREE.BoxGeometry(0.035, 0.03, 0.05), nose, o.headL / 2 + o.snoutL, -o.headH * 0.05, 0);
  for (const s of [-1, 1]) {
    add(head, new THREE.BoxGeometry(0.02, 0.025, 0.025), nose, o.headL * 0.42, o.headH * 0.15, s * o.headW * 0.3); // eyes
    const ear = add(head, new THREE.BoxGeometry(o.earL * 0.6, o.earL, 0.02), o.floppy ? dark : coat, -o.headL * 0.15, o.floppy ? -o.earL * 0.15 : o.headH * 0.55, s * (o.headW / 2 + 0.012));
    ear.rotation.x = o.floppy ? 0 : s * -0.5; ear.rotation.z = o.floppy ? 0.15 : -0.3;
  }
  // legs: pivot at the top, so they swing
  const legs = [];
  for (const [fx, s] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const pv = new THREE.Group(); pv.position.set(fx * o.bodyL * 0.36, L + 0.02, s * o.bodyW * 0.32); body.add(pv);
    add(pv, new THREE.BoxGeometry(o.legW * 1.15, L * 0.55, o.legW * 1.15), coat, 0, -L * 0.27, 0);
    add(pv, new THREE.BoxGeometry(o.legW, L * 0.5, o.legW), coat, 0, -L * 0.72, 0);
    add(pv, new THREE.BoxGeometry(o.legW * 1.5, 0.035, o.legW * 1.2), light, o.legW * 0.2, -L + 0.017, 0);
    legs.push({ pv, front: fx > 0, side: s });
  }
  // tail
  const tail = new THREE.Group(); tail.position.set(-o.bodyL / 2, bh + o.bodyH * 0.3, 0); body.add(tail);
  add(tail, new THREE.BoxGeometry(o.tailL, 0.035, 0.035), coat, -o.tailL / 2, 0, 0);
  tail.rotation.z = o.tailUp;
  // collar
  add(neck, new THREE.BoxGeometry(o.neckL * 0.5, 0.03, o.headW * 0.85), mat(o.collar), 0.02, 0.0, 0).rotation.z = 0.6;
  return { root, body, neck, head, legs, tail, o, bh };
}

// name tag that floats over the dog when you are close
function tag(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 72; const g = c.getContext('2d');
  g.fillStyle = 'rgba(14,16,20,.8)'; g.beginPath(); g.roundRect(4, 4, 248, 64, 18); g.fill();
  g.font = 'bold 36px "Trebuchet MS", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f5c542'; g.fillText('🐾 ' + name, 128, 38);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false })); s.scale.set(0.9, 0.25, 1); s.center.set(0.5, 0);
  return s;
}

export function createDogs({ scene, H }) {
  const DEFS = [
    // Leo: Staffordshire terrier, blue-grey with a white chest; stocky, low, big head, rose ears, short tail
    { name: 'Leo', coat: '#5d6066', light: '#e9e4dc', dark: '#3c3e42', collar: '#c0392b', leg: 0.2, legW: 0.07, bodyL: 0.58, bodyH: 0.27, bodyW: 0.3, chest: 1.18,
      neckL: 0.14, headL: 0.2, headH: 0.19, headW: 0.21, snoutL: 0.09, snoutW: 0.75, earL: 0.07, floppy: false, tailL: 0.22, tailUp: 0.25, side: -1, back: 1.0, speed: 1 },
    // Ljubica: brown hunting-dog mix; lean, long legs, floppy ears, long tail
    { name: 'Ljubica', coat: '#7a4a26', light: '#a8794f', dark: '#4e2e17', collar: '#2e86de', leg: 0.42, legW: 0.05, bodyL: 0.64, bodyH: 0.21, bodyW: 0.2, chest: 1.05,
      neckL: 0.18, headL: 0.2, headH: 0.15, headW: 0.14, snoutL: 0.13, snoutW: 0.65, earL: 0.14, floppy: true, tailL: 0.36, tailUp: 0.5, side: 1, back: 1.3, speed: 1.1 },
  ];
  const dogs = DEFS.map(o => {
    const d = buildDog(o); d.tag = tag(o.name); d.tag.position.y = o.leg + o.bodyH + 0.45; d.root.add(d.tag);
    d.root.visible = false; scene.add(d.root);
    return Object.assign(d, { x: 0, z: 0, yaw: 0, ph: Math.random() * 6, sit: 0, still: 0, wag: 0, out: false });
  });
  let on = dogsWanted();

  // ground under a dog: the terrain, or the player's feet when that is higher (sidewalks and yards sit above the terrain)
  const groundY = (d, p) => Math.max(H(d.x, d.z), p.y != null && Math.hypot(p.x - d.x, p.z - d.z) < 6 ? p.y : -1e9);
  function place(d, x, z, yaw) { d.x = x; d.z = z; d.yaw = yaw; d.root.rotation.y = yaw; }

  // p: { x, z, yaw, moving, inCar, playing, hidden }
  function update(dt, p, cam) {
    const show = on && p.playing && !p.inCar && !p.hidden;
    for (const d of dogs) {
      if (!show) { d.root.visible = false; d.out = false; continue; }
      const fwdX = Math.cos(p.yaw), fwdZ = -Math.sin(p.yaw), rX = -fwdZ, rZ = fwdX; // right of the player
      const tx = p.x - fwdX * d.o.back + rX * d.o.side * 0.8, tz = p.z - fwdZ * d.o.back + rZ * d.o.side * 0.8;
      if (!d.out || Math.hypot(tx - d.x, tz - d.z) > 35) { place(d, tx + (Math.random() - 0.5), tz + (Math.random() - 0.5), p.yaw); d.out = true; } // jump out of the car / catch up
      const dx = tx - d.x, dz = tz - d.z, dist = Math.hypot(dx, dz);
      const sp = dist < 0.35 ? 0 : Math.min(9.5 * d.o.speed, dist * 3.2);
      if (sp > 0) { d.x += dx / dist * sp * dt; d.z += dz / dist * sp * dt; const want = Math.atan2(-dz, dx); let da = want - d.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); d.yaw += da * Math.min(1, dt * 8); }
      else { let da = p.yaw - d.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); d.yaw += da * Math.min(1, dt * 2); }
      d.root.visible = true;
      const gy = groundY(d, p); d.gy = d.gy == null || Math.abs(d.gy - gy) > 2 ? gy : d.gy + (gy - d.gy) * Math.min(1, dt * 10);
      d.root.position.set(d.x, d.gy, d.z); d.root.rotation.y = d.yaw;
      // gait: diagonal pairs swing; faster = longer, quicker strides
      const gait = Math.min(1, sp / 4);
      d.ph += dt * (4 + sp * 2.2);
      for (const l of d.legs) { const pair = (l.front ? 1 : -1) * l.side; l.pv.rotation.z = Math.sin(d.ph + (pair > 0 ? 0 : Math.PI)) * 0.55 * gait; }
      d.body.position.y = Math.abs(Math.sin(d.ph)) * 0.025 * gait;
      // sit after a moment of standing still
      d.still = sp > 0.3 ? 0 : d.still + dt;
      d.sit += ((d.still > 1.5 ? 1 : 0) - d.sit) * Math.min(1, dt * 4);
      d.body.rotation.z = d.sit * 0.45; // nose up, rump down
      d.body.position.y -= d.sit * d.o.leg * 0.45;
      for (const l of d.legs) if (!l.front) l.pv.rotation.z += d.sit * 1.1; else l.pv.rotation.z -= d.sit * 0.45;
      // tail wags harder when the dog runs; head follows the player a little
      d.wag += dt * (8 + sp * 2);
      d.tail.rotation.y = Math.sin(d.wag) * (0.35 + 0.25 * gait);
      d.neck.rotation.z = -d.sit * 0.3 + Math.sin(d.wag * 0.13) * 0.05;
      d.tag.visible = cam ? cam.position.distanceTo(d.root.position) < 16 : false;
    }
  }
  function toggle() { on = !on; setDogsWanted(on); for (const d of dogs) d.out = false; bark(); return on; }
  return { update, toggle, get on() { return on; }, set on(v) { on = v; setDogsWanted(v); }, dogs };
}

// a short double bark (synthesised), when you whistle them
let ac = null;
export function bark() {
  try {
    ac = ac || new AudioContext();
    for (const [dt, f] of [[0, 520], [0.18, 470]]) {
      const t = ac.currentTime + dt, o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.12);
      fl.type = 'bandpass'; fl.frequency.value = 900; fl.Q.value = 1.2;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(fl); fl.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.16);
    }
  } catch {}
}
