const normalizeText = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function normalizeExamPlan(rawPlan, defaults, subjectIds, windowIds) {
  const source = rawPlan && typeof rawPlan === 'object' && !Array.isArray(rawPlan) ? rawPlan : {};
  const validDate = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
    const [year, month, day] = value.split('-').map(Number);
    const parsed = new Date(year, month - 1, day);
    return parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day ? '' : value;
  };
  const subjects = Array.isArray(source.subjects)
    ? [...new Set(source.subjects.filter((id) => subjectIds.includes(id)))]
    : [...defaults.subjects];
  const studyWindows = Array.isArray(source.studyWindows)
    ? [...new Set(source.studyWindows.filter((id) => windowIds.includes(id)))]
    : [...defaults.studyWindows];
  const hours = Number(source.hoursPerDay);
  return {
    ...defaults,
    ...source,
    prelimsDate: validDate(source.prelimsDate),
    mainsDate: validDate(source.mainsDate),
    interviewDate: validDate(source.interviewDate),
    subjects,
    studyWindows,
    hoursPerDay: Number.isFinite(hours) ? Math.min(12, Math.max(1, Math.round(hours))) : defaults.hoursPerDay,
    optionalSubject: typeof source.optionalSubject === 'string' ? source.optionalSubject : '',
    customOptionalSubject: typeof source.customOptionalSubject === 'string' ? source.customOptionalSubject.slice(0, 80) : '',
  };
}

export function normalizeDiagnosticResult(rawResult, subjectIds) {
  if (!rawResult || typeof rawResult !== 'object' || Array.isArray(rawResult)) return null;
  const total = Number(rawResult.total);
  const correct = Number(rawResult.correct);
  if (!Number.isFinite(total) || total < 1 || !Number.isFinite(correct)) return null;
  const stats = {};
  if (rawResult.subjectStats && typeof rawResult.subjectStats === 'object' && !Array.isArray(rawResult.subjectStats)) {
    for (const subjectId of subjectIds) {
      const item = rawResult.subjectStats[subjectId];
      const itemTotal = Number(item?.total);
      const itemCorrect = Number(item?.correct);
      if (Number.isFinite(itemTotal) && itemTotal > 0 && Number.isFinite(itemCorrect)) {
        stats[subjectId] = { total: itemTotal, correct: Math.min(itemTotal, Math.max(0, itemCorrect)) };
      }
    }
  }
  return {
    completedAt: typeof rawResult.completedAt === 'string' ? rawResult.completedAt : '',
    total,
    correct: Math.min(total, Math.max(0, correct)),
    subjectStats: stats,
  };
}

export function normalizeSubjectPerformance(rawPerformance, subjectIds) {
  if (!rawPerformance || typeof rawPerformance !== 'object' || Array.isArray(rawPerformance)) return {};
  return subjectIds.reduce((result, subjectId) => {
    const item = rawPerformance[subjectId];
    const total = Number(item?.total);
    const correct = Number(item?.correct);
    if (Number.isFinite(total) && total > 0 && Number.isFinite(correct)) {
      result[subjectId] = {
        total,
        correct: Math.min(total, Math.max(0, correct)),
        attempts: Math.max(0, Number(item.attempts) || 0),
      };
    }
    return result;
  }, {});
}

export function buildDiagnosticQuestions(questionBank, selectedSubjectIds, limit = 20) {
  const groups = selectedSubjectIds.map((subjectId) =>
    questionBank.filter((question) => question.subject === subjectId)
  );
  return [
    ...groups.map((questions) => questions[0]).filter(Boolean),
    ...groups.map((questions) => questions[1]).filter(Boolean),
  ].slice(0, limit);
}

export function getCountdown(dateString, now) {
  if (!dateString) return null;
  const target = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (targetDay < today) return { days: 0, hours: 0, minutes: 0, passed: true };
  if (targetDay === today) return { days: 0, hours: 0, minutes: 0, passed: false };
  const totalMinutes = Math.floor((target.getTime() - now.getTime()) / 60000);
  return {
    days: Math.floor(totalMinutes / 1440),
    hours: Math.floor((totalMinutes % 1440) / 60),
    minutes: totalMinutes % 60,
    passed: false,
  };
}

export function rankSubjects(subjects, getAccuracy) {
  return [...subjects].sort((a, b) => {
    const scoreA = getAccuracy(a.id);
    const scoreB = getAccuracy(b.id);
    if (scoreA === null && scoreB === null) return 0;
    if (scoreA === null) return 1;
    if (scoreB === null) return -1;
    return scoreA - scoreB;
  });
}

export function matchQuizSubject(quizTitle, subjects) {
  const normalizedTitle = ` ${normalizeText(quizTitle)} `;
  return subjects.find((subject) => {
    const idPhrase = normalizeText(subject.id.replace(/-/g, ' '));
    const labelPhrase = normalizeText(subject.label);
    return [idPhrase, labelPhrase].some((phrase) =>
      phrase.length >= 3 && normalizedTitle.includes(` ${phrase} `)
    );
  }) || null;
}

function resolveAnswer(candidate, options) {
  if (Number.isInteger(candidate) && candidate >= 0 && candidate < options.length) {
    return options[candidate];
  }
  if (typeof candidate !== 'string') return null;
  const value = candidate.trim().replace(/^[*_\s]+|[*_\s]+$/g, '');
  const numericMatch = value.match(/^(?:option\s*)?(\d+)$/i);
  if (numericMatch) {
    const number = Number(numericMatch[1]);
    const index = number === 0 ? 0 : number - 1;
    if (index >= 0 && index < options.length) return options[index];
  }
  const letterMatch = value.match(/^(?:option\s*)?([a-f])(?:[).:\-\s]|$)/i);
  if (letterMatch) {
    const index = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
    if (index >= 0 && index < options.length) return options[index];
  }
  const normalized = normalizeText(value);
  const exact = options.find((option) => normalizeText(option) === normalized);
  if (exact) return exact;
  const startsWithOption = options.find((option) => normalized.startsWith(normalizeText(option)) || normalizeText(option).startsWith(normalized));
  return startsWithOption || null;
}

export function parseQuizResponse(answer) {
  const raw = typeof answer === 'string' ? answer : JSON.stringify(answer ?? {});
  const json = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  return JSON.parse(json);
}

export function normalizeQuizQuestions(payload, limit = 10) {
  const list = Array.isArray(payload) ? payload : payload?.questions ?? payload?.data?.questions;
  if (!Array.isArray(list)) return [];

  return list.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const question = String(item.question ?? item.prompt ?? item.text ?? '').trim();
    const rawOptions = item.options ?? item.choices;
    if (!question || !Array.isArray(rawOptions)) return [];
    const options = rawOptions.map((option) => {
      if (typeof option === 'string' || typeof option === 'number') return String(option).trim();
      return String(option?.text ?? option?.value ?? '').trim();
    }).filter(Boolean);
    if (options.length < 2 || options.length > 6) return [];
    const answer = resolveAnswer(
      item.answer ?? item.correct_answer ?? item.correctAnswer ?? item.correct_option ?? item.correctOption,
      options
    );
    if (!answer) return [];
    return [{ question, options, answer, explanation: String(item.explanation ?? '').trim() }];
  }).slice(0, limit);
}
