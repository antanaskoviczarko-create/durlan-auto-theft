// Durlan fork: the player starts with a pistol. On foot: left click fires at the centre of the screen (click once
// to grab the mouse first), R reloads; the walker turns and raises the gun while shooting. Shots stop at walls
// (Rapier ray), knock pedestrians over (the police come, like running someone over), and a police car that takes
// five hits gives up the chase. Muzzle flash, tracer, dust where it lands and a synthesised shot sound.
import * as THREE from 'three';

const MAG = 12, COOLDOWN = 0.2, RELOAD = 1.3, RANGE = 160;

function pistolMesh() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#23262b', metalness: 0.8, roughness: 0.35 });
  const grip = new THREE.MeshStandardMaterial({ color: '#3b2a1e', roughness: 0.7 });
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.045, 0.032), metal); slide.position.set(0.05, 0.03, 0);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.05, 8).rotateZ(Math.PI / 2), metal); barrel.position.set(0.16, 0.025, 0);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.03), grip); handle.position.set(-0.02, -0.04, 0); handle.rotation.z = -0.25;
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12, Math.PI), metal); guard.position.set(0.025, -0.005, 0); guard.rotation.z = Math.PI;
  for (const m of [slide, barrel, handle, guard]) { m.castShadow = true; g.add(m); }
  g.userData.muzzle = new THREE.Object3D(); g.userData.muzzle.position.set(0.2, 0.025, 0); g.add(g.userData.muzzle);
  return g;
}

let actx = null;
function shotSound(vol = 0.5) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime, len = 0.35, buf = actx.createBuffer(1, actx.sampleRate * len, actx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const s = actx.createBufferSource(); s.buffer = buf;
    const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.25);
    const g = actx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    const o = actx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    const og = actx.createGain(); og.gain.setValueAtTime(vol * 0.9, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    s.connect(f); f.connect(g); g.connect(actx.destination); o.connect(og); og.connect(actx.destination);
    s.start(t); o.start(t); o.stop(t + 0.15);
  } catch {}
}
function clickSound() {
  try { actx = actx || new AudioContext(); const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain(); o.type = 'square'; o.frequency.value = 1800; g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.04); o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.05); } catch {}
}

