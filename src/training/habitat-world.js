import * as THREE from "three";
import { obstacles, movableRocks } from "./roam.js";

const tau = Math.PI * 2;
const gold = 0xc98b4a;
const groundRadius = 4.12;

function material(color, roughness = .86) {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

function mesh(parent, geometry, surface, x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(geometry, surface);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

function roll(seed) {
  const value = Math.sin(seed * 127.1 + 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function radial(angle) {
  return groundRadius + .12 * Math.sin(angle * 3 + .8) + .08 * Math.cos(angle * 5 - .7)
    + .03 * Math.sin(angle * 9);
}

function ground(parent) {
  const divisions = 112;
  const rings = 23;
  const vertices = [0, -.003, 0];
  const colors = [];
  const faces = [];
  const sand = new THREE.Color(0xc9bb9e);
  const humus = new THREE.Color(0x9b896d);
  const moss = new THREE.Color(0x89946b);
  const color = new THREE.Color();
  const patches = [[-2.6, -1.6, 1.35], [2.4, .94, 1.3], [1.73, -2.25, 1.45], [-3.34, 1.05, .91], [1.44, 2.69, .79]];
  colors.push(...sand.toArray());
  for (let r = 1; r <= rings; r++) {
    for (let side = 0; side < divisions; side++) {
      const index = (r - 1) * divisions + side;
      const angle = side * tau / divisions;
      const radius = radial(angle) * r / rings;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const edge = Math.max(0, (radius - 3.73) * 2.6);
      const elevation = -.008 + .013 * Math.sin(x * 3 + z) * Math.cos(z * 3 - x) - edge * .12;
      const growth = Math.max(...patches.map(([cx, cz, spread]) =>
        Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / spread ** 2)));
      color.copy(sand).lerp(humus, .26 * roll(index) + .24 * edge).lerp(moss, Math.min(.95, growth * (.65 + .49 * roll(index + 12))));
      colors.push(...color.toArray());
      vertices.push(x, elevation, z);
      const now = index + 1;
      const next = index - side + (side + 1) % divisions + 1;
      if (r === 1) faces.push(0, next, now);
      else faces.push(now, now - divisions, next, next, now - divisions, next - divisions);
    }
  }
  const strata = [[0, 0x8c7d67, 1], [-.11, 0xb09d80, 1.007], [-.19, 0x767061, .97], [-.35, 0x4d4a3e, .945]];
  for (let row = 0; row < strata.length; row++) {
    const [y, tone, scale] = strata[row];
    for (let side = 0; side < divisions; side++) {
      const angle = side * tau / divisions;
      const radius = radial(angle) * scale;
      vertices.push(Math.cos(angle) * radius, y - .085 + .025 * Math.sin(angle * 11 + row), Math.sin(angle) * radius);
      color.setHex(tone).multiplyScalar(.69 + roll(side + row * 90) * .34);
      colors.push(...color.toArray());
      const now = 1 + (rings + row) * divisions + side;
      const next = now - side + (side + 1) % divisions;
      faces.push(now, now - divisions, next, next, now - divisions, next - divisions);
    }
  }
  const terrain = new THREE.BufferGeometry();
  terrain.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  terrain.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  terrain.setIndex(faces);
  terrain.computeVertexNormals();
  // Double-sided so the soil strata remain visible on every orbit angle.
  const island = mesh(parent, terrain, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .92, side: THREE.DoubleSide,
  }));
  island.receiveShadow = true;
  island.castShadow = true;

  const litter = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), material(0xffffff), 330);
  const dot = new THREE.Object3D();
  for (let i = 0; i < litter.count; i++) {
    const t = i * 2.399963;
    const distance = Math.sqrt((i + .5) / litter.count) * 3.96;
    const x = Math.cos(t) * distance;
    const z = Math.sin(t) * distance;
    const grit = .014 + .049 * roll(i * 3) ** 2;
    dot.position.set(x, -.011 + grit * .17, z);
    dot.scale.set(grit * 1.4, grit * .43, grit * .84);
    dot.rotation.y = i * .72;
    dot.updateMatrix();
    litter.setMatrixAt(i, dot.matrix);
    litter.setColorAt(i, color.setHex(i % 5 === 0 ? 0x7d8170 : i % 3 === 0 ? 0xd8c6a9 : 0xb3a185));
  }
  litter.instanceMatrix.needsUpdate = true;
  litter.receiveShadow = true;
  parent.add(litter);
}

