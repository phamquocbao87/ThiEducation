/**
 * Pure domain model for sorting, filtering, and grouping LAK Exercise Hub catalog items
 * by pedagogical curriculum order (Pre-K -> Grade 12), 6 ELA Topic Pillars, and natural IXL codes.
 */

export const HUB_LEVEL_OPTIONS = [
  { value: 'ALL', order: 0, labelEn: 'All Levels (PK → G12)', labelVi: 'Tất cả cấp độ (PK → Lớp 12)' },
  { value: 'WONDERS-GK', order: 10, labelEn: 'Pre-K & Kindergarten (GK)', labelVi: 'Mầm non & Mẫu giáo (PK–GK)' },
  { value: 'WONDERS-G1', order: 20, labelEn: 'Wonders Grade 1', labelVi: 'Wonders Lớp 1' },
  { value: 'WONDERS-G2', order: 30, labelEn: 'Wonders Grade 2', labelVi: 'Wonders Lớp 2' },
  { value: 'WONDERS-G3', order: 40, labelEn: 'Wonders Grade 3', labelVi: 'Wonders Lớp 3' },
  { value: 'WONDERS-G4', order: 50, labelEn: 'Wonders Grade 4', labelVi: 'Wonders Lớp 4' },
  { value: 'WONDERS-G5', order: 60, labelEn: 'Wonders Grade 5', labelVi: 'Wonders Lớp 5' },
  { value: 'WONDERS-G6', order: 70, labelEn: 'Wonders Grade 6', labelVi: 'Wonders Lớp 6' },
  { value: 'IELTS-JUN-1', order: 80, labelEn: 'Grade 7–8 • IELTS Junior', labelVi: 'Lớp 7–8 • IELTS Junior' },
  { value: 'IELTS-HIGH', order: 90, labelEn: 'Grade 9–12 • IELTS Academic', labelVi: 'Lớp 9–12 • IELTS Academic' },
];

const LEVEL_WEIGHT_MAP = Object.fromEntries(HUB_LEVEL_OPTIONS.map((o) => [o.value, o.order]));

const GRADE_PREFIX_WEIGHT = {
  PK: 1,
  GK: 2,
  G1: 11,
  G2: 21,
  G3: 31,
  G4: 41,
  G5: 51,
  G6: 61,
  IJ1: 71,
  G7: 72,
  G8: 75,
  G9: 81,
  G10: 82,
  G11: 83,
  G12: 84,
};

export const HUB_TOPIC_GROUPS = [
  {
    key: 'PHONICS',
    order: 1,
    icon: '🔤',
    tagColor: 'volcano',
    accent: '#ea580c',
    bg: '#fff7ed',
    border: '#fed7aa',
    labelEn: 'Phonics & Spelling',
    labelVi: 'Ngữ âm & Đánh vần',
    searchKeywords: 'ngu am danh van nguyen am phu am am tiet phonics vowel consonant syllable rhyme sight words',
  },
  {
    key: 'VOCABULARY',
    order: 2,
    icon: '💡',
    tagColor: 'green',
    accent: '#059669',
    bg: '#ecfdf5',
    border: '#a7f3d0',
    labelEn: 'Vocabulary & Word Study',
    labelVi: 'Từ vựng & Từ gốc',
    searchKeywords: 'tu vung tu goc dong nghia trai nghia ngu canh vocabulary synonym antonym prefix suffix root',
  },
  {
    key: 'READING',
    order: 3,
    icon: '📖',
    tagColor: 'blue',
    accent: '#2563eb',
    bg: '#eff6ff',
    border: '#bfdbfe',
    labelEn: 'Reading & Comprehension',
    labelVi: 'Đọc hiểu & Văn bản',
    searchKeywords: 'doc hieu van ban y chinh tom tat truyen thong tin reading comprehension main idea passage story summary cause effect',
  },
  {
    key: 'GRAMMAR',
    order: 4,
    icon: '🧩',
    tagColor: 'geekblue',
    accent: '#4f46e5',
    bg: '#eef2ff',
    border: '#c7d2fe',
    labelEn: 'Grammar & Mechanics',
    labelVi: 'Ngữ pháp & Dấu câu',
    searchKeywords: 'ngu phap dau cau danh tu dong tu tinh tu chu ngu vi ngu thi grammar noun verb adjective subject predicate punctuation tense',
  },
  {
    key: 'WRITING',
    order: 5,
    icon: '✍️',
    tagColor: 'purple',
    accent: '#7c3aed',
    bg: '#f5f3ff',
    border: '#ddd6fe',
    labelEn: 'Writing & Organization',
    labelVi: 'Kỹ năng Viết & Sắp xếp ý',
    searchKeywords: 'viet sap xep cau lap luan doan van writing sentence order topic opinion argument transition',
  },
  {
    key: 'GAMES',
    order: 6,
    icon: '🎮',
    tagColor: 'gold',
    accent: '#d97706',
    bg: '#fffbeb',
    border: '#fde68a',
    labelEn: 'Interactive Games',
    labelVi: 'Trò chơi tương tác',
    searchKeywords: 'tro choi game tuong tac bingo arcade adventure',
  },
];

