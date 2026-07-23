import * as THREE from 'three';

// Fast PRNG noise for canvas patterns
function fastNoise(x, y) {
  let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) & 0x7fffffff) / 0x7fffffff;
}

/** Polished high-end marble — warm cream base with gold, taupe & charcoal veins */
export function makeStoneTexture(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Cream ceramic base gradient
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#fbf8f0');
  bg.addColorStop(0.5, '#f3ece0');
  bg.addColorStop(1, '#e8dfcf');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Fast texture noise overlay
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const n = (fastNoise(x, y) - 0.5) * 18;
      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, Math.max(0, data[idx] + n));
      data[idx + 1] = Math.min(255, Math.max(0, data[idx + 1] + n * 0.95));
      data[idx + 2] = Math.min(255, Math.max(0, data[idx + 2] + n * 0.9));
    }
  }
  ctx.putImageData(img, 0, 0);

  // Organic marble veins
  const drawVein = (alpha, width, color, count = 10) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < count; s++) {
      x += (Math.random() - 0.47) * 60;
      y += (Math.random() - 0.49) * 55;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  // Primary gold/bronze veins
  for (let i = 0; i < 6; i++) {
    drawVein(0.35, 2.5 + Math.random() * 2.5, '#c89e54', 12);
  }
  // Charcoal deep veins
  for (let i = 0; i < 8; i++) {
    drawVein(0.28, 1.5 + Math.random() * 2.0, '#787068', 10);
  }
  // Soft grey hairline veins
  for (let i = 0; i < 14; i++) {
    drawVein(0.18, 0.8 + Math.random() * 1.0, '#a09888', 8);
  }
  ctx.globalAlpha = 1;

  // Gloss Reflection Overlay
  const gloss = ctx.createLinearGradient(0, 0, size, size);
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  gloss.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  gloss.addColorStop(1, 'rgba(220, 200, 180, 0.1)');
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2.2);
  tex.anisotropy = 16;
  return tex;
}

/** Ash & ruined soil ground */
export function makeDirtTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#262a30';
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (Math.random() - 0.5) * 35;
    data[i] = Math.min(255, Math.max(0, data[i] + n));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n * 1.05));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n * 1.15));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = 16;
  return tex;
}

/** Ultra-realistic high-detail meadow grass texture */
export function makeGrassTexture(size = 1024) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Rich organic meadow base gradient
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#427834');
  bg.addColorStop(0.35, '#2f5a25');
  bg.addColorStop(0.7, '#24471c');
  bg.addColorStop(1, '#1b3815');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Rich soil & moss patches
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 48; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 30 + Math.random() * 80;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, Math.random() > 0.5 ? '#5c462e' : '#2b4d24');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Dense multi-layered grass blades
  const bladeColors = [
    'rgba(195, 230, 110, 0.55)', // bright tip
    'rgba(140, 195, 80, 0.5)',   // spring green
    'rgba(75, 145, 60, 0.55)',   // medium green
    'rgba(45, 95, 38, 0.6)',     // dark blade
    'rgba(25, 60, 24, 0.65)',    // shadow root
    'rgba(210, 190, 85, 0.35)',  // dried golden blade
  ];

  const count = size * 12;
  for (let i = 0; i < count; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 4 + Math.random() * 12;
    const angle = (Math.random() - 0.5) * 0.8;
    const color = bladeColors[Math.floor(Math.random() * bladeColors.length)];

    ctx.strokeStyle = color;
    ctx.lineWidth = 1 + Math.random() * 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + angle * len * 0.6,
      y - len * 0.5,
      x + angle * len,
      y - len
    );
    ctx.stroke();
  }

  // Micro flower & clover specks in background grass
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 1.8;
    const roll = Math.random();
    ctx.fillStyle = roll > 0.7 ? '#f5f0d8' : roll > 0.4 ? '#e8d468' : '#70b8e8';
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.anisotropy = 16;
  return tex;
}