function rock(parent, x, z, radius, seed, height = .52) {
  const form = new THREE.IcosahedronGeometry(1, 2);
  const positions = form.attributes.position;
  const shades = [];
  const color = new THREE.Color();
  const stone = new THREE.Color(seed % 2 ? 0x929689 : 0xa39e91);
  const moss = new THREE.Color(0x7f8967);
  for (let i = 0; i < positions.count; i++) {
    const px = positions.getX(i);
    const py = positions.getY(i);
    const pz = positions.getZ(i);
    const noise = Math.sin(px * 8.3 + pz * 6.1 + seed) * Math.cos(py * 7.7 - px * 6.4) * .094;
    positions.setXYZ(i, px * (1 + noise) + .16 * py, Math.max(-.46, py * (1 + noise)), pz * (1 + noise));
    color.copy(stone).lerp(moss, Math.max(0, py * .75 + Math.sin(px * 8 + pz * 4) * .17));
    color.multiplyScalar(.94 + .13 * Math.cos(px * 14 + pz * 12 + seed));
    shades.push(...color.toArray());
  }
  form.setAttribute("color", new THREE.Float32BufferAttribute(shades, 3));
  form.computeVertexNormals();
  const slab = mesh(parent, form, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), x, radius * height * .37, z);
  slab.scale.set(radius, radius * height, radius * .85);
  slab.rotation.y = seed * 1.62;
  slab.castShadow = true;
  slab.receiveShadow = true;
  return slab;
}

function blade(parent, start, end, width, lift, tint, twist = 0) {
  const offset = new THREE.Vector3().subVectors(end, start);
  const side = new THREE.Vector3(-offset.z, 0, offset.x).normalize();
  const vertices = [];
  const colors = [];
  const faces = [];
  const color = new THREE.Color(tint);
  const shade = new THREE.Color();
  const segments = 9;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const bend = Math.sin(t * Math.PI);
    const spread = Math.max(.002, Math.sin(Math.PI * t ** .62) * width);
    const mid = start.clone().addScaledVector(offset, t);
    mid.y += bend * lift;
    for (const edge of [-1, 0, 1]) {
      const point = mid.clone().addScaledVector(side, spread * edge);
      point.y += (edge * twist - Math.abs(edge) * .24) * spread * bend;
      vertices.push(...point.toArray());
      shade.copy(color).multiplyScalar(edge ? 1 - edge * .15 : 1.12);
      colors.push(...shade.toArray());
    }
    const a = i * 3;
    if (i) faces.push(a - 3, a, a - 2, a - 2, a, a + 1, a - 2, a + 1, a - 1, a - 1, a + 1, a + 2);
  }
  const form = new THREE.BufferGeometry();
  form.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  form.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  form.setIndex(faces);
  form.computeVertexNormals();
  const leaf = mesh(parent, form, new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: .82,
  }));
  leaf.castShadow = true;
}

function plant(parent, x, z, seed, size) {
  const bunch = new THREE.Group();
  bunch.position.set(x, 0, z);
  parent.add(bunch);
  const start = new THREE.Vector3(0, .015, 0);
  const tints = [0x788969, 0x879971, 0x647b60, 0xa2a37d];
  for (let i = 0; i < 10; i++) {
    const angle = (seed + i * 2.399963) % tau;
    const length = size * (.44 + .65 * roll(seed + i));
    const direction = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const end = start.clone().addScaledVector(direction, length);
    end.y = length * (.1 + .68 * roll(seed * 2 + i));
    blade(bunch, start, end, length * .15, length * .42, tints[(i + seed) % tints.length], .3);
  }
  return bunch;
}

function log(parent) {
  const center = new THREE.Group();
  center.position.set(.03, .17, -2.8);
  center.rotation.y = -.32;
  parent.add(center);
  const trunk = mesh(center, new THREE.CylinderGeometry(.24, .26, 1.42, 17), material(0x80674f));
  trunk.rotation.z = Math.PI / 2;
  trunk.castShadow = true;
  const rings = [0xc1a083, 0xa88564, 0xd1ad84, 0xa18160, 0xc2a182];
  for (let i = 0; i < rings.length; i++) {
    const cap = mesh(center, new THREE.CircleGeometry(.249 - i * .035, 28), material(rings[i]), .716 + i * .002);
    cap.rotation.y = Math.PI / 2;
  }
  for (let i = 0; i < 16; i++) {
    const angle = i * tau / 16;
    const bark = mesh(center, new THREE.BoxGeometry(1.38, .016, .025), material(i % 3 ? 0x80654e : 0x635140), 0,
      Math.cos(angle) * .24, Math.sin(angle) * .243);
    bark.rotation.x = angle;
    bark.castShadow = true;
  }
}

function mushroom(parent, x, z, size) {
  const stem = mesh(parent, new THREE.CylinderGeometry(size * .12, size * .15, size * .78, 9), material(0xd8caba), x, size * .39, z);
  stem.castShadow = true;
  const cap = mesh(parent, new THREE.SphereGeometry(size * .5, 16, 10, 0, tau, 0, Math.PI / 2),
    material(0xad9478), x, size * .71, z);
  cap.scale.y = .65;
  cap.castShadow = true;
}

