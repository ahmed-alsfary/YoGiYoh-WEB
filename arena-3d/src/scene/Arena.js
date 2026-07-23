import * as THREE from 'three';
import {
  makeStoneTexture,
  makeGrassTexture,
} from './textures.js';
import { PERF } from '../perf.js';

/**
 * Forest Duel Arena — marble ceramic duel field in a meadow clearing.
 */
export function createArena(scene) {
  const group = new THREE.Group();
  group.name = 'WorldLegacyRuins';

  const stoneTex = makeStoneTexture(PERF.textureSize);
  const grassTex = makeGrassTexture(PERF.textureSize);
  const swayTargets = [];

  // أرض عشبية واقعية حول الساحة الحجرية.
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(22, 72),
    new THREE.MeshStandardMaterial({
      map: grassTex,
      color: 0x7a9460,
      roughness: 0.96,
      metalness: 0,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  group.add(ground);

  // soft dirt apron under the ceramic platform
  const apron = new THREE.Mesh(
    new THREE.CircleGeometry(8.6, 48),
    new THREE.MeshStandardMaterial({
      color: 0x5a5244,
      roughness: 1,
      metalness: 0,
    }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.035;
  apron.receiveShadow = true;
  group.add(apron);

  const tableMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0xf2eee6,
    roughness: 0.28,
    metalness: 0.08,
  });
  const table = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.18, 8.2), tableMat);
  table.position.y = 0.08;
  table.receiveShadow = PERF.shadows;
  table.castShadow = false;
  table.name = 'Table';
  group.add(table);

  // dark porcelain edge trim
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(11.7, 0.12, 8.7),
    new THREE.MeshStandardMaterial({
      color: 0x3a3e44,
      roughness: 0.35,
      metalness: 0.35,
      emissive: 0x1a2830,
      emissiveIntensity: 0.05,
    }),
  );
  rim.position.y = 0.01;
  group.add(rim);

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(12.4, 0.1, 9.4),
    new THREE.MeshStandardMaterial({ color: 0x2e3238, roughness: 0.7, metalness: 0.15 }),
  );
  plinth.position.y = -0.03;
  group.add(plinth);

  // Flat polished marble-ceramic tiles
  const tileGroup = new THREE.Group();
  const cols = PERF.tileCols;
  const rows = PERF.tileRows;
  const tw = 10.2 / cols;
  const th = 7.2 / rows;
  const tileMatA = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0xf6f2ea,
    roughness: 0.22,
    metalness: 0.1,
  });
  const tileMatB = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0xe8e2d6,
    roughness: 0.26,
    metalness: 0.08,
  });
  const tileGeo = new THREE.BoxGeometry(tw * 0.94, 0.04, th * 0.94);
  // light ceramic grout with soil tone so grass reads between seams
  const grout = new THREE.Mesh(
    new THREE.BoxGeometry(10.15, 0.018, 7.15),
    new THREE.MeshStandardMaterial({
      color: 0xa8a090,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  grout.position.set(0, 0.185, 0);
  grout.receiveShadow = PERF.shadows;
  group.add(grout);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = new THREE.Mesh(tileGeo, (r + c) % 2 === 0 ? tileMatA : tileMatB);
      tile.position.set(
        -5.1 + tw * (c + 0.5),
        0.21,
        -3.6 + th * (r + 0.5),
      );
      tile.receiveShadow = PERF.shadows;
      tileGroup.add(tile);
    }
  }
  group.add(tileGroup);

  // عشب صغير يظهر بين فواصل الرخام
  addSeamGrass(group, cols, rows, tw, th);

  // Soft teal activation line (cinematic, not neon)
  const divider = new THREE.Mesh(
    new THREE.BoxGeometry(10.0, 0.03, 0.14),
    new THREE.MeshStandardMaterial({
      color: 0x4a6870,
      roughness: 0.25,
      metalness: 0.6,
      emissive: 0x3aa8b8,
      emissiveIntensity: 0.28,
    }),
  );
  divider.position.set(0, 0.245, 0);
  group.add(divider);

  // Relic pillars around the field
  addRelicPillars(group, stoneTex, swayTargets);

  // أشجار في الزوايا مع حافة حجرية منخفضة بدلاً من الجدران العالية.
  addForest(group, swayTargets);
  addStoneBorder(group, stoneTex);

  // Scattered debris
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0x6a6e72,
    roughness: 0.92,
    metalness: 0.08,
  });
  for (let i = 0; i < PERF.pebbles; i++) {
    const s = 0.08 + Math.random() * 0.1;
    const p = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.6, s), pebbleMat);
    p.position.set((Math.random() - 0.5) * 11, 0.2 + s * 0.3, (Math.random() - 0.5) * 8);
    p.rotation.y = Math.random();
    group.add(p);
  }

  // سماء نهارية ناعمة فوق الغابة.
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(28, PERF.LOW ? 16 : 24, PERF.LOW ? 8 : 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshBasicMaterial({
      color: 0xb8d4e8,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.88,
    }),
  );
  canopy.position.y = -0.5;
  group.add(canopy);

  scene.add(group);
  const lights = setupLighting(scene);
  return { group, table, swayTargets, lights };
}

