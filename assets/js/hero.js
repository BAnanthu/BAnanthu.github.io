/*
  Hero: an "embedding space".
  Thousands of points (documents) start as noise, settle into semantic clusters,
  and a query point keeps retrieving its nearest neighbours — the core of RAG.
*/
import * as THREE from "three";

const canvas = document.getElementById("hero-canvas");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(1997);
const gauss = () => {
  let u = 0, v = 0;
  while (!u) u = rand();
  while (!v) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

try {
  init();
} catch (err) {
  console.warn("WebGL hero disabled:", err);
}

function init() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
  camera.position.set(0, 0, 15);

  const group = new THREE.Group();
  scene.add(group);

  const small = window.innerWidth < 760;
  const N = small ? 1500 : 2800;
  const CLUSTERS = 10;

  // Cluster centres on a Fibonacci sphere
  const centres = [];
  for (let i = 0; i < CLUSTERS; i++) {
    const y = 1 - (i / (CLUSTERS - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = Math.PI * (3 - Math.sqrt(5)) * i;
    const R = 4.1 + rand() * 0.9;
    centres.push(new THREE.Vector3(Math.cos(th) * r * R, y * R * 0.85, Math.sin(th) * r * R));
  }

  const palette = {
    gold: new THREE.Color("#d6b37a"),
    gold2: new THREE.Color("#f3dcaa"),
    ivory: new THREE.Color("#ece7dd"),
    blue: new THREE.Color("#8fb3d9"),
  };
  const clusterColor = (c) => (c === 2 || c === 7 ? palette.blue : c % 3 === 0 ? palette.gold2 : palette.gold);

  const target = new Float32Array(N * 3);
  const start = new Float32Array(N * 3);
  const colors = new Float32Array(N * 3);
  const sizes = new Float32Array(N);
  const seeds = new Float32Array(N);
  const delays = new Float32Array(N);
  const highlight = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    const noise = rand() < 0.14;
    const c = Math.floor(rand() * CLUSTERS);
    let x, y, z;
    if (noise) {
      const R = 6 + rand() * 3.5, th = rand() * Math.PI * 2, ph = Math.acos(2 * rand() - 1);
      x = R * Math.sin(ph) * Math.cos(th); y = R * Math.cos(ph) * 0.7; z = R * Math.sin(ph) * Math.sin(th);
    } else {
      const s = 0.42 + rand() * 0.35;
      x = centres[c].x + gauss() * s; y = centres[c].y + gauss() * s; z = centres[c].z + gauss() * s;
    }
    target.set([x, y, z], i * 3);
    start.set([(rand() - 0.5) * 40, (rand() - 0.5) * 26, (rand() - 0.5) * 30], i * 3);
    const col = noise ? palette.ivory : clusterColor(c);
    const k = noise ? 0.45 : 0.75 + rand() * 0.25;
    colors.set([col.r * k, col.g * k, col.b * k], i * 3);
    sizes[i] = noise ? 0.6 + rand() * 0.6 : 0.8 + rand() * 1.4;
    seeds[i] = rand();
    delays[i] = rand();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(target, 3));
  geo.setAttribute("aStart", new THREE.BufferAttribute(start, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute("aDelay", new THREE.BufferAttribute(delays, 1));
  const hlAttr = new THREE.BufferAttribute(highlight, 1);
  hlAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aHighlight", hlAttr);

  const uniforms = {
    uTime: { value: 0 },
    uProgress: { value: reduced ? 1 : 0 },
    uPixelRatio: { value: dpr },
    uPulse: { value: 0 },
  };

  const pointsMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime, uProgress, uPixelRatio, uPulse;
      attribute vec3 aStart, aColor;
      attribute float aSize, aSeed, aDelay, aHighlight;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float p = clamp((uProgress - aDelay * 0.45) / 0.55, 0.0, 1.0);
        p = 1.0 - pow(1.0 - p, 3.0);
        vec3 pos = mix(aStart, position, p);
        float t = uTime * 0.55 + aSeed * 6.2831;
        pos += vec3(sin(t), cos(t * 0.8 + 1.3), sin(t * 0.6 + 2.1)) * 0.07;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float hl = aHighlight * uPulse;
        gl_PointSize = (aSize + hl * 2.6) * uPixelRatio * (52.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
        vColor = mix(aColor, vec3(1.0, 0.93, 0.78), hl);
        vAlpha = (0.35 + 0.65 * p) * smoothstep(32.0, 8.0, -mv.z) + hl * 0.6;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        a = pow(a, 1.6) + smoothstep(0.12, 0.0, d) * 0.6;
        gl_FragColor = vec4(vColor * a, a * vAlpha);
      }
    `,
  });
  const points = new THREE.Points(geo, pointsMat);
  group.add(points);

  // Faint constellation edges inside clusters (nearest neighbour graph on a subset)
  const edgeVerts = [];
  const SUB = small ? 260 : 520;
  for (let i = 0; i < SUB; i++) {
    const a = Math.floor(rand() * N);
    let best = -1, bd = 0.62 * 0.62, second = -1, sd = bd;
    const ax = target[a * 3], ay = target[a * 3 + 1], az = target[a * 3 + 2];
    for (let j = 0; j < N; j++) {
      if (j === a) continue;
      const dx = target[j * 3] - ax, dy = target[j * 3 + 1] - ay, dz = target[j * 3 + 2] - az;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < bd) { second = best; sd = bd; best = j; bd = d; }
      else if (d < sd) { second = j; sd = d; }
    }
    for (const b of [best, second]) {
      if (b < 0) continue;
      edgeVerts.push(ax, ay, az, target[b * 3], target[b * 3 + 1], target[b * 3 + 2]);
    }
  }
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute("position", new THREE.Float32BufferAttribute(edgeVerts, 3));
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xd6b37a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  group.add(new THREE.LineSegments(edgeGeo, edgeMat));

  // Query + retrieval lines
  const K = 9;
  const qPos = new THREE.Vector3();
  const qGeo = new THREE.BufferGeometry();
  qGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3));
  const qMat = new THREE.PointsMaterial({ size: 0.42, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    map: makeGlowTexture() });
  const qPoint = new THREE.Points(qGeo, qMat);
  group.add(qPoint);

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(K * 6), 3));
  const lineMat = new THREE.LineBasicMaterial({ color: 0xf3dcaa, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  group.add(new THREE.LineSegments(lineGeo, lineMat));

  let neighbours = [];
  function newQuery() {
    neighbours.forEach((i) => (highlight[i] = 0));
    const c = centres[Math.floor(rand() * CLUSTERS)];
    qPos.set(c.x + gauss() * 0.9, c.y + gauss() * 0.9, c.z + gauss() * 0.9).multiplyScalar(1.12);
    qGeo.attributes.position.array.set([qPos.x, qPos.y, qPos.z]);
    qGeo.attributes.position.needsUpdate = true;
    // brute-force k-NN (fine at this size)
    const best = [];
    for (let j = 0; j < N; j++) {
      const dx = target[j * 3] - qPos.x, dy = target[j * 3 + 1] - qPos.y, dz = target[j * 3 + 2] - qPos.z;
      const d = dx * dx + dy * dy + dz * dz;
      if (best.length < K) { best.push([d, j]); best.sort((a, b) => a[0] - b[0]); }
      else if (d < best[K - 1][0]) { best[K - 1] = [d, j]; best.sort((a, b) => a[0] - b[0]); }
    }
    neighbours = best.map((b) => b[1]);
    const arr = lineGeo.attributes.position.array;
    neighbours.forEach((j, n) => {
      arr.set([qPos.x, qPos.y, qPos.z, target[j * 3], target[j * 3 + 1], target[j * 3 + 2]], n * 6);
      highlight[j] = 1;
    });
    lineGeo.attributes.position.needsUpdate = true;
    hlAttr.needsUpdate = true;
  }

  // Layout: sit right of the headline on wide screens
  function layout() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const wide = w / h > 1.15;
    group.position.set(wide ? 4.6 : 0, wide ? 0 : 1.2, 0);
    group.scale.setScalar(wide ? 1 : 0.78);
  }
  layout();
  addEventListener("resize", layout);

  // Pointer parallax
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener("pointermove", (e) => {
    pointer.tx = (e.clientX / innerWidth - 0.5) * 2;
    pointer.ty = (e.clientY / innerHeight - 0.5) * 2;
  }, { passive: true });

  // Only render while the hero is on screen
  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);

  const clock = new THREE.Clock();
  let qClock = 2.2, qPhase = 0; // retrieval cycle

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    uniforms.uTime.value = t;

    if (uniforms.uProgress.value < 1) uniforms.uProgress.value = Math.min(1, uniforms.uProgress.value + dt / 3.2);
    edgeMat.opacity = Math.max(0, (uniforms.uProgress.value - 0.75) * 4) * 0.09;

    // retrieval: fade in -> hold -> fade out -> new query
    if (uniforms.uProgress.value >= 1) {
      qClock += dt;
      if (qClock > 3.4) { qClock = 0; newQuery(); }
      qPhase = qClock < 0.7 ? qClock / 0.7 : qClock < 2.6 ? 1 : Math.max(0, 1 - (qClock - 2.6) / 0.8);
      const e = qPhase * qPhase * (3 - 2 * qPhase);
      lineMat.opacity = e * 0.55;
      qMat.opacity = e;
      uniforms.uPulse.value = e;
    }

    pointer.x += (pointer.tx - pointer.x) * 0.04;
    pointer.y += (pointer.ty - pointer.y) * 0.04;
    group.rotation.y = t * 0.06 + pointer.x * 0.25;
    group.rotation.x = 0.18 + pointer.y * 0.12;

    // fade out as the hero scrolls away
    const s = Math.min(1, window.scrollY / (innerHeight * 0.9));
    canvas.style.opacity = String(1 - s * 0.85);
    camera.position.z = 15 + s * 3;

    renderer.render(scene, camera);
  }

  if (reduced) {
    frame();
    addEventListener("resize", () => frame());
    return;
  }
  renderer.setAnimationLoop(() => { if (visible) frame(); });
}

function makeGlowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(200,225,255,.8)");
  grd.addColorStop(1, "rgba(143,179,217,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
