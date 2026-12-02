// Durlan fork: the look. Image-based light from a sky environment (cars, glass and wet-looking roofs reflect the
// sky instead of black), a gradient sky dome with a sun glow behind the far mountains, and soft contact shadows
// along the foot of every wall (cheap ambient occlusion baked into one ground mesh).
import * as THREE from 'three';

// ---------- environment: a small sky scene baked into a PMREM cube once; its strength follows the daylight
export function skyEnvironment(renderer, scene) {
  const env = new THREE.Scene();
  const g = new THREE.SphereGeometry(10, 32, 16), col = [];
  const top = new THREE.Color('#5f9fe0'), hor = new THREE.Color('#dfe9f2'), gnd = new THREE.Color('#6b6656');
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 10, c = y > 0 ? hor.clone().lerp(top, Math.pow(y, 0.6)) : hor.clone().lerp(gnd, Math.min(1, -y * 3));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  env.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // a bright sun patch so glossy things get a highlight
  const s = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.6, 4.8) }));
  s.position.set(5, 6.5, 3); env.add(s);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.02).texture; pm.dispose();
  scene.environment = tex; scene.environmentIntensity = 0.6;
  return { tex, set(day) { scene.environmentIntensity = 0.08 + 0.5 * day; } };
}

// ---------- sky dome for the far pass: zenith → horizon gradient and a glow around the sun
export function skyDome(farScene) {
  const u = {
    top: { value: new THREE.Color('#3d7fd0') }, hor: { value: new THREE.Color('#a8c8e8') },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color('#fff2dc') }, sunK: { value: 1 },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float sunK; varying vec3 vDir;
      void main(){ float y = max(vDir.y, 0.0); vec3 c = mix(hor, top, pow(y, 0.55));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
        c += sunCol * (pow(s, 8.0) * 0.35 + pow(s, 90.0) * 0.6) * sunK;
        c = mix(c, hor * 0.92, smoothstep(0.0, -0.08, vDir.y));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(85000, 48, 24), m);
  mesh.frustumCulled = false; mesh.renderOrder = -10; farScene.add(mesh);
  return {
    mesh,
    // sky: the colour the game already uses for the horizon/fog; the zenith is a deeper version of it
    set(sky, sunDir, sunColor, day, camPos) {
      u.hor.value.copy(sky);
      u.top.value.copy(sky).multiplyScalar(0.62).lerp(new THREE.Color('#1f5fb8'), 0.35 * day);
      u.sunDir.value.copy(sunDir); u.sunCol.value.copy(sunColor); u.sunK.value = Math.max(0, Math.min(1, sunDir.y * 4 + 0.4));
      if (camPos) mesh.position.copy(camPos);
    },
  };
}

// ---------- contact shadows: a dark band on the ground along the outside of every building wall
export function contactShadows(data, H, inB) {
  const pos = [], col = [];
  const W = 1.8, A = 0.42;
  for (const b of data.buildings) {
    const p = b.p; if (!p || p.length < 3) continue;
    if (inB && !inB(p[0])) continue;
    let area = 0; for (let i = 0; i < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length]; area += x0 * z1 - x1 * z0; }
    const s = area > 0 ? 1 : -1, a = A * (b.k === 'o' ? 0.7 : 1), w = W * (b.l >= 4 ? 1.6 : 1);
    for (let i = 0; i < p.length; i++) {
      const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length], dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < 0.4) continue;
      const nx = -dz / L * s * -1, nz = dx / L * s * -1; // outward
      const ox0 = x0 + nx * w, oz0 = z0 + nz * w, ox1 = x1 + nx * w, oz1 = z1 + nz * w;
      const y = (x, z) => H(x, z) + 0.09;
      const v = [[x0, y(x0, z0), z0, a], [x1, y(x1, z1), z1, a], [ox1, y(ox1, oz1), oz1, 0], [ox0, y(ox0, oz0), oz0, 0]];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(v[k][0], v[k][1], v[k][2]); col.push(0, 0, 0, v[k][3]); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.computeBoundingSphere();
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 1;
  return mesh;
}

// ---------- weathering: soft dirt patches and streaks on walls, grime near the ground; asphalt mottling on roads
// Cheap value noise in world space, injected after the material's map/colour; no textures, no UVs needed.
const NOISE = `
float wHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wHash(i), wHash(i + vec3(1,0,0)), f.x), mix(wHash(i + vec3(0,1,0)), wHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wHash(i + vec3(0,0,1)), wHash(i + vec3(1,0,1)), f.x), mix(wHash(i + vec3(0,1,1)), wHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
export function weather(mat, kind = 'wall') {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWxP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWxP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    const body = kind === 'road'
      ? `float n1 = wNoise(vWxP * 0.35), n2 = wNoise(vWxP * 2.7), n3 = wNoise(vWxP * 0.06);
         diffuseColor.rgb *= 0.86 + 0.16 * n1 + 0.08 * n2 - 0.1 * smoothstep(0.72, 0.8, n3);`
      : `float n1 = wNoise(vWxP * vec3(0.45, 0.12, 0.45)), n2 = wNoise(vWxP * 1.9), streak = wNoise(vec3(vWxP.x * 1.3, vWxP.y * 0.08, vWxP.z * 1.3));
         float k = 0.9 + 0.1 * n1 + 0.05 * n2 - 0.08 * smoothstep(0.55, 0.9, streak);
         diffuseColor.rgb *= k;`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWxP;' + NOISE)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + body);
  };
  mat.customProgramCacheKey = () => 'weather-' + kind;
  return mat;
}