/** عشب صغير ينبت بين فواصل بلاطات الرخام. */
function addSeamGrass(group, cols, rows, tw, th) {
  const grass = new THREE.Group();
  grass.name = 'SeamGrass';

  const matA = new THREE.MeshStandardMaterial({
    color: 0x3d6a38,
    roughness: 0.92,
    metalness: 0,
  });
  const matB = new THREE.MeshStandardMaterial({
    color: 0x5a8a42,
    roughness: 0.88,
    metalness: 0,
  });
  const matC = new THREE.MeshStandardMaterial({
    color: 0x2a4e28,
    roughness: 0.95,
    metalness: 0,
  });
  const mats = [matA, matB, matC];

  const bladeGeo = new THREE.ConeGeometry(0.018, 0.07, 4);
  const clumpGeo = new THREE.ConeGeometry(0.028, 0.045, 5);

  const addTuft = (x, z, seed) => {
    // skip most spots so grass stays sparse and subtle
    if ((seed * 17.3) % 1 > 0.38) return;
    const tuft = new THREE.Group();
    tuft.position.set(x, 0.205, z);
    const blades = 2 + (seed % 3);
    for (let i = 0; i < blades; i++) {
      const isClump = i === 0 && Math.floor(seed) % 4 === 0;
      const blade = new THREE.Mesh(isClump ? clumpGeo : bladeGeo, mats[Math.floor(seed + i) % 3]);
      const ox = ((seed * 0.37 + i * 0.21) % 1 - 0.5) * 0.05;
      const oz = ((seed * 0.53 + i * 0.17) % 1 - 0.5) * 0.05;
      const h = 0.55 + ((seed + i * 0.3) % 1) * 0.55;
      blade.position.set(ox, 0.02 + h * 0.03, oz);
      blade.scale.set(0.7 + (i % 2) * 0.35, h, 0.7 + ((i + 1) % 2) * 0.3);
      blade.rotation.z = ((seed + i) % 1 - 0.5) * 0.35;
      blade.rotation.x = ((seed * 0.4 + i) % 1 - 0.5) * 0.25;
      tuft.add(blade);
    }
    grass.add(tuft);
  };

  let seed = 1.7;
  // vertical seams (between columns)
  for (let c = 1; c < cols; c++) {
    const x = -5.1 + tw * c;
    for (let r = 0; r < rows; r++) {
      const zMid = -3.6 + th * (r + 0.5);
      const steps = PERF.LOW ? 2 : 3;
      for (let s = 0; s < steps; s++) {
        seed += 1.618;
        const z = zMid + ((s + 0.5) / steps - 0.5) * th * 0.7;
        addTuft(x + ((seed % 1) - 0.5) * 0.02, z, seed);
      }
    }
  }
  // horizontal seams (between rows)
  for (let r = 1; r < rows; r++) {
    const z = -3.6 + th * r;
    for (let c = 0; c < cols; c++) {
      const xMid = -5.1 + tw * (c + 0.5);
      const steps = PERF.LOW ? 2 : 3;
      for (let s = 0; s < steps; s++) {
        seed += 1.618;
        const x = xMid + ((s + 0.5) / steps - 0.5) * tw * 0.7;
        addTuft(x, z + ((seed % 1) - 0.5) * 0.02, seed);
      }
    }
  }
  // a few tufts at tile corners / intersections
  for (let r = 1; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      seed += 2.13;
      addTuft(-5.1 + tw * c, -3.6 + th * r, seed);
    }
  }

  group.add(grass);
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
    color: 0xe8e2d6,
    roughness: 0.35,
    metalness: 0.12,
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
        color: 0x3a4048,
        roughness: 0.3,
        metalness: 0.45,
        emissive: 0x1a6878,
        emissiveIntensity: 0.14,
      }),
    );
    cap.position.y = 2.9;
    pillar.add(cap);

    // floating relic shard
    const shard = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({
        color: 0x7ec8d4,
        emissive: 0x2a98a8,
        emissiveIntensity: 0.55,
        metalness: 0.55,
        roughness: 0.3,
        transparent: true,
        opacity: 0.88,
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

/** غابة كثيفة من أشجار صنوبر صغيرة بطبقات أوراق مفصّلة. */
function addForest(group, swayTargets) {
  const forest = new THREE.Group();
  forest.name = 'Forest';
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x3a3228,
    roughness: 0.96,
    metalness: 0.02,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x1f4a38,
    roughness: 0.88,
    metalness: 0.03,
    emissive: 0x0a2818,
    emissiveIntensity: 0.12,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0x2f6a48,
    roughness: 0.8,
    metalness: 0.04,
    emissive: 0x123828,
    emissiveIntensity: 0.18,
  });
  // أشكال مشتركة بدقة أعلى: كثافة أكبر من دون إنشاء خامة لكل شجرة.
  const trunkGeo = new THREE.CylinderGeometry(0.1, 0.17, 1.7, 12);
  const lowCrownGeo = new THREE.ConeGeometry(0.78, 1.1, 16);
  const midCrownGeo = new THREE.ConeGeometry(0.62, 1.0, 16);
  const highCrownGeo = new THREE.ConeGeometry(0.47, 0.9, 16);
  const tipCrownGeo = new THREE.ConeGeometry(0.3, 0.78, 14);
  const positions = [];
  // غابة صغيرة كثيفة في الأركان الأربعة، مع إبقاء جانبي الملعب مفتوحين.
  const cornerOffsets = [
    [0, 0, 0.7], [0.65, 0.12, 0.58], [0.18, 0.68, 0.63],
    [0.85, 0.72, 0.54], [0.46, 1.15, 0.6], [1.18, 0.35, 0.52],
  ];
  for (const xSide of [-1, 1]) {
    for (const zSide of [-1, 1]) {
      cornerOffsets.forEach(([dx, dz, scale]) => {
        positions.push([
          xSide * (7.25 + dx),
          zSide * (5.15 + dz),
          scale,
        ]);
      });
    }
  }

  positions.forEach(([x, z, scale], i) => {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);
    tree.rotation.y = i * 0.83;

    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.85;
    trunk.castShadow = PERF.shadows;
    tree.add(trunk);

    const crown = new THREE.Group();
    const low = new THREE.Mesh(lowCrownGeo, foliageMat);
    low.position.y = 1.35;
    const mid = new THREE.Mesh(midCrownGeo, foliageMat);
    mid.position.y = 1.94;
    const high = new THREE.Mesh(highCrownGeo, foliageMat);
    high.position.y = 2.48;
    const top = new THREE.Mesh(tipCrownGeo, tipMat);
    top.position.y = 2.96;
    crown.add(low, mid, high, top);
    crown.userData.swayPhase = i * 0.75;
    crown.userData.swayAmp = 0.025;
    tree.add(crown);
    swayTargets.push(crown);
    forest.add(tree);
  });
  group.add(forest);
}

