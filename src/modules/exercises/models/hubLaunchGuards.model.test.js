import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXERCISE_MODES,
  QUESTION_TYPES,
  createQuestion,
  isHubLinkedExercise,
  isManualNoteExercise,
  validateLocalExerciseSubmission,
} from './exercise.model.js';

test('BG-20261207-03: validateLocalExerciseSubmission blocks HUB_LINKED exercises from local 0/0 submit', () => {
  const hubExercise = {
    id: 'ex_1796656516469_0_io7s',
    title: '[Grade 5] Multiple-meaning words with pictures',
    exerciseMode: EXERCISE_MODES.HUB_LINKED,
    hubRef: { lakSkillId: 'LAK-G5-PUB-114' },
    questions: [],
  };
  const assignment = {
    id: 'asg_1796656519114_0_yk0t',
    exerciseId: hubExercise.id,
    hubRef: { lakSkillId: 'LAK-G5-PUB-114' },
  };

  assert.equal(isHubLinkedExercise(hubExercise), true);
  assert.equal(isManualNoteExercise(hubExercise), false);
  assert.throws(
    () => validateLocalExerciseSubmission(assignment, hubExercise),
    /LAK Exercise Hub/
  );
  // Even if exercise object is missing/stripped, assignment.hubRef still blocks local submit
  assert.throws(
    () => validateLocalExerciseSubmission(assignment, { id: 'ex_1', questions: [] }),
    /LAK Exercise Hub/
  );
});

test('BG-20261207-03: validateLocalExerciseSubmission blocks empty INTERACTIVE exercise but allows MANUAL_NOTE and valid INTERACTIVE', () => {
  const emptyInteractive = {
    id: 'ex_empty_int',
    exerciseMode: EXERCISE_MODES.INTERACTIVE,
    questions: [],
  };
  assert.throws(
    () => validateLocalExerciseSubmission({ id: 'asg_1' }, emptyInteractive),
    /zero questions/
  );

  const manualNote = {
    id: 'ex_manual',
    exerciseMode: EXERCISE_MODES.MANUAL_NOTE,
    manualContent: 'Complete IXL G5.GG.3 to SmartScore 90',
    questions: [],
  };
  assert.equal(validateLocalExerciseSubmission({ id: 'asg_2' }, manualNote), true);

  const validInteractive = {
    id: 'ex_valid_int',
    exerciseMode: EXERCISE_MODES.INTERACTIVE,
    questions: [createQuestion(QUESTION_TYPES.MULTIPLE_CHOICE)],
  };
  assert.equal(validateLocalExerciseSubmission({ id: 'asg_3' }, validInteractive), true);
});
