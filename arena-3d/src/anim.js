/**
 * Tiny tween helper for position / rotation / scalar props.
 */
export class Animator {
  constructor() {
    /** @type {Array<{obj: object, key: string, from: number, to: number, t0: number, dur: number, ease: Function, done?: Function}>} */
    this.tweens = [];
  }

  /**
   * @param {object} obj
   * @param {string} key
   * @param {number} to
   * @param {number} dur ms
   * @param {() => void} [done]
   */
  to(obj, key, to, dur = 280, done) {
    const from = obj[key];
    this.tweens = this.tweens.filter((t) => !(t.obj === obj && t.key === key));
    this.tweens.push({
      obj,
      key,
      from,
      to,
      t0: performance.now(),
      dur,
      ease: easeOutCubic,
      done,
    });
  }

  /** Tween Vector3-like {x,y,z} */
  toVec3(vec, target, dur = 320, done) {
    let remaining = 3;
    const finish = () => {
      remaining -= 1;
      if (remaining <= 0 && done) done();
    };
    this.to(vec, 'x', target.x, dur, finish);
    this.to(vec, 'y', target.y, dur, finish);
    this.to(vec, 'z', target.z, dur, finish);
  }

  update() {
    const now = performance.now();
    const live = [];
    for (const tw of this.tweens) {
      const u = Math.min(1, (now - tw.t0) / tw.dur);
      const e = tw.ease(u);
      tw.obj[tw.key] = tw.from + (tw.to - tw.from) * e;
      if (u < 1) live.push(tw);
      else {
        tw.obj[tw.key] = tw.to;
        if (tw.done) tw.done();
      }
    }
    this.tweens = live;
  }
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

export const animator = new Animator();
