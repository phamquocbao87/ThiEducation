/** Pure validation and scoring rules. Call on a trusted server for official grades. */
export function validateTokenQuestion(question) {
  if (!question || !Array.isArray(question.tokens) || question.tokens.length === 0) return false;
  if (!Array.isArray(question.correctTokenIds) || question.correctTokenIds.length === 0) return false;
  const ids = question.tokens.map((token) => token?.id);
  if (ids.some((id) => typeof id !== 'string' || !id.trim())) return false;
  if (question.tokens.some((token) => typeof token.text !== 'string' || !token.text.trim())) return false;
  if (new Set(ids).size !== ids.length) return false;
  if (new Set(question.correctTokenIds).size !== question.correctTokenIds.length) return false;
  if (!question.correctTokenIds.every((id) => ids.includes(id))) return false;
  return Number.isFinite(question.points) && question.points >= 0;
}

export function gradeTokenSelection(question, selectedTokenIds) {
  if (!validateTokenQuestion(question)) throw new Error('Invalid token question');
  if (!Array.isArray(selectedTokenIds) || selectedTokenIds.some((id) => typeof id !== 'string')) {
    throw new Error('Invalid token answer');
  }
  const selected = new Set(selectedTokenIds);
  const validIds = new Set(question.tokens.map((token) => token.id));
  if (selected.size !== selectedTokenIds.length || [...selected].some((id) => !validIds.has(id))) {
    throw new Error('Invalid token answer');
  }
  const correct = selected.size === question.correctTokenIds.length && question.correctTokenIds.every((id) => selected.has(id));
  return { correct, score: correct ? question.points : 0, total: question.points };
}
