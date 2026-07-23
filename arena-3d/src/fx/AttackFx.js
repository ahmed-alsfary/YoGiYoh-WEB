import * as THREE from 'three';
import { animator } from '../anim.js';
import { PERF } from '../perf.js';

/**
 * Attack sequence: charge → lunge → slash beam → impact → recoil / destroy.
 * @param {THREE.Scene|THREE.Group} scene
 * @param {import('../scene/CardMesh.js').CardMesh} attacker
 * @param {import('../scene/CardMesh.js').CardMesh} defender
 * @param {{ destroyAttacker?: boolean, destroyDefender?: boolean }} result
 * @returns {Promise<void>}
 */
export function playAttackFx(scene, attacker, defender, result = {}) {
  return new Promise((resolve) => {
    const aStart = attacker.mesh.position.clone();
    const dStart = defender.mesh.position.clone();
    const mid = aStart.clone().lerp(dStart, 0.55);
    mid.y = Math.max(aStart.y, dStart.y) + 0.55;

    const fx = new THREE.Group();
    scene.add(fx);

    // Aim slash along attack path
    const dir = new THREE.Vector3().subVectors(dStart, aStart);
    const dist = Math.max(0.4, dir.length());
    dir.normalize();

    const slashMat = new THREE.MeshBasicMaterial({
      color: 0xff6060,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const slash = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.08, dist * 0.92),
      slashMat,
    );
    slash.position.copy(aStart.clone().lerp(dStart, 0.5));
    slash.position.y += 0.35;
    slash.lookAt(dStart.x, dStart.y + 0.35, dStart.z);
    fx.add(slash);

    // Cyan energy trail twin
    const trail = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.04, dist * 0.85),
      new THREE.MeshBasicMaterial({
        color: 0x50e0ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    trail.position.copy(slash.position);
    trail.quaternion.copy(slash.quaternion);
    trail.position.y += 0.08;
    fx.add(trail);

    // Impact ring at defender
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.15, 0.55, PERF.LOW ? 16 : 28),
      new THREE.MeshBasicMaterial({
        color: 0xff8860,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(dStart.x, dStart.y + 0.05, dStart.z);
    fx.add(ring);

    // Impact flash sphere
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, PERF.LOW ? 6 : 10, PERF.LOW ? 6 : 10),
      new THREE.MeshBasicMaterial({
        color: 0xfff0c0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    flash.position.set(dStart.x, dStart.y + 0.35, dStart.z);
    fx.add(flash);

    // Sparks
    const pCount = PERF.LOW ? 10 : 22;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(pCount * 3);
    const pVel = [];
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = dStart.x;
      pPos[i * 3 + 1] = dStart.y + 0.3;
      pPos[i * 3 + 2] = dStart.z;
      pVel.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * 3.5,
          Math.random() * 2.5 + 0.5,
          (Math.random() - 0.5) * 3.5,
        ),
      );
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const sparks = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0xffc080,
        size: 0.07,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    fx.add(sparks);

    const light = new THREE.PointLight(0xff6040, 0, 8);
    light.position.copy(mid);
    fx.add(light);

    // --- Phase 1: charge (lift + lean) ---
    animator.to(attacker.mesh.position, 'y', aStart.y + 0.45, 220);
    animator.to(attacker.mesh.rotation, 'x', attacker.mesh.rotation.x - 0.25, 220);

    setTimeout(() => {
      // --- Phase 2: lunge toward target ---
      const lunge = aStart.clone().lerp(dStart, 0.42);
      lunge.y = aStart.y + 0.55;
      animator.toVec3(attacker.mesh.position, lunge, 180);
      animator.to(slash.material, 'opacity', 0.95, 120);
      animator.to(trail.material, 'opacity', 0.7, 120);
      animator.to(light, 'intensity', 2.2, 120);

      setTimeout(() => {
        // --- Phase 3: impact ---
        animator.to(flash.material, 'opacity', 0.95, 60);
        animator.to(ring.material, 'opacity', 0.85, 80);
        animator.to(ring.scale, 'x', 2.2, 280);
        animator.to(ring.scale, 'y', 2.2, 280);
        animator.to(ring.scale, 'z', 2.2, 280);
        animator.to(light, 'intensity', 3.5, 60);
        sparks.material.opacity = 0.95;

        // Defender hit recoil
        const knock = dStart.clone().add(
          dir.clone().multiplyScalar(0.35),
        );
        knock.y = dStart.y + 0.25;
        animator.toVec3(defender.mesh.position, knock, 140);
        animator.to(defender.mesh.rotation, 'x', defender.mesh.rotation.x + 0.35, 140);

        // Attacker brief push
        const push = aStart.clone().lerp(dStart, 0.55);
        push.y = aStart.y + 0.4;
        animator.toVec3(attacker.mesh.position, push, 100);

        // Animate sparks manually for a short window
        const sparkStart = performance.now();
        const sparkDur = 420;
        function tickSparks(now) {
          const t = Math.min(1, (now - sparkStart) / sparkDur);
          const arr = sparks.geometry.attributes.position.array;
          for (let i = 0; i < pCount; i++) {
            arr[i * 3] = dStart.x + pVel[i].x * t;
            arr[i * 3 + 1] = dStart.y + 0.3 + pVel[i].y * t - t * t * 2.2;
            arr[i * 3 + 2] = dStart.z + pVel[i].z * t;
          }
          sparks.geometry.attributes.position.needsUpdate = true;
          sparks.material.opacity = 0.95 * (1 - t);
          if (t < 1) requestAnimationFrame(tickSparks);
        }
        requestAnimationFrame(tickSparks);

        setTimeout(() => {
          animator.to(flash.material, 'opacity', 0, 200);
          animator.to(slash.material, 'opacity', 0, 200);
          animator.to(trail.material, 'opacity', 0, 200);
          animator.to(ring.material, 'opacity', 0, 280);
          animator.to(light, 'intensity', 0, 250);

          // --- Phase 4: resolve positions ---
          if (result.destroyDefender) {
            animator.to(defender.mesh.position, 'y', dStart.y + 0.9, 200);
            animator.to(defender.mesh.rotation, 'z', defender.mesh.rotation.z + 1.2, 320);
            animator.to(defender.mesh.scale, 'x', 0.05, 360);
            animator.to(defender.mesh.scale, 'y', 0.05, 360);
            animator.to(defender.mesh.scale, 'z', 0.05, 360);
          } else {
            animator.toVec3(defender.mesh.position, dStart, 280);
            animator.to(defender.mesh.rotation, 'x', -Math.PI / 2, 280);
          }

          if (result.destroyAttacker) {
            animator.to(attacker.mesh.position, 'y', aStart.y + 0.9, 200);
            animator.to(attacker.mesh.rotation, 'z', attacker.mesh.rotation.z - 1.2, 320);
            animator.to(attacker.mesh.scale, 'x', 0.05, 360);
            animator.to(attacker.mesh.scale, 'y', 0.05, 360);
            animator.to(attacker.mesh.scale, 'z', 0.05, 360);
          } else {
            animator.toVec3(attacker.mesh.position, aStart, 280);
            animator.to(attacker.mesh.rotation, 'x', -Math.PI / 2, 280);
          }

          setTimeout(() => {
            scene.remove(fx);
            slash.geometry.dispose();
            trail.geometry.dispose();
            ring.geometry.dispose();
            flash.geometry.dispose();
            pGeo.dispose();
            resolve();
          }, 420);
        }, 180);
      }, 190);
    }, 240);
  });
}
