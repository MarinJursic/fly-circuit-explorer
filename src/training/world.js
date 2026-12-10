import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { makeHabitat } from "./habitat-world.js";
import { baitNames, obstacles, movableRocks, tapDuration } from "./roam.js";
import { bindHabitatGestures } from "./habitat-gestures.js";

export const arenaRadius = 3.84;
export const roost = [0, 1.12];
const up = new THREE.Vector3(0, 1, 0);
const placePlane = new THREE.Plane(up, 0);
const earth = 0xd8dbdf;
const accent = 0xd49a5b;
const light = 0xf1eddf;
const tau = Math.PI * 2;

function material(color, roughness = .68, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function mesh(parent, geometry, surface, x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(geometry, surface);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

function sphere(parent, x, y, z, dimensions, surface, resolution = 24) {
  const part = mesh(parent, new THREE.SphereGeometry(1, resolution, 16), surface, x, y, z);
  part.scale.set(...dimensions);
  return part;
}

function tube(parent, points, width, surface, segments = 22) {
  const path = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  return mesh(parent, new THREE.TubeGeometry(path, segments, width, 6), surface);
}

function plate(parent, top, bottom, height, surface, y) {
  return mesh(parent, new THREE.CylinderGeometry(top, bottom, height, 128), surface, 0, y);
}

function ring(parent, radius, width, surface, y) {
  const item = mesh(parent, new THREE.RingGeometry(radius - width, radius, 128), surface, 0, y);
  item.rotation.x = -Math.PI / 2;
  return item;
}

function paintWorld(scene) {
  plate(scene, 4.12, 4.00, .14, material(0x535960), -.425).castShadow = true;
  plate(scene, 4.17, 4.10, .23, material(0x9ba0a7), -.267).castShadow = true;
  plate(scene, 4.19, 4.17, .086, material(0xcdd1d6, .44, .12), -.112);
  plate(scene, 4.11, 4.17, .065, material(0xa5aab1, .55), -.056);
  plate(scene, 4.03, 4.03, .04, material(earth), -.022).receiveShadow = true;
  const lines = new THREE.MeshBasicMaterial({ color: 0x858d97, transparent: true, opacity: .44 });
  ring(scene, 3.96, .013, lines, .001);
  ring(scene, 3.73, .013, lines, .002);
  const etched = new THREE.MeshBasicMaterial({ color: 0xf6f7fa, transparent: true, opacity: .74 });
  const marks = new THREE.BoxGeometry(.012, .003, .064);
  for (let i = 0; i < 96; i++) {
    const angle = i * tau / 96;
    const mark = mesh(scene, marks, etched, Math.sin(angle) * 3.84, .004, Math.cos(angle) * 3.84);
    mark.rotation.y = angle;
    mark.scale.z = i % 8 ? 1 : 1.9;
  }
  const axes = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-3.59, .003, 0), new THREE.Vector3(3.59, .003, 0),
    new THREE.Vector3(0, .003, -3.59), new THREE.Vector3(0, .003, 3.59),
  ]);
  scene.add(new THREE.LineSegments(axes, new THREE.LineBasicMaterial({
    color: 0xf8f8fa, transparent: true, opacity: .39,
  })));
  ring(scene, .43, .013, etched, .002);
}

