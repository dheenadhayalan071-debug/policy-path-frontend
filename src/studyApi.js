const normalizeName = (value) => String(value ?? '').trim();

function subjectFromValue(value, inheritedStage = '') {
  if (typeof value === 'string') {
    const name = normalizeName(value);
    return name ? { name, stage: inheritedStage } : null;
  }
  if (!value || typeof value !== 'object') return null;
  const name = normalizeName(value.name ?? value.label ?? value.title ?? value.subject);
  if (!name) return null;
  return {
    name,
    stage: normalizeName(value.stage ?? value.stage_name ?? inheritedStage),
    category: normalizeName(value.category ?? value.group),
    description: normalizeName(value.description),
  };
}

function namesFrom(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => subjectFromValue(item)?.name).filter(Boolean);
}

export function normalizeExamCatalog(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('The exam catalog response was not a JSON object.');
  }
  const root = payload.catalog ?? payload.exam_catalog ?? payload;
  const rawStages = Array.isArray(root.stages) ? root.stages : Array.isArray(payload.stages) ? payload.stages : [];
  const stages = rawStages.map((stage) => {
    const name = typeof stage === 'string' ? stage : normalizeName(stage?.name ?? stage?.label ?? stage?.title);
    const subjects = typeof stage === 'object' ? (stage.subjects ?? stage.items ?? []) : [];
    return { name, subjects: Array.isArray(subjects) ? subjects.map((subject) => subjectFromValue(subject, name)).filter(Boolean) : [] };
  }).filter((stage) => stage.name);

  const rawSubjects = root.subjects ?? payload.subjects;
  const subjectList = Array.isArray(rawSubjects)
    ? rawSubjects.map((subject) => subjectFromValue(subject)).filter(Boolean)
    : stages.flatMap((stage) => stage.subjects);
  const seen = new Set();
  const subjects = subjectList.filter((subject) => {
    const key = subject.name.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (subjects.length === 0) throw new Error('The exam catalog did not include any named subjects.');

  const starter = root.starter_flow ?? root.starterFlow ?? payload.starter_flow ?? payload.starterFlow ?? {};
  const starterSubjects = namesFrom(
    starter.selected_subjects ?? starter.subjects ?? starter.recommended_subjects ??
    root.starter_subjects ?? payload.starter_subjects
  );
  const validNames = new Set(subjects.map((subject) => subject.name));
  return {
    examName: normalizeName(root.exam_name ?? root.exam ?? payload.exam_name ?? payload.exam) || 'UPSC Civil Services Examination',
    stages,
    subjects,
    starterFlow: starter,
    starterSubjects: starterSubjects.filter((name) => validNames.has(name)),
  };
}

export class StudyApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'StudyApiError';
    this.status = status;
    this.details = details;
  }
}

async function requestJson(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = body?.detail ?? body?.message ?? body?.error;
      const message = response.status === 422
        ? `Some study-plan values were rejected. ${typeof detail === 'string' ? detail : ''}`.trim()
        : response.status === 429
          ? 'The study service is busy. Please wait a moment and retry.'
          : typeof detail === 'string'
            ? detail
            : `Study service returned HTTP ${response.status}.`;
      throw new StudyApiError(message, response.status, detail);
    }
    if (!body || typeof body !== 'object') throw new Error('The study service returned an invalid JSON response.');
    return body;
  } catch (error) {
    if (error.name === 'AbortError') throw new StudyApiError('The study service timed out. Your answers are still saved on this device.', 0);
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function studyApiUrl(baseUrl, path) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) throw new Error('Study API URL is not configured.');
  return `${base}/${String(path).replace(/^\/+/, '')}`;
}

export async function fetchExamCatalog(baseUrl) {
  const response = await requestJson(studyApiUrl(baseUrl, '/exam/catalog'));
  return normalizeExamCatalog(response);
}

export function buildStudyPayload({ selectedSubjects, scores, dailyStudyMinutes, targetDates = {} }) {
  const subjects = Array.isArray(selectedSubjects)
    ? [...new Set(selectedSubjects.map(normalizeName).filter(Boolean))]
    : [];
  if (subjects.length === 0) throw new Error('Choose at least one catalog subject before submitting a study plan.');
  const sourceScores = scores && typeof scores === 'object' && !Array.isArray(scores) ? scores : {};
  const normalizedScores = {};
  for (const subject of subjects) {
    const rawScore = sourceScores[subject];
    const score = Number(rawScore);
    if (rawScore === undefined || rawScore === null || rawScore === '' || !Number.isFinite(score) || score < 0 || score > 100) {
      throw new Error(`Enter a valid score from 0 to 100 for ${subject}.`);
    }
    normalizedScores[subject] = Math.round(score);
  }
  const minutes = Number(dailyStudyMinutes);
  if (!Number.isInteger(minutes) || minutes < 30 || minutes > 900) {
    throw new Error('Daily study time must be between 30 and 900 minutes.');
  }
  const dates = {};
  for (const stage of ['prelims', 'mains', 'interview']) {
    const value = targetDates[stage] || null;
    const date = typeof value === 'string' && value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (value !== null && (!date || (() => {
      const parsed = new Date(Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3])));
      return parsed.getUTCFullYear() !== Number(date[1]) || parsed.getUTCMonth() !== Number(date[2]) - 1 || parsed.getUTCDate() !== Number(date[3]);
    })())) {
      throw new Error(`Enter a valid ${stage} target date or leave it blank.`);
    }
    dates[stage] = value;
  }
  return {
    scores: normalizedScores,
    selected_subjects: subjects,
    daily_study_minutes: minutes,
    target_dates: dates,
  };
}

export async function submitDiagnostic(baseUrl, payload) {
  return requestJson(studyApiUrl(baseUrl, '/diagnostic/submit'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function refreshRoadmap(baseUrl, payload) {
  return requestJson(studyApiUrl(baseUrl, '/roadmap'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function fetchCountdowns(baseUrl, targetDates = {}) {
  const params = new URLSearchParams();
  for (const stage of ['prelims', 'mains', 'interview']) {
    if (targetDates[stage]) params.set(stage, targetDates[stage]);
  }
  const query = params.toString();
  return requestJson(`${studyApiUrl(baseUrl, '/countdown')}${query ? `?${query}` : ''}`);
}