/** جدار منخفض من أحجار منفصلة حول حافة ساحة اللعب. */
function addStoneBorder(group, stoneTex) {
  const border = new THREE.Group();
  border.name = 'StoneBorder';
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0xe0dad0,
    roughness: 0.4,
    metalness: 0.08,
  });
  const blockGeos = [
    new THREE.DodecahedronGeometry(0.24, 1),
    new THREE.BoxGeometry(0.42, 0.25, 0.32),
  ];
  const addStone = (x, z, i) => {
    const stone = new THREE.Mesh(blockGeos[i % blockGeos.length], stoneMat);
    const size = 0.78 + (i % 4) * 0.08;
    stone.scale.set(size, 0.7 + (i % 3) * 0.08, 0.9 + (i % 2) * 0.12);
    stone.position.set(x, 0.3 + (i % 3) * 0.018, z);
    stone.rotation.set((i % 3 - 1) * 0.07, i * 0.61, (i % 2 ? 1 : -1) * 0.05);
    stone.castShadow = PERF.shadows;
    stone.receiveShadow = PERF.shadows;
    border.add(stone);
  };

  let index = 0;
  for (let i = 0; i < 27; i += 1) {
    const x = -6.05 + i * 0.465;
    addStone(x, -4.72, index++);
    addStone(x, 4.72, index++);
  }
  for (let i = 0; i < 19; i += 1) {
    const z = -4.25 + i * 0.47;
    addStone(-6.3, z, index++);
    addStone(6.3, z, index++);
  }
  group.add(border);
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
  const ambient = new THREE.AmbientLight(0xd4e2e8, 0.95);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0xdceaf4, 0x3d5036, 0.85);
  hemi.position.set(0, 15, 0);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff4e0, 1.85);
  key.position.set(-6, 16, 8);
  key.castShadow = PERF.shadows;
  if (PERF.shadows) {
    key.shadow.mapSize.set(PERF.shadowMapSize, PERF.shadowMapSize);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 45;
    key.shadow.camera.left = -15;
    key.shadow.camera.right = 15;
    key.shadow.camera.top = 15;
    key.shadow.camera.bottom = -15;
    key.shadow.bias = -0.00002;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 2.0;
  }
  scene.add(key);

  // Rim / Backlight for 3D card and relic separation
  const rimLight = new THREE.DirectionalLight(0x78c8e0, 0.95);
  rimLight.position.set(8, 10, -10);
  scene.add(rimLight);

  const fill = new THREE.DirectionalLight(0xa0c0d8, 0.55);
  fill.position.set(-8, 8, -6);
  scene.add(fill);

  // Center duel arena glow
  const accent = new THREE.PointLight(0x4ec8e8, 0.45, 24);
  accent.position.set(0, 3.5, 0);
  scene.add(accent);

  // Player side spotlight
  const playerSpot = new THREE.PointLight(0xffe0b8, 0.55, 16);
  playerSpot.position.set(0, 3.8, 3.5);
  scene.add(playerSpot);

  // Opponent side spotlight
  const oppSpot = new THREE.PointLight(0xb8d4e8, 0.48, 16);
  oppSpot.position.set(0, 3.8, -3.5);
  scene.add(oppSpot);

  const warm = new THREE.PointLight(0xffd8a8, 0.4, 18);
  warm.position.set(0, 4.5, 6.5);
  scene.add(warm);

  scene.fog = new THREE.FogExp2(0x90b2c8, 0.007);
  scene.background = new THREE.Color(0x84a6c0);

  return { ambient, key, fill, accent, warm, hemi, playerSpot, oppSpot, rimLight };
}
