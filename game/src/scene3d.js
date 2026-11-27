// The golden-hour sky and light rig: a gradient sky dome with a low sun, warm
// directional light with soft shadows that follow the aircraft, hemisphere fill,
// distance fog, and a field of billboard clouds. ACES tone mapping keeps the
// highlights photographic instead of blown out.

import * as THREE from 'three';
import { WORLD } from './config.js';
import { range } from './random.js';

function makeCloudTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const blobs = [
    [128, 150, 78], [82, 162, 52], [176, 160, 56], [110, 128, 48], [152, 126, 44],
  ];
  for (const [x, y, r] of blobs) {
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(255,250,240,0.92)');
    g.addColorStop(0.55, 'rgba(255,244,228,0.55)');
    g.addColorStop(1, 'rgba(255,244,228,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSkyDome() {
  const geo = new THREE.SphereGeometry(9000, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x2a3f5c) },
      mid: { value: new THREE.Color(0x8fb0cf) },
      horizon: { value: new THREE.Color(0xf2a65e) },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir; varying vec3 vDir;',
      'void main(){',
      '  float h = clamp(vDir.y, -0.08, 1.0);',
      '  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));',
      '  col = mix(col, top, smoothstep(0.18, 0.75, h));',
      '  float sun = pow(max(dot(normalize(vDir), normalize(sunDir)), 0.0), 220.0);',
      '  col += vec3(1.0, 0.82, 0.55) * sun * 1.6;',
      '  float glow = pow(max(dot(normalize(vDir), normalize(sunDir)), 0.0), 6.0);',
      '  col += vec3(1.0, 0.66, 0.34) * glow * 0.22;',
      '  vec2 flatDir = normalize(vDir.xz + vec2(0.0001));',
      '  vec2 flatSun = normalize(sunDir.xz + vec2(0.0001));',
      '  float storm = smoothstep(0.25, -0.7, dot(flatDir, flatSun)) * smoothstep(0.55, 0.04, h);',
      '  col = mix(col, vec3(0.15, 0.16, 0.19), storm * 0.5);',
      '  gl_FragColor = vec4(col, 1.0);',
      '}',
    ].join('\n'),
  });
  return new THREE.Mesh(geo, mat);
}

/** Create renderer, scene, camera and lights. update() keeps sun + shadows on the plane. */
export function createScene(canvas, random) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // Smoothness: cap the pixel ratio (a retina/HiDPI panel at 2x quadruples fragment
  // work for no visible gain at this art style) and keep the shadow map small.
  let pixelRatioCap = 1.5;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd8c9a8, WORLD.fogNear, WORLD.fogFar);
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.5, 12000);

  const sunDir = new THREE.Vector3(
    Math.sin(WORLD.sunAzimuth) * Math.cos(WORLD.sunElevation),
    Math.sin(WORLD.sunElevation),
    Math.cos(WORLD.sunAzimuth) * Math.cos(WORLD.sunElevation),
  ).normalize();

  const sky = buildSkyDome();
  sky.material.uniforms.sunDir.value.copy(sunDir);
  scene.add(sky);

  const sun = new THREE.DirectionalLight(0xffdfae, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -260;
  sun.shadow.camera.right = 260;
  sun.shadow.camera.top = 260;
  sun.shadow.camera.bottom = -260;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 1800;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  scene.add(sun.target);

  const fill = new THREE.HemisphereLight(0xbcd9f2, 0x6b7a52, 1.05);
  scene.add(fill);

  const cloudTex = makeCloudTexture();
  const clouds = new THREE.Group();
  // One shared material for every cloud: fewer programs/state changes, same look.
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.78, depthWrite: false, color: 0xcfc8c2 });
  for (let i = 0; i < WORLD.cloudCount; i++) {
    const sprite = new THREE.Sprite(cloudMat);
    const s = range(random, 260, 620);
    sprite.scale.set(s, s * 0.42, 1);
    sprite.position.set(range(random, -2600, 2600), range(random, WORLD.cloudFloor, WORLD.cloudCeil), range(random, -2600, 2600));
    clouds.add(sprite);
  }
  scene.add(clouds);

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  // Adaptive quality, driven by main.js frame timings: 0 = full, 1/2 = lower
  // pixel ratio, 3 = shadows off. Each step re-applies size so it takes effect.
  let qualityLevel = 0;
  function setQuality(level) {
    if (level === qualityLevel) return;
    qualityLevel = level;
    pixelRatioCap = level === 0 ? 1.5 : level === 1 ? 1.25 : 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
    sun.castShadow = level < 3;
    resize();
  }

  // Afterburner FOV kick: amount 0..1 widens the lens by BOOST.fovKick degrees.
  // Projection updates only when the rounded FOV actually moves.
  const BASE_FOV = 62;
  let appliedFov = BASE_FOV;
  function setFovBoost(amount) {
    const target = BASE_FOV + amount * 6;
    if (Math.abs(target - appliedFov) > 0.05) {
      appliedFov = target;
      camera.fov = target;
      camera.updateProjectionMatrix();
    }
  }

  const focus = new THREE.Vector3();
  function update(planePos) {
    focus.copy(planePos);
    sun.position.copy(focus).addScaledVector(sunDir, 1400);
    sun.target.position.copy(focus);
    sky.position.copy(focus);
  }

  return { renderer, scene, camera, update, setQuality, setFovBoost };
}
