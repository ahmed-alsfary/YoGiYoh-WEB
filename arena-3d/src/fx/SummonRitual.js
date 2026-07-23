import * as THREE from 'three';
import { animator } from '../anim.js';

function magicCircleTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.translate(256, 256);
  ctx.strokeStyle = 'rgba(60, 210, 240, 0.95)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 200, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 150, 0, Math.PI * 2);
  ctx.stroke();
  // runes ring
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = 'rgba(160,240,255,0.85)';
    ctx.fillRect(-6, -190, 12, 24);
    ctx.restore();
  }
  // hexagram-ish
  ctx.strokeStyle = 'rgba(100,220,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * 120;
    const y = Math.sin(a) * 120;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const circleTex = magicCircleTexture();

/**
 * Summon ritual: circle → green light → shake → portal → card reveal.
 */
export function playSummonRitual(scene, zone, cardMesh, { faceDown = false } = {}) {
  return new Promise((resolve) => {
    const x = zone.mesh.position.x;
    const z = zone.mesh.position.z;
    const padY = zone.mesh.position.y;
    cardMesh.baseY = padY + 0.04;
    const fx = new THREE.Group();
    fx.position.set(x, padY + 0.02, z);
    scene.add(fx);

    // Magic circle
    const circle = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 48),
      new THREE.MeshBasicMaterial({
        map: circleTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    circle.rotation.x = -Math.PI / 2;
    fx.add(circle);

    const light = new THREE.PointLight(0x40e0ff, 0, 5);
    light.position.y = 0.8;
    fx.add(light);

    // Portal torus
    const portal = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.06, 12, 48),
      new THREE.MeshBasicMaterial({
        color: 0x40e0ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    portal.rotation.x = Math.PI / 2;
    portal.position.y = 0.5;
    fx.add(portal);

    // Particles
    const pCount = 40;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 0.2;
      pPos[i * 3 + 1] = Math.random() * 0.2;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 0.2;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const sparks = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0xa0e8ff,
        size: 0.06,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    fx.add(sparks);

    // Prepare card invisible / scaled down underground
    if (!cardMesh.mesh.parent) scene.add(cardMesh.mesh);
    if (!cardMesh.glow.parent) scene.add(cardMesh.glow);
    cardMesh.zone = zone;
    zone.card = cardMesh;
    zone.occupied = true;
    cardMesh.faceDown = faceDown;
    cardMesh.positionMode = 'atk';
    cardMesh.mesh.position.set(x, -0.4, z);
    cardMesh.mesh.scale.set(0.01, 0.01, 0.01);
    cardMesh.glow.position.set(x, padY - 0.01, z);
    // بطاقات اللاعب تمرّ من هذا المسار، لذا أضف شارة الإحصاءات هنا أيضاً.
    cardMesh.placeStatsOnZone(zone, scene, false);
    cardMesh.mesh.visible = false;
    cardMesh._applyOrientation(false);

    const slab = zone.slab;
    const slabBaseY = slab ? slab.position.y : 0.24;

    const t0 = performance.now();
    const phases = [
      { at: 0, run: () => {} },
      {
        at: 50,
        run: () => {
          animator.to(circle.material, 'opacity', 0.95, 400);
          animator.to(circle.scale, 'x', 1.15, 500);
          animator.to(circle.scale, 'y', 1.15, 500);
        },
      },
      {
        at: 450,
        run: () => {
          animator.to(light, 'intensity', 3.5, 300);
          animator.to(sparks.material, 'opacity', 0.9, 200);
        },
      },
      {
        at: 700,
        run: () => {
          // shake stones
          if (slab) {
            const shake = setInterval(() => {
              slab.position.y = slabBaseY + (Math.random() - 0.5) * 0.04;
              slab.rotation.z = (Math.random() - 0.5) * 0.02;
            }, 40);
            setTimeout(() => {
              clearInterval(shake);
              slab.position.y = slabBaseY;
              slab.rotation.z = 0;
            }, 450);
          }
        },
      },
      {
        at: 900,
        run: () => {
          animator.to(portal.material, 'opacity', 0.95, 250);
          animator.to(portal.scale, 'x', 1.4, 400);
          animator.to(portal.scale, 'y', 1.4, 400);
          animator.to(portal.position, 'y', 1.1, 400);
        },
      },
      {
        at: 1200,
        run: () => {
          cardMesh.mesh.visible = true;
          if (cardMesh.statPlate) cardMesh.statPlate.visible = !cardMesh.faceDown;
          cardMesh.mesh.position.set(x, 0.1, z);
          cardMesh.mesh.scale.set(0.2, 0.2, 0.2);
          animator.toVec3(cardMesh.mesh.position, { x, y: cardMesh.baseY, z }, 500);
          animator.to(cardMesh.mesh.scale, 'x', 1, 500);
          animator.to(cardMesh.mesh.scale, 'y', 1, 500);
          animator.to(cardMesh.mesh.scale, 'z', 1, 500);
        },
      },
      {
        at: 1800,
        run: () => {
          animator.to(circle.material, 'opacity', 0, 400);
          animator.to(portal.material, 'opacity', 0, 400);
          animator.to(light, 'intensity', 0, 400);
          animator.to(sparks.material, 'opacity', 0, 300);
        },
      },
      {
        at: 2300,
        run: () => {
          scene.remove(fx);
          resolve();
        },
      },
    ];

    let idx = 0;
    function tick() {
      const elapsed = performance.now() - t0;
      while (idx < phases.length && elapsed >= phases[idx].at) {
        phases[idx].run();
        idx += 1;
      }
      // animate circle spin + sparks rise
      circle.rotation.z += 0.04;
      portal.rotation.z += 0.06;
      const arr = sparks.geometry.attributes.position.array;
      for (let i = 0; i < pCount; i++) {
        arr[i * 3 + 1] += 0.02;
        if (arr[i * 3 + 1] > 2) {
          arr[i * 3 + 1] = 0;
          arr[i * 3] = (Math.random() - 0.5) * 0.8;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
        }
      }
      sparks.geometry.attributes.position.needsUpdate = true;

      if (idx < phases.length) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}
