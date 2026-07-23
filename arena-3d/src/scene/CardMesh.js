import * as THREE from 'three';
import { ZONE_W, ZONE_H } from './Field.js';
import { animator } from '../anim.js';
import { PERF } from '../perf.js';
import { cardBackUrl } from '../assetUrl.js';

export const CARD_W = ZONE_W * 0.92;
export const CARD_H = ZONE_H * 0.92;
const CARD_D = 0.04;

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

function loadTexture(url) {
  if (textureCache.has(url)) return textureCache.get(url);
  const tex = textureLoader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(url, tex);
  return tex;
}

function makeFallbackTexture(title, color = '#1c3358') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, color);
  g.addColorStop(1, '#0a1220');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 720);
  ctx.strokeStyle = '#c9973a';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, 480, 688);
  ctx.fillStyle = '#f0d18a';
  ctx.font = 'bold 36px Rajdhani, sans-serif';
  ctx.textAlign = 'center';
  wrapText(ctx, title || 'بطاقة', 256, 360, 420, 42);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text).split(/\s+/);
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = w;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, yy);
}

function makeStatsTexture(atk, def) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(2, 8, 18, 0.97)';
  ctx.fillRect(4, 4, 504, 120);
  ctx.strokeStyle = '#d8fbff';
  ctx.lineWidth = 7;
  ctx.strokeRect(6.5, 6.5, 499, 115);
  ctx.font = 'bold 68px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowBlur = 18;
  ctx.shadowColor = '#ff1828';
  ctx.fillStyle = '#ff4a55';
  ctx.fillText(String(atk ?? 0), 152, 66);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('/', 256, 66);
  ctx.shadowBlur = 18;
  ctx.shadowColor = '#168dff';
  ctx.fillStyle = '#4ab5ff';
  ctx.fillText(String(def ?? 0), 360, 66);
  ctx.shadowBlur = 0;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Official-style card back art (public/cards) */
export const CARD_BACK_URL = cardBackUrl();
export const sharedBackTexture = loadTexture(CARD_BACK_URL);

/**
 * Thin 3D card mesh with front art / fallback and patterned back.
 */
