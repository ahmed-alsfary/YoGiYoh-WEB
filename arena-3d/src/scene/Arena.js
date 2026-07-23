import * as THREE from 'three';
import {
  makeStoneTexture,
  makeDirtTexture,
  makeWallTexture,
} from './textures.js';
import { PERF } from '../perf.js';

/**
 * World Legacy Ruins — cold slate stronghold with cyan relic energy.
 */
export function createArena(scene) {
  const group = new THREE.Group();
  group.name = 'WorldLegacyRuins';

  const stoneTex = makeStoneTexture(PERF.textureSize);
  const ashTex = makeDirtTexture(PERF.textureSize);
  const swayTargets = [];

  // Ashen ruins floor
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(22, 64),
    new THREE.MeshStandardMaterial({
      map: ashTex,
      color: 0x4a5560,
      roughness: 0.95,
      metalness: 0.08,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  group.add(ground);

  const tableMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0x8a96a4,
    roughness: 0.82,
    metalness: 0.22,
  });
  const table = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.18, 8.2), tableMat);
  table.position.y = 0.08;
  table.receiveShadow = PERF.shadows;
  table.castShadow = false;
  table.name = 'Table';
  group.add(table);

  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(11.7, 0.12, 8.7),
    new THREE.MeshStandardMaterial({
      color: 0x5a6570,
      roughness: 0.75,
      metalness: 0.35,
      emissive: 0x0a3040,
      emissiveIntensity: 0.12,
    }),
  );
  rim.position.y = 0.01;
  group.add(rim);

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(12.4, 0.1, 9.4),
    new THREE.MeshStandardMaterial({ color: 0x3a4450, roughness: 0.92, metalness: 0.15 }),
  );
  plinth.position.y = -0.03;
  group.add(plinth);

  // Uneven slate tiles (shared material)
  const tileGroup = new THREE.Group();
  const cols = PERF.tileCols;
  const rows = PERF.tileRows;
  const tw = 10.2 / cols;
  const th = 7.2 / rows;
  const tileMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0x7a8896,
    roughness: 0.88,
    metalness: 0.18,
  });
  const tileGeo = new THREE.BoxGeometry(tw * 0.96, 0.06, th * 0.96);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const h = PERF.LOW ? 0.05 : 0.04 + Math.random() * 0.055;
      const tile = new THREE.Mesh(tileGeo, tileMat);
      tile.position.set(
        -5.1 + tw * (c + 0.5),
        0.18 + h / 2,
        -3.6 + th * (r + 0.5),
      );
      tile.receiveShadow = PERF.shadows;
      tileGroup.add(tile);
    }
  }
  group.add(tileGroup);

  // Cyan energy center trench (World Legacy activation line)
  const divider = new THREE.Mesh(
    new THREE.BoxGeometry(10.0, 0.04, 0.22),
    new THREE.MeshStandardMaterial({
      color: 0x2a6078,
      roughness: 0.4,
      metalness: 0.5,
      emissive: 0x28c8e8,
      emissiveIntensity: 0.55,
    }),
  );
  divider.position.set(0, 0.23, 0);
  group.add(divider);

  // Relic pillars around the field
  addRelicPillars(group, stoneTex, swayTargets);

  // Ruin walls — detailed stone blocks, channels, relief
  const wallTex = makeWallTexture(PERF.LOW ? 256 : 512);
  addRuinWall(group, wallTex, -8.2);
  addRuinWall(group, wallTex, 8.2);

  // Scattered debris
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0x5a6570,
    roughness: 0.9,
    metalness: 0.2,
  });
  for (let i = 0; i < PERF.pebbles; i++) {
    const s = 0.08 + Math.random() * 0.1;
    const p = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.6, s), pebbleMat);
    p.position.set((Math.random() - 0.5) * 11, 0.2 + s * 0.3, (Math.random() - 0.5) * 8);
    p.rotation.y = Math.random();
    group.add(p);
  }

  // Dark sky dome with cyan haze
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(28, PERF.LOW ? 16 : 24, PERF.LOW ? 8 : 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshBasicMaterial({
      color: 0x0e1830,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.75,
    }),
  );
  canopy.position.y = -0.5;
  group.add(canopy);

  scene.add(group);
  const lights = setupLighting(scene);
  return { group, table, swayTargets, lights };
}

