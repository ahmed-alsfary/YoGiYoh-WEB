import * as THREE from 'three';
import { PERF } from './perf.js';
import { createArena } from './scene/Arena.js';
import { Field } from './scene/Field.js';
import { CardMesh, sharedBackTexture } from './scene/CardMesh.js';
import { PileSet } from './scene/Piles.js';
import { LivingEnv } from './scene/LivingEnv.js';
import { Picker } from './input/Picker.js';
import { Hud } from './ui/Hud.js';
import { buildDemoDecks, PHASES, PHASE_LABELS, typeLabel } from './demoCards.js';
import { animator } from './anim.js';
import { playSummonRitual } from './fx/SummonRitual.js';
import { playAttackFx } from './fx/AttackFx.js';
import { MoodLights } from './fx/MoodLights.js';
import { sfx } from './audio/Sfx.js';
import { cardImg, cardBackUrl } from './assetUrl.js';

const canvas = document.getElementById('arena-canvas');
const hudRoot = document.getElementById('hud');
const bgm = document.getElementById('bgm');

// يبدأ تلقائياً في المتصفحات التي تسمح بذلك. إذا منع المتصفح الصوت التلقائي،
// يعاد تشغيله عند أول تفاعل من اللاعب.
function startBackgroundMusic() {
  if (!bgm || !bgm.paused) return;
  bgm.volume = 0.35;
  bgm.play().catch(() => {});
}

function toggleBackgroundMusic() {
  if (!bgm) return;
  if (bgm.paused) {
    bgm.play().catch(() => {});
  } else {
    bgm.pause();
  }
}

startBackgroundMusic();
document.addEventListener('pointerdown', startBackgroundMusic, { once: true });
document.addEventListener('keydown', startBackgroundMusic, { once: true });

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: PERF.antialias,
  powerPreference: 'high-performance',
  stencil: false,
  depth: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PERF.maxPixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = PERF.shadows;
