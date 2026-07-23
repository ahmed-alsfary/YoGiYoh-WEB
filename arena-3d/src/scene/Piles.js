import * as THREE from 'three';
import { PERF } from '../perf.js';
import { sharedBackTexture } from './CardMesh.js';

const CARD_W = 0.72;
const CARD_H = 1.0;
const CARD_D = 0.035;

const textureLoader = new THREE.TextureLoader();
const frontCache = new Map();

function loadFront(url) {
  if (!url) return null;
  if (frontCache.has(url)) return frontCache.get(url);
  const tex = textureLoader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  frontCache.set(url, tex);
  return tex;
}

const THEMES = {
  deck: {
    label: 'المكتبة',
    stone: 0x5a6878,
    metal: 0x3a4e5c,
    glow: 0x38c8e8,
    well: 0x1a2834,
    accent: 0x70e0f8,
  },
  extra: {
    label: 'إكسترا',
    stone: 0x4a5570,
    metal: 0x3a4870,
    glow: 0x6090ff,
    well: 0x121828,
    accent: 0x90b8ff,
  },
  grave: {
    label: 'المقبرة',
    stone: 0x3a3848,
    metal: 0x2e3040,
    glow: 0x5080a0,
    well: 0x08060c,
    accent: 0x6088a8,
  },
};

/**
 * Relic pile platforms — deck / extra / grave with distinct World Legacy looks.
 */
export class PileSet {
  constructor(owner, parent) {
    this.owner = owner;
    this.group = new THREE.Group();
    this.group.name = `Piles_${owner}`;

    const side = owner === 'player' ? 1 : -1;
    const baseX = 5.55 * side;
    const deckZ = 2.55 * side;
    const extraZ = 1.15 * side;
    const graveZ = -0.15 * side;

    this.deck = this._makePlatform('deck', baseX, deckZ, false);
    this.extra = this._makePlatform('extra', baseX, extraZ, false);
    this.grave = this._makePlatform('grave', baseX, graveZ, true);

    // Simple floating LP readout near draw deck
    this.lp = createLpDisplay(owner);
    const lpY = 1.65;
    const lpZ = owner === 'opponent' ? deckZ + side * 0.15 : deckZ + side * 1.05;
    const lpX = owner === 'opponent' ? baseX * 0.78 : baseX;
    this.lp.group.position.set(lpX, lpY, lpZ);
    if (owner === 'opponent') this.lp.group.scale.setScalar(1.15);
    this.group.add(this.lp.group);

    parent.add(this.group);
  }

  /** Update life points shown under this side's draw deck */
  setLP(value) {
    if (this.lp) this.lp.setValue(value);
  }

