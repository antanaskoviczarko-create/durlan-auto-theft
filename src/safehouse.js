// Durlan fork: the safehouse at Žikice Jovanovića Španca 48. A green beam and a house sign mark the door from far
// away (and the minimap, the big map and the 3D map show it). Step into the ring at the door:
// - the police lose you after a few seconds inside (unless a police car is right there),
// - the game is saved,
// - you can sleep until 08:00 (time passes, the week goes on).
import * as THREE from 'three';

export const SAFEHOUSE = { addr: 'Žikice Jovanovića Španca 48' };

function sign(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,30,16,.88)'; g.beginPath(); g.roundRect(6, 6, 500, 116, 26); g.fill();
  g.strokeStyle = '#3ee06b'; g.lineWidth = 6; g.stroke();
  g.font = '900 54px "Trebuchet MS", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#3ee06b'; g.fillText('🏠 ' + text, 256, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.center.set(0.5, 0); s.scale.set(6, 1.5, 1); s.renderOrder = 4;
  return s;
}

export function createSafehouse({ scene, H, data, missions, t }) {
  // the building and the sidewalk in front of it
  const b = data.buildings.find(o => o.ad === SAFEHOUSE.addr) || data.buildings.reduce((a, o) => Math.hypot(o.o[0] + 76.8, o.o[1] + 268.4) < Math.hypot(a.o[0] + 76.8, a.o[1] + 268.4) ? o : a);
  const sp = missions.sidewalkPoint?.(b.o[0], b.o[1]) || { x: b.o[0], z: b.o[1] };
  const door = { x: sp.x, z: sp.z };
  const y0 = H(door.x, door.z);
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.6, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#3ee06b', transparent: true, opacity: 0.85, depthWrite: false }));
  ring.position.set(door.x, y0 + 0.12, door.z); scene.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 60, 16, 1, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ color: '#3ee06b', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.set(door.x, y0, door.z); scene.add(beam);
  const s = sign('SAFEHOUSE'); s.position.set(b.o[0], H(b.o[0], b.o[1]) + b.l * 3 + 3.5, b.o[1]); scene.add(s);

  // the panel shown while you stand at the door
  const el = document.createElement('div'); el.id = 'safehouse'; el.className = 'hidden';
  document.getElementById('hud').appendChild(el);
  let inside = 0, saved = false, shown = false;
  function panel(stars) {
    el.innerHTML = `<b>🏠 ${t('safe.title')}</b><small>${SAFEHOUSE.addr}</small>
      <div>${stars ? `🚔 ${t('safe.hiding')}` : `✅ ${t('safe.safe')}`}</div>
      <div class="sbtns"><button data-a="sleep">😴 ${t('safe.sleep')}</button></div>`;
  }
  let onSleep = null;
  el.addEventListener('click', e => { if (e.target.closest('[data-a="sleep"]')) onSleep?.(); });

  return {
    door, building: b,
    blip: { x: door.x, z: door.z, col: '#3ee06b', safe: true },
    // p: player x/z, onFoot or stopped car; police; save(); sleep()
    update(dt, { x, z, playing, police, save, sleep, hidden }) {
      ring.rotation.y += dt * 0.6; ring.material.opacity = 0.6 + 0.25 * Math.sin(performance.now() / 300);
      beam.visible = s.visible = ring.visible = !hidden;
      const near = playing && !hidden && Math.hypot(x - door.x, z - door.z) < 3;
      if (!near) { inside = 0; saved = false; if (shown) { el.classList.add('hidden'); shown = false; } return; }
      inside += dt; onSleep = sleep;
      // the police lose you after 3 s inside, unless a police car is right at the door
      if (police.stars > 0 && inside > 3) {
        const close = police.cars.some(c => c.active && Math.hypot(c.x - door.x, c.z - door.z) < 25);
        if (!close) police.clear();
      }
      if (!saved && police.stars === 0) { save(); saved = true; }
      if (!shown || ((inside * 4) | 0) % 2 === 0) panel(police.stars);
      if (!shown) { el.classList.remove('hidden'); shown = true; }
    },
  };
}