function wingGeometry(side) {
  const outline = [[0, 0], [.35, -.15], [.79, -.09], [1.01, .10], [1.02, .29], [.86, .47], [.56, .48], [.21, .29]];
  const shape = new THREE.Shape();
  shape.moveTo(...outline[0]);
  for (const point of outline.slice(1)) shape.lineTo(...point);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape, 22);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const [x, z] = [points.getX(i), points.getY(i)];
    points.setXYZ(i, side * x, .18 * x, z + .59 * x);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function makeFly(scene) {
  const fly = new THREE.Group();
  const legs = [];
  fly.userData.legs = legs;
  scene.add(fly);
  const bark = material(0x594029, .6);
  const thorax = material(0x846650, .46);
  const abdomen = material(0x936f50, .47);
  const band = material(0x3c2b22, .58);
  const eye = material(0x754639, .37, .1);
  const black = material(0x302721, .75);
  const hair = material(0x513b28, .81);
  sphere(fly, 0, .36, 0, [.30, .30, .36], thorax);
  sphere(fly, 0, .326, .42, [.257, .23, .42], abdomen);
  for (const [depth, width, height] of [[.25, .237, .216], [.40, .26, .232], [.55, .247, .218], [.68, .21, .182], [.77, .147, .125]]) {
    sphere(fly, 0, .326, depth, [width, height, .028], band);
  }
  sphere(fly, 0, .39, -.36, [.245, .239, .216], bark);
  for (const side of [-1, 1]) {
    const compound = mesh(fly, new THREE.IcosahedronGeometry(1, 3), eye, side * .161, .423, -.407);
    compound.scale.set(.133, .18, .16);
    compound.rotation.z = side * -.31;
    const wing = new THREE.Group();
    wing.position.set(.13 * side, .519, -.033);
    fly.add(wing);
    mesh(wing, wingGeometry(side), new THREE.MeshPhysicalMaterial({
      color: 0xebe9e8, side: THREE.DoubleSide, roughness: .34, metalness: .07,
      transparent: true, opacity: .7, depthWrite: false,
    })).renderOrder = 2;
    const vein = material(0x7e7772, .85);
    for (const line of [
      [[0, 0], [.35, -.13], [.79, -.08], [1, .10], [1.01, .29], [.86, .455], [.55, .462], [.20, .274], [0, 0]],
      [[.02, 0], [.31, .035], [.68, .121], [1, .12]],
      [[.05, .025], [.38, .14], [.68, .24], [.86, .45]],
      [[.29, .046], [.45, .043], [.65, -.095]],
    ]) tube(wing, line.map(([x, z]) => [x * side, x * .18 + .004, z + .59 * x]), .007, vein, 30).renderOrder = 3;
    for (const [index, root] of [-.21, .01, .23].entries()) {
      const kneeZ = root + (index - 1) * .20;
      const footZ = kneeZ + (index - 1) * .26;
      const kneeX = index === 1 ? .57 : .49;
      const leg = new THREE.Group();
      fly.add(leg);
      legs.push(leg);
      tube(leg, [[.175 * side, .30, root], [side * .34, .235, root], [side * kneeX, .236, kneeZ],
        [side * (kneeX + .16), .021, footZ]], .023, bark, 16);
      tube(leg, [[side * kneeX, .236, kneeZ], [side * (kneeX + .16), .021, footZ],
        [side * (kneeX + .28), .021, footZ + (index === 0 ? -.07 : .08)]], .013, black, 16);
      for (let i = 0; i < 5; i++) {
        const z = root * 1.12 + i * .027;
        const x = (.166 + i * .012) * side;
        tube(fly, [[x, .55 - i * .011, z], [x + .047 * side, .64, z + .015]], .004, hair, 2);
      }
    }
    tube(fly, [[.061 * side, .425, -.545], [.109 * side, .53, -.664], [.155 * side, .565, -.727]], .014, black, 11);
    sphere(fly, .15 * side, .566, -.722, [.027, .024, .031], bark, 12);
  }
  const feetShadow = mesh(fly, new THREE.CircleGeometry(.77, 36), new THREE.MeshBasicMaterial({
    color: 0x544e38, transparent: true, opacity: .10, depthWrite: false,
  }), 0, .01, .12);
  feetShadow.rotation.x = -Math.PI / 2;
  feetShadow.scale.set(1, .68, 1);
  fly.traverse((node) => {
    if (node.isMesh && !node.material.transparent) node.castShadow = true;
  });
  return fly;
}