export function createGun({ scene, camera, RAPIER, world, H, people, police, traffic, onShot }) {
  const gun = pistolMesh();
  let ammo = MAG, cool = 0, reloadT = 0, aimT = 0, lastHeat = -99, time = 0;
  // effects
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0, depthWrite: false, fog: false }));
  const light = new THREE.PointLight('#ffb347', 0, 9, 2);
  scene.add(flash, light);
  const tracerGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
  const tracer = new THREE.Line(tracerGeo, new THREE.LineBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0, depthWrite: false })); tracer.frustumCulled = false; scene.add(tracer);
  const puffs = []; for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: '#cfc6b4', transparent: true, opacity: 0, depthWrite: false })); scene.add(m); puffs.push(m); }
  let puffI = 0, fx = 0;
  let arm = null, fore = null, wrist = null, axisU = new THREE.Vector3(0, 1, 0), axisF = new THREE.Vector3(0, 1, 0), armLen = 0.28, fig = null, aimDir = new THREE.Vector3(1, 0, 0);
  scene.add(gun); gun.scale.setScalar(1.1);
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _qw = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _r = new THREE.Quaternion(), _t = new THREE.Vector3(), _X = new THREE.Vector3(1, 0, 0);

  function attach(f) {
    fig = f; arm = fore = null;
    wrist = null;
    f.mesh.traverse(o => { if (!o.isBone) return; if (/^LowerArm\.?R$/.test(o.name)) fore = o; if (/^UpperArm\.?R$/.test(o.name)) arm = o; if (/^Wrist\.?R$/.test(o.name)) wrist = o; });
    if (!arm || !fore) return;
    f.mesh.updateMatrixWorld(true);
    // the direction each bone runs in (towards its child), in the bone's own frame
    const w = new THREE.Vector3();
    arm.getWorldPosition(_a); fore.getWorldPosition(_b); armLen = _a.distanceTo(_b) || 0.28;
    axisU.copy(_b).sub(_a).normalize().applyQuaternion(arm.getWorldQuaternion(_qw).invert());
    if (wrist) { wrist.getWorldPosition(w); axisF.copy(w).sub(_b).normalize().applyQuaternion(fore.getWorldQuaternion(_qw).invert()); } else axisF.copy(axisU);
  }
  // turn a bone so the arm axis points along dir (world), blended by k
  function aimBone(b, axis, dir, k) {
    b.updateWorldMatrix(true, false);
    b.getWorldQuaternion(_qw); _t.copy(axis).applyQuaternion(_qw).normalize();
    _r.setFromUnitVectors(_t, dir); _r.slerp(new THREE.Quaternion(), 1 - k);
    _qw.premultiply(_r); b.parent.getWorldQuaternion(_qp); b.quaternion.copy(_qp.invert().multiply(_qw));
  }
  // after the walk/idle animation: raise the right arm straight forward while aiming
  function pose(dt, yaw) {
    aimT = Math.max(0, aimT - dt);
    if (!arm || aimT <= 0) return;
    const k = Math.min(1, aimT * 4);
    aimDir.set(Math.cos(yaw), -0.06, -Math.sin(yaw)).normalize();
    aimBone(arm, axisU, aimDir, k); aimBone(fore, axisF, aimDir, k);
  }
  // the pistol sits in the right hand: one forearm length past the elbow, barrel along the forearm
  function place() {
    if (!fore) return;
    fore.updateWorldMatrix(true, true);
    fore.getWorldQuaternion(_qw); _t.copy(axisF).applyQuaternion(_qw).normalize();
    if (wrist) wrist.getWorldPosition(gun.position).addScaledVector(_t, 0.05); else { fore.getWorldPosition(_b); gun.position.copy(_b).addScaledVector(_t, armLen * 0.92); }
    gun.quaternion.setFromUnitVectors(_X, _t);
  }

  const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Vector3();
  // distance along the ray to the closest approach of a vertical cylinder (x, z, y0..y1, radius r), or null
  function hitCyl(o, d, x, z, y0, y1, r, maxT) {
    const ox = o.x - x, oz = o.z - z, a = d.x * d.x + d.z * d.z, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r;
    const disc = b * b - 4 * a * c; if (disc < 0 || a < 1e-6) return null;
    const t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0.5 || t > maxT) return null;
    const y = o.y + d.y * t; return y >= y0 && y <= y1 ? t : null;
  }

  function fire(ctx) {
    if (cool > 0 || reloadT > 0) return false;
    if (ammo <= 0) { clickSound(); reload(); return false; }
    ammo--; cool = COOLDOWN; aimT = 0.9;
    camera.getWorldDirection(_d); _o.copy(camera.position);
    // face where the camera looks
    ctx.walker.yaw = Math.atan2(-_d.z, _d.x);
    let maxT = RANGE, what = null;
    try {
      const ray = new RAPIER.Ray({ x: _o.x, y: _o.y, z: _o.z }, { x: _d.x, y: _d.y, z: _d.z });
      const h = world.castRay(ray, RANGE, true, undefined, undefined, undefined, ctx.walker.body);
      if (h) maxT = h.timeOfImpact ?? h.toi ?? RANGE;
    } catch {}
    // the ground
    for (let t = 2; t < maxT; t += 1.5) { _p.copy(_o).addScaledVector(_d, t); if (_p.y < H(_p.x, _p.z)) { maxT = t; break; } }
    for (const w of people.people) {
      if (!w.active || w.hit) continue;
      if (Math.abs(w.x - _o.x) > maxT + 2 || Math.abs(w.z - _o.z) > maxT + 2) continue;
      const t = hitCyl(_o, _d, w.x, w.z, w.y, w.y + 1.85 * (w.scale || 1), 0.42, maxT); if (t != null) { maxT = t; what = { person: w }; }
    }
    for (const c of police.cars) {
      if (!c.active) continue;
      const y = H(c.x, c.z), t = hitCyl(_o, _d, c.x, c.z, y, y + 1.6, 1.4, maxT); if (t != null) { maxT = t; what = { cop: c }; }
    }
    for (const a of traffic.cars) {
      const y = H(a.x, a.z), t = hitCyl(_o, _d, a.x, a.z, y, y + 1.5, 1.3, maxT); if (t != null) { maxT = t; what = { car: a }; }
    }
    _p.copy(_o).addScaledVector(_d, maxT);
    // effects
    gun.userData.muzzle.getWorldPosition(_m);
    flash.position.copy(_m); flash.material.opacity = 1; flash.scale.setScalar(0.8 + Math.random() * 0.6);
    light.position.copy(_m); light.intensity = 30;
    const pa = tracerGeo.getAttribute('position'); pa.setXYZ(0, _m.x, _m.y, _m.z); pa.setXYZ(1, _p.x, _p.y, _p.z); pa.needsUpdate = true; tracer.material.opacity = 0.85;
    const pf = puffs[puffI++ % puffs.length]; pf.position.copy(_p); pf.scale.setScalar(0.3); pf.material.opacity = 0.75; pf.material.color.set(what?.person ? '#8a1010' : '#cfc6b4'); pf.userData.t = 0;
    fx = 0.08; shotSound(0.45);
    // consequences
    if (what?.person) {
      const w = what.person, sp = 6;
      w.hit = { vx: _d.x * sp, vy: 2.2, vz: _d.z * sp, spin: (Math.random() - 0.5) * 6, rot: 0, t: 0 };
      for (const f of people._hitFns) f(w, { x: w.x, z: w.z, speed: sp });
      police.addHit();
    } else if (what?.cop) {
      const c = what.cop; c.gunHits = (c.gunHits || 0) + 1; police.addHit();
      if (c.gunHits >= 5) { c.gunHits = 0; if (police._leave) police._leave(c); }
    }
    // shooting near the police (or hitting a car) brings them, at most every 2 s
    if (!what?.person && !what?.cop && time - lastHeat > 2) {
      const near = police.cars.some(c => c.active && Math.hypot(c.x - _o.x, c.z - _o.z) < 90);
      if (near || what?.car) { police.addHit(); lastHeat = time; }
    }
    onShot?.(what);
    return true;
  }
  function reload() { if (reloadT > 0 || ammo === MAG) return; reloadT = RELOAD; clickSound(); }

  function update(dt, show) {
    time += dt; cool = Math.max(0, cool - dt);
    if (reloadT > 0) { reloadT -= dt; if (reloadT <= 0) { reloadT = 0; ammo = MAG; } }
    gun.visible = show; if (show) place();
    if (fx > 0) fx -= dt;
    flash.material.opacity = Math.max(0, flash.material.opacity - dt * 18);
    light.intensity = Math.max(0, light.intensity - dt * 500);
    tracer.material.opacity = Math.max(0, tracer.material.opacity - dt * 10);
    for (const p of puffs) if (p.material.opacity > 0) { p.userData.t += dt; p.scale.setScalar(0.3 + p.userData.t * 2.2); p.material.opacity = Math.max(0, 0.75 - p.userData.t * 1.6); p.position.y += dt * 0.4; }
  }
  return { attach, fire, reload, update, pose, get ammo() { return ammo; }, get reloading() { return reloadT > 0; }, MAG, mesh: gun };
}
