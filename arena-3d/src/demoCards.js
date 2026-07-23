/** Full demo catalog from generated art */
export const DEMO_CARDS = [
  { id: 11714098, name: 'السلحفاة البيضاء', img: '/cards/11714098.png', type: 'monster', atk: 1250, def: 2100, level: 5 },
  { id: 14261867, name: 'مخالب العقرب', img: '/cards/14261867.png', type: 'monster', atk: 300, def: 200, level: 2 },
  { id: 23771716, name: '7 ملون سمك', img: '/cards/23771716.png', type: 'monster', atk: 1800, def: 800, level: 4 },
  { id: 24140059, name: 'قطة من سوء الحظ', img: '/cards/24140059.png', type: 'monster', atk: 500, def: 300, level: 2 },
  { id: 4731783, name: 'باو آ تشو', img: '/cards/4731783.png', type: 'extra', atk: 2800, def: 0, level: 0, link: true },
  { id: 86988864, name: 'سنام لاكودا', img: '/cards/86988864.png', type: 'monster', atk: 500, def: 1500, level: 3 },
  { id: 83994646, name: 'دعسوقة الموت', img: '/cards/83994646.png', type: 'monster', atk: 800, def: 1200, level: 3 },
  { id: 80181649, name: 'حالة لـ K9', img: '/cards/80181649.png', type: 'spell', atk: null, def: null, level: null },
  { id: 34541863, name: 'جهاز تربية الخلايا', img: '/cards/34541863.png', type: 'spell' },
  { id: 64163367, name: 'حاضنة الخلية', img: '/cards/64163367.png', type: 'spell' },
  { id: 73262676, name: 'انفجار الخلية', img: '/cards/73262676.png', type: 'spell' },
  { id: 44256816, name: 'الحركة الأولى', img: '/cards/44256816.png', type: 'spell' },
  { id: 6850209, name: 'صفقة حاكم الظلام', img: '/cards/6850209.png', type: 'spell' },
  { id: 98319530, name: 'الأسلحة — ألماس', img: '/cards/98319530.png', type: 'spell' },
  { id: 37478723, name: 'الأسلحة — دوريندال', img: '/cards/37478723.png', type: 'spell' },
  { id: 64867422, name: 'الأسلحة — هوتكلير', img: '/cards/64867422.png', type: 'spell' },
  { id: 90861137, name: 'الأسلحة — جويوز', img: '/cards/90861137.png', type: 'spell' },
  { id: 67048711, name: 'تعويذة 7', img: '/cards/67048711.png', type: 'spell' },
  { id: 86198326, name: '7 مكتمل', img: '/cards/86198326.png', type: 'spell' },
  { id: 91231901, name: 'إعادة تركيب الخلايا', img: '/cards/91231901.png', type: 'spell' },
];

export const PHASES = ['draw', 'main1', 'battle', 'main2', 'end'];
export const PHASE_LABELS = {
  draw: 'سحب',
  main1: 'رئيسية 1',
  battle: 'قتال',
  main2: 'رئيسية 2',
  end: 'نهاية',
};

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

let uid = 0;
function cloneCard(base) {
  return { ...base, uid: `c${uid++}` };
}

/**
 * Build main deck (monsters+spells), extra deck, and starting hand size.
 */
export function buildDemoDecks() {
  uid = 0;
  const mains = DEMO_CARDS.filter((c) => c.type === 'monster' || c.type === 'spell');
  const extras = DEMO_CARDS.filter((c) => c.type === 'extra');

  // Duplicate mains to thicken the deck a bit
  const pool = [];
  mains.forEach((c) => {
    pool.push(cloneCard(c));
    if (c.type === 'monster') pool.push(cloneCard(c));
  });

  const deck = shuffle(pool);
  const extra = extras.map(cloneCard);
  const hand = [];
  for (let i = 0; i < 5 && deck.length; i++) hand.push(deck.pop());

  return { deck, hand, extra, grave: [] };
}

export function typeLabel(type) {
  if (type === 'monster') return 'وحش';
  if (type === 'spell') return 'سحر';
  if (type === 'trap') return 'فخ';
  if (type === 'extra') return 'إكسترا';
  return type || '—';
}
