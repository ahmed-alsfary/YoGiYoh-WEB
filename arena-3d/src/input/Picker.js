import * as THREE from 'three';

/**
 * Mouse raycasting against zones and cards.
 */
export class Picker {
  /**
   * @param {THREE.Camera} camera
   * @param {HTMLElement} domElement
   */
  constructor(camera, domElement) {
    this.camera = camera;
    this.dom = domElement;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.enabled = true;

    /** @type {THREE.Object3D[]} */
    this.targets = [];

    this._onMove = this._onMove.bind(this);
    this._onClick = this._onClick.bind(this);

    /** @type {((hit: { type: string, zone?: any, card?: any } | null) => void) | null} */
    this.onHover = null;
    /** @type {((hit: { type: string, zone?: any, card?: any } | null) => void) | null} */
    this.onClick = null;

    domElement.addEventListener('pointermove', this._onMove);
    domElement.addEventListener('pointerdown', this._onClick);
  }

  setTargets(objects) {
    this.targets = objects;
  }

  _ndc(event) {
    const rect = this.dom.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _intersect(event) {
    if (!this.enabled) return null;
    this._ndc(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.targets, false);
    if (!hits.length) return null;
    const obj = hits[0].object;
    const ud = obj.userData;
    if (ud.type === 'card') return { type: 'card', card: ud.card };
    if (ud.type === 'handCard') return { type: 'handCard', card: ud.card };
    if (ud.type === 'zone') return { type: 'zone', zone: ud.zone };
    if (ud.type === 'pile') return { type: 'pile', pile: ud.pile, owner: ud.owner };
    return null;
  }

  _onMove(event) {
    if (this.onHover) this.onHover(this._intersect(event));
  }

  _onClick(event) {
    if (event.button !== 0) return;
    if (this.onClick) this.onClick(this._intersect(event));
  }

  dispose() {
    this.dom.removeEventListener('pointermove', this._onMove);
    this.dom.removeEventListener('pointerdown', this._onClick);
  }
}