/** Grass bump map for realistic 3D light catching on ground blades */
export function makeGrassBumpMap(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.4;

  for (let i = 0; i < size * 6; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 3 + Math.random() * 8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 4, y - len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.anisotropy = 16;
  return tex;
}

/** Kept for compatibility */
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

/** Detailed ruin wall: stone blocks + cyan glowing channels */
export function makeWallTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3a4452';
  ctx.fillRect(0, 0, size, size);

  const bw = 64;
  const bh = 36;
  for (let row = 0; row < size / bh; row++) {
    const offset = (row % 2) * (bw * 0.5);
    for (let col = -1; col < size / bw + 1; col++) {
      const x = col * bw + offset;
      const y = row * bh;
      ctx.strokeStyle = 'rgba(18,24,32,0.6)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, bw - 2, bh - 2);
    }
  }

  ctx.globalAlpha = 0.5;
  for (const x of [size * 0.25, size * 0.75]) {
    const g = ctx.createLinearGradient(x - 5, 0, x + 5, 0);
    g.addColorStop(0, 'rgba(40,160,190,0)');
    g.addColorStop(0.5, 'rgba(90,220,250,0.85)');
    g.addColorStop(1, 'rgba(40,160,190,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 4, 0, 8, size);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 2.4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Zone pad — polished marble ceramic inset with gold borders and zone icons */
export function makeZonePadTexture(kind = 'monster') {
  const w = 256;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Outer obsidian frame
  ctx.fillStyle = '#161920';
  roundPoly(ctx, 2, 2, w - 4, h - 4, 16);
  ctx.fill();

  // Marble Base
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#f6f1e6');
  g.addColorStop(0.5, '#eae2d4');
  g.addColorStop(1, '#d8cfc0');
  ctx.fillStyle = g;
  roundPoly(ctx, w * 0.06, h * 0.05, w * 0.88, h * 0.9, 14);
  ctx.fill();

  // Dark Inner Glass Inset
  const insetG = ctx.createLinearGradient(0, 0, 0, h);
  if (kind === 'monster') {
    insetG.addColorStop(0, 'rgba(20, 40, 46, 0.82)');
    insetG.addColorStop(1, 'rgba(12, 26, 32, 0.92)');
  } else if (kind === 'spelltrap') {
    insetG.addColorStop(0, 'rgba(40, 20, 46, 0.82)');
    insetG.addColorStop(1, 'rgba(26, 12, 32, 0.92)');
  } else {
    insetG.addColorStop(0, 'rgba(30, 34, 40, 0.82)');
    insetG.addColorStop(1, 'rgba(16, 18, 24, 0.92)');
  }
  ctx.fillStyle = insetG;
  roundPoly(ctx, w * 0.12, h * 0.1, w * 0.76, h * 0.8, 10);
  ctx.fill();

  // Engraved Gold Border
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.85)';
  ctx.lineWidth = 4;
  roundPoly(ctx, w * 0.06, h * 0.05, w * 0.88, h * 0.9, 14);
  ctx.stroke();

  // Inner Cyan/Magenta Glow Line
  ctx.strokeStyle = kind === 'monster' ? 'rgba(78, 200, 232, 0.75)' : 'rgba(212, 120, 240, 0.75)';
  ctx.lineWidth = 2;
  roundPoly(ctx, w * 0.12, h * 0.1, w * 0.76, h * 0.8, 10);
  ctx.stroke();

  // Central Zone Emblem
  const cx = w / 2;
  const cy = h / 2;
  ctx.save();
  ctx.translate(cx, cy);

  if (kind === 'monster') {
    // Crossed Swords / Monster Crest
    ctx.strokeStyle = 'rgba(78, 200, 232, 0.55)';
    ctx.fillStyle = 'rgba(78, 200, 232, 0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-14, -14); ctx.lineTo(14, 14);
    ctx.moveTo(14, -14); ctx.lineTo(-14, 14);
    ctx.stroke();
  } else if (kind === 'spelltrap') {
    // Magic Star
    ctx.strokeStyle = 'rgba(212, 120, 240, 0.55)';
    ctx.fillStyle = 'rgba(212, 120, 240, 0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const angle = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      const x = Math.cos(angle) * 18;
      const y = Math.sin(angle) * 18;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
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

