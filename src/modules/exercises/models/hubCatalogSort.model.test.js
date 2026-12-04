import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareHubCatalogItems,
  computeQuickDueAtLocalInput,
  computeTopicCounts,
  filterAndSortHubCatalog,
  formatCleanSkillCode,
  formatGradeShortLabel,
  groupHubCatalogByTopic,
  HUB_LEVEL_OPTIONS,
  resolveHubTopicKey,
} from './hubCatalogSort.model.js';

const SAMPLE_CATALOG = [
  {
    lakSkillId: 'LAK-G12-A-01',
    ixlFullRef: 'G12.A.1',
    ixlPermacode: 'AYA',
    curriculumLevel: 'IELTS-HIGH',
    elaDomain: 'Reading Strategies & Literature',
    activityKind: 'PRACTICE',
    title: 'Determine the main idea of a passage',
  },
  {
    lakSkillId: 'LAK-PK-A-01',
    ixlFullRef: 'PK.A.1',
    ixlPermacode: 'PK1',
    curriculumLevel: 'WONDERS-GK',
    elaDomain: 'Phonics & Foundational Reading',
    activityKind: 'PRACTICE',
    title: 'Find the letter in the alphabet',
  },
  {
    lakSkillId: 'LAK-G5-PUB-146',
    ixlFullRef: 'G5.MM.2',
    ixlPermacode: 'UAV',
    curriculumLevel: 'WONDERS-G5',
    elaDomain: 'Grammar & Mechanics',
    activityKind: 'PRACTICE',
    title: 'Identify the complete subject or complete predicate of a sentence',
  },
  {
    lakSkillId: 'LAK-G5-PUB-009',
    ixlFullRef: 'G5.C.1',
    ixlPermacode: 'WLJ',
    curriculumLevel: 'WONDERS-G5',
    elaDomain: 'Phonics & Foundational Reading',
    activityKind: 'PRACTICE',
    title: 'Read and spell sight words',
  },
  {
    lakSkillId: 'LAK-G1-GAME-01',
    ixlFullRef: 'G1.GAME.1',
    ixlPermacode: '',
    curriculumLevel: 'WONDERS-G1',
    elaDomain: 'Interactive Language Arcade',
    activityKind: 'GAME',
    title: 'Noun & Verb Garden Sprint',
  },
];

test('Natural pedagogical ordering puts Pre-K & Grade 1..5 ahead of Grade 12 (no ASCII G12 jump)', () => {
  const sorted = [...SAMPLE_CATALOG].sort(compareHubCatalogItems);
  assert.deepEqual(
    sorted.map((i) => i.lakSkillId),
    ['LAK-PK-A-01', 'LAK-G1-GAME-01', 'LAK-G5-PUB-009', 'LAK-G5-PUB-146', 'LAK-G12-A-01']
  );
});

test('Single-letter IXL category codes sort before double-letter codes within same grade & topic', () => {
  const g5Grammar = [
    { lakSkillId: '1', ixlFullRef: 'G5.MM.2', curriculumLevel: 'WONDERS-G5', elaDomain: 'Grammar & Mechanics', title: 'B' },
    { lakSkillId: '2', ixlFullRef: 'G5.B.10', curriculumLevel: 'WONDERS-G5', elaDomain: 'Grammar & Mechanics', title: 'C' },
    { lakSkillId: '3', ixlFullRef: 'G5.B.2', curriculumLevel: 'WONDERS-G5', elaDomain: 'Grammar & Mechanics', title: 'A' },
  ].sort(compareHubCatalogItems);

  assert.deepEqual(g5Grammar.map((x) => x.ixlFullRef), ['G5.B.2', 'G5.B.10', 'G5.MM.2']);
});

test('HUB_LEVEL_OPTIONS includes IELTS-HIGH (Grade 9-12) and groups catalog cleanly by 6 topics', () => {
  assert.ok(HUB_LEVEL_OPTIONS.some((o) => o.value === 'IELTS-HIGH'));
  assert.equal(resolveHubTopicKey(SAMPLE_CATALOG[4]), 'GAMES');
  assert.equal(resolveHubTopicKey(SAMPLE_CATALOG[2]), 'GRAMMAR');

  const groups = groupHubCatalogByTopic(filterAndSortHubCatalog(SAMPLE_CATALOG));
  assert.equal(groups.length, 4);
  assert.equal(groups[0].key, 'PHONICS');
  assert.equal(groups[groups.length - 1].key, 'GAMES');
});

test('Vietnamese topic keyword search finds English grammar/reading skills effortlessly', () => {
  const matched = filterAndSortHubCatalog(SAMPLE_CATALOG, { keyword: 'ngữ pháp' });
  assert.equal(matched.length, 1);
  assert.equal(matched[0].lakSkillId, 'LAK-G5-PUB-146');

  const counts = computeTopicCounts(SAMPLE_CATALOG, { levelFilter: 'WONDERS-G5' });
  assert.equal(counts.ALL, 2);
  assert.equal(counts.PHONICS, 1);
  assert.equal(counts.GRAMMAR, 1);
});

test('Formatting helpers hide technical IDs and quick due-date helper outputs valid local datetime', () => {
  assert.equal(formatGradeShortLabel(SAMPLE_CATALOG[0], false), 'Lớp 12');
  assert.equal(formatGradeShortLabel(SAMPLE_CATALOG[0], true), 'Grade 12');
  assert.equal(formatCleanSkillCode(SAMPLE_CATALOG[2]), 'MM.2');

  const base = new Date('2026-12-04T10:30:00');
  const due = computeQuickDueAtLocalInput('PLUS_2D', base);
  assert.match(due, /^2026-12-06T21:00$/);
  assert.equal(computeQuickDueAtLocalInput('CLEAR', base), '');
});