  _makePlatform(kind, x, z, isPit) {
    const theme = THEMES[kind];
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    this.group.add(root);

    const segs = PERF.LOW ? 6 : 8;
    const stoneMat = new THREE.MeshStandardMaterial({
      color: theme.stone,
      roughness: 0.82,
      metalness: 0.28,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: theme.metal,
      roughness: 0.38,
      metalness: 0.78,
      emissive: theme.glow,
      emissiveIntensity: 0.12,
    });
    const wellMat = new THREE.MeshStandardMaterial({
      color: theme.well,
      roughness: isPit ? 0.95 : 0.55,
      metalness: isPit ? 0.05 : 0.35,
      emissive: theme.glow,
      emissiveIntensity: isPit ? 0.08 : 0.18,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: theme.accent,
      emissive: theme.glow,
      emissiveIntensity: isPit ? 0.2 : 0.35,
      metalness: 0.55,
      roughness: 0.3,
    });

    // Stepped hexagonal plinth
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.98, 0.1, segs),
      stoneMat,
    );
    base.position.y = 0.12;
    base.receiveShadow = true;
    root.add(base);

    const mid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 0.88, 0.12, segs),
      stoneMat,
    );
    mid.position.y = 0.22;
    mid.castShadow = true;
    root.add(mid);

    // Metal rim crown
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.045, PERF.LOW ? 6 : 8, segs),
      metalMat,
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.34;
    root.add(rim);

    // Inner energy ring (flat)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.62, segs * 2),
      accentMat,
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.33;
    root.add(ring);

    // Kind-specific top
    if (kind === 'deck') {
      this._decorateDeck(root, stoneMat, metalMat, accentMat, wellMat);
    } else if (kind === 'extra') {
      this._decorateExtra(root, stoneMat, metalMat, accentMat, wellMat, segs);
    } else {
      this._decorateGrave(root, stoneMat, metalMat, accentMat, wellMat, segs);
    }

    // Soft glow disc
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, PERF.LOW ? 16 : 28),
      new THREE.MeshBasicMaterial({
        color: theme.glow,
        transparent: true,
        opacity: kind === 'grave' ? 0.18 : 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.36;
    root.add(glow);

    // Corner pylons
    const pylonGeo = new THREE.BoxGeometry(0.1, 0.28, 0.1);
    const crystalGeo = new THREE.OctahedronGeometry(0.055, 0);
    for (let i = 0; i < segs; i++) {
      if (PERF.LOW && i % 2 !== 0) continue;
      const a = (i / segs) * Math.PI * 2 + Math.PI / segs;
      const px = Math.cos(a) * 0.78;
      const pz = Math.sin(a) * 0.78;
      const pylon = new THREE.Mesh(pylonGeo, metalMat);
      pylon.position.set(px, 0.28, pz);
      root.add(pylon);
      const crystal = new THREE.Mesh(crystalGeo, accentMat);
      crystal.position.set(px, 0.46, pz);
      root.add(crystal);
    }

    // Card stack anchor — grave sits open on the platform
    const stackY = 0.4;
    const stack = new THREE.Group();
    stack.position.y = stackY;
    root.add(stack);

    // Invisible pick volume
    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 0.65, 12),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.position.y = 0.45;
    hit.userData = { type: 'pile', pile: kind, owner: this.owner };
    root.add(hit);

    // Floating label plate — beside platform so LP can sit under deck
    const labelMesh = makeLabelPlate(theme.label, theme.glow);
    const sideSign = this.owner === 'player' ? 1 : -1;
    if (kind === 'deck') {
      labelMesh.position.set(-sideSign * 1.15, 0.18, 0);
    } else {
      labelMesh.position.set(0, 0.18, sideSign * 1.05);
    }
    root.add(labelMesh);

    return {
      kind,
      stack,
      hit,
      glow,
      isPit,
      worldPos: new THREE.Vector3(x, stackY, z),
      count: 0,
      color: theme.stone,
      meshes: [],
      root,
    };
  }

  _decorateDeck(root, stoneMat, metalMat, accentMat, wellMat) {
    // Raised card-shaped shelf
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.06, 1.12),
      stoneMat,
    );
    pad.position.y = 0.32;
    root.add(pad);

    const recess = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.04, 1.02),
      wellMat,
    );
    recess.position.y = 0.35;
    root.add(recess);

    // Side rails
    const railGeo = new THREE.BoxGeometry(0.06, 0.1, 1.08);
    [-0.42, 0.42].forEach((sx) => {
      const rail = new THREE.Mesh(railGeo, metalMat);
      rail.position.set(sx, 0.36, 0);
      root.add(rail);
    });

    // Front accent gem
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), accentMat);
    gem.position.set(0, 0.42, 0.52);
    gem.scale.set(1.2, 0.7, 0.5);
    root.add(gem);
  }

  _decorateExtra(root, stoneMat, metalMat, accentMat, wellMat, segs) {
    // Dimensional well
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.42, 0.22, segs),
      wellMat,
    );
    well.position.y = 0.28;
    root.add(well);

    // Inner portal disc
    const portal = new THREE.Mesh(
      new THREE.CircleGeometry(0.38, PERF.LOW ? 16 : 28),
      new THREE.MeshStandardMaterial({
        color: 0x203060,
        emissive: 0x4060d0,
        emissiveIntensity: 0.45,
        metalness: 0.4,
        roughness: 0.35,
      }),
    );
    portal.rotation.x = -Math.PI / 2;
    portal.position.y = 0.34;
    root.add(portal);

    // Floating diamond above center
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), accentMat);
    diamond.position.y = 0.55;
    diamond.scale.set(0.7, 1.1, 0.7);
    root.add(diamond);

    // Cross energy bars
    const barGeo = new THREE.BoxGeometry(0.9, 0.03, 0.04);
    [0, Math.PI / 2].forEach((rot) => {
      const bar = new THREE.Mesh(barGeo, metalMat);
      bar.position.y = 0.36;
      bar.rotation.y = rot;
      root.add(bar);
    });
  }

  _decorateGrave(root, stoneMat, metalMat, accentMat, wellMat, segs) {
    // Open shallow basin — cards stay visible (مكشوفة)
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.7, 0.08, segs),
      stoneMat,
    );
    pad.position.y = 0.3;
    root.add(pad);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, PERF.LOW ? 16 : 28),
      new THREE.MeshStandardMaterial({
        color: 0x2a3548,
        emissive: 0x1a4060,
        emissiveIntensity: 0.35,
        roughness: 0.55,
        metalness: 0.25,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.345;
    root.add(floor);

    const inner = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.5, segs * 2),
      accentMat,
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.35;
    root.add(inner);

    const railGeo = new THREE.BoxGeometry(0.08, 0.12, 0.95);
    [-0.55, 0.55].forEach((sx) => {
      const rail = new THREE.Mesh(railGeo, metalMat);
      rail.position.set(sx, 0.38, 0);
      root.add(rail);
    });

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.08), stoneMat);
    head.position.set(0, 0.48, -0.58);
    root.add(head);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), accentMat);
    gem.position.set(0, 0.72, -0.58);
    root.add(gem);

    if (!PERF.LOW) {
      const boneMat = new THREE.MeshStandardMaterial({
        color: 0xb8b09a,
        roughness: 0.9,
        metalness: 0.05,
      });
      [-0.48, 0.48].forEach((sx) => {
        const skull = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 5), boneMat);
        skull.scale.set(1, 0.9, 1.1);
        skull.position.set(sx, 0.42, 0.48);
        root.add(skull);
      });
    }
  }

  getPickables() {
    return [this.deck.hit, this.extra.hit, this.grave.hit];
  }

  getWorldPosition(kind, out = new THREE.Vector3()) {
    const pile = this[kind];
    if (!pile) return out.set(0, 0, 0);
    return pile.stack.getWorldPosition(out);
  }

  /**
   * @param {string} kind
   * @param {number} count
   * @param {THREE.Texture} backTex
   * @param {Array<object>} [cardList] grave: face-up cards
   */
  setCount(kind, count, backTex, cardList) {
    const pile = this[kind];
    if (!pile) return;
    while (pile.stack.children.length) {
      pile.stack.remove(pile.stack.children[0]);
    }
    pile.meshes = [];
    pile.count = count;

    const n = Math.min(count, PERF.pileCardCap);
    const graveCards =
      kind === 'grave' && Array.isArray(cardList) ? cardList.slice(-n) : null;

    for (let i = 0; i < n; i++) {
      const sideMat = new THREE.MeshStandardMaterial({ color: pile.color, roughness: 0.6 });
      let faceMat;
      let showFront = false;

      if (graveCards) {
        const data = graveCards[i];
        const front = data?.img ? loadFront(data.img) : null;
        faceMat = new THREE.MeshStandardMaterial({
          map: front || backTex || sharedBackTexture,
          roughness: 0.45,
          metalness: 0.1,
        });
        showFront = true;
      } else {
        faceMat = new THREE.MeshStandardMaterial({
          map: backTex || sharedBackTexture,
          roughness: 0.5,
          metalness: 0.12,
        });
      }

      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(CARD_W, CARD_H, CARD_D),
        [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat],
      );
      mesh.rotation.x = -Math.PI / 2;
      if (showFront) {
        mesh.rotation.z = (i - (n - 1) / 2) * 0.12;
        mesh.position.x = (i - (n - 1) / 2) * 0.04;
        mesh.position.z = (i % 2 === 0 ? 1 : -1) * 0.03;
      }
      mesh.position.y = i * (CARD_D + 0.01);
      if (kind === 'extra') {
        mesh.position.y += 0.04;
        mesh.rotation.z = (i - n / 2) * 0.04;
      }
      mesh.castShadow = true;
      pile.stack.add(mesh);
      pile.meshes.push(mesh);
    }
    if (pile.glow) {
      pile.glow.material.opacity =
        kind === 'grave'
          ? 0.14 + Math.min(count, 10) * 0.02
          : count > 0
            ? 0.32
            : 0.14;
    }
  }
}

