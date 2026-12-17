// 3D comparison viewer: four views of one test mesh that share one camera.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const BODY_COLOR = 0xa8bad1;
const EDGE_COLOR = 0x212e47;
const CREASE_DEG = 25;      // edges sharper than this are drawn and keep a hard normal
const FOV_DEG = 26;
const SPIN = 0.35;          // turntable speed, rad/s
const RESUME_MS = 4000;     // idle time after a drag before the turntable resumes

const viewer = document.getElementById('viewer');
const fallback = document.getElementById('comparison-static');
const thumbs = Array.from(viewer.querySelectorAll('.thumb'));
const panels = Array.from(viewer.querySelectorAll('.panel')).map((element) => {
  const canvas = element.querySelector('canvas');
  return {
    node: element.dataset.node,
    canvas,
    context: canvas.getContext('2d'),
    cd: element.querySelector('[data-cd-value]'),
    group: null,
  };
});

// View of the paper figure (elevation 22 deg, azimuth -55 deg), in Y-up coordinates.
let azimuth = 0.611;
let polar = 1.186;
let distance = 4;

let renderer;
let current = null;
let dirty = true;
let dragging = false;
let inView = false;
let pointer = { x: 0, y: 0 };
let idleSince = -Infinity;
let lastTime = 0;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.1, 40);
const headlight = new THREE.DirectionalLight(0xffffff, 1.7);
headlight.position.set(-1.2, 1.8, 2.5);
camera.add(headlight);
scene.add(camera, new THREE.HemisphereLight(0xffffff, 0xa3adbb, 2.5));

const bodyMaterial = new THREE.MeshStandardMaterial({
  color: BODY_COLOR,
  roughness: 0.65,
  metalness: 0.05,
  side: THREE.DoubleSide,
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
});
const edgeMaterial = new THREE.LineBasicMaterial({ color: EDGE_COLOR });

const loader = new GLTFLoader();
const models = new Map();

function build(gltf) {
  const groups = {};
  let radius = 0;
  for (const { node } of panels) {
    const { geometry } = gltf.scene.children.find((child) => child.userData.name === node);
    geometry.computeBoundingBox();
    radius = Math.max(radius, geometry.boundingBox.getSize(new THREE.Vector3()).length() / 2);

    const group = new THREE.Group();
    group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, CREASE_DEG), edgeMaterial));
    group.add(new THREE.Mesh(toCreasedNormals(geometry, THREE.MathUtils.degToRad(CREASE_DEG)), bodyMaterial));
    group.visible = false;
    groups[node] = group;
  }
  return { groups, radius };
}

function load(id) {
  if (!models.has(id)) {
    models.set(id, loader.loadAsync(`static/models/${id}.glb`).then(build));
  }
  return models.get(id);
}

async function select(thumb) {
  thumbs.forEach((other) => other.setAttribute('aria-pressed', String(other === thumb)));
  viewer.classList.add('is-loading');
  const model = await load(thumb.dataset.id);
  if (thumb.getAttribute('aria-pressed') !== 'true') return;   // a later click won

  if (current) scene.remove(...Object.values(current.groups));
  scene.add(...Object.values(model.groups));
  current = model;

  // One camera distance for the four views, so the meshes keep their relative size.
  distance = (model.radius / Math.sin(THREE.MathUtils.degToRad(FOV_DEG / 2))) * 1.08;

  const distances = thumb.dataset.cd.split(' ');
  panels.forEach((panel, index) => {
    panel.group = model.groups[panel.node];
    if (panel.cd) panel.cd.textContent = distances[index];
  });
  viewer.classList.remove('is-loading');
  dirty = true;
}

function resize() {
  const size = panels[0].canvas.clientWidth;
  if (!size) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  renderer.setSize(size, size, false);
  const pixels = Math.round(size * ratio);
  for (const { canvas } of panels) {
    canvas.width = pixels;
    canvas.height = pixels;
  }
  dirty = true;
}

function draw() {
  const sin = Math.sin(polar);
  camera.position.set(distance * sin * Math.sin(azimuth), distance * Math.cos(polar), distance * sin * Math.cos(azimuth));
  camera.lookAt(0, 0, 0);

  // One WebGL context renders each view in turn and copies it to that view's canvas.
  for (const panel of panels) {
    for (const other of panels) other.group.visible = other === panel;
    renderer.render(scene, camera);
    const { canvas, context } = panel;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height);
  }
}

function frame(time) {
  const elapsed = Math.min((time - lastTime) / 1000, 0.1);
  lastTime = time;
  if (spins && !dragging && time - idleSince > RESUME_MS) {
    azimuth += SPIN * elapsed;
    dirty = true;
  }
  if (dirty && current) {
    draw();
    dirty = false;
  }
  if (inView) requestAnimationFrame(frame);
}

const spins = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function watchPointer(canvas) {
  canvas.addEventListener('pointerdown', (event) => {
    dragging = true;
    pointer = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    azimuth -= (event.clientX - pointer.x) * 0.01;
    polar = THREE.MathUtils.clamp(polar - (event.clientY - pointer.y) * 0.01, 0.2, Math.PI - 0.2);
    pointer = { x: event.clientX, y: event.clientY };
    dirty = true;
  });
  const release = () => {
    dragging = false;
    idleSince = performance.now();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
}

async function start() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  await select(thumbs[0]);

  // The static figure stays in place unless the first model is ready.
  viewer.hidden = false;
  fallback.hidden = true;

  resize();
  new ResizeObserver(resize).observe(panels[0].canvas);
  panels.forEach(({ canvas }) => watchPointer(canvas));
  thumbs.forEach((thumb) => thumb.addEventListener('click', () => select(thumb).catch(() => {})));

  new IntersectionObserver(([entry]) => {
    const wasInView = inView;
    inView = entry.isIntersecting;
    if (inView && !wasInView) {
      lastTime = performance.now();
      requestAnimationFrame(frame);
    }
  }).observe(viewer);
}

start().catch(() => {});