const TOPIC_MAP = Object.fromEntries(HUB_TOPIC_GROUPS.map((g) => [g.key, g]));

export function resolveHubTopicKey(item) {
  if (!item) return 'READING';
  if (item.activityKind === 'GAME') return 'GAMES';
  const domain = String(item.elaDomain || '').toLowerCase();
  if (domain.includes('arcade') || domain.includes('game')) return 'GAMES';
  if (domain.includes('phonics') || domain.includes('foundational')) return 'PHONICS';
  if (domain.includes('vocabulary') || domain.includes('word study')) return 'VOCABULARY';
  if (domain.includes('grammar') || domain.includes('mechanics')) return 'GRAMMAR';
  if (domain.includes('writing') || domain.includes('composition')) return 'WRITING';
  if (domain.includes('reading') || domain.includes('informational') || domain.includes('literature')) return 'READING';
  return 'READING';
}

export function getHubTopicMeta(itemOrKey) {
  const key = typeof itemOrKey === 'string' ? itemOrKey : resolveHubTopicKey(itemOrKey);
  return TOPIC_MAP[key] || TOPIC_MAP.READING;
}

export function extractGradeCode(item) {
  const ref = String(item?.ixlFullRef || '').trim();
  if (ref.includes('.')) {
    const prefix = ref.split('.')[0].toUpperCase();
    if (GRADE_PREFIX_WEIGHT[prefix] !== undefined) return prefix;
  }
  const idMatch = String(item?.lakSkillId || '').toUpperCase().match(/^LAK-(PK|GK|IJ1|G1[0-2]|G[1-9])-/);
  if (idMatch) return idMatch[1];

  const lvl = String(item?.curriculumLevel || '').toUpperCase();
  if (lvl === 'WONDERS-GK') return 'GK';
  const gMatch = lvl.match(/WONDERS-(G[1-6])/);
  if (gMatch) return gMatch[1];
  if (lvl === 'IELTS-JUN-1') return 'G7';
  if (lvl === 'IELTS-HIGH') return 'G9';
  return 'G1';
}

export function formatGradeShortLabel(item, isEnglish = false) {
  const code = extractGradeCode(item);
  if (code === 'PK') return 'Pre-K';
  if (code === 'GK') return isEnglish ? 'GK' : 'Mẫu giáo GK';
  if (code === 'IJ1') return 'G7–8';
  if (code.startsWith('G')) {
    const num = code.slice(1);
    return isEnglish ? `Grade ${num}` : `Lớp ${num}`;
  }
  return code;
}

export function formatCleanSkillCode(item) {
  const ref = String(item?.ixlFullRef || '').trim();
  if (!ref) return '';
  const parts = ref.split('.');
  if (parts.length >= 3) {
    return parts.slice(1).join('.');
  }
  return ref;
}

export function parseIxlRefSortTuple(item) {
  const gradeCode = extractGradeCode(item);
  const gradeWeight =
    GRADE_PREFIX_WEIGHT[gradeCode] ??
    LEVEL_WEIGHT_MAP[String(item?.curriculumLevel || '')] ??
    50;

  const ref = String(item?.ixlFullRef || '').trim();
  const match = ref.match(/^(?:[A-Z0-9]+)\.([A-Z0-9]+)\.(\d+|•)$/i);
  if (match) {
    const letters = match[1].toUpperCase();
    const isAlphaOnly = /^[A-Z]+$/.test(letters);
    const skillNum = match[2] === '•' ? 0 : Number(match[2]) || 0;
    return {
      gradeWeight,
      catLen: isAlphaOnly ? letters.length : 5 + letters.length,
      catLetters: letters,
      skillNum,
    };
  }
  return {
    gradeWeight,
    catLen: 9,
    catLetters: 'ZZZ',
    skillNum: 999,
  };
}

export function extractWondersUnits(item) {
  if (Array.isArray(item?.wondersUnits) && item.wondersUnits.length > 0) {
    return Array.from(
      new Set(item.wondersUnits.map((u) => Number(u)).filter((n) => Number.isInteger(n) && n > 0))
    ).sort((a, b) => a - b);
  }
  const ref = String(item?.wondersRef || '');
  const found = [];
  const regex = /\bUnit\s+(\d+)\b/gi;
  let m = regex.exec(ref);
  while (m) {
    const num = Number(m[1]);
    if (Number.isInteger(num) && num > 0 && !found.includes(num)) {
      found.push(num);
    }
    m = regex.exec(ref);
  }
  if (found.length > 0) return found.sort((a, b) => a - b);
  const direct = Number(item?.wondersUnit);
  if (Number.isInteger(direct) && direct > 0) return [direct];
  return [];
}

