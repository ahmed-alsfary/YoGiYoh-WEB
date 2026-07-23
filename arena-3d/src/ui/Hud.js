import { PHASES, PHASE_LABELS, typeLabel } from '../demoCards.js';

/**
 * Expanded HUD: LP, phases, hand strip, selected card panel, actions.
 */
export class Hud {
  /**
   * @param {HTMLElement} root
   * @param {Record<string, Function>} handlers
   */
  constructor(root, handlers) {
    this.root = root;
    this.handlers = handlers;
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-brand">
          <h1>World Legacy Ruins</h1>
          <p>أطلال إرث العالم — حجر رمادي · طاقة سماوية · آثار مقدّسة</p>
        </div>
        <div class="phase-track" id="phase-track"></div>
      </div>

      <div class="hud-side" id="card-panel" hidden>
        <div class="panel-title" id="panel-name">—</div>
        <div class="panel-meta" id="panel-meta">—</div>
        <div class="panel-art-wrap">
          <img class="panel-art" id="panel-art" alt="" />
          <button type="button" class="btn-zoom" id="btn-zoom" title="تكبير الورقة">تكبير</button>
        </div>
        <div class="panel-stats" id="panel-stats"></div>
        <div class="panel-actions">
          <button type="button" class="hud-btn attack" id="btn-attack">هجوم</button>
          <button type="button" class="hud-btn ghost" id="btn-pos">وضعية ATK/DEF</button>
          <button type="button" class="hud-btn ghost" id="btn-flip">قلب</button>
          <button type="button" class="hud-btn ghost danger" id="btn-grave">إلى المقبرة</button>
        </div>
      </div>

      <div class="damage-toast" id="damage-toast" hidden></div>

      <div class="card-lightbox" id="card-lightbox" hidden>
        <button type="button" class="lightbox-close" id="lightbox-close" aria-label="إغلاق">×</button>
        <img id="lightbox-art" alt="" />
        <div class="lightbox-caption" id="lightbox-caption"></div>
      </div>

      <div class="hud-bottom-stack">
        <div class="pile-stats" id="pile-stats">
          <span>المكتبة <b id="stat-deck">0</b></span>
          <span>اليد <b id="stat-hand">0</b></span>
          <span>إكسترا <b id="stat-extra">0</b></span>
          <span>المقبرة <b id="stat-grave">0</b></span>
        </div>
        <div class="hand-strip" id="hand-strip"></div>
        <div class="hud-bottom">
          <div class="hint" id="hud-hint">—</div>
          <div class="hud-actions">
            <button type="button" class="hud-btn ghost icon-btn" id="btn-draw" aria-label="سحب بطاقة" title="سحب بطاقة">🃏</button>
            <button type="button" class="hud-btn ghost icon-btn" id="btn-phase" aria-label="المرحلة التالية" title="المرحلة التالية">⏭</button>
            <button type="button" class="hud-btn ghost icon-btn" id="btn-music" aria-label="إيقاف الموسيقى" title="إيقاف الموسيقى" aria-pressed="true">🔊</button>
            <button type="button" class="hud-btn ghost icon-btn" id="btn-clear" aria-label="إعادة ضبط" title="إعادة ضبط">↻</button>
          </div>
        </div>
      </div>
    `;

    this.hintEl = this.root.querySelector('#hud-hint');
    this.handStrip = this.root.querySelector('#hand-strip');
    this.phaseTrack = this.root.querySelector('#phase-track');
    this.cardPanel = this.root.querySelector('#card-panel');
    this.lightbox = this.root.querySelector('#card-lightbox');
    this._previewCard = null;

    const bind = (id, fn) => {
      this.root.querySelector(id).addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
      });
    };
    bind('#btn-clear', () => handlers.onResetAll());
    bind('#btn-draw', () => handlers.onDraw());
    bind('#btn-phase', () => handlers.onNextPhase());
    bind('#btn-music', () => handlers.onToggleMusic?.());
    bind('#btn-attack', () => handlers.onAttack?.());
    bind('#btn-pos', () => handlers.onTogglePos());
    bind('#btn-flip', () => handlers.onFlip());
    bind('#btn-grave', () => handlers.onToGrave());
    bind('#btn-zoom', () => this.openZoom());
    bind('#lightbox-close', () => this.closeZoom());
    this.damageToast = this.root.querySelector('#damage-toast');
    this._toastTimer = null;
    this.lightbox.addEventListener('click', (e) => {
      if (e.target === this.lightbox) this.closeZoom();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeZoom();
    });

    this.renderPhases('main1');
  }

  setMusicPlaying(isPlaying) {
    const button = this.root.querySelector('#btn-music');
    if (!button) return;
    const label = isPlaying ? 'إيقاف الموسيقى' : 'تشغيل الموسيقى';
    button.textContent = isPlaying ? '🔊' : '🔇';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(isPlaying));
  }

  openZoom() {
    const card = this._previewCard;
    if (!card?.img) return;
    const img = this.root.querySelector('#lightbox-art');
    const cap = this.root.querySelector('#lightbox-caption');
    img.src = card.img;
    cap.textContent = card.name || '';
    this.lightbox.hidden = false;
  }

  closeZoom() {
    if (this.lightbox) this.lightbox.hidden = true;
  }

  setHint(text) {
    if (this.hintEl) this.hintEl.innerHTML = text;
  }

  setLP(player, opponent) {
    // LP is shown in-arena under each draw deck; HUD chips removed
    if (typeof this.handlers?.onLpChange === 'function') {
      this.handlers.onLpChange(player, opponent);
    }
  }

  /**
   * Floating damage / battle result toast.
   * @param {string} text
   * @param {'dmg'|'win'|'info'} [kind]
   */
  showDamage(text, kind = 'dmg') {
    if (!this.damageToast) return;
    this.damageToast.hidden = false;
    this.damageToast.dataset.kind = kind;
    this.damageToast.textContent = text;
    this.damageToast.classList.remove('pop');
    void this.damageToast.offsetWidth;
    this.damageToast.classList.add('pop');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.damageToast.hidden = true;
    }, 1600);
  }

  renderPhases(active) {
    this.phaseTrack.innerHTML = PHASES.map(
      (p) =>
        `<div class="phase-dot${p === active ? ' active' : ''}">${PHASE_LABELS[p]}</div>`,
    ).join('');
  }

  setCounts({ deck, hand, extra, grave }) {
    this.root.querySelector('#stat-deck').textContent = deck;
    this.root.querySelector('#stat-hand').textContent = hand;
    this.root.querySelector('#stat-extra').textContent = extra;
    this.root.querySelector('#stat-grave').textContent = grave;
  }

  /**
   * @param {Array<object>} hand
   * @param {string|null} selectedUid
   */
  renderHand(hand, selectedUid) {
    this.handStrip.innerHTML = '';
    hand.forEach((card) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'hand-card' + (card.uid === selectedUid ? ' chosen' : '');
      el.title = card.name;
      if (card.img) {
        el.innerHTML = `<img src="${card.img}" alt="" /><span>${card.name}</span>`;
      } else {
        el.innerHTML = `<span class="fallback">${card.name}</span>`;
      }
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handlers.onSelectHand(card.uid);
      });
      this.handStrip.appendChild(el);
    });
  }

  /**
   * @param {object|null} card
   * @param {{ positionMode?: string, faceDown?: boolean }|null} fieldState
   */
  showCardPanel(card, fieldState = null) {
    if (!card) {
      this.cardPanel.hidden = true;
      this._previewCard = null;
      this.closeZoom();
      return;
    }
    this._previewCard = card;
    this.cardPanel.hidden = false;
    this.root.querySelector('#panel-name').textContent = card.name;
    const meta = [
      typeLabel(card.type),
      card.level != null && card.level > 0 ? `★${card.level}` : null,
      fieldState?.positionMode === 'def' ? 'دفاع' : fieldState ? 'هجوم' : null,
      fieldState?.faceDown ? 'وجه لأسفل' : null,
    ]
      .filter(Boolean)
      .join(' · ');
    this.root.querySelector('#panel-meta').textContent = meta || '—';
    const art = this.root.querySelector('#panel-art');
    const zoomBtn = this.root.querySelector('#btn-zoom');
    if (card.img) {
      art.src = card.img;
      art.hidden = false;
      zoomBtn.hidden = false;
    } else {
      art.hidden = true;
      zoomBtn.hidden = true;
    }
    const stats = this.root.querySelector('#panel-stats');
    if (card.type === 'monster' || card.type === 'extra') {
      stats.textContent = `ATK ${card.atk ?? '—'}  /  DEF ${card.def ?? '—'}`;
    } else {
      stats.textContent = 'بطاقة سحر / تأثير';
    }

    const fieldBtns = fieldState != null;
    const isMonster = card.type === 'monster' || card.type === 'extra';
    const canAttack = !!fieldState?.canAttack;
    const attackBtn = this.root.querySelector('#btn-attack');
    attackBtn.style.display = canAttack ? '' : 'none';
    attackBtn.classList.toggle('aiming', !!fieldState?.aiming);
    attackBtn.textContent = fieldState?.aiming ? 'بانتظار الهدف…' : 'هجوم';
    this.root.querySelector('#btn-pos').style.display = fieldBtns && isMonster ? '' : 'none';
    this.root.querySelector('#btn-flip').style.display = fieldBtns ? '' : 'none';
    this.root.querySelector('#btn-grave').style.display = fieldBtns ? '' : 'none';
  }
}