function makeDish(scene, index) {
  const group = new THREE.Group();
  scene.add(group);
  const shell = material(0x767d85, .47, .12);
  const scent = material(accent, .47);
  plate(group, .46, .51, .11, shell, .052).castShadow = true;
  plate(group, .47, .46, .044, material(0xf0f0ef, .45, .07), .124);
  plate(group, .365, .365, .009, scent, .149);
  ring(group, .443, .029, shell, .15);
  ring(group, .31, .013, new THREE.MeshBasicMaterial({
    color: light, transparent: true, opacity: .82,
  }), .156);
  const halo = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: .56, depthWrite: false });
  ring(group, .64, .014, halo, .009);
  const mist = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: .63, depthWrite: false });
  const geometry = new THREE.SphereGeometry(.027, 9, 6);
  const particles = Array.from({ length: 19 }, (_, j) => {
    const seed = j * 2.399963;
    const particle = mesh(group, geometry, mist);
    particle.scale.setScalar(.54 + (j % 4) * .21);
    return { particle, seed, j };
  });
  return { group, scent, halo, mist, particles, index };
}

function makeTrack(scene) {
  const marker = new THREE.InstancedMesh(new THREE.CircleGeometry(.032, 12),
    new THREE.MeshBasicMaterial({ color: 0xa6642d, transparent: true, opacity: .82 }), 128);
  marker.count = 0;
  scene.add(marker);
  const dot = new THREE.Object3D();
  dot.rotation.x = -Math.PI / 2;
  marker.frustumCulled = false;
  return {
    show(visible) { marker.visible = visible; },
    clear() { marker.count = 0; },
    point(index, position) {
      dot.position.copy(position);
      dot.position.y = .016;
      dot.updateMatrix();
      marker.setMatrixAt(index, dot.matrix);
      marker.count = index + 1;
      marker.instanceMatrix.needsUpdate = true;
    },
  };
}

