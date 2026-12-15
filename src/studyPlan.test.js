import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatalogDiagnostic,
  buildDiagnosticQuestions,
  calculateUpscSubjectScores,
  findDiagnosticBankId,
  getCountdown,
  matchQuizSubject,
  normalizeDiagnosticResult,
  normalizeExamPlan,
  normalizeQuizQuestions,
  normalizeSubjectPerformance,
  parseQuizResponse,
  rankSubjects,
} from './studyPlan.js';
import { buildStudyPayload, fetchCountdowns, fetchExamCatalog, normalizeExamCatalog, refreshRoadmap, studyApiUrl, submitDiagnostic } from './studyApi.js';

test('catalog normalization preserves server subject names, stages, and starter flow', () => {
  const catalog = normalizeExamCatalog({
    exam: 'UPSC CSE',
    stages: [
      { name: 'Prelims', subjects: [{ name: 'Polity' }, 'CSAT'] },
      { name: 'Mains', subjects: [{ label: 'Essay' }] },
    ],
    starter_flow: { selected_subjects: ['Polity', 'CSAT'] },
  });
  assert.equal(catalog.examName, 'UPSC CSE');
  assert.deepEqual(catalog.subjects.map((subject) => subject.name), ['Polity', 'CSAT', 'Essay']);
  assert.deepEqual(catalog.starterSubjects, ['Polity', 'CSAT']);
  assert.equal(catalog.subjects[1].stage, 'Prelims');
  assert.equal(studyApiUrl('https://api.example.test/', '/roadmap'), 'https://api.example.test/roadmap');
});

test('study payload uses exact selected catalog names and rejects missing or invalid values', () => {
  const payload = buildStudyPayload({
    selectedSubjects: ['Polity', 'Tamil Literature'],
    scores: { Polity: 71.6, 'Tamil Literature': 0, Ignored: 99 },
    dailyStudyMinutes: 450,
    targetDates: { prelims: '2027-05-01', mains: null },
  });
  assert.deepEqual(payload, {
    scores: { Polity: 72, 'Tamil Literature': 0 },
    selected_subjects: ['Polity', 'Tamil Literature'],
    daily_study_minutes: 450,
    target_dates: { prelims: '2027-05-01', mains: null, interview: null },
  });
  assert.throws(() => buildStudyPayload({ selectedSubjects: ['Polity'], scores: {}, dailyStudyMinutes: 240 }), /valid score/);
  assert.throws(() => buildStudyPayload({ selectedSubjects: ['Polity'], scores: { Polity: 101 }, dailyStudyMinutes: 240 }), /valid score/);
  assert.throws(() => buildStudyPayload({ selectedSubjects: ['Polity'], scores: { Polity: 50 }, dailyStudyMinutes: 29 }), /30 and 900/);
  assert.throws(() => buildStudyPayload({ selectedSubjects: ['Polity'], scores: { Polity: 50 }, dailyStudyMinutes: 240, targetDates: { prelims: '2027-02-30' } }), /valid prelims/);
});