function addRelicPillars(group, stoneTex, swayTargets) {
  const positions = [
    [-6.2, 4.2],
    [6.2, 4.2],
    [-6.2, -4.2],
    [6.2, -4.2],
    [0, 5.4],
    [0, -5.4],
  ].slice(0, PERF.pillars);
  const shaftMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0x6a7888,
    roughness: 0.7,
    metalness: 0.35,
  });
  const shaftGeo = new THREE.CylinderGeometry(0.28, 0.36, 2.8, PERF.LOW ? 6 : 8);
  positions.forEach(([x, z], i) => {
    const pillar = new THREE.Group();
    pillar.position.set(x, 0, z);

    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.y = 1.4;
    pillar.add(shaft);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.18, 0.7),
      new THREE.MeshStandardMaterial({
        color: 0x4a5564,
        roughness: 0.5,
        metalness: 0.55,
        emissive: 0x1ab0d0,
        emissiveIntensity: 0.35,
      }),
    );
    cap.position.y = 2.9;
    pillar.add(cap);

    // floating relic shard
    const shard = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({
        color: 0x80e8ff,
        emissive: 0x28c8e8,
        emissiveIntensity: 0.85,
        metalness: 0.6,
        roughness: 0.25,
        transparent: true,
        opacity: 0.9,
      }),
    );
    shard.position.y = 3.45;
    shard.userData.swayPhase = i * 1.1;
    shard.userData.swayAmp = 0.04;
    shard.userData.float = true;
    pillar.add(shard);
    swayTargets.push(shard);

    group.add(pillar);
  });
}

