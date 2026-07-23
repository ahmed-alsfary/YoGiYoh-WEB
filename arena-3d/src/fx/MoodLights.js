import * as THREE from 'three';

/**
 * Dynamic mood lighting for arena moments.
 */
export class MoodLights {
  /**
   * @param {THREE.Scene} scene
   * @param {{ key: THREE.DirectionalLight, ambient: THREE.AmbientLight, accent: THREE.PointLight }} lights
   */
  constructor(scene, lights) {
    this.scene = scene;
    this.key = lights.key;
    this.ambient = lights.ambient;
    this.accent = lights.accent;
    this.mode = 'forest'; // default ruins mood (key kept for compatibility)
    this._t = 0;
    this._flash = 0;

    this.presets = {
      forest: {
        ambient: 0xd4e2e8,
        ambientInt: 0.95,
        key: 0xfff0d4,
        keyInt: 1.85,
        accent: 0x68b8c4,
        accentInt: 0.32,
        fog: 0xb0c8d4,
        bg: 0xa0bdd0,
        exposure: 1.18,
      },
      attack: {
        ambient: 0x90a0b0,
        ambientInt: 0.6,
        key: 0xe0f0ff,
        keyInt: 1.35,
        accent: 0x40e0ff,
        accentInt: 1.0,
        fog: 0x182838,
        bg: 0x101820,
        exposure: 1.15,
      },
      spell: {
        ambient: 0x7080c0,
        ambientInt: 0.58,
        key: 0xd0d8ff,
        keyInt: 1.1,
        accent: 0x7060e8,
        accentInt: 1.05,
        fog: 0x181428,
        bg: 0x120e22,
        exposure: 1.08,
      },
      win: {
        ambient: 0xa0c8d8,
        ambientInt: 0.7,
        key: 0xe8f8ff,
        keyInt: 1.3,
        accent: 0x60f0ff,
        accentInt: 1.25,
        fog: 0x1a3040,
        bg: 0x102030,
        exposure: 1.2,
      },
    };

    this._current = { ...this.presets.forest };
    this._target = { ...this.presets.forest };
  }

  setMode(mode, duration = 1.2) {
    if (!this.presets[mode]) return;
    this.mode = mode;
    this._target = { ...this.presets[mode] };
    this._blendDur = duration;
    this._blendT = 0;
    this._from = { ...this._current };
  }

  pulse(amount = 0.4) {
    this._flash = amount;
  }

  /**
   * @param {number} dt
   * @param {THREE.WebGLRenderer} renderer
   */
  update(dt, renderer) {
    if (this._blendDur != null && this._blendT < this._blendDur) {
      this._blendT += dt;
      const u = Math.min(1, this._blendT / this._blendDur);
      const e = u * u * (3 - 2 * u);
      for (const k of Object.keys(this._target)) {
        if (typeof this._target[k] === 'number' && k !== 'ambient' && k !== 'key' && k !== 'accent' && k !== 'fog' && k !== 'bg') {
          this._current[k] = this._from[k] + (this._target[k] - this._from[k]) * e;
        }
      }
      // colors as hex lerp via THREE.Color
      ['ambient', 'key', 'accent', 'fog', 'bg'].forEach((k) => {
        const a = new THREE.Color(this._from[k]);
        const b = new THREE.Color(this._target[k]);
        a.lerp(b, e);
        this._current[k] = a.getHex();
      });
      this._apply();
      if (renderer) renderer.toneMappingExposure = this._current.exposure;
    }

    if (this._flash > 0) {
      this._flash = Math.max(0, this._flash - dt * 1.2);
      this.accent.intensity = this._current.accentInt + this._flash;
    }

    // gentle breathe on accent
    this._t += dt;
    if (this._flash <= 0) {
      this.accent.intensity =
        this._current.accentInt * (1 + Math.sin(this._t * 1.5) * 0.08);
    }
  }

  _apply() {
    this.ambient.color.setHex(this._current.ambient);
    this.ambient.intensity = this._current.ambientInt;
    this.key.color.setHex(this._current.key);
    this.key.intensity = this._current.keyInt;
    this.accent.color.setHex(this._current.accent);
    this.scene.fog.color.setHex(this._current.fog);
    this.scene.background.setHex(this._current.bg);
  }
}