export class CardMesh {
  /**
   * @param {{ id?: string|number, name: string, img?: string|null, type?: string, atk?: number|null, def?: number|null, level?: number|null }} data
   */
  constructor(data) {
    this.data = data;
    this.selected = false;
    this.baseY = 0.32;
    this.positionMode = 'atk'; // 'atk' | 'def'
    this.faceDown = false;
    this.zone = null;

    const front = data.img
      ? loadTexture(data.img)
      : makeFallbackTexture(data.name);

    this._frontMat = new THREE.MeshStandardMaterial({
      map: front,
      roughness: 0.22,
      metalness: 0.12,
    });
    this._backMat = new THREE.MeshStandardMaterial({
      map: sharedBackTexture,
      roughness: 0.3,
      metalness: 0.15,
    });
    const side = new THREE.MeshStandardMaterial({
      color: 0x1c1712,
      roughness: 0.35,
      metalness: 0.35,
    });

    const materials = [side, side, side, side, this._frontMat, this._backMat];
    const geo = new THREE.BoxGeometry(CARD_W, CARD_H, CARD_D);
    this.mesh = new THREE.Mesh(geo, materials);
    this.mesh.castShadow = PERF.shadows;
    this.mesh.receiveShadow = PERF.shadows;
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = this.baseY;
    this.mesh.userData = { type: 'card', card: this };

    const isMonster = data.type === 'monster' || data.type === 'extra';
    this.statPlate = null;
    if (isMonster) {
      const statsTexture = makeStatsTexture(data.atk, data.def);
      this.statPlate = new THREE.Mesh(
        new THREE.PlaneGeometry(CARD_W * 1.22, 0.34),
        new THREE.MeshBasicMaterial({
          map: statsTexture,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      this.statPlate.rotation.x = -Math.PI / 2;
      this.statPlate.renderOrder = 3;
    }

    const glowGeo = new THREE.PlaneGeometry(CARD_W * 1.08, CARD_H * 1.08);
    this.glow = new THREE.Mesh(
      glowGeo,
      new THREE.MeshBasicMaterial({
        color: 0xc9973a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.glow.rotation.x = -Math.PI / 2;
    this.glow.position.y = 0.28;
    this.glow.visible = false;
  }

  _ownerYaw() {
    return this.zone?.owner === 'opponent' ? Math.PI : 0;
  }

  _applyOrientation(animate = true) {
    const yaw = this._ownerYaw();
    // DEF: rotate 90° in plane; face-down: flip so back shows (rotate around local Y after flat)
    let zRot = yaw;
    if (this.positionMode === 'def') zRot += Math.PI / 2;

    // Face-down: flip 180 around Y while flat → show back when looking from above
    // With rotation.x = -PI/2, flipping rotation.y by PI shows the back face upward.
    const yRot = this.faceDown ? Math.PI : 0;

    if (animate) {
      animator.to(this.mesh.rotation, 'z', zRot, 280);
      animator.to(this.mesh.rotation, 'y', yRot, 280);
    } else {
      this.mesh.rotation.z = zRot;
      this.mesh.rotation.y = yRot;
    }
  }

  /** ضع شارة الإحصاءات على أرض الملعب؛ تستخدم أيضاً مع الاستدعاء الطقسي. */
  placeStatsOnZone(zone, parent, visible = !this.faceDown) {
    if (!this.statPlate) return;
    if (!this.statPlate.parent) parent.add(this.statPlate);
    const { x, z } = zone.mesh.position;
    // جهة اللاعب يوجد خلفها صف السحر/الفخ؛ ضع الشارة نحو منتصف الملعب كي لا تُحجب.
    const towardCenter = zone.owner === 'player' ? -1 : 1;
    this.statPlate.position.set(
      x,
      zone.mesh.position.y + 0.02,
      z + CARD_H * 0.76 * towardCenter,
    );
    this.statPlate.visible = visible;
  }

  /**
   * @param {import('./Field.js').Field['zones'][number]} zone
   * @param {THREE.Scene|THREE.Group} parent
   * @param {{ faceDown?: boolean, positionMode?: 'atk'|'def', from?: THREE.Vector3, animate?: boolean }} [opts]
   */
  placeOnZone(zone, parent, opts = {}) {
    if (zone.card) return false;
    const { x, z } = zone.mesh.position;
    const faceDown = !!opts.faceDown;
    const positionMode = opts.positionMode || 'atk';

    if (!this.mesh.parent) parent.add(this.mesh);
    if (!this.glow.parent) parent.add(this.glow);

    this.zone = zone;
    zone.card = this;
    zone.occupied = true;
    this.faceDown = faceDown;
    this.positionMode = positionMode;

    const target = { x, y: zone.mesh.position.y + 0.04, z };
    this.baseY = target.y;
    this.glow.position.set(x, zone.mesh.position.y - 0.01, z);
    // شارة كبيرة أمام البطاقة كي تبقى واضحة دون حجب الرسم.
    this.placeStatsOnZone(zone, parent, !faceDown);

    if (opts.from && opts.animate !== false) {
      this.mesh.position.copy(opts.from);
      animator.toVec3(this.mesh.position, target, 360);
    } else {
      this.mesh.position.set(x, this.baseY, z);
    }

    this._applyOrientation(opts.animate !== false);
    return true;
  }

  setPositionMode(mode) {
    if (this.positionMode === mode) return;
    this.positionMode = mode;
    this._applyOrientation(true);
  }

  togglePosition() {
    this.setPositionMode(this.positionMode === 'atk' ? 'def' : 'atk');
  }

  setFaceDown(on) {
    this.faceDown = on;
    if (this.statPlate) this.statPlate.visible = !on;
    this._applyOrientation(true);
  }

  setSelected(on) {
    this.selected = on;
    this.glow.visible = on;
    this.glow.material.opacity = on ? 0.55 : 0;
    const y = on ? this.baseY + 0.18 : this.baseY;
    animator.to(this.mesh.position, 'y', y, 180);
  }

  sendToGraveVisual() {
    // Brief lift then remove — caller handles data
    animator.to(this.mesh.position, 'y', this.baseY + 0.6, 200);
    animator.to(this.mesh.scale, 'x', 0.01, 280);
    animator.to(this.mesh.scale, 'y', 0.01, 280);
    animator.to(this.mesh.scale, 'z', 0.01, 280);
  }

  /**
   * Animate card falling into a grave pit position.
   * @param {THREE.Vector3} pitPos
   * @returns {Promise<void>}
   */
  dropIntoPit(pitPos) {
    return new Promise((resolve) => {
      const start = this.mesh.position.clone();
      animator.toVec3(this.mesh.position, { x: pitPos.x, y: start.y + 0.8, z: pitPos.z }, 280);
      setTimeout(() => {
        animator.toVec3(this.mesh.position, { x: pitPos.x, y: pitPos.y - 0.2, z: pitPos.z }, 400);
        animator.to(this.mesh.rotation, 'x', this.mesh.rotation.x + 1.2, 400);
        animator.to(this.mesh.scale, 'x', 0.2, 400);
        animator.to(this.mesh.scale, 'y', 0.2, 400);
        animator.to(this.mesh.scale, 'z', 0.2, 400);
        setTimeout(() => {
          animator.to(this.mesh.scale, 'x', 0.01, 200);
          animator.to(this.mesh.scale, 'y', 0.01, 200);
          animator.to(this.mesh.scale, 'z', 0.01, 200);
          setTimeout(resolve, 220);
        }, 420);
      }, 300);
    });
  }

  dispose() {
    if (this.zone) {
      this.zone.card = null;
      this.zone.occupied = false;
      this.zone = null;
    }
    this.mesh.parent?.remove(this.mesh);
    this.glow.parent?.remove(this.glow);
    if (this.statPlate) {
      this.statPlate.parent?.remove(this.statPlate);
      this.statPlate.geometry.dispose();
      this.statPlate.material.map?.dispose();
      this.statPlate.material.dispose();
    }
  }
}