export function createWorld(canvas, markers, { onPlace, reducedMotion, direct, habitatScale = .68, gaitScale = 1 }) {
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  // Detect failed shader setup before registering the interactive render loop.
  renderer.debug.onShaderError = () => { throw new Error("The arena requires a working WebGL renderer."); };
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.10;
  const camera = new THREE.OrthographicCamera(-6, 6, 3, -3, .1, 65);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = !reducedMotion;
  controls.minPolarAngle = .015;
  controls.maxPolarAngle = Math.PI * .44;
  controls.minZoom = .7;
  controls.maxZoom = 1.8;
  const target = new THREE.Vector3(0, 0, 0);
  const oblique = new THREE.Vector3(1.0, 9.2, 12.6);
  controls.target.copy(target);
  camera.position.copy(oblique);
  controls.update();

  const ambient = new THREE.HemisphereLight(0xf1f5ff, 0xb7bbc4, 2.2);
  scene.add(ambient);
  const key = new THREE.DirectionalLight(0xfff9f0, 2.45);
  key.position.set(-5.4, 9, -1.8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7.3, right: 7.3, top: 7.3, bottom: -7.3, far: 26 });
  key.shadow.bias = -.0004;
  key.shadow.normalBias = .022;
  key.shadow.radius = 3.5;
  scene.add(key);
  const backdrop = mesh(scene, new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ color: 0x465160, opacity: .22 }), 0, -.54);
  backdrop.rotation.x = -Math.PI / 2;
  backdrop.receiveShadow = true;
  const laboratory = new THREE.Group();
  scene.add(laboratory);
  paintWorld(laboratory);
  const habitat = makeHabitat(scene);
  const fly = makeFly(scene);
  fly.position.set(roost[0], 0, roost[1]);
  fly.rotation.y = -.36;
  const dishes = [makeDish(laboratory, 0), makeDish(laboratory, 1)];
  const track = makeTrack(scene);
  const ray = new THREE.Raycaster();
  const hit = new THREE.Vector3();
  const pickVolume = new THREE.Sphere(new THREE.Vector3(), .48);
  const hoverRing = ring(scene, 1, .02, new THREE.MeshBasicMaterial({
    color: 0xb36a2d, transparent: true, opacity: .8, depthWrite: false,
  }), .035);
  hoverRing.visible = false;
  let highlighted = null;
  const pulse = ring(scene, 1, .035, new THREE.MeshBasicMaterial({
    color: 0xf1c38f, transparent: true, depthWrite: false,
  }), .03);
  pulse.visible = false;
  const projected = new THREE.Vector3();
  let place = false;
  let flight = null;
  let width = 0;
  let height = 0;
  let visible = true;
  let dirty = true;
  let dragStart;
  let isHabitat = false;
  let followFly = false;
  let grabbed = false;
  let topView = false;
  let roamTime = 0;
  let lastTrailPoint;
  const motionTarget = new THREE.Vector3();
  const delta = new THREE.Vector3();
  controls.addEventListener("change", () => { dirty = true; });

  function resize() {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    const aspect = width / height;
    const half = Math.max(3.24, 4.58 / aspect);
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    dirty = true;
  }
  resize();
  renderer.render(scene, camera);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; dirty = true; }).observe(canvas);

  function labelDishes() {
    for (const { group, index } of isHabitat ? habitat.baits : dishes) {
      const marker = markers[index];
      marker.hidden = !group.visible;
      if (!group.visible) continue;
      projected.set(group.position.x, .37, group.position.z).project(camera);
      const x = (projected.x / 2 + .5) * width;
      const y = (.5 - projected.y / 2) * height;
      marker.hidden = x < 12 || x > width - 12 || y < 15 || y > height - 15;
      marker.style.transform = "translate(" + x + "px," + y + "px) translate(-50%,-100%)";
    }
  }

  function flyAlong(now) {
    const step = Math.min(1, (now - flight.start) / 1180);
    const direction = flight.path.getTangent(step);
    fly.position.copy(flight.path.getPoint(step));
    fly.position.y = Math.sin(step * Math.PI) * .18;
    fly.rotation.y = Math.atan2(-direction.x, -direction.z);
    const dots = Math.floor(step * 21);
    for (let i = flight.dots; i < dots; i++) track.point(i, flight.path.getPoint(i / 21));
    flight.dots = dots;
    if (step === 1) {
      const { resolve } = flight;
      flight = null;
      resolve();
    }
  }

  renderer.setAnimationLoop((now) => {
    if (flight) flyAlong(now);
    if (!visible || document.hidden || (reducedMotion && !dirty)) return;
    if (isHabitat) {
      if (followFly && !grabbed) {
        motionTarget.set(fly.position.x, 0, fly.position.z);
        delta.copy(motionTarget).sub(controls.target).multiplyScalar(reducedMotion ? 1 : .16);
        if (delta.lengthSq() > .0000002) {
          controls.target.add(delta);
          camera.position.add(delta);
          dirty = true;
        }
      }
      controls.update();
      if (!dirty) return;
      habitat.particlesAt(roamTime);
    } else if (!reducedMotion) {
      for (const { particles } of dishes) {
        for (const { particle, seed, j } of particles) {
          const t = (now * .00029 + j / particles.length) % 1;
          const radius = .08 + t * .34;
          particle.position.set(Math.sin(seed + t) * radius, .18 + t * .74, Math.cos(seed + t) * radius);
          particle.visible = t < .92;
        }
      }
    }
    if (!isHabitat) controls.update();
    renderer.render(scene, camera);
    labelDishes();
    dirty = false;
  });

  function rayAt(x, y) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera({
      x: (x - box.left) / box.width * 2 - 1,
      y: 1 - (y - box.top) / box.height * 2,
    }, camera);
  }

  function groundAt(x, y) {
    rayAt(x, y);
    return ray.ray.intersectPlane(placePlane, hit) ? [hit.x, hit.z] : null;
  }

  function objectAt(x, y) {
    rayAt(x, y);
    pickVolume.radius = .48;
    for (const { group, index } of habitat.baits) {
      if (!group.visible) continue;
      pickVolume.center.set(group.position.x, .22, group.position.z);
      if (ray.ray.intersectsSphere(pickVolume)) return index;
    }
    for (const { group, index, radius } of habitat.rocks) {
      pickVolume.radius = radius * 1.05;
      pickVolume.center.set(group.position.x, radius * .29, group.position.z);
      if (ray.ray.intersectsSphere(pickVolume)) return baitNames.length + index;
    }
    return null;
  }

  function showHighlight() {
    const rock = highlighted >= baitNames.length && habitat.rocks.find(({ index }) => index === highlighted - baitNames.length);
    const target = rock || habitat.baits[highlighted];
    hoverRing.visible = Boolean(isHabitat && target && target.group.visible);
    if (hoverRing.visible) {
      hoverRing.position.set(target.group.position.x, .039, target.group.position.z);
      hoverRing.scale.setScalar(rock ? rock.radius * 1.18 : .58);
    }
  }

  bindHabitatGestures(canvas, markers, { direct, groundAt, objectAt });

  canvas.addEventListener("pointerdown", (event) => {
    if (place) dragStart = [event.clientX, event.clientY];
  });
  canvas.addEventListener("pointerup", (event) => {
    if (!place || !dragStart
      || Math.hypot(event.clientX - dragStart[0], event.clientY - dragStart[1]) > 9) return;
    const point = groundAt(event.clientX, event.clientY);
    if (point) onPlace(point);
  });

  function lighting(shade = false) {
    ambient.intensity = shade ? 1.18 : isHabitat ? 2.08 : 2.2;
    ambient.color.setHex(shade ? 0xb4c9f5 : 0xf1f5ff);
    key.intensity = shade ? .86 : isHabitat ? 2.55 : 2.45;
    key.color.setHex(shade ? 0xc9d8f6 : 0xfff9f0);
  }

  function orientCamera() {
    controls.target.set(followFly ? fly.position.x : 0, 0, followFly ? fly.position.z : 0);
    camera.position.copy(topView ? new THREE.Vector3(0, 15, .235) : oblique).add(controls.target);
    camera.zoom = followFly ? 1.58 : topView ? .83 : 1;
    camera.updateProjectionMatrix();
    controls.update();
    dirty = true;
  }

  return {
    mode: "webgl",
    habitatMode(active) {
      isHabitat = active;
      laboratory.visible = !active;
      habitat.group.visible = active;
      controls.enablePan = active;
      fly.scale.setScalar(active ? habitatScale : 1);
      followFly = false;
      grabbed = false;
      topView = false;
      pulse.visible = false;
      highlighted = null;
      hoverRing.visible = false;
      orientCamera();
      track.clear();
      track.show(true);
      lastTrailPoint = null;
      lighting();
    },
    updateHabitat(settings) {
      habitat.update(settings);
      showHighlight();
      lighting(settings.shade);
      track.show(settings.trail);
      for (let i = 0; i < markers.length; i++) markers[i].classList.toggle("preferred", i === 0);
      dirty = true;
    },
    wind(value) {
      habitat.setWind(value);
    },
    roamFrame(state) {
      roamTime = state.time;
      const gait = roamTime * 28 * gaitScale;
      pulse.visible = state.tap !== null;
      if (state.tap) {
        const age = Math.max(0, Math.min(1, (roamTime - state.tap.time) / tapDuration));
        pulse.position.set(state.tap.x, .046, state.tap.z);
        pulse.scale.setScalar(reducedMotion ? .33 : .17 + age * .93);
        pulse.material.opacity = .94 * (1 - age);
      }
      fly.position.set(state.x, state.contact < 0 && !reducedMotion ? Math.abs(Math.sin(gait)) * .012 : 0, state.z);
      fly.rotation.y = Math.atan2(-Math.cos(state.heading), -Math.sin(state.heading));
      for (const [i, leg] of fly.userData.legs.entries()) {
        leg.rotation.y = state.contact < 0 && !reducedMotion ? Math.sin(gait + (i % 2) * Math.PI) * .095 : 0;
      }
      const last = state.trail.at(-1);
      if (last !== lastTrailPoint) {
        for (const [i, [x, z]] of state.trail.entries()) track.point(i, projected.set(x, .033, z));
        if (state.trail.length < 2) track.clear();
        lastTrailPoint = last;
      }
      dirty = true;
    },
    follow(active) { followFly = active; orientCamera(); },
    grab(active) { grabbed = active; dirty = true; },
    highlight(index) {
      if (highlighted === index) return;
      highlighted = index;
      showHighlight();
      dirty = true;
    },
    update(positions, enabled, chances, selected) {
      for (const { group, scent, halo, mist, particles, index } of dishes) {
        group.position.set(positions[index][0], 0, positions[index][1]);
        group.visible = enabled[index];
        const high = chances[index] > .5;
        scent.color.setHex(high ? accent : 0xa2a8b0);
        halo.color.setHex(high || selected === index ? accent : 0xa7adb7);
        halo.opacity = selected === index ? 1 : .53;
        mist.color.setHex(high ? accent : 0xadb5bd);
        if (reducedMotion) {
          for (const { particle, seed, j } of particles) {
            particle.position.set(Math.sin(seed) * .22, .2 + j * .032, Math.cos(seed) * .22);
          }
        }
        markers[index].classList.toggle("preferred", high);
      }
      dirty = true;
    },
    place(active) {
      place = active;
      controls.enabled = !active;
    },
    top(active) { topView = active; orientCamera(); },
    reset() {
      if (flight) flight.resolve();
      flight = null;
      fly.position.set(roost[0], 0, roost[1]);
      fly.rotation.y = -.36;
      for (const leg of fly.userData.legs) leg.rotation.y = 0;
      track.clear();
      dirty = true;
    },
    travel(to) {
      track.clear();
      const direction = new THREE.Vector3(to[0], 0, to[1]).sub(new THREE.Vector3(roost[0], 0, roost[1]));
      if (direction.lengthSq() < .05) direction.set(0, 0, -1);
      const stop = direction.clone().normalize().multiplyScalar(-.79)
        .add(new THREE.Vector3(to[0], 0, to[1]));
      const origin = new THREE.Vector3(roost[0], 0, roost[1]);
      const bend = origin.clone().lerp(stop, .47);
      bend.x += to[0] > 0 ? -.43 : .43;
      const path = new THREE.CatmullRomCurve3([origin, bend, stop]);
      if (reducedMotion) {
        fly.position.copy(stop);
        const heading = path.getTangent(1);
        fly.rotation.y = Math.atan2(-heading.x, -heading.z);
        for (let i = 0; i < 21; i++) track.point(i, path.getPoint(i / 21));
        dirty = true;
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        flight = { start: performance.now(), path, dots: 0, resolve };
      });
    },
  };
}

