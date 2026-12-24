import assert from 'node:assert/strict';
import test from 'node:test';
import { isQuestionnaire, newQuestionnaireId, sameQuestionnaire, validateQuestionnaire } from '../src/services/questionnaire.ts';

const makeQuestionnaire = () => ({
  enabled: true,
  version: 1,
  questions: [{
    id: 'q1',
    title: '증상',
    type: 'single',
    required: true,
    options: [{ id: 'o1', label: '두통' }, { id: 'o2', label: '발열' }],
  }],
});

test('문진 응답 형식과 저장 전 문항을 검증한다', () => {
  const questionnaire = makeQuestionnaire();
  assert.equal(isQuestionnaire(questionnaire), true);
  assert.equal(validateQuestionnaire(questionnaire), null);
  assert.equal(isQuestionnaire({ ...questionnaire, version: 2 }), false);
  assert.equal(isQuestionnaire({ ...questionnaire, questions: [{ ...questionnaire.questions[0], options: null }] }), false);
  assert.match(validateQuestionnaire({ ...questionnaire, questions: [] }), /하나 이상/);
  assert.equal(validateQuestionnaire({ ...questionnaire, enabled: false, questions: [] }), null);
  assert.match(validateQuestionnaire({ ...questionnaire, questions: [{ ...questionnaire.questions[0], title: ' ' }] }), /질문/);
  assert.match(validateQuestionnaire({ ...questionnaire, questions: [{ ...questionnaire.questions[0], options: [{ id: 'o1', label: '선택' }] }] }), /두 개 이상/);
  assert.match(validateQuestionnaire({ ...questionnaire, questions: [{ ...questionnaire.questions[0], options: [{ id: 'o1', label: '선택' }, { id: 'o2', label: ' 선택 ' }] }] }), /중복/);
  assert.match(validateQuestionnaire({ ...questionnaire, questions: [questionnaire.questions[0], questionnaire.questions[0]] }), /식별자/);
});

test('서버가 반환한 문진 전체를 비교한다', () => {
  const questionnaire = makeQuestionnaire();
  assert.equal(sameQuestionnaire(questionnaire, structuredClone(questionnaire)), true);
  assert.equal(sameQuestionnaire(questionnaire, { ...questionnaire, enabled: false }), false);
  const changed = structuredClone(questionnaire);
  changed.questions[0].options[0].label = '변경됨';
  assert.equal(sameQuestionnaire(questionnaire, changed), false);
  assert.equal(sameQuestionnaire(questionnaire, { ...questionnaire, questions: [] }), false);
});

test('새 문항과 선택지에는 서로 다른 식별자를 생성한다', () => {
  const ids = new Set(Array.from({ length: 100 }, () => newQuestionnaireId('q')));
  assert.equal(ids.size, 100);
  assert.match([...ids][0], /^q[0-9a-f]{32}$/);
});