function food(parent, index) {
  const group = new THREE.Group();
  parent.add(group);
  const chunks = index === 0
    ? [[.03, .10, -.04, .33], [-.18, -.03, .08, .21], [.19, -.04, .11, .13]]
    : [[.02, .10, 0, .28], [-.17, .01, .10, .18], [.18, .015, -.06, .14]];
  for (const [j, [x, y, z, radius]] of chunks.entries()) {
    const fruit = mesh(group, new THREE.SphereGeometry(radius, 18, 12), material(
      index === 0 ? [0xc9854e, 0xad713f, 0xd7ac73][j] : [0xc6b595, 0xaa967a, 0xd4c19e][j], .57),
      x, y + .14, z);
    fruit.scale.set(1.03, .64, .86);
    fruit.castShadow = true;
    if (j === 0) {
      const cut = mesh(group, new THREE.CircleGeometry(radius * .84, 28), material(index === 0 ? 0xe9bf7e : 0xe5d1af, .76),
        x, y + .265, z - .02);
      cut.rotation.x = -Math.PI / 2;
      cut.scale.y = .88;
      for (let i = 0; i < 6; i++) {
        const a = i * tau / 6;
        const seed = mesh(group, new THREE.SphereGeometry(.021, 7, 5), material(index === 0 ? 0x805337 : 0xa58c6d),
          x + Math.cos(a) * radius * .32, y + .27, z + Math.sin(a) * radius * .32);
        seed.scale.set(1.3, .46, .74);
        seed.rotation.y = a;
      }
    }
  }
  if (index === 0) {
    blade(group, new THREE.Vector3(-.06,.12,-.15), new THREE.Vector3(-.41,.2,-.34), .09, .09, 0x818464);
  }
  const particles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5),
    new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: index ? .36 : .53, depthWrite: false }), 51);
  particles.frustumCulled = false;
  parent.add(particles);
  const dot = new THREE.Object3D();
  return { group, particles, dot, index };
}

export function makeHabitat(scene) {
  const group = new THREE.Group();
  scene.add(group);
  ground(group);
  const rocks = movableRocks.map(({ index }) => {
    const [x, z, radius] = obstacles[index];
    const cluster = new THREE.Group();
    group.add(cluster);
    cluster.position.set(x, 0, z);
    rock(cluster, 0, 0, radius * .97, index + 2);
    rock(cluster, -radius * .56, radius * .63, radius * .43, index + 7);
    rock(cluster, radius * .58, radius * .37, radius * .32, index + 3);
    return { group: cluster, index, radius };
  });
  log(group);
  const foliage = [
    [-2.95,-1.7,3,1.0],[-2.8,-1.11,12,.69],[-1.96,-2.62,8,.95],
    [-1.12,-2.9,10,.88],[.94,-2.9,11,1.24],[1.68,-2.66,9,.89],[2.98,-1.92,16,.91],
    [2.82,.77,5,.96],[2.38,1.33,4,.83],[1.95,2.38,7,.57],[-2.97,1.52,6,.68],
    [-2.71,2.17,15,.53],[.08,-1.02,14,.32],
  ].map(([x, z, seed, size]) => plant(group, x, z, seed, size));
  for (const [x, z, s] of [
    [-2.58,-.96,.28],[-2.83,-.93,.19],[-2.58,-.7,.15],[1.44,-2.62,.26],[1.19,-2.69,.2],[1.45,-2.83,.21],
    [2.28,1.3,.24],[2.11,1.51,.19],
  ]) mushroom(group, x,z,s);
  const baits = [food(group, 0), food(group, 1)];
  group.visible = false;
  let wind = 0;
  let guide = true;

  function particlesAt(time) {
    for (const [i, plant] of foliage.entries()) {
      plant.rotation.z = -wind * (.041 + .025 * Math.sin(time * 2.8 + i * 1.6));
    }
    for (const { group: bait, particles, dot, index } of baits) {
      if (!particles.visible) continue;
      for (let i = 0; i < particles.count; i++) {
        const t = (time * .38 + i / particles.count) % 1;
        const seed = i * 2.399963;
        const x = bait.position.x + wind * (t * 2.24) + Math.cos(seed) * (.11 + (.64 - .42 * Math.abs(wind)) * t);
        const z = bait.position.z + Math.sin(seed + t) * (.13 + .58 * t) + Math.sin(time * 1.6 - t * 5 + index) * .15 * t;
        dot.position.set(x, .18 + Math.sin(Math.PI * t) * .23 + (i % 5) * .024, z);
        const size = t > .93 || Math.hypot(x, z) > 3.94 ? 0 : (.021 + roll(i) * .024) * (1 - .63 * t);
        dot.scale.setScalar(size);
        dot.updateMatrix();
        particles.setMatrixAt(i, dot.matrix);
      }
      particles.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    group,
    baits,
    rocks,
    setWind(value) { wind = value; },
    update(settings) {
      for (const entry of rocks) {
        const [x, z] = settings.obstacles[entry.index];
        entry.group.position.set(x, 0, z);
      }
      wind = settings.wind;
      guide = settings.plume;
      for (const bait of baits) {
        const i = bait.index;
        bait.group.position.set(settings.positions[i][0], 0, settings.positions[i][1]);
        bait.group.visible = settings.enabled[i];
        bait.particles.visible = settings.enabled[i] && guide;
      }
    },
    particlesAt,
  };
}
