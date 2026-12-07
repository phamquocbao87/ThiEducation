export const EXERCISE_STATUS = { DRAFT: 'DRAFT', PUBLISHED: 'PUBLISHED', ARCHIVED: 'ARCHIVED' };

export const EXERCISE_MODES = {
  INTERACTIVE: 'INTERACTIVE',
  HUB_LINKED: 'HUB_LINKED',
  MANUAL_NOTE: 'MANUAL_NOTE',
};

export const QUESTION_TYPES = {
  AUDIO_IMAGE: 'AUDIO_IMAGE',
  MULTIPLE_CHOICE: 'MULTIPLE_CHOICE',
  FILL_BLANK: 'FILL_BLANK',
  SHORT_ANSWER: 'SHORT_ANSWER',
  WRITING: 'WRITING',
  SPEAKING: 'SPEAKING',
  WORD_ORDER: 'WORD_ORDER',
  MATCHING: 'MATCHING',
};

export const AUTO_GRADED_TYPES = new Set([
  QUESTION_TYPES.AUDIO_IMAGE,
  QUESTION_TYPES.MULTIPLE_CHOICE,
  QUESTION_TYPES.FILL_BLANK,
  QUESTION_TYPES.SHORT_ANSWER,
  QUESTION_TYPES.WORD_ORDER,
  QUESTION_TYPES.MATCHING,
]);

export const isHubLinkedExercise = (exercise) => {
  if (!exercise) return false;
  return (
    exercise.exerciseMode === EXERCISE_MODES.HUB_LINKED ||
    Boolean(exercise.hubRef && exercise.hubRef.lakSkillId)
  );
};

export const isManualNoteExercise = (exercise) => {
  if (!exercise) return false;
  if (isHubLinkedExercise(exercise)) return false;
  if (exercise.exerciseMode === EXERCISE_MODES.MANUAL_NOTE) return true;
  if (exercise.exerciseMode === EXERCISE_MODES.INTERACTIVE) return false;
  return !Array.isArray(exercise.questions) || exercise.questions.length === 0;
};

export const validateLocalExerciseSubmission = (assignment, exercise) => {
  if (isHubLinkedExercise(exercise) || Boolean(assignment?.hubRef?.lakSkillId)) {
    throw new Error('HUB_LINKED exercises must be completed and graded on LAK Exercise Hub.');
  }
  if (
    !isManualNoteExercise(exercise) &&
    (!Array.isArray(exercise?.questions) || exercise.questions.length === 0)
  ) {
    throw new Error('Cannot submit an interactive exercise with zero questions.');
  }
  return true;
};

export const formatVietnamDateTime = (isoOrDateStr, isEnglish = false) => {
  if (!isoOrDateStr) return '—';
  const d = new Date(isoOrDateStr);
  if (Number.isNaN(d.getTime())) return String(isoOrDateStr);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  const datePart = isEnglish
    ? `${get('month')}/${get('day')}/${get('year')}`
    : `${get('day')}/${get('month')}/${get('year')}`;
  return `${datePart} ${get('hour')}:${get('minute')}`;
};

export const createQuestion = (type = QUESTION_TYPES.MULTIPLE_CHOICE) => ({
  id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  type,
  prompt: '',
  points: 1,
  options: [QUESTION_TYPES.MULTIPLE_CHOICE, QUESTION_TYPES.AUDIO_IMAGE].includes(type) ? ['', ''] : [],
  pairs: type === QUESTION_TYPES.MATCHING ? [{ left: '', right: '' }, { left: '', right: '' }] : [],
  acceptedAnswers: [],
  explanation: '',
  media: [],
});
