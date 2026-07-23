import * as THREE from 'three';

function noise2(x, y) {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** Cool slate stone with faint cyan World Legacy veins */
export function makeStoneTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n =
        noise2(x * 0.04, y * 0.04) * 0.55 +
        noise2(x * 0.12, y * 0.12) * 0.3 +
        noise2(x * 0.35, y * 0.35) * 0.15;
      const crack =
        Math.abs(Math.sin(x * 0.08 + noise2(x * 0.02, y * 0.02) * 6) *
          Math.cos(y * 0.07)) > 0.93
          ? 0.45
          : 1;
      const base = 72 + n * 48;
      const i = (y * size + x) * 4;
      img.data[i] = base * 0.85 * crack;
      img.data[i + 1] = base * 0.92 * crack;
      img.data[i + 2] = (base * 1.05 + 12) * crack;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // cyan energy veins
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < 18; i++) {
    const x0 = Math.random() * size;
    const y0 = Math.random() * size;
    ctx.strokeStyle = 'rgb(60,180,210)';
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    let x = x0;
    let y = y0;
    for (let s = 0; s < 8; s++) {
      x += (Math.random() - 0.5) * 40;
      y += (Math.random() - 0.3) * 50;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.anisotropy = 8;
  return tex;
}

/** Ash / ruined ground */
export function makeDirtTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = noise2(x * 0.05, y * 0.05) * 0.6 + noise2(x * 0.2, y * 0.2) * 0.4;
      const i = (y * size + x) * 4;
      img.data[i] = 32 + n * 28;
      img.data[i + 1] = 36 + n * 30;
      img.data[i + 2] = 42 + n * 36;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

/** Kept for compatibility — dark metallic panels */
export function makeFoliageTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1a2430';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = `rgb(${40 + Math.random() * 30},${50 + Math.random() * 40},${60 + Math.random() * 50})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 8 + Math.random() * 20, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Detailed ruin wall: stone blocks + cyan veins + carved panels */
export function makeWallTexture(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // base slate
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n =
        noise2(x * 0.05, y * 0.05) * 0.5 +
        noise2(x * 0.18, y * 0.18) * 0.35 +
        noise2(x * 0.5, y * 0.5) * 0.15;
      const base = 68 + n * 42;
      const i = (y * size + x) * 4;
      img.data[i] = base * 0.82;
      img.data[i + 1] = base * 0.9;
      img.data[i + 2] = base * 1.05 + 10;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // brick / block grid
  const bw = 64;
  const bh = 36;
  for (let row = 0; row < size / bh; row++) {
    const offset = (row % 2) * (bw * 0.5);
    for (let col = -1; col < size / bw + 1; col++) {
      const x = col * bw + offset;
      const y = row * bh;
      ctx.strokeStyle = 'rgba(18,24,32,0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, bw - 2, bh - 2);
      // subtle bevel highlight
      ctx.strokeStyle = 'rgba(140,160,180,0.12)';
      ctx.beginPath();
      ctx.moveTo(x + 3, y + bh - 3);
      ctx.lineTo(x + 3, y + 3);
      ctx.lineTo(x + bw - 3, y + 3);
      ctx.stroke();
    }
  }

  // vertical energy channels
  ctx.globalAlpha = 0.55;
  for (const x of [size * 0.18, size * 0.5, size * 0.82]) {
    const g = ctx.createLinearGradient(x - 6, 0, x + 6, 0);
    g.addColorStop(0, 'rgba(40,160,190,0)');
    g.addColorStop(0.5, 'rgba(90,220,250,0.85)');
    g.addColorStop(1, 'rgba(40,160,190,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 5, 0, 10, size);
  }
  ctx.globalAlpha = 1;

  // horizontal molding bands
  for (const y of [size * 0.22, size * 0.55, size * 0.88]) {
    ctx.fillStyle = 'rgba(30,40,52,0.45)';
    ctx.fillRect(0, y - 5, size, 10);
    ctx.fillStyle = 'rgba(70,190,220,0.25)';
    ctx.fillRect(0, y - 1, size, 2);
  }

  // carved panel rectangles
  ctx.strokeStyle = 'rgba(100,210,235,0.4)';
  ctx.lineWidth = 3;
  for (const [px, py] of [
    [size * 0.28, size * 0.34],
    [size * 0.62, size * 0.34],
    [size * 0.45, size * 0.68],
  ]) {
    ctx.strokeRect(px - 40, py - 28, 80, 56);
    ctx.strokeStyle = 'rgba(60,140,170,0.25)';
    ctx.strokeRect(px - 28, py - 16, 56, 32);
    ctx.strokeStyle = 'rgba(100,210,235,0.4)';
  }

  // cracks
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = 'rgba(12,16,22,0.9)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 50;
      y += Math.random() * 40;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  // long wall face (~12m) needs more U tiles so bricks read correctly
  tex.repeat.set(3.5, 2.4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Zone pad — carved relic stone */
export function makeZonePadTexture(kind = 'monster') {
  const w = 256;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#6a7584');
  g.addColorStop(0.5, '#4a5564');
  g.addColorStop(1, '#3a4450');
  ctx.fillStyle = g;
  roundPoly(ctx, w * 0.08, h * 0.06, w * 0.84, h * 0.88, 22);
  ctx.fill();

  ctx.fillStyle = kind === 'monster' ? 'rgba(30,70,90,0.55)' : 'rgba(40,50,70,0.5)';
  roundPoly(ctx, w * 0.16, h * 0.12, w * 0.68, h * 0.76, 16);
  ctx.fill();

  ctx.strokeStyle = 'rgba(80,200,230,0.7)';
  ctx.lineWidth = 8;
  roundPoly(ctx, w * 0.08, h * 0.06, w * 0.84, h * 0.88, 22);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(180,220,240,0.35)';
  ctx.lineWidth = 2;
  roundPoly(ctx, w * 0.12, h * 0.09, w * 0.76, h * 0.82, 18);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function roundPoly(ctx, x, y, w, h, r) {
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