function addRuinWall(group, wallTex, x) {
  const side = Math.sign(x) || 1;
  const wallGroup = new THREE.Group();
  wallGroup.position.x = x;

  const stoneMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    color: 0x3e4854,
    roughness: 0.9,
    metalness: 0.18,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x232a36,
    roughness: 0.92,
    metalness: 0.15,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x2e3a46,
    roughness: 0.5,
    metalness: 0.65,
    emissive: 0x0a4050,
    emissiveIntensity: 0.06,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x3a7080,
    emissive: 0x1a7088,
    emissiveIntensity: 0.22,
    metalness: 0.4,
    roughness: 0.45,
  });

  // main wall body — slightly thinner so details read better
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1.35, 3.9, 12.2), stoneMat);
  wall.position.y = 1.75;
  wall.castShadow = true;
  wallGroup.add(wall);

  // base plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.35, 12.4), darkMat);
  plinth.position.y = 0.18;
  wallGroup.add(plinth);

  // top cornice / molding
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.22, 12.3), metalMat);
  cornice.position.y = 3.75;
  wallGroup.add(cornice);

  // horizontal mid bands
  for (const y of [1.2, 2.45]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 12.15), darkMat);
    band.position.y = y;
    wallGroup.add(band);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 12.1), glowMat);
    seam.position.y = y;
    seam.position.x = -side * 0.02;
    wallGroup.add(seam);
  }

  // vertical buttresses + energy channels (shared geos)
  const buttGeo = new THREE.BoxGeometry(0.55, 3.5, 0.55);
  const channelGeo = new THREE.BoxGeometry(0.08, 3.2, 0.12);
  const capGeo = new THREE.BoxGeometry(0.7, 0.16, 0.7);
  const zs = [-4.8, -2.4, 0, 2.4, 4.8];
  zs.forEach((z, i) => {
    const butt = new THREE.Mesh(buttGeo, stoneMat);
    butt.position.set(-side * 0.55, 1.75, z);
    wallGroup.add(butt);

    const channel = new THREE.Mesh(channelGeo, glowMat);
    channel.position.set(-side * 0.85, 1.7, z);
    wallGroup.add(channel);

    const cap = new THREE.Mesh(capGeo, metalMat);
    cap.position.set(-side * 0.55, 3.55, z);
    wallGroup.add(cap);

    // small floating crystal above every other buttress
    if (i % 2 === 0) {
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12, 0),
        glowMat,
      );
      crystal.position.set(-side * 0.55, 3.85, z);
      wallGroup.add(crystal);
    }
  });

  // carved relief panels (inset faces toward arena)
  const panelGeo = new THREE.BoxGeometry(0.12, 0.95, 1.4);
  const panelInsetGeo = new THREE.BoxGeometry(0.06, 0.7, 1.05);
  const panelZs = [-3.6, -1.2, 1.2, 3.6];
  panelZs.forEach((z) => {
    const panel = new THREE.Mesh(panelGeo, darkMat);
    panel.position.set(-side * 0.72, 2.0, z);
    wallGroup.add(panel);
    const inset = new THREE.Mesh(panelInsetGeo, metalMat);
    inset.position.set(-side * 0.78, 2.0, z);
    wallGroup.add(inset);
    // rune diamond
    const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowMat);
    rune.position.set(-side * 0.84, 2.0, z);
    rune.scale.set(0.45, 1, 0.7);
    wallGroup.add(rune);
  });

  // broken upper ruins / crenellations
  const ruinPieces = [
    { z: -3.2, h: 1.1, lean: 0.18 },
    { z: -0.6, h: 0.7, lean: 0.08 },
    { z: 2.8, h: 1.35, lean: 0.22 },
  ];
  ruinPieces.forEach((p, i) => {
    const ruin = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, p.h, 2.2 + (i % 2) * 0.6),
      darkMat,
    );
    ruin.position.set(side * 0.05, 3.9 + p.h * 0.35, p.z * side);
    ruin.rotation.z = side * p.lean;
    ruin.rotation.x = (i - 1) * 0.04;
    wallGroup.add(ruin);
  });

  // fallen debris near base
  const rubbleGeo = new THREE.BoxGeometry(0.35, 0.22, 0.5);
  for (let i = 0; i < 5; i++) {
    const rubble = new THREE.Mesh(rubbleGeo, stoneMat);
    rubble.position.set(
      -side * (0.9 + (i % 3) * 0.25),
      0.12,
      -5 + i * 2.2 + (i % 2) * 0.4,
    );
    rubble.rotation.y = i * 0.7;
    rubble.rotation.z = 0.2;
    wallGroup.add(rubble);
  }

  // wall-facing cyan strip (subtle, not bright)
  const faceStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 3.4, 11.5),
    new THREE.MeshStandardMaterial({
      color: 0x2a5060,
      emissive: 0x145868,
      emissiveIntensity: 0.14,
      transparent: true,
      opacity: 0.28,
    }),
  );
  faceStrip.position.set(-side * 0.68, 1.8, 0);
  wallGroup.add(faceStrip);

  // skulls + small statues as carved wall details
  addWallOrnaments(wallGroup, side, darkMat, metalMat, glowMat);

  group.add(wallGroup);
}

// Shared ornament geometry (created once)
let _ornamentGeo = null;
function getOrnamentGeo() {
  if (_ornamentGeo) return _ornamentGeo;
  const segs = PERF.LOW ? 5 : 8;
  _ornamentGeo = {
    cranium: new THREE.SphereGeometry(0.16, segs, segs),
    jaw: new THREE.BoxGeometry(0.2, 0.08, 0.12),
    cheek: new THREE.BoxGeometry(0.22, 0.1, 0.1),
    eye: new THREE.SphereGeometry(0.045, 4, 4),
    nose: new THREE.ConeGeometry(0.03, 0.07, 4),
    teeth: new THREE.BoxGeometry(0.14, 0.03, 0.04),
    base: new THREE.CylinderGeometry(0.14, 0.16, 0.08, segs),
    torso: new THREE.CylinderGeometry(0.09, 0.12, 0.32, segs),
    shoulders: new THREE.BoxGeometry(0.28, 0.08, 0.12),
    head: new THREE.SphereGeometry(0.09, segs, segs),
    hood: new THREE.ConeGeometry(0.11, 0.16, segs),
    gem: new THREE.OctahedronGeometry(0.04, 0),
    shelf: new THREE.BoxGeometry(0.28, 0.06, 0.28),
  };
  return _ornamentGeo;
}