export function resolveDefaultHubLevelFilter({ defaultLevelFilter = 'ALL', preferredLevels = [] } = {}) {
  const validValues = new Set(HUB_LEVEL_OPTIONS.map((o) => o.value));
  if (defaultLevelFilter && defaultLevelFilter !== 'ALL' && validValues.has(defaultLevelFilter)) {
    return defaultLevelFilter;
  }
  if (Array.isArray(preferredLevels)) {
    const uniqueValid = Array.from(
      new Set(preferredLevels.filter((lvl) => lvl && lvl !== 'ALL' && validValues.has(lvl)))
    );
    if (uniqueValid.length === 1) {
      return uniqueValid[0];
    }
  }
  return 'ALL';
}

export function compareHubCatalogItems(a, b) {
  const ta = parseIxlRefSortTuple(a);
  const tb = parseIxlRefSortTuple(b);

  if (ta.gradeWeight !== tb.gradeWeight) return ta.gradeWeight - tb.gradeWeight;

  const topicA = getHubTopicMeta(a).order;
  const topicB = getHubTopicMeta(b).order;
  if (topicA !== topicB) return topicA - topicB;

  if (ta.catLen !== tb.catLen) return ta.catLen - tb.catLen;
  if (ta.catLetters !== tb.catLetters) return ta.catLetters.localeCompare(tb.catLetters);
  if (ta.skillNum !== tb.skillNum) return ta.skillNum - tb.skillNum;

  return String(a?.title || '').localeCompare(String(b?.title || ''));
}

export function filterAndSortHubCatalog(
  catalog = [],
  { levelFilter = 'ALL', topicFilter = 'ALL', kindFilter = 'ALL', unitFilter = 'ALL', keyword = '' } = {}
) {
  const q = String(keyword || '').trim().toLowerCase();

  return catalog
    .filter((item) => {
      if (levelFilter !== 'ALL' && item.curriculumLevel !== levelFilter) return false;
      if (kindFilter !== 'ALL' && item.activityKind !== kindFilter) return false;
      if (unitFilter !== 'ALL') {
        const targetUnit = Number(unitFilter);
        const itemUnits = extractWondersUnits(item);
        if (!itemUnits.includes(targetUnit)) return false;
      }

      const topicKey = resolveHubTopicKey(item);
      if (topicFilter !== 'ALL' && topicKey !== topicFilter) return false;

      if (q) {
        const topicMeta = getHubTopicMeta(topicKey);
        const gradeLabelVi = formatGradeShortLabel(item, false);
        const gradeLabelEn = formatGradeShortLabel(item, true);
        const hay = [
          item.lakSkillId,
          item.ixlFullRef,
          item.ixlPermacode,
          item.elaDomain,
          item.title,
          item.wondersRef,
          item.engineArchetype,
          item.instructionsVi,
          item.instructionsEn,
          topicMeta.labelVi,
          topicMeta.labelEn,
          topicMeta.searchKeywords,
          gradeLabelVi,
          gradeLabelEn,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort(compareHubCatalogItems);
}

export function groupHubCatalogByTopic(items = []) {
  const buckets = new Map();
  for (const grp of HUB_TOPIC_GROUPS) {
    buckets.set(grp.key, { ...grp, items: [] });
  }
  for (const item of items) {
    const key = resolveHubTopicKey(item);
    const bucket = buckets.get(key) || buckets.get('READING');
    bucket.items.push(item);
  }
  return Array.from(buckets.values()).filter((b) => b.items.length > 0);
}

export function computeTopicCounts(
  catalog = [],
  { levelFilter = 'ALL', kindFilter = 'ALL', unitFilter = 'ALL', keyword = '' } = {}
) {
  const baseMatched = filterAndSortHubCatalog(catalog, {
    levelFilter,
    topicFilter: 'ALL',
    kindFilter,
    unitFilter,
    keyword,
  });
  const counts = { ALL: baseMatched.length };
  for (const grp of HUB_TOPIC_GROUPS) {
    counts[grp.key] = 0;
  }
  for (const item of baseMatched) {
    const k = resolveHubTopicKey(item);
    counts[k] = (counts[k] || 0) + 1;
  }
  return counts;
}

export function computeQuickDueAtLocalInput(preset, nowDate = new Date()) {
  if (!preset || preset === 'CLEAR') return '';
  const d = new Date(nowDate.getTime());
  if (preset === 'TONIGHT_21') {
    d.setHours(21, 0, 0, 0);
    if (d.getTime() <= nowDate.getTime()) {
      d.setDate(d.getDate() + 1);
    }
  } else if (preset === 'PLUS_2D') {
    d.setDate(d.getDate() + 2);
    d.setHours(21, 0, 0, 0);
  } else if (preset === 'PLUS_7D') {
    d.setDate(d.getDate() + 7);
    d.setHours(21, 0, 0, 0);
  } else {
    return '';
  }
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
