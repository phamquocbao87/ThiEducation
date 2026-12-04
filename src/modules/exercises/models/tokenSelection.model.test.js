import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradeTokenSelection, validateTokenQuestion } from './tokenSelection.model.js';

const q = {
  tokens: [{ id: 'a', text: 'The' }, { id: 'b', text: 'cat' }, { id: 'c', text: 'mouse.' }],
  correctTokenIds: ['b', 'c'],
  points: 2,
};

test('grades exact token sets regardless of selection order', () => {
  assert.deepEqual(gradeTokenSelection(q, ['c', 'b']), { correct: true, score: 2, total: 2 });
  assert.equal(gradeTokenSelection(q, ['b']).score, 0);
  assert.equal(gradeTokenSelection(q, ['a', 'b', 'c']).score, 0);
  assert.equal(gradeTokenSelection(q, []).score, 0);
});

test('rejects malformed questions and invalid answers', () => {
  for (const candidate of [
    { ...q, tokens: [] },
    { ...q, correctTokenIds: [] },
    { ...q, correctTokenIds: ['b', 'b'] },
    { ...q, correctTokenIds: ['missing'] },
    { ...q, tokens: [...q.tokens, q.tokens[0]] },
    { ...q, points: -1 },
  ]) assert.equal(validateTokenQuestion(candidate), false);
  assert.throws(() => gradeTokenSelection(q, ['b', 'b']));
  assert.throws(() => gradeTokenSelection(q, ['unknown']));
  assert.throws(() => gradeTokenSelection(q, 'b'));
});