function makeLabelPlate(text, glowHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');

  // dark plate
  ctx.fillStyle = 'rgba(12, 18, 28, 0.82)';
  roundRect(ctx, 8, 10, 304, 52, 10);
  ctx.fill();

  // cyan border
  const col = `#${glowHex.toString(16).padStart(6, '0')}`;
  ctx.strokeStyle = col;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 2;
  roundRect(ctx, 8, 10, 304, 52, 10);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // accent bars
  ctx.fillStyle = col;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(22, 18, 4, 36);
  ctx.fillRect(294, 18, 4, 36);
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#e8f4ff';
  ctx.font = 'bold 28px "Segoe UI", Tahoma, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 160, 38);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 0.27),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/**
 * Minimal floating LP — thin glass plate + soft cyan glow.
 * @param {'player'|'opponent'} owner
 */
function createLpDisplay(owner) {
  const group = new THREE.Group();
  group.name = `LP_${owner}`;
  const isPlayer = owner === 'player';

  // Soft backlight disc
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 24),
    new THREE.MeshBasicMaterial({
      color: 0x40d0f0,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  glow.position.z = -0.02;
  group.add(glow);

  // Slim stone bar
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.38, 0.04),
    new THREE.MeshStandardMaterial({
      color: 0x2a3644,
      roughness: 0.35,
      metalness: 0.55,
      emissive: 0x1a6080,
      emissiveIntensity: 0.25,
    }),
  );
  group.add(bar);

  // Thin cyan edge
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.02, 0.045),
    new THREE.MeshStandardMaterial({
      color: 0x70e8ff,
      emissive: 0x40d0f0,
      emissiveIntensity: 0.7,
      metalness: 0.5,
      roughness: 0.25,
    }),
  );
  edge.position.y = -0.18;
  group.add(edge);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.08, 0.34),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  plate.position.z = 0.025;
  group.add(plate);

  // Face camera: slight upward tilt (readable from elevated cam)
  group.rotation.x = -0.4;

  function paint(value) {
    const v = Math.max(0, Math.floor(value));
    ctx.clearRect(0, 0, 512, 160);

    ctx.fillStyle = 'rgba(6, 14, 22, 0.55)';
    roundRect(ctx, 8, 8, 496, 144, 12);
    ctx.fill();

    ctx.fillStyle = 'rgba(140, 220, 240, 0.75)';
    ctx.font = '600 22px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isPlayer ? 'LP' : 'LP · الخصم', 256, 40);

    ctx.fillStyle = '#f2fbff';
    ctx.font = '700 78px "Segoe UI", Tahoma, sans-serif';
    ctx.shadowColor = 'rgba(60, 200, 230, 0.55)';
    ctx.shadowBlur = 12;
    ctx.fillText(String(v), 256, 100);
    ctx.shadowBlur = 0;

    if (v > 0 && v <= 2000) {
      ctx.strokeStyle = 'rgba(255, 100, 80, 0.8)';
      ctx.lineWidth = 3;
      roundRect(ctx, 8, 8, 496, 144, 12);
      ctx.stroke();
    }

    tex.needsUpdate = true;
  }

  paint(8000);

  return {
    group,
    setValue(value) {
      paint(value);
    },
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