/** Shared low-poly skull (bone / carved stone) */
function makeSkull(boneMat, socketMat) {
  const geo = getOrnamentGeo();
  const g = new THREE.Group();

  const cranium = new THREE.Mesh(geo.cranium, boneMat);
  cranium.scale.set(1, 0.92, 1.05);
  cranium.position.y = 0.04;
  g.add(cranium);

  const jaw = new THREE.Mesh(geo.jaw, boneMat);
  jaw.position.set(0, -0.08, 0.04);
  g.add(jaw);

  const cheek = new THREE.Mesh(geo.cheek, boneMat);
  cheek.position.set(0, -0.02, 0.06);
  g.add(cheek);

  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(geo.eye, socketMat);
    eye.position.set(s * 0.055, 0.04, 0.12);
    eye.scale.set(1, 1.1, 0.55);
    g.add(eye);
  });

  const nose = new THREE.Mesh(geo.nose, socketMat);
  nose.rotation.x = Math.PI;
  nose.position.set(0, -0.01, 0.14);
  g.add(nose);

  const teeth = new THREE.Mesh(geo.teeth, boneMat);
  teeth.position.set(0, -0.1, 0.1);
  g.add(teeth);

  return g;
}

/** Small pedestal statue (guardian idol) */
function makeIdolStatue(stoneMat, metalMat, glowMat) {
  const geo = getOrnamentGeo();
  const g = new THREE.Group();

  const base = new THREE.Mesh(geo.base, metalMat);
  base.position.y = 0.04;
  g.add(base);

  const torso = new THREE.Mesh(geo.torso, stoneMat);
  torso.position.y = 0.26;
  g.add(torso);

  const shoulders = new THREE.Mesh(geo.shoulders, stoneMat);
  shoulders.position.y = 0.4;
  g.add(shoulders);

  const head = new THREE.Mesh(geo.head, stoneMat);
  head.position.y = 0.52;
  g.add(head);

  const hood = new THREE.Mesh(geo.hood, metalMat);
  hood.position.y = 0.6;
  g.add(hood);

  const gem = new THREE.Mesh(geo.gem, glowMat);
  gem.position.set(0, 0.28, 0.1);
  g.add(gem);

  return g;
}