test('study API helpers call the documented routes and encode optional countdown dates', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    const body = String(url).endsWith('/exam/catalog')
      ? { subjects: ['Polity'] }
      : { ok: true };
    return { ok: true, json: async () => body };
  };
  try {
    await fetchExamCatalog('https://study.example.test');
    await submitDiagnostic('https://study.example.test', { scores: { Polity: 80 } });
    await refreshRoadmap('https://study.example.test', { scores: { Polity: 80 } });
    await fetchCountdowns('https://study.example.test', { prelims: '2027-05-01', mains: null });
    await fetchCountdowns('https://study.example.test');
    assert.deepEqual(calls.map((call) => call.url), [
      'https://study.example.test/exam/catalog',
      'https://study.example.test/diagnostic/submit',
      'https://study.example.test/roadmap',
      'https://study.example.test/countdown?prelims=2027-05-01',
      'https://study.example.test/countdown',
    ]);
    assert.equal(calls[0].options.method, undefined);
    assert.equal(calls[1].options.method, 'POST');
    assert.deepEqual(JSON.parse(calls[1].options.body), { scores: { Polity: 80 } });
    assert.equal(calls[2].options.method, 'POST');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('countdown handles missing, same-day, future, and past dates', () => {
  const now = new Date(2030, 0, 1, 12, 0, 0);
  assert.equal(getCountdown('', now), null);
  assert.deepEqual(getCountdown('2030-01-01', now), { days: 0, hours: 0, minutes: 0, passed: false });
  assert.deepEqual(getCountdown('2030-01-02', now), { days: 0, hours: 12, minutes: 0, passed: false });
  assert.deepEqual(getCountdown('2029-12-31', now), { days: 0, hours: 0, minutes: 0, passed: true });
});

test('exam plan storage is validated and clamped before rendering', () => {
  const defaults = {
    prelimsDate: '', mainsDate: '', interviewDate: '',
    subjects: ['polity'], studyWindows: ['morning'], hoursPerDay: 4,
    optionalSubject: '', customOptionalSubject: '',
  };
  const plan = normalizeExamPlan({
    prelimsDate: '2030-02-30',
    mainsDate: '2030-02-28',
    subjects: ['polity', 'unknown', 'polity'],
    studyWindows: ['night', 'morning'],
    hoursPerDay: 99,
    customOptionalSubject: 'x'.repeat(100),
  }, defaults, ['polity', 'economy'], ['morning', 'afternoon', 'evening']);
  assert.equal(plan.prelimsDate, '');
  assert.equal(plan.mainsDate, '2030-02-28');
  assert.deepEqual(plan.subjects, ['polity']);
  assert.deepEqual(plan.studyWindows, ['morning']);
  assert.equal(plan.hoursPerDay, 15);
  assert.equal(plan.customOptionalSubject.length, 80);
});

test('saved assessment data is clamped to valid subjects and score ranges', () => {
  const ids = ['polity', 'economy'];
  assert.equal(normalizeDiagnosticResult('bad', ids), null);
  assert.deepEqual(normalizeDiagnosticResult({
    completedAt: 'yesterday', total: 5, correct: 99,
    scores: { polity: 110, unknown: 20 },
    subjectStats: { polity: { correct: -3, total: 2 }, unknown: { correct: 9, total: 9 } },
  }, ids), {
    completedAt: 'yesterday', total: 5, correct: 5,
    subjectStats: { polity: { correct: 0, total: 2 } },
    scores: { polity: 100 },
  });
  assert.deepEqual(normalizeSubjectPerformance({
    polity: { correct: 99, total: 10, attempts: 2 }, unknown: { correct: 2, total: 3 },
  }, ids), { polity: { correct: 10, total: 10, attempts: 2 } });
});

test('diagnostic covers selected subjects first and respects its cap', () => {
  const bank = [
    { subject: 'polity', id: 'p1' }, { subject: 'polity', id: 'p2' },
    { subject: 'economy', id: 'e1' }, { subject: 'economy', id: 'e2' },
    { subject: 'essay', id: 's1' }, { subject: 'essay', id: 's2' },
    { subject: 'unselected', id: 'x1' },
  ];
  const selected = buildDiagnosticQuestions(bank, ['polity', 'economy', 'essay'], 5);
  assert.deepEqual(selected.map((question) => question.id), ['p1', 'e1', 's1', 'p2', 'e2']);
  assert.equal(selected.some((question) => question.subject === 'unselected'), false);
});

test('catalog diagnostics keep exact names, label fallback self-ratings, and apply UPSC negative marking', () => {
  assert.equal(findDiagnosticBankId('Indian Polity'), 'polity');
  assert.equal(findDiagnosticBankId('Sanskrit Literature'), null);
  const items = buildCatalogDiagnostic(['Polity', 'Sanskrit Literature'], [
    { subject: 'polity', prompt: 'Q1', options: ['A', 'B'], answer: 0 },
    { subject: 'polity', prompt: 'Q2', options: ['A', 'B'], answer: 1 },
  ]);
  assert.deepEqual(items.map((item) => [item.catalogSubject, item.kind]), [
    ['Polity', 'mcq'], ['Sanskrit Literature', 'self'], ['Polity', 'mcq'],
  ]);
  assert.deepEqual(calculateUpscSubjectScores(items, [0, 72, 0]), { Polity: 33, 'Sanskrit Literature': 72 });
  assert.deepEqual(calculateUpscSubjectScores(items.slice(0, 2), [-1, 120]), { Polity: 0, 'Sanskrit Literature': 100 });
});

test('roadmap ranks measured weak areas first and leaves untested subjects after them', () => {
  const subjects = [{ id: 'polity' }, { id: 'economy' }, { id: 'history' }];
  assert.deepEqual(
    rankSubjects(subjects, (id) => ({ polity: 80, economy: 30, history: null })[id]).map(({ id }) => id),
    ['economy', 'polity', 'history']
  );
});

test('subject matching uses complete phrases instead of one-letter label fragments', () => {
  const subjects = [
    { id: 'prelims-gs', label: 'Prelims GS Paper I' },
    { id: 'polity', label: 'Indian Polity' },
    { id: 'current-affairs', label: 'Current Affairs' },
  ];
  assert.equal(matchQuizSubject('Polity Quick Quiz — 10Q', subjects)?.id, 'polity');
  assert.equal(matchQuizSubject('Adaptive Current Affairs Practice', subjects)?.id, 'current-affairs');
  assert.equal(matchQuizSubject('UPSC Prelims PYQs — 10Q', subjects), null);
});

test('quiz response parser handles JSON code fences and rejects non-JSON text', () => {
  assert.deepEqual(parseQuizResponse('\n```json\n{"questions":[]}\n```\n'), { questions: [] });
  assert.throws(() => parseQuizResponse('not a JSON response'), SyntaxError);
});

test('quiz normalization accepts answer letters, indexes, and option objects; rejects malformed items', () => {
  const normalized = normalizeQuizQuestions({ questions: [
    { question: 'Which is correct?', options: ['A', 'B', 'C'], answer: 'B' },
    { prompt: 'Choose first', choices: [{ text: 'First' }, { text: 'Second' }], correct_answer: 0 },
    { question: 'Choose second', options: ['No', 'Yes'], correctOption: 'Option B' },
    { question: 'One-based index', options: ['First', 'Second'], answer: '2' },
    { question: 'No key', options: ['One', 'Two'] },
    { question: '', options: ['One', 'Two'], answer: 'A' },
  ] });
  assert.equal(normalized.length, 4);
  assert.equal(normalized[0].answer, 'B');
  assert.equal(normalized[1].answer, 'First');
  assert.equal(normalized[2].answer, 'Yes');
  assert.equal(normalized[3].answer, 'Second');
});