export function flatWorld(canvas, markers, { onPlace, direct, habitatScale = .68 }) {
  // A separate canvas is needed when the browser refused a WebGL context.
  const fallback = canvas.cloneNode();
  canvas.replaceWith(fallback);
  fallback.setAttribute("aria-label", "2D scent arena");
  const ctx = fallback.getContext("2d");
  let spots = [roost, roost];
  let visible = [true, true];
  let chances = [.8, .2];
  let size = 0;
  let point = roost;
  let canPlace = false;
  let habitat = false;
  let setting = {};
  let trail = [];
  let heading = 0;
  let pulse = null;
  let time = 0;
  function draw() {
    const width = fallback.clientWidth;
    const height = fallback.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fallback.width = width * dpr;
    fallback.height = height * dpr;
    size = Math.min(width, height) * .107;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const drawCircle = (x, y, radius, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, tau);
      ctx.fill();
    };
    drawCircle(width / 2, height / 2, 4.18 * size, habitat ? "#82765f" : "#a0a6ae");
    drawCircle(width / 2, height / 2, 4 * size, habitat ? (setting.shade ? "#a2a795" : "#cbbc9d") : "#dddfe2");
    if (habitat) {
      for (const [x, z, radius] of setting.obstacles ?? obstacles) {
        drawCircle(width / 2 + x * size, height / 2 + z * size, radius * size, "#818676");
        drawCircle(width / 2 + (x - radius * .22) * size, height / 2 + (z - radius * .22) * size,
          radius * .42 * size, "#a2aa8b");
      }
      if (setting.trail) for (const [x, z] of trail) drawCircle(width / 2 + x * size, height / 2 + z * size, .027 * size, "#9d663b");
      if (pulse) {
        const age = Math.max(0, Math.min(1, (time - pulse.time) / tapDuration));
        ctx.beginPath();
        ctx.arc(width / 2 + pulse.x * size, height / 2 + pulse.z * size, (.2 + age * .9) * size, 0, tau);
        ctx.strokeStyle = `rgba(147,92,42,${1 - age})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    for (let i = 0; i < spots.length; i++) {
      const [x, z] = spots[i];
      const px = width / 2 + x * size;
      const py = height / 2 + z * size;
      markers[i].hidden = !visible[i];
      markers[i].classList.toggle("preferred", chances[i] > .5);
      if (!visible[i]) continue;
      if (habitat && setting.plume) {
        ctx.fillStyle = "#b7773c38";
        ctx.beginPath();
        ctx.ellipse(px + setting.wind * .51 * size, py, (.63 + .47 * Math.abs(setting.wind)) * size, .47 * size, 0, 0, tau);
        ctx.fill();
      }
      drawCircle(px, py, .48 * size, habitat ? "#d1b491" : "#f7f7f8");
      drawCircle(px, py, .38 * size, chances[i] > .5 ? "#bd7a2c" : habitat ? "#bbae8e" : "#a0a6ae");
      markers[i].style.transform = "translate(" + px + "px," + (py - 3) + "px) translate(-50%,-100%)";
    }
    const [x, z] = point;
    const px = width / 2 + x * size;
    const py = height / 2 + z * size;
    ctx.save();
    ctx.translate(px, py);
    if (habitat) { ctx.rotate(heading + Math.PI / 2); ctx.scale(habitatScale, habitatScale); }
    ctx.fillStyle = "#f2f1f0";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * size * .29, size * .12, size * .20, size * .44, -side * .55, 0, tau);
      ctx.fill();
    }
    drawCircle(0, 0, .17 * size, "#61472d");
    drawCircle(0, -size * .18, .105 * size, "#784432");
    ctx.restore();
  }
  function groundAt(x, y) {
    const box = fallback.getBoundingClientRect();
    return [(x - box.left - box.width / 2) / size, (y - box.top - box.height / 2) / size];
  }
  bindHabitatGestures(fallback, markers, {
    direct, groundAt,
    objectAt(x, y) {
      const [gx, gz] = groundAt(x, y);
      const index = spots.findIndex(([sx, sz], i) => visible[i] && Math.hypot(gx - sx, gz - sz) < .51);
      if (index >= 0) return index;
      for (const { index: rock } of movableRocks) {
        const [rx, rz, radius] = (setting.obstacles ?? obstacles)[rock];
        if (Math.hypot(gx - rx, gz - rz) < radius) return baitNames.length + rock;
      }
      return null;
    },
  });
  fallback.addEventListener("click", (event) => {
    if (canPlace) onPlace(groundAt(event.clientX, event.clientY));
  });
  new ResizeObserver(draw).observe(fallback);
  return {
    mode: "2d",
    habitatMode(active) { habitat = active; },
    updateHabitat(options) {
      setting = options;
      spots = options.positions;
      visible = options.enabled;
      chances = [.8, .2];
      draw();
    },
    roamFrame(state) {
      point = [state.x, state.z]; trail = state.trail; heading = state.heading;
      pulse = state.tap; time = state.time;
      draw();
    },
    wind() {},
    follow() {},
    grab() {},
    highlight() {},
    update(positions, enabled, odds) {
      spots = positions;
      visible = enabled;
      chances = odds;
      draw();
    },
    place(active) { canPlace = active; },
    top() {},
    reset() { point = roost; draw(); },
    travel(to) { point = to; draw(); return Promise.resolve(); },
  };
}