function addWallOrnaments(wallGroup, side, darkMat, metalMat, glowMat) {
  const geo = getOrnamentGeo();
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xc8c0a8,
    roughness: 0.88,
    metalness: 0.08,
  });
  const socketMat = new THREE.MeshStandardMaterial({
    color: 0x0a1018,
    roughness: 1,
    metalness: 0,
    emissive: 0x0a3040,
    emissiveIntensity: 0.15,
  });
  const idolStone = new THREE.MeshStandardMaterial({
    color: 0x4a5564,
    roughness: 0.78,
    metalness: 0.35,
  });

  const faceX = -side * 0.92;
  const yaw = side > 0 ? Math.PI / 2 : -Math.PI / 2;

  // skulls mounted on ledges / niches
  const skullSpots = PERF.LOW
    ? [
        { z: -4.5, y: 2.85, s: 0.95, tilt: 0.1 },
        { z: 0.15, y: 3.05, s: 1.05, tilt: 0.08 },
        { z: 4.6, y: 2.7, s: 0.9, tilt: -0.1 },
      ]
    : [
        { z: -4.5, y: 2.85, s: 0.95, tilt: 0.1 },
        { z: -2.0, y: 1.55, s: 0.85, tilt: -0.05 },
        { z: 0.15, y: 3.05, s: 1.05, tilt: 0.08 },
        { z: 2.2, y: 1.55, s: 0.8, tilt: 0.12 },
        { z: 4.6, y: 2.7, s: 0.9, tilt: -0.1 },
      ];

  skullSpots.forEach((spot, i) => {
    const skull = makeSkull(boneMat, socketMat);
    skull.position.set(faceX, spot.y, spot.z);
    skull.rotation.y = yaw + (i % 2 === 0 ? 0.15 : -0.12);
    skull.rotation.z = spot.tilt * side;
    skull.scale.setScalar(spot.s);
    wallGroup.add(skull);

    if (i % 2 === 0) {
      const shelf = new THREE.Mesh(geo.shelf, metalMat);
      shelf.position.set(faceX + side * 0.02, spot.y - 0.18, spot.z);
      wallGroup.add(shelf);
    }
  });

  // tiny skull piles near base corners
  [-5.2, 5.2].forEach((z) => {
    const pile = new THREE.Group();
    const count = PERF.LOW ? 2 : 3;
    for (let k = 0; k < count; k++) {
      const sk = makeSkull(boneMat, socketMat);
      sk.scale.setScalar(0.55 + k * 0.08);
      sk.position.set((k - 1) * 0.08, 0.06 + k * 0.04, (k % 2) * 0.06);
      sk.rotation.y = k * 0.9;
      sk.rotation.z = (k - 1) * 0.25;
      pile.add(sk);
    }
    pile.position.set(-side * 1.05, 0.22, z);
    pile.rotation.y = yaw;
    wallGroup.add(pile);
  });

  // guardian idols along the wall
  const statueZs = PERF.LOW ? [-3.55, 0.95, 3.55] : [-3.55, -0.95, 0.95, 3.55];
  statueZs.forEach((z, i) => {
    const idol = makeIdolStatue(idolStone, metalMat, glowMat);
    idol.scale.setScalar(0.85 + (i % 2) * 0.15);
    idol.position.set(faceX - side * 0.05, 0.35, z);
    idol.rotation.y = yaw;
    idol.rotation.z = side * (i % 2 === 0 ? 0.06 : -0.05);
    wallGroup.add(idol);
  });

  // taller corner sentinels with skull crowns
  [-5.5, 5.5].forEach((z, i) => {
    const sentinel = makeIdolStatue(idolStone, metalMat, glowMat);
    sentinel.scale.set(1.15, 1.35, 1.15);
    sentinel.position.set(-side * 1.15, 0.35, z);
    sentinel.rotation.y = yaw + (i === 0 ? 0.2 : -0.2);
    wallGroup.add(sentinel);

    const crown = makeSkull(boneMat, socketMat);
    crown.scale.setScalar(0.7);
    crown.position.set(0, 0.78, 0.02);
    sentinel.add(crown);
  });
}

export function setupLighting(scene) {
  const ambient = new THREE.AmbientLight(0x90a8c0, 0.85);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0xb8d0e8, 0x1a2838, 0.55);
  hemi.position.set(0, 12, 0);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xe8f2ff, 1.35);
  key.position.set(4, 12, 6);
  key.castShadow = PERF.shadows;
  if (PERF.shadows) {
    key.shadow.mapSize.set(PERF.shadowMapSize, PERF.shadowMapSize);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 40;
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 14;
    key.shadow.camera.bottom = -14;
  }
  scene.add(key);

  const fill = new THREE.DirectionalLight(0x70b0d0, 0.55);
  fill.position.set(-6, 6, -4);
  scene.add(fill);

  // ضوء الساحة المركزي (طاقة إرث العالم)
  const accent = new THREE.PointLight(0x50d8f8, 1.15, 22);
  accent.position.set(0, 3.2, 0);
  scene.add(accent);

  // إضاءة صف اللاعب
  const playerSpot = new THREE.PointLight(0xc8e8ff, 0.7, 14);
  playerSpot.position.set(0, 3.5, 3.2);
  scene.add(playerSpot);

  // إضاءة صف الخصم
  const oppSpot = new THREE.PointLight(0xa0c8e8, 0.55, 14);
  oppSpot.position.set(0, 3.5, -3.2);
  scene.add(oppSpot);

  const warm = new THREE.PointLight(0xd0e4f8, 0.45, 16);
  warm.position.set(0, 4, 6);
  scene.add(warm);

  scene.fog = new THREE.FogExp2(0x152030, 0.022);
  scene.background = new THREE.Color(0x121c2c);

  return { ambient, key, fill, accent, warm, hemi, playerSpot, oppSpot };
}
