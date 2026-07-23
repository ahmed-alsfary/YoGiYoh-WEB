import * as THREE from 'three';

/**
 * Light forest atmosphere — trimmed for performance.
 */
export class LivingEnv {
  /**
   * @param {THREE.Scene|THREE.Group} parent
   * @param {{ swayTargets?: THREE.Object3D[] }} opts
   */
  constructor(parent, opts = {}) {
    this.group = new THREE.Group();
    this.group.name = 'LivingEnv';
    parent.add(this.group);

    this.swayTargets = opts.swayTargets || [];
    this.clock = 0;
    this._tick = 0;

    this._initLeaves();
    this._initDust();
    this._initGodRays();
    this._initButterflies();
  }

  _initLeaves() {
    const count = 16;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 1] = 3 + Math.random() * 5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 12;
      vel.push({
        vx: 0.12 + Math.random() * 0.2,
        vy: -0.18 - Math.random() * 0.2,
        vz: (Math.random() - 0.5) * 0.1,
      });
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.leaves = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x60c8e0,
        size: 0.08,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    this.leafVel = vel;
    this.group.add(this.leaves);
  }

  _initDust() {
    const count = 18;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 10;
      pos[i * 3 + 1] = 0.4 + Math.random() * 1.2;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 8;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x88b8d0,
        size: 0.035,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      }),
    );
    this.group.add(this.dust);
  }

  _initGodRays() {
    this.rays = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0x60d8f0,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < 2; i++) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 12), mat);
      ray.position.set(-2 + i * 4, 6, -1);
      ray.rotation.x = 0.55;
      ray.rotation.z = -0.1 + i * 0.05;
      this.rays.add(ray);
    }
    this.group.add(this.rays);
  }

  _initButterflies() {
    this.bugs = [];
    const colors = [0x80e0ff, 0xa0c0ff];
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const wingMat = new THREE.MeshBasicMaterial({
        color: colors[i],
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const w1 = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), wingMat);
      const w2 = w1.clone();
      w1.position.x = -0.05;
      w2.position.x = 0.05;
      g.add(w1, w2);
      g.position.set(i === 0 ? -3 : 3.5, 2.2, i === 0 ? -2 : 1);
      g.userData = {
        w1,
        w2,
        t: i * 2,
        radius: 1.6,
        speed: 0.25,
        base: g.position.clone(),
      };
      this.group.add(g);
      this.bugs.push(g);
    }
  }

  /**
   * @param {number} dt seconds
   */
  update(dt) {
    this.clock += dt;
    this._tick += 1;
    // Skip most particle work every other frame
    const heavy = this._tick % 2 === 0;

    // Soft relic float / sway
    if (heavy) {
      for (const t of this.swayTargets) {
        const p = t.userData.swayPhase || 0;
        const amp = (t.userData.swayAmp || 0.02) * 0.35;
        t.rotation.y = this.clock * 0.4 + p;
        t.rotation.z = Math.sin(this.clock * 0.35 + p) * amp;
        if (t.userData.float) {
          t.position.y = 3.45 + Math.sin(this.clock * 0.8 + p) * 0.08;
        }
      }
    }

    if (heavy) {
      const lp = this.leaves.geometry.attributes.position.array;
      for (let i = 0; i < this.leafVel.length; i++) {
        const v = this.leafVel[i];
        lp[i * 3] += v.vx * dt * 2;
        lp[i * 3 + 1] += v.vy * dt * 2;
        lp[i * 3 + 2] += v.vz * dt * 2;
        if (lp[i * 3 + 1] < 0.3) {
          lp[i * 3] = (Math.random() - 0.5) * 16;
          lp[i * 3 + 1] = 5 + Math.random() * 4;
          lp[i * 3 + 2] = (Math.random() - 0.5) * 12;
        }
        if (lp[i * 3] > 10) lp[i * 3] = -10;
      }
      this.leaves.geometry.attributes.position.needsUpdate = true;

      const dp = this.dust.geometry.attributes.position.array;
      for (let i = 0; i < dp.length / 3; i++) {
        dp[i * 3] += 0.05 * dt * 2;
        if (dp[i * 3] > 5) dp[i * 3] = -5;
      }
      this.dust.geometry.attributes.position.needsUpdate = true;
    }

    // Butterflies — slower, fewer updates
    if (this._tick % 3 === 0) {
      for (const b of this.bugs) {
        const u = b.userData;
        u.t += dt * 3 * u.speed;
        b.position.x = u.base.x + Math.cos(u.t) * u.radius;
        b.position.z = u.base.z + Math.sin(u.t * 0.8) * u.radius;
        b.position.y = u.base.y + Math.sin(u.t) * 0.2;
        const flap = Math.sin(this.clock * 8 + u.t) * 0.45;
        u.w1.rotation.y = -0.5 + flap;
        u.w2.rotation.y = 0.5 - flap;
      }
    }
  }
}