if (PERF.shadows) {
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
const { swayTargets, lights } = createArena(scene);
const living = PERF.livingFx ? new LivingEnv(scene, { swayTargets }) : null;
const mood = new MoodLights(scene, {
  key: lights.key,
  ambient: lights.ambient,
  accent: lights.accent,
});

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
const FIXED_CAM = {
  position: new THREE.Vector3(0, 10.6, 10.2),
  target: new THREE.Vector3(0, 0.1, 0.25),
};

function applyFixedCamera() {
  camera.position.copy(FIXED_CAM.position);
  camera.lookAt(FIXED_CAM.target);
  camera.updateProjectionMatrix();
}
applyFixedCamera();

const field = new Field(scene);
const cardsRoot = new THREE.Group();
cardsRoot.name = 'Cards';
scene.add(cardsRoot);

const pileBack = sharedBackTexture;
const playerPiles = new PileSet('player', scene);
const opponentPiles = new PileSet('opponent', scene);
// Cosmetic only — keep stacks tiny for RAM
opponentPiles.setCount('deck', PERF.LOW ? 2 : 6, pileBack);
opponentPiles.setCount('extra', 1, pileBack);
/** @type {object[]} */
let oppGrave = [];
opponentPiles.setCount('grave', 0, pileBack, oppGrave);

/** @type {{ deck: object[], hand: object[], extra: object[], grave: object[] }} */
let kit = buildDemoDecks();
/** @type {CardMesh[]} */
const fieldCards = [];
/** @type {CardMesh | null} */
let selectedFieldCard = null;
/** @type {string | null} */
let selectedHandUid = null;
/** Attack targeting mode after pressing هجوم */
let attackAiming = false;
/** uids that already attacked this battle phase */
const attackedThisTurn = new Set();
let lp = { player: 8000, opponent: 8000 };
let phase = 'main1';
let busy = false;

const hud = new Hud(hudRoot, {
  onResetCamera: applyFixedCamera,
  onResetAll: resetAll,
  onDraw: () => drawCard(true),
  onNextPhase: nextPhase,
  onSelectHand: selectHandByUid,
  onTogglePos: () => {
    if (selectedFieldCard) {
      sfx.position();
      selectedFieldCard.togglePosition();
      refreshSelectionUi();
      mood.setMode('attack', 0.6);
      mood.pulse(0.5);
      setTimeout(() => mood.setMode('forest', 1.2), 900);
      hud.setHint(`وضعية «${selectedFieldCard.data.name}»: <strong>${selectedFieldCard.positionMode === 'atk' ? 'هجوم' : 'دفاع'}</strong>`);
    }
  },
  onFlip: () => {
    if (selectedFieldCard) {
      sfx.flip();
      selectedFieldCard.setFaceDown(!selectedFieldCard.faceDown);
      refreshSelectionUi();
    }
  },
  onToGrave: () => {
    if (selectedFieldCard) sendFieldCardToGrave(selectedFieldCard);
  },
  onAttack: beginAttackAim,
  onToggleMusic: toggleBackgroundMusic,
  onLpChange: (player, opponent) => {
    playerPiles.setLP(player);
    opponentPiles.setLP(opponent);
  },
});

bgm?.addEventListener('play', () => hud.setMusicPlaying(true));
bgm?.addEventListener('pause', () => hud.setMusicPlaying(false));
hud.setMusicPlaying(!!bgm && !bgm.paused);

hud.setLP(lp.player, lp.opponent);

const picker = new Picker(camera, canvas);

function syncPileVisuals() {
  playerPiles.setCount('deck', kit.deck.length, pileBack);
  playerPiles.setCount('extra', kit.extra.length, pileBack);
  playerPiles.setCount('grave', kit.grave.length, pileBack, kit.grave);
  hud.setCounts({
    deck: kit.deck.length,
    hand: kit.hand.length,
    extra: kit.extra.length,
    grave: kit.grave.length,
  });
}

function refreshPickTargets() {
  picker.setTargets([
    ...field.getPickables(),
    ...fieldCards.map((c) => c.mesh),
    ...playerPiles.getPickables(),
  ]);
}

function refreshHandUi() {
  hud.renderHand(kit.hand, selectedHandUid);
  syncPileVisuals();
  refreshPickTargets();
}

function refreshSelectionUi() {
  if (selectedFieldCard) {
    const isOppHidden =
      selectedFieldCard.zone?.owner === 'opponent' && selectedFieldCard.faceDown;
    if (isOppHidden) {
      hud.showCardPanel(
        {
          name: 'بطاقة مقلوبة',
          type: selectedFieldCard.data.type,
          img: cardBackUrl(),
        },
        null,
      );
    } else {
      hud.showCardPanel(selectedFieldCard.data, {
        positionMode: selectedFieldCard.positionMode,
        faceDown: selectedFieldCard.faceDown,
        // Show attack for any player monster in ATK (battle auto-enters on press)
        canAttack: canCardAttack(selectedFieldCard, { ignorePhase: true }),
        aiming: attackAiming,
      });
    }
  } else if (selectedHandUid) {
    const card = kit.hand.find((c) => c.uid === selectedHandUid);
    hud.showCardPanel(card || null, null);
  } else {
    hud.showCardPanel(null);
  }
}

function isMonsterCard(card) {
  const t = card?.data?.type;
  return t === 'monster' || t === 'extra';
}

function canCardAttack(card, { ignorePhase = false } = {}) {
  if (!card || busy) return false;
  if (!ignorePhase && phase !== 'battle') return false;
  if (card.zone?.owner !== 'player') return false;
  if (!isMonsterCard(card)) return false;
  if (card.faceDown || card.positionMode !== 'atk') return false;
  if (attackedThisTurn.has(card.data.uid)) return false;
  return true;
}

function getOpponentMonsters() {
  return fieldCards.filter((c) => c.zone?.owner === 'opponent' && isMonsterCard(c));
}

function beginAttackAim() {
  if (busy) return;

  const card = selectedFieldCard;
  if (!card || card.zone?.owner !== 'player' || !isMonsterCard(card)) {
    hud.showDamage('اختر وحشك أولاً', 'info');
    hud.setHint('حدد وحشاً على <strong>جانبك</strong> ثم اضغط هجوم.');
    return;
  }
  if (card.faceDown) {
    hud.showDamage('مقلوبة!', 'info');
    hud.setHint('اقلب الوحش أو غيّر وضعية الوجه أولاً.');
    return;
  }
  if (card.positionMode !== 'atk') {
    hud.showDamage('وضعية دفاع', 'info');
    hud.setHint('حوّل إلى وضعية <strong>هجوم</strong> عبر زر الوضعية ثم أعد المحاولة.');
    return;
  }
  if (attackedThisTurn.has(card.data.uid)) {
    hud.showDamage('هاجم مسبقاً', 'info');
    hud.setHint('هذا الوحش هاجم في مرحلة القتال الحالية.');
    return;
  }

  // Enter battle phase automatically when player commits to attack
  if (phase !== 'battle') {
    phase = 'battle';
    attackedThisTurn.clear();
    hud.renderPhases(phase);
    mood.setMode('attack', 0.5);
  }

  const targets = getOpponentMonsters();
  if (!targets.length) {
    hud.showDamage('لا هدف!', 'info');
    hud.setHint('لا يوجد وحش للخصم على الساحة.');
    return;
  }

  // Single target → attack immediately
  if (targets.length === 1) {
    hud.showDamage('هجوم!', 'win');
    resolveAttack(card, targets[0]);
    return;
  }

  // Multiple targets → aiming mode with clear feedback
  attackAiming = true;
  mood.setMode('attack', 0.4);
  mood.pulse(0.6);
  // Pulse attacker glow red
  if (card.glow) {
    card.glow.visible = true;
    card.glow.material.color.setHex(0xff4040);
    card.glow.material.opacity = 0.75;
  }
  hud.showDamage('اختر الهدف', 'info');
  hud.setHint(
    `«<strong>${card.data.name}</strong>» جاهز — انقر أحد وحوش الخصم (${targets.length} أهداف).`,
  );
  refreshSelectionUi();
}

/**
 * Resolve Yu-Gi-Oh-style battle between two monsters.
 */
async function resolveAttack(attacker, defender) {
  if (busy) return;
  attackAiming = false;
  busy = true;
  sfx.attack();

  // Flip face-down defender first
  if (defender.faceDown) {
    sfx.flip();
    defender.setFaceDown(false);
    hud.setHint(`قلب «<strong>${defender.data.name}</strong>»!`);
    await wait(380);
  }

  const atk = attacker.data.atk ?? 0;
  const defMode = defender.positionMode === 'def';
  const defStat = defMode ? (defender.data.def ?? 0) : (defender.data.atk ?? 0);

  let destroyAttacker = false;
  let destroyDefender = false;
  let dmgPlayer = 0;
  let dmgOpponent = 0;
  let summary = '';

  if (defMode) {
    // ATK vs DEF — no battle damage to attacker if they win; damage only if ATK < DEF
    if (atk > defStat) {
      destroyDefender = true;
      summary = `${atk} > DEF ${defStat} — تدمير الهدف`;
    } else if (atk < defStat) {
      dmgPlayer = defStat - atk;
      summary = `${atk} < DEF ${defStat} — ضرر ${dmgPlayer}`;
    } else {
      summary = `${atk} = DEF ${defStat} — تعادل`;
    }
  } else {
    if (atk > defStat) {
      destroyDefender = true;
      dmgOpponent = atk - defStat;
      summary = `${atk} > ${defStat} — ضرر ${dmgOpponent}`;
    } else if (atk < defStat) {
      destroyAttacker = true;
      dmgPlayer = defStat - atk;
      summary = `${atk} < ${defStat} — ضرر عليك ${dmgPlayer}`;
    } else {
      destroyAttacker = true;
      destroyDefender = true;
      summary = `${atk} = ${defStat} — تدمير الطرفين`;
    }
  }

  mood.setMode('attack', 0.3);
  mood.pulse(0.8);
  await playAttackFx(cardsRoot, attacker, defender, { destroyAttacker, destroyDefender });

  attackedThisTurn.add(attacker.data.uid);

  if (dmgOpponent > 0) {
    lp.opponent = Math.max(0, lp.opponent - dmgOpponent);
    hud.showDamage(`-${dmgOpponent}`, 'dmg');
  } else if (dmgPlayer > 0) {
    lp.player = Math.max(0, lp.player - dmgPlayer);
    hud.showDamage(`-${dmgPlayer}`, 'dmg');
  } else if (destroyDefender && !destroyAttacker) {
    hud.showDamage('تدمير!', 'win');
  } else if (destroyAttacker && destroyDefender) {
    hud.showDamage('تعادل!', 'info');
  } else {
    hud.showDamage(summary, 'info');
  }
  hud.setLP(lp.player, lp.opponent);

  // Remove destroyed cards (after FX scaled them down)
  const toGrave = [];
  if (destroyDefender) toGrave.push(defender);
  if (destroyAttacker) toGrave.push(attacker);

  for (const card of toGrave) {
    await buryCard(card);
  }

  if (selectedFieldCard && toGrave.includes(selectedFieldCard)) {
    selectedFieldCard = null;
  } else if (selectedFieldCard === attacker && !destroyAttacker) {
    attacker.setSelected(true);
  }

  busy = false;
  refreshPickTargets();
  refreshSelectionUi();
  mood.pulse(0.4);
  setTimeout(() => mood.setMode('forest', 1.2), 900);

  if (lp.opponent <= 0) {
    mood.setMode('win', 0.6);
    hud.showDamage('انتصار!', 'win');
    hud.setHint('انخفضت نقاط الخصم إلى <strong>0</strong> — انتصار!');
  } else if (lp.player <= 0) {
    hud.showDamage('هزيمة', 'dmg');
    hud.setHint('انخفضت نقاطك إلى <strong>0</strong>.');
  } else {
    hud.setHint(`هجوم «${attacker.data.name}»: <strong>${summary}</strong>`);
  }
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Remove card from field into the correct grave pile (no re-anim if already shrunk). */
async function buryCard(card) {
  const data = card.data;
  const i = fieldCards.indexOf(card);
  if (i >= 0) fieldCards.splice(i, 1);
  const owner = card.zone?.owner || 'player';
  if (card.zone) {
    card.zone.card = null;
    card.zone.occupied = false;
    card.zone = null;
  }
  card.dispose();
  sfx.grave();
  if (owner === 'player') {
    kit.grave.push(data);
    syncPileVisuals();
  } else {
    oppGrave.push(data);
    opponentPiles.setCount('grave', oppGrave.length, pileBack, oppGrave);
  }
}

function clearFieldSelection() {
  if (selectedFieldCard) {
    selectedFieldCard.setSelected(false);
    if (selectedFieldCard.glow) selectedFieldCard.glow.material.color.setHex(0xc9973a);
  }
  selectedFieldCard = null;
  attackAiming = false;
}

function selectHandByUid(uid) {
  clearFieldSelection();
  if (selectedHandUid === uid) {
    selectedHandUid = null;
    refreshHandUi();
    refreshSelectionUi();
    defaultHint();
    return;
  }
  selectedHandUid = uid;
  refreshHandUi();
  refreshSelectionUi();
  const card = kit.hand.find((c) => c.uid === uid);
  const kindHint =
    card?.type === 'spell' || card?.type === 'trap'
      ? 'انقر خانة <strong>سحر/فخ</strong>'
      : 'انقر خانة <strong>وحش</strong> للاستدعاء الطقسي';
  hud.setHint(`من اليد: «<strong>${card?.name || ''}</strong>» — ${kindHint}`);
}

function selectFieldCard(card) {
  selectedHandUid = null;
  attackAiming = false;
  refreshHandUi();
  if (selectedFieldCard && selectedFieldCard !== card) {
    selectedFieldCard.setSelected(false);
    if (selectedFieldCard.glow) selectedFieldCard.glow.material.color.setHex(0xc9973a);
  }
  if (selectedFieldCard === card) {
    card.setSelected(false);
    if (card.glow) card.glow.material.color.setHex(0xc9973a);
    selectedFieldCard = null;
    refreshSelectionUi();
    defaultHint();
    return;
  }
  card.setSelected(true);
  if (card.glow) card.glow.material.color.setHex(0xc9973a);
  selectedFieldCard = card;
  refreshSelectionUi();
  if (canCardAttack(card, { ignorePhase: true })) {
    hud.setHint(
      `محدد: <strong>${card.data.name}</strong> (ATK ${card.data.atk ?? 0}) — اضغط <strong>هجوم</strong>.`,
    );
  } else if (card.zone?.owner === 'opponent') {
    const hidden = card.faceDown;
    hud.setHint(
      hidden
        ? 'بطاقة خصم <strong>مقلوبة</strong>.'
        : `خصم: <strong>${card.data.name}</strong> · ATK ${card.data.atk ?? '—'} / DEF ${card.data.def ?? '—'}`,
    );
  } else {
    hud.setHint(`محدد: <strong>${card.data.name}</strong>`);
  }
}

function drawCard(fromButton = false) {
  if (busy) return;
  if (!kit.deck.length) {
    hud.setHint('المكتبة فارغة.');
    return;
  }
  busy = true;
  sfx.draw();
  const data = kit.deck.pop();
  syncPileVisuals();

  // Flying card from deck to hand
  const flyer = new CardMesh({ ...data, name: data.name });
  flyer.faceDown = true;
  flyer._applyOrientation(false);
  flyer.mesh.scale.setScalar(0.85);
  const from = new THREE.Vector3();
  playerPiles.getWorldPosition('deck', from);
  from.y += 0.2;
  flyer.mesh.position.copy(from);
  scene.add(flyer.mesh);

  const handTarget = new THREE.Vector3(0, 1.2, 5.2);

  animator.toVec3(flyer.mesh.position, {
    x: (from.x + handTarget.x) / 2,
    y: Math.max(from.y, handTarget.y) + 1.2,
    z: (from.z + handTarget.z) / 2,
  }, 280);

  setTimeout(() => {
    animator.toVec3(flyer.mesh.position, handTarget, 320);
    animator.to(flyer.mesh.scale, 'x', 0.5, 320);
    animator.to(flyer.mesh.scale, 'y', 0.5, 320);
    animator.to(flyer.mesh.scale, 'z', 0.5, 320);
    setTimeout(() => {
      scene.remove(flyer.mesh);
      kit.hand.push(data);
      busy = false;
      refreshHandUi();
      hud.setHint(fromButton
        ? `سحبت «<strong>${data.name}</strong>».`
        : `سحب: «<strong>${data.name}</strong>».`);
    }, 340);
  }, 300);
}

async function placeHandOnZone(zone) {
  if (busy) return;
  if (!selectedHandUid) {
    if (zone.occupied && zone.card) selectFieldCard(zone.card);
    else hud.setHint('اختر بطاقة من <strong>يدك</strong> أولاً.');
    return;
  }
  if (zone.occupied) {
    hud.setHint('الخانة مشغولة.');
    return;
  }

  const idx = kit.hand.findIndex((c) => c.uid === selectedHandUid);
  if (idx < 0) return;
  const data = kit.hand[idx];

  if (data.type === 'spell' || data.type === 'trap') {
    if (zone.kind !== 'spelltrap') {
      hud.setHint('السحر في خانات <strong>سحر/فخ</strong>.');
      return;
    }
  } else if (zone.kind !== 'monster') {
    hud.setHint('الوحوش في خانات <strong>الوحش</strong>.');
    return;
  }
  if (zone.owner !== 'player') {
    hud.setHint('ضع البطاقات على <strong>جانبك</strong>.');
    return;
  }

  busy = true;
  kit.hand.splice(idx, 1);
  selectedHandUid = null;
  refreshHandUi();

  const isSpell = data.type === 'spell' || data.type === 'trap';
  sfx.summon();
  if (isSpell) mood.setMode('spell', 0.5);
  else mood.setMode('attack', 0.4);

  const mesh = new CardMesh(data);
  await playSummonRitual(cardsRoot, zone, mesh, { faceDown: isSpell });
  fieldCards.push(mesh);
  busy = false;
  refreshPickTargets();
  selectFieldCard(mesh);
  mood.pulse(0.6);
  setTimeout(() => mood.setMode('forest', 1.5), 1200);
  hud.setHint(`استدعاء طقسي: «<strong>${data.name}</strong>» (${typeLabel(data.type)})`);
}

async function summonFromExtra(zone) {
  if (busy) return;
  if (zone.owner !== 'player' || zone.kind !== 'monster' || zone.occupied) {
    hud.setHint('خانة وحش فارغة على جانبك.');
    return;
  }
  if (!kit.extra.length) {
    hud.setHint('الـ Extra Deck فارغ.');
    return;
  }
  busy = true;
  const data = kit.extra.pop();
  syncPileVisuals();
  sfx.summon();
  mood.setMode('spell', 0.4);
  const mesh = new CardMesh(data);
  await playSummonRitual(cardsRoot, zone, mesh, { faceDown: false });
  fieldCards.push(mesh);
  window.__extraPending = false;
  busy = false;
  refreshPickTargets();
  selectFieldCard(mesh);
  setTimeout(() => mood.setMode('forest', 1.2), 1000);
  hud.setHint(`إكسترا: «<strong>${data.name}</strong>»!`);
}

async function sendFieldCardToGrave(card) {
  if (busy) return;
  busy = true;
  sfx.grave();
  const data = card.data;
  const i = fieldCards.indexOf(card);
  if (i >= 0) fieldCards.splice(i, 1);
  if (selectedFieldCard === card) selectedFieldCard = null;

  const pit = new THREE.Vector3();
  playerPiles.getWorldPosition('grave', pit);
  pit.y += 0.15;
  await card.dropIntoPit(pit);
  card.dispose();
  kit.grave.push(data);
  busy = false;
  refreshHandUi();
  refreshPickTargets();
  refreshSelectionUi();
  hud.setHint(`«<strong>${data.name}</strong>» سقطت في المقبرة.`);
}

function nextPhase() {
  const idx = PHASES.indexOf(phase);
  phase = PHASES[(idx + 1) % PHASES.length];
  hud.renderPhases(phase);
  attackAiming = false;
  sfx.phase();

  if (phase === 'draw') drawCard(false);
  if (phase === 'battle') {
    attackedThisTurn.clear();
    mood.setMode('attack', 0.8);
    setTimeout(() => mood.setMode('forest', 1.5), 2000);
    hud.setHint('مرحلة <strong>القتال</strong>: اختر وحشك ثم اضغط <strong>هجوم</strong> أو انقر هدف الخصم.');
    refreshSelectionUi();
    return;
  }
  if (phase === 'end') {
    attackedThisTurn.clear();
    if (Math.random() > 0.7) {
      mood.setMode('win', 0.8);
      setTimeout(() => mood.setMode('forest', 1.5), 2500);
    }
  }
  refreshSelectionUi();
  hud.setHint(`المرحلة: <strong>${PHASE_LABELS[phase] || phase}</strong>`);
}

function defaultHint() {
  if (phase === 'battle') {
    hud.setHint('مرحلة القتال: وحش في وضعية هجوم ← <strong>هجوم</strong> ← هدف الخصم');
    return;
  }
  hud.setHint(
    'اختر من <strong>اليد</strong> ثم انقر خانة · المكتبة للسحب · الإكسترا ثم خانة وحش',
  );
}

function resetAll() {
  if (busy) return;
  fieldCards.slice().forEach((c) => c.dispose());
  fieldCards.length = 0;
  selectedFieldCard = null;
  selectedHandUid = null;
  attackAiming = false;
  attackedThisTurn.clear();
  lp = { player: 8000, opponent: 8000 };
  hud.setLP(lp.player, lp.opponent);
  kit = buildDemoDecks();
  phase = 'main1';
  hud.renderPhases(phase);
  mood.setMode('forest', 0.3);

  const ozSlots = [1, 2, 3];
  const oppSeeds = [
    { id: 23771716, name: '7 ملون سمك', img: cardImg(23771716), type: 'monster', atk: 1800, def: 800, level: 4 },
    { id: 11714098, name: 'السلحفاة البيضاء', img: cardImg(11714098), type: 'monster', atk: 1250, def: 2100, level: 5 },
    { id: 83994646, name: 'دعسوقة الموت', img: cardImg(83994646), type: 'monster', atk: 800, def: 1200, level: 3 },
  ];
  ozSlots.forEach((slot, i) => {
    const oz = field.getZone('opponent', 'monster', slot);
    if (!oz || oz.occupied) return;
    const seed = oppSeeds[i];
    const m = new CardMesh({ ...seed, uid: 'opp' + (i + 1) });
    // middle one starts in defense for demo variety
    m.placeOnZone(oz, cardsRoot, {
      animate: false,
      faceDown: i !== 1,
      positionMode: i === 1 ? 'def' : 'atk',
    });
    fieldCards.push(m);
  });
  // خصم: تعويذة مضبوطة وجهاً لأسفل
  const ost = field.getZone('opponent', 'spelltrap', 1);
  if (ost && !ost.occupied) {
    const s = new CardMesh({
      id: 80181649,
      name: 'حالة لـ K9',
      img: cardImg(80181649),
      type: 'spell',
      uid: 'oppSpell1',
    });
    s.placeOnZone(ost, cardsRoot, { animate: false, faceDown: true });
    fieldCards.push(s);
  }
  opponentPiles.setCount('grave', 0, pileBack, []);
  oppGrave = [];
  refreshHandUi();
  refreshSelectionUi();
  defaultHint();
  if (PERF.LOW) {
    hud.setHint('وضع أداء منخفض مفعّل — لرفع الجودة: <code>PERF.LOW = false</code> في src/perf.js');
  }
}

picker.onHover = (hit) => {
  if (!hit) {
    field.clearHover();
    canvas.style.cursor = 'default';
    return;
  }
  if (hit.type === 'zone') {
    field.setHovered(hit.zone);
    canvas.style.cursor = selectedHandUid && !hit.zone.occupied ? 'copy' : 'pointer';
  } else if (hit.type === 'card' || hit.type === 'pile') {
    field.clearHover();
    canvas.style.cursor = 'pointer';
  }
};

picker.onClick = (hit) => {
  if (busy) return;
  if (!hit) {
    clearFieldSelection();
    selectedHandUid = null;
    attackAiming = false;
    refreshHandUi();
    refreshSelectionUi();
    defaultHint();
    return;
  }

  if (hit.type === 'pile' && hit.owner === 'player') {
    attackAiming = false;
    if (hit.pile === 'deck') {
      drawCard(true);
      return;
    }
    if (hit.pile === 'extra') {
      hud.setHint('اختر خانة <strong>وحش فارغة</strong> للإكسترا.');
      if (kit.extra[0]) {
        selectedHandUid = null;
        clearFieldSelection();
        hud.showCardPanel(kit.extra[0], null);
        window.__extraPending = true;
      }
      return;
    }
    if (hit.pile === 'grave') {
      const last = kit.grave[kit.grave.length - 1];
      hud.setHint(last ? `المقبرة: «<strong>${last.name}</strong>» (${kit.grave.length})` : 'المقبرة فارغة.');
      return;
    }
  }

  if (hit.type === 'card') {
    window.__extraPending = false;
    const card = hit.card;

    // Battle: aiming or click opponent while a valid attacker is selected
    const attacker = selectedFieldCard;
    if (
      card.zone?.owner === 'opponent' &&
      isMonsterCard(card) &&
      attacker &&
      canCardAttack(attacker) &&
      (attackAiming || phase === 'battle')
    ) {
      resolveAttack(attacker, card);
      return;
    }

    selectFieldCard(card);
    return;
  }

  if (hit.type === 'zone') {
    attackAiming = false;
    if (window.__extraPending) {
      summonFromExtra(hit.zone);
      return;
    }
    placeHandOnZone(hit.zone);
  }
};

resetAll();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  renderer.setSize(window.innerWidth, window.innerHeight);
  applyFixedCamera();
});

let last = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  animator.update();
  if (living) living.update(dt);
  field.update(dt);
  if (!PERF.LOW) mood.update(dt, renderer);

  if (selectedFieldCard) {
    const t = now * 0.004;
    selectedFieldCard.glow.material.opacity = 0.35 + Math.sin(t) * 0.2;
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
