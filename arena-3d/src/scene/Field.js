import * as THREE from 'three';
import { makeZonePadTexture } from './textures.js';
import { PERF } from '../perf.js';

export const ZONE_W = 1.05;
export const ZONE_H = 1.45;
const GAP_X = 0.18;
// مسافة معقولة بين الصفين (مراكز ≈ 1.65) دون تداخل
const MONSTER_Z = { player: 1.7, opponent: -1.7 };
const ST_Z = { player: 3.35, opponent: -3.35 };

function makeRuneRingTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(90, 185, 200, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(64, 64, 35, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const runeTex = makeRuneRingTex();

const slabMat = new THREE.MeshStandardMaterial({
  color: 0x1f242c,
  roughness: 0.35,
  metalness: 0.65,
});

const borderTrimMat = new THREE.MeshStandardMaterial({
  color: 0xc8a452,
  roughness: 0.25,
  metalness: 0.85,
});

/**
 * 3D stone & metal zones — shared hover FX.
 */
export class Field {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Field';
    this.zones = [];
    this._hovered = null;
    this._padTexMonster = makeZonePadTexture('monster');
    this._padTexSpell = makeZonePadTexture('spelltrap');
    this._clock = 0;

    // One shared magic ring + particles for the hovered zone
    this._fxRing = new THREE.Mesh(
      new THREE.CircleGeometry(0.7, PERF.LOW ? 24 : 40),
      new THREE.MeshBasicMaterial({
        map: runeTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    this._fxRing.rotation.x = -Math.PI / 2;
    this._fxRing.visible = false;

    const pCount = PERF.LOW ? 8 : 16;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(pCount * 3);
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    this._fxParticles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0x78c8d0,
        size: 0.06,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    this._fxParticles.visible = false;
    this._pCount = pCount;

    this._buildSide('player', MONSTER_Z.player, ST_Z.player);
    this._buildSide('opponent', MONSTER_Z.opponent, ST_Z.opponent);
    this.group.add(this._fxRing, this._fxParticles);
    scene.add(this.group);
  }

  _buildSide(owner, monsterZ, stZ) {
    const monsterCount = 5;
    const totalW = monsterCount * ZONE_W + (monsterCount - 1) * GAP_X;
    const startX = -totalW / 2 + ZONE_W / 2;
    for (let i = 0; i < monsterCount; i++) {
      this._addZone({
        owner,
        kind: 'monster',
        index: i,
        x: startX + i * (ZONE_W + GAP_X),
        z: monsterZ,
      });
    }
    const stCount = 3;
    const stTotal = stCount * ZONE_W + (stCount - 1) * GAP_X;
    const stStart = -stTotal / 2 + ZONE_W / 2;
    for (let i = 0; i < stCount; i++) {
      this._addZone({
        owner,
        kind: 'spelltrap',
        index: i,
        x: stStart + i * (ZONE_W + GAP_X),
        z: stZ,
      });
    }
  }

  _addZone({ owner, kind, index, x, z }) {
    const heightJitter = PERF.LOW ? 0 : (Math.random() - 0.5) * 0.02;
    const yBoost = kind === 'spelltrap' ? 0.04 : 0;
    
    // Outer Obsidian Base Slab
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(ZONE_W + 0.12, 0.07, ZONE_H + 0.12),
      slabMat,
    );
    slab.position.set(x, 0.23 + heightJitter + yBoost, z);
    slab.receiveShadow = PERF.shadows;
    slab.castShadow = PERF.shadows;

    // Metallic Bevel Trim Rim
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(ZONE_W + 0.14, 0.02, ZONE_H + 0.14),
      borderTrimMat,
    );
    trim.position.set(x, 0.255 + heightJitter + yBoost, z);

    const mat = new THREE.MeshStandardMaterial({
      map: kind === 'monster' ? this._padTexMonster : this._padTexSpell,
      transparent: true,
      opacity: 0.96,
      roughness: 0.25,
      metalness: 0.15,
      side: THREE.DoubleSide,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ZONE_W, ZONE_H), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.27 + heightJitter + yBoost, z);
    mesh.receiveShadow = PERF.shadows;

    const zone = {
      owner,
      kind,
      index,
      mesh,
      slab,
      trim,
      card: null,
      occupied: false,
      heightJitter,
    };

    mesh.userData = { type: 'zone', zone };
    slab.userData = { type: 'zone', zone };

    this.group.add(slab, trim, mesh);
    this.zones.push(zone);
  }

  getPickables() {
    return this.zones.flatMap((z) => [z.mesh, z.slab]);
  }

  setHovered(zone) {
    if (this._hovered === zone) return;
    if (this._hovered) {
      this._hovered.mesh.material.emissive.setHex(0x000000);
      this._hovered.mesh.material.emissiveIntensity = 0;
    }
    this._hovered = zone || null;
    if (zone) {
      zone.mesh.material.emissive.setHex(0x3aa8b8);
      zone.mesh.material.emissiveIntensity = 0.32;
      const y = zone.mesh.position.y + 0.02;
      this._fxRing.position.set(zone.mesh.position.x, y, zone.mesh.position.z);
      this._fxParticles.position.set(zone.mesh.position.x, y, zone.mesh.position.z);
      this._fxRing.visible = true;
      this._fxParticles.visible = true;
      this._fxRing.material.opacity = 0.85;
      this._fxParticles.material.opacity = 0.85;
    } else {
      this._fxRing.visible = false;
      this._fxParticles.visible = false;
      this._fxRing.material.opacity = 0;
      this._fxParticles.material.opacity = 0;
    }
  }

  clearHover() {
    this.setHovered(null);
  }

  update(dt) {
    if (!this._hovered || !this._fxRing.visible) return;
    this._clock += dt;
    this._fxRing.rotation.z += dt * 1.2;
    if (PERF.LOW && (this._clock * 30 | 0) % 2) return;
    const arr = this._fxParticles.geometry.attributes.position.array;
    for (let i = 0; i < this._pCount; i++) {
      const a = (i / this._pCount) * Math.PI * 2 + this._clock * 1.5;
      const r = 0.5 + Math.sin(this._clock * 3 + i) * 0.06;
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 1] = 0.05;
      arr[i * 3 + 2] = Math.sin(a) * r;
    }
    this._fxParticles.geometry.attributes.position.needsUpdate = true;
  }

  getZone(owner, kind, index) {
    return this.zones.find(
      (z) => z.owner === owner && z.kind === kind && z.index === index,
    );
  }

  findEmpty(owner, kind = 'monster') {
    return this.zones.find(
      (z) => z.owner === owner && z.kind === kind && !z.occupied,
    );
  }
}
