import { analyze, demo, grades } from './strategy.mjs';

const copy = {
  ko: {
    skip: '본문 바로가기', workspace: '계획 작업공간', profile: '학업 프로필', planning: '다음 학기 계획', results: '전략 결과',
    local: '브라우저에서 계산', reset: '초기화', scope: '현재 지원 범위', heroTitle: '다음 학기를 설계하세요',
    heroText: '내 성적과 졸업 요건을 바탕으로 수강 전략을 세우고, 성적과 대기 결과가 달라질 때의 영향을 비교하세요.',
    profileHelp: 'PDF 하나만 가져오거나 학업 정보를 직접 입력할 수 있습니다.', demo: '샘플로 시작',
    transcriptHelp: '수강 이력과 성적', auditHelp: '적용된 요건과 남은 학점', choosePdf: 'PDF 선택', remove: '지우기',
    privacy: 'PDF와 학업 정보는 이 탭에서만 처리합니다. 초기화하거나 새로고침하면 지워집니다.',
    review: '인식 결과 확인 및 직접 입력', reviewHelp: '원본과 대조하여 필요하면 고치세요. 불확실한 전공, 카탈로그, 캠퍼스는 확인 전까지 미확인 상태로 두세요.',
    program: '전공', catalog: '카탈로그 연도', campus: '캠퍼스', unknown: '미확인', other: '다른 범위',
    attempts: '수강 이력', addAttempt: '과목 추가', auditRows: '졸업 요건', addAudit: '요건 추가', noRows: '입력된 항목이 없습니다.',
    code: '과목 코드', term: '학기', credits: '학점', grade: '성적', requirement: '요건 이름', required: '필요 학점', applied: '반영 학점',
    state: '요건 상태', snapshot: 'Audit 기준', complete: '충족', open: '남음', alternative: '대체 경로',
    planHelp: '고민과 고려 중인 과목을 입력하면 선택지와 확인할 사항을 볼 수 있습니다.',
    goal: '이번 학기 목표와 고민', goalPlaceholder: '예: 군 복무 전에 머신러닝 선수과목을 준비하면서 GPA도 지키고 싶어요.',
    courses: '계획 과목', planPlaceholder: 'MATH 203 | registered\nCOS 301 | waitlisted',
    format: '한 줄에 과목 코드 | 상태(registered, waitlisted, candidate) | 성적(선택) | 학점(선택) | 분반(선택)',
    run: '전략 분석', resultHelp: '학업 목표에 따른 우선순위와 선수과목, 성적 가정을 확인합니다.',
    empty: '학업 프로필이나 수강 계획을 입력하고 전략 분석을 실행하세요.',
    dirty: '입력을 변경했습니다. 전략 분석을 다시 실행하면 결과에 반영됩니다.',
    recommendations: '우선순위와 대안', scenario: '조건 비교', scenarioHelp: '조건을 바꾸면 같은 계획에서의 예상 결과를 다시 계산합니다.',
    math: 'MATH 114 예상 성적', noAssumption: '가정 없음', waitlist: '대기 과목 등록 가정', repeatMath: 'MATH 114 재수강 가정', repeatGrade: '재수강 예상 성적',
    gpa: '현재 GPA', projectedGpa: '예상 GPA', earned: '취득 학점', projectedEarned: '예상 취득 학점', upper: '현재 상급 학점', plannedCredits: '시나리오 수강 학점',
    requirements: '졸업 요건', checks: '과목별 확인', footer: '학사 결정 전에 Stellic, Patriot Web, 학업 어드바이저에서 최종 확인하세요.',
    loading: 'PDF 읽는 중…', loaded: '인식 완료', failed: 'PDF를 읽지 못했습니다. 올바른 문서를 선택하거나 직접 입력하세요.',
    'no-text': 'PDF에 추출할 수 있는 텍스트가 없습니다. 텍스트 PDF를 사용하거나 직접 입력하세요.',
    'wrong-document': '다른 종류의 PDF입니다. 해당 문서 유형을 선택하세요.',
    'file-size': 'PDF는 12 MiB 이하여야 합니다.', 'page-limit': 'PDF는 30페이지 이하여야 합니다.',
    'unrecognized-rows': '일부 행을 읽지 못했습니다. 원본과 대조해 주세요.', 'transfer-review': '편입 학점은 원본 및 감사표와 함께 확인하세요.', 'partial-transcript': '수강 이력이 일부만 반영됐을 수 있습니다. 원본과 대조하세요.',
    importDiscard: '샘플을 지우고 내 PDF로 시작할까요?', resetConfirm: '현재 탭의 학업 정보와 계획을 모두 지울까요?', demoConfirm: '현재 입력을 지우고 합성 샘플을 열까요?',
    profileCounts: (a, b) => `수강 이력 ${a}건 · 요건 ${b}건`,
    planError: (n) => `계획 과목 ${n}번째 줄의 코드, 상태, 성적 또는 학점을 확인하세요.`,
    attemptError: (n) => `수강 이력 ${n}번째 행에 과목 코드, 학기, 학점, 성적을 올바르게 입력하세요.`,
    requirementError: (n) => `졸업 요건 ${n}번째 행의 이름과 학점을 확인하세요.`,
    needsInput: '분석하려면 학업 정보, 목표 또는 계획 과목을 한 가지 이상 입력하세요.',
    duplicates: '같은 학기의 동일 과목 또는 같은 계획 과목이 중복되어 있습니다.',
    noRecommendations: '추가 해석에 필요한 수강 정보나 목표를 입력하세요.',
    noRequirements: '확인된 요건 기록이 없습니다. Degree Audit를 가져오거나 요건을 입력하세요.',
    noChecks: '선수과목을 비교할 과목을 계획에 입력하세요.',
    unsupported: '전공, 카탈로그 연도, 캠퍼스가 지원 범위로 확인되면 공식 전공 규칙을 적용합니다.',
    scenarioBaseline: (g, c) => `기준 시나리오 GPA ${g} · 수강 ${c}학점`,
    resetDone: '탭의 학업 정보와 계획을 초기화했습니다.', demoLoaded: '합성 샘플을 불러왔습니다.',
    calcFailed: '분석을 계산하지 못했습니다. 입력값을 검토하세요.',
    met: '충족', conditional: '조건부', blocked: '미충족', verify: '확인 필요', recommended: '추천 후보',
    selectedCount: (n) => `${n}건`,
  },
  en: {
    skip: 'Skip to content', workspace: 'WORKSPACE', profile: 'Academic profile', planning: 'Term plan', results: 'Strategy results',
    local: 'Computed in this browser', reset: 'Reset', scope: 'Supported program', heroTitle: 'Plan your next semester',
    heroText: 'Use your record and degree requirements to plan courses and see what changes with grades and waitlist outcomes.',
    profileHelp: 'Use one or both PDFs, or enter your academic information by hand.', demo: 'Try a sample',
    transcriptHelp: 'Course history and grades', auditHelp: 'Requirement and credit progress', choosePdf: 'Choose PDF', remove: 'Clear',
    privacy: 'PDFs and academic entries are processed in this tab. Reset or refresh clears them.',
    review: 'Review or enter profile', reviewHelp: 'Compare against your documents and correct any entries. Leave your program, catalog, or campus unknown until verified.',
    program: 'Program', catalog: 'Catalog year', campus: 'Campus', unknown: 'Unknown', other: 'Outside scope',
    attempts: 'Course history', addAttempt: 'Add course', auditRows: 'Degree requirements', addAudit: 'Add requirement', noRows: 'No entries yet.',
    code: 'Course code', term: 'Term', credits: 'Credits', grade: 'Grade', requirement: 'Requirement name', required: 'Required credits', applied: 'Applied credits',
    state: 'Requirement status', snapshot: 'Audit snapshot', complete: 'Complete', open: 'Remaining', alternative: 'Alternative path',
    planHelp: 'Enter what matters this term and the courses you are considering.',
    goal: 'Goals and constraints', goalPlaceholder: 'Example: I want to prepare for machine learning before military leave while protecting my GPA.',
    courses: 'Courses in the plan', planPlaceholder: 'MATH 203 | registered\nCOS 301 | waitlisted',
    format: 'One per line: course code | status (registered, waitlisted, candidate) | grade (optional) | credits (optional) | section (optional)',
    run: 'Analyze plan', resultHelp: 'Review your priorities, prerequisites, and grade assumptions.',
    empty: 'Enter a profile or course plan and run an analysis to see your results.',
    dirty: 'Your inputs have changed. Analyze again to update the results.',
    recommendations: 'Priorities and alternatives', scenario: 'What-if comparison', scenarioHelp: 'Change assumptions to recalculate the same plan.',
    math: 'Projected MATH 114 grade', noAssumption: 'No assumption', waitlist: 'Assume waitlisted courses are added', repeatMath: 'Assume a MATH 114 retake', repeatGrade: 'Projected retake grade',
    gpa: 'Current GPA', projectedGpa: 'Projected GPA', earned: 'Earned credits', projectedEarned: 'Projected earned credits', upper: 'Current upper-level credits', plannedCredits: 'Scenario course load',
    requirements: 'Degree requirements', checks: 'Course checks', footer: 'Confirm enrollment decisions with Stellic, Patriot Web, and your academic advisor.',
    loading: 'Reading PDF…', loaded: 'Imported', failed: 'The PDF could not be read. Choose a matching document or enter its information by hand.',
    'no-text': 'No readable text was found. Use a text PDF or enter the information by hand.',
    'wrong-document': 'This PDF appears to be a different document type.',
    'file-size': 'The PDF must be 12 MiB or smaller.', 'page-limit': 'The PDF must be 30 pages or fewer.',
    'unrecognized-rows': 'Some rows could not be read. Compare with your document.', 'transfer-review': 'Review any transfer credits against the original document and audit.', 'partial-transcript': 'The course history may be incomplete. Compare it with the original file.',
    importDiscard: 'Clear the sample and start with your own PDF?', resetConfirm: 'Clear the academic information and plan for this tab?', demoConfirm: 'Clear your entries and open the synthetic sample?',
    profileCounts: (a, b) => `${a} course records · ${b} requirements`,
    planError: (n) => `Check the course code, status, grade, or credits on line ${n} of your plan.`,
    attemptError: (n) => `Enter a valid course code, term, credits, and grade in course history row ${n}.`,
    requirementError: (n) => `Check the requirement name and credits in requirement row ${n}.`,
    needsInput: 'Enter academic information, a goal, or a course plan to run the analysis.',
    duplicates: 'A course is listed twice for the same term or appears twice in the plan.',
    noRecommendations: 'Enter courses and a goal for more tailored priorities.',
    noRequirements: 'No requirement records are available. Import a Degree Audit or enter requirements.',
    noChecks: 'Add courses to the plan to check prerequisites.',
    unsupported: 'Verified program rules apply when the program, catalog year, and campus match the supported scope.',
    scenarioBaseline: (g, c) => `Baseline GPA ${g} · ${c} planned credits`,
    resetDone: 'Academic information and plans were cleared from this tab.', demoLoaded: 'Synthetic sample loaded.',
    calcFailed: 'The analysis could not be calculated. Please check your entries.',
    met: 'Met', conditional: 'Conditional', blocked: 'Blocked', verify: 'Verify', recommended: 'Recommended',
    selectedCount: (n) => `${n} entries`,
  },
};

const $ = (id) => document.getElementById(id);
const scopeKeys = ['program', 'catalog', 'campus'];
const sourceKinds = ['transcript', 'audit'];
const attemptGrades = [...new Set([...grades, 'IP', 'TR', 'W', 'S', 'NC', 'P', 'U', 'I', 'AU'])];
const projectedGrades = [...new Set(grades)].filter((grade) => /^[ABCDF][+-]?$/.test(grade));
const coursePattern = /^[A-Z]{2,5}\s?\d{3}[A-Z]?$/;
let language = 'ko';
let attempts = [];
let audit = [];
let documents = {};
let fileStatus = {};
let scope = {};
let scopeEdits = {};
let sample = false;
let snapshot = null;
let baseline = null;
let revision = 0;
const loadTokens = {};

function translate(key, ...args) {
  const entry = copy[language][key];
  return typeof entry === 'function' ? entry(...args) : entry ?? key;
}

function node(tag, text, className) {
  const result = document.createElement(tag);
  if (text != null) result.textContent = text;
  if (className) result.className = className;
  return result;
}

function setOptions(select, options, selected) {
  select.replaceChildren(...options.map(([value, label]) => {
    const option = node('option', label);
    option.value = value;
    return option;
  }));
  select.value = selected ?? '';
}

function updateStatus() {
  for (const kind of sourceKinds) {
    const line = $(`${kind}-status`);
    const current = fileStatus[kind];
    const messages = current ? [translate(current.code)] : [];
    if (current?.count != null) messages.push(translate('selectedCount', current.count));
    if (documents[kind]) {
      for (const warning of documents[kind].warnings ?? []) if (Object.hasOwn(copy[language], warning)) messages.push(translate(warning));
    }
    line.textContent = messages.join(' · ');
    line.classList.toggle('error', !!current?.error);
    $(`remove-${kind}`).hidden = !current && !documents[kind];
  }
}

function applyLanguage() {
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i]').forEach((element) => { element.textContent = translate(element.dataset.i); });
  document.querySelectorAll('[data-p]').forEach((element) => { element.placeholder = translate(element.dataset.p); });
  $('language-toggle').textContent = language === 'ko' ? 'English' : '한국어';
  $('language-toggle').lang = language === 'ko' ? 'en' : 'ko';
  const mathGrade = $('math-grade').value;
  const repeatGrade = $('repeat-grade').value || 'A';
  setOptions($('math-grade'), [['', translate('noAssumption')], ...projectedGrades.map((grade) => [grade, grade])], mathGrade);
  setOptions($('repeat-grade'), projectedGrades.map((grade) => [grade, grade]), repeatGrade);
  updateStatus();
  renderEditors();
  $('analysis-error').hidden = true;
  if (snapshot) showResults();
}

function updateCounts() {
  $('profile-counts').textContent = translate('profileCounts', attempts.length, audit.length);
}

function dirty() {
  if (snapshot) $('dirty-notice').hidden = false;
  $('analysis-error').hidden = true;
}

function field(row, key, value, onEdit, options = {}) {
  const label = node('label');
  label.append(node('span', translate(key)));
  let control;
  if (options.choices) {
    control = node('select');
    setOptions(control, options.choices, value);
  } else {
    control = node('input');
    control.type = options.number ? 'number' : 'text';
    control.value = value ?? '';
    if (options.number) {
      control.min = '0';
      control.max = String(options.max);
      control.step = '0.01';
    } else {
      control.maxLength = options.max ?? 90;
    }
    if (options.placeholder) control.placeholder = options.placeholder;
  }
  control.dataset.field = key;
  control.addEventListener('input', () => { onEdit(control.value); dirty(); });
  label.append(control);
  row.append(label);
}

function deleteButton(row, key, index, entries) {
  const button = node('button', translate('remove'), 'button quiet');
  button.type = 'button';
  button.setAttribute('aria-label', `${translate('remove')} ${translate(key)} ${index + 1}`);
  button.addEventListener('click', () => {
    entries.splice(index, 1);
    renderEditors();
    dirty();
    const rowsId = key === 'attempts' ? 'attempt-rows' : 'audit-rows';
    const addId = key === 'attempts' ? 'add-attempt' : 'add-audit';
    ($(rowsId).children[index]?.querySelector('input') ?? $(addId)).focus();
  });
  row.append(button);
}

function renderEditors() {
  updateCounts();
  const attemptRows = attempts.map((item, index) => {
    const row = node('div', null, 'editor-row');
    row.dataset.kind = 'attempt';
    field(row, 'code', item.code, (v) => { item.code = v; }, { placeholder: 'MATH 114', max: 12 });
    field(row, 'term', item.term, (v) => { item.term = v; }, { placeholder: 'Fall 2026', max: 32 });
    field(row, 'credits', item.credits, (v) => { item.credits = v; }, { number: true, max: 30 });
    const choices = [...new Set([...attemptGrades, item.grade].filter(Boolean))];
    field(row, 'grade', item.grade, (v) => { item.grade = v; }, { choices: [['', '—'], ...choices.map((grade) => [grade, grade])] });
    deleteButton(row, 'attempts', index, attempts);
    return row;
  });
  const requirementRows = audit.map((item, index) => {
    const row = node('div', null, 'editor-row');
    row.dataset.kind = 'audit';
    field(row, 'requirement', item.label, (v) => { item.label = v; });
    field(row, 'required', item.required, (v) => { item.required = v; }, { number: true, max: 300 });
    field(row, 'applied', item.applied, (v) => { item.applied = v; }, { number: true, max: 300 });
    field(row, 'state', item.status, (v) => { item.status = v; }, { choices: ['unknown', 'snapshot', 'open', 'complete', 'alternative'].map((status) => [status, translate(status)]) });
    deleteButton(row, 'auditRows', index, audit);
    return row;
  });
  $('attempt-rows').replaceChildren(...(attemptRows.length ? attemptRows : [node('p', translate('noRows'), 'editor-empty')]));
  $('audit-rows').replaceChildren(...(requirementRows.length ? requirementRows : [node('p', translate('noRows'), 'editor-empty')]));
}

function syncScope() {
  for (const key of scopeKeys) {
    const metadata = documents.audit?.[key] ?? documents.transcript?.[key] ?? null;
    if (!scopeEdits[key] && !sample) scope[key] = metadata;
    const control = $(key);
    control.value = scope[key] ?? '';
    if (scope[key] && !control.value) control.value = 'other';
  }
}

function clearWorkspace() {
  revision += 1;
  sample = false;
  attempts = [];
  audit = [];
  scope = {};
  scopeEdits = {};
  documents = {};
  fileStatus = {};
  snapshot = null;
  baseline = null;
  $('empty-result').textContent = translate('empty');
  for (const kind of sourceKinds) $(`${kind}-file`).value = '';
  for (const id of ['goal', 'term', 'plan-input', 'math-grade']) $(id).value = '';
  $('repeat-grade').value = 'A';
  for (const id of ['waitlist', 'repeat-math']) $(id).checked = false;
  for (const id of ['dirty-notice', 'analysis-error', 'analysis-results', 'repeat-grade-field']) $(id).hidden = true;
  $('empty-result').hidden = false;
  $('review-profile').open = false;
  $('warnings').replaceChildren();
  $('recommendations').replaceChildren();
  $('requirements').replaceChildren();
  $('course-checks').replaceChildren();
  $('scenario-baseline').textContent = '';
  for (const metric of document.querySelectorAll('.metrics strong')) metric.textContent = '';
  syncScope();
  updateStatus();
  renderEditors();
}

function hasData() {
  return sample || attempts.length > 0 || audit.length > 0 || Object.values(scope).some(Boolean)
    || ['goal', 'term', 'plan-input'].some((id) => $(id).value.trim());
}

async function importPdf(kind) {
  const input = $(`${kind}-file`);
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  if (sample && !window.confirm(translate('importDiscard'))) return;
  if (sample) clearWorkspace();
  const token = Symbol(kind);
  const initialRevision = revision;
  loadTokens[kind] = token;
  fileStatus[kind] = { code: 'loading' };
  updateStatus();
  try {
    const { readPdf } = await import('./pdf.mjs');
    const result = await readPdf(file, kind);
    if (loadTokens[kind] !== token || initialRevision !== revision) return;
    if (result.kind !== kind) throw Object.assign(new Error(), { code: 'wrong-document' });
    documents[kind] = {
      program: result.program,
      catalog: result.catalog,
      campus: result.campus,
      warnings: result.warnings,
    };
    if (kind === 'transcript') attempts = result.attempts ?? [];
    if (kind === 'audit') audit = result.audit ?? [];
    fileStatus[kind] = { code: 'loaded', count: (kind === 'transcript' ? attempts : audit).length };
    syncScope();
    renderEditors();
    $('review-profile').open = true;
    dirty();
  } catch (error) {
    if (loadTokens[kind] !== token || initialRevision !== revision) return;
    const codes = ['no-text', 'wrong-document', 'file-size', 'page-limit'];
    const code = error?.code ?? error?.message;
    fileStatus[kind] = { code: codes.includes(code) ? code : 'failed', error: true };
  }
  updateStatus();
}

function clearImport(kind) {
  delete loadTokens[kind];
  if (documents[kind]) {
    delete documents[kind];
    if (kind === 'transcript') attempts = [];
    if (kind === 'audit') audit = [];
  }
  delete fileStatus[kind];
  syncScope();
  updateStatus();
  renderEditors();
  dirty();
  $(`${kind}-file`).focus();
}

const normalizeCourse = (value) => value.toUpperCase().trim().replace(/\s+/g, ' ').replace(/([A-Z])(\d)/, '$1 $2');
const numberOrNull = (value) => value == null || value === '' ? null : Number(value);
const lineForCourse = ({ code, status, grade, credits, section }) =>
  [code, status, grade ?? '', credits ?? '', section ?? ''].join(' | ').replace(/(?: \| )+$/, '');

function readPlan() {
  return $('plan-input').value.split(/\r?\n/).flatMap((line, index) => {
    if (!line.trim()) return [];
    const [inputCode, inputStatus = 'candidate', inputGrade = '', inputCredits = '', section = '', ...extra] = line.split('|').map((part) => part.trim());
    const code = normalizeCourse(inputCode);
    const status = inputStatus.toLowerCase();
    const grade = inputGrade.toUpperCase();
    const credits = numberOrNull(inputCredits);
    if (extra.length || !coursePattern.test(code) || !['registered', 'waitlisted', 'candidate'].includes(status)
        || (grade && !projectedGrades.includes(grade)) || (credits != null && (!Number.isFinite(credits) || credits < 0 || credits > 30))
        || section.length > 24) throw new Error(translate('planError', index + 1));
    return [{ code, status, grade: grade || null, ...(credits != null ? { credits } : {}), ...(section ? { section } : {}) }];
  });
}

function getSnapshot() {
  const records = attempts.map((item, index) => {
    const code = normalizeCourse(item.code ?? '');
    const term = item.term?.trim() ?? '';
    const credits = numberOrNull(item.credits);
    if (!coursePattern.test(code) || !term || credits == null || !Number.isFinite(credits) || credits < 0 || credits > 30 || !item.grade) {
      throw new Error(translate('attemptError', index + 1));
    }
    return { ...item, code, term, credits };
  });
  const requirements = audit.map((item, index) => {
    const label = item.label?.trim() ?? '';
    const required = numberOrNull(item.required);
    const applied = numberOrNull(item.applied);
    if (!label || [required, applied].some((n) => n != null && (!Number.isFinite(n) || n < 0 || n > 300))) {
      throw new Error(translate('requirementError', index + 1));
    }
    return { ...item, label, required, applied };
  });
  const plan = readPlan();
  const keys = records.map((item) => `${item.code}|${item.term.toLowerCase().replace(/\s+/g, ' ')}`);
  if (new Set(keys).size < keys.length || new Set(plan.map((item) => item.code)).size < plan.length) throw new Error(translate('duplicates'));
  const goal = $('goal').value.trim();
  if (!records.length && !requirements.length && !plan.length && !goal && !Object.values(scope).some(Boolean)) throw new Error(translate('needsInput'));
  return { ...scope, attempts: records, audit: requirements, goal, plan, term: $('term').value.trim() };
}

function scenario() {
  return {
    language,
    mathGrade: $('math-grade').value || null,
    repeatMath: $('repeat-math').checked,
    repeatGrade: $('repeat-grade').value || 'A',
    waitlist: $('waitlist').checked,
  };
}

const displayGpa = (value) => typeof value === 'number' && Number.isFinite(value) ? value.toFixed(2) : '—';
const displayCredits = (value) => typeof value === 'number' && Number.isFinite(value) ? String(value) : '—';

function sourceLinks(sources) {
  const links = node('div', null, 'sources');
  for (const source of sources ?? []) {
    try {
      const url = new URL(source.url);
      if (url.protocol !== 'https:') continue;
      const link = node('a', source.title);
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      links.append(link);
    } catch { /* A source without a valid URL has no link. */ }
  }
  return links;
}

function listOrMessage(container, items, makeItem, fallback) {
  container.replaceChildren(...(items?.length ? items.map(makeItem) : [node('p', translate(fallback), 'editor-empty')]));
}

function recommendation(item) {
  const element = node('article', null, 'recommendation');
  if (['high', 'medium', 'low'].includes(item.severity)) element.classList.add(item.severity);
  element.append(node('h4', item.title), node('p', item.detail), sourceLinks(item.sources));
  return element;
}

function requirement(item) {
  const element = node('article', null, 'requirement');
  const heading = node('div');
  const isCovered = ['complete', 'alternative'].includes(item.status);
  const hasCredits = !isCovered && (item.applied != null || item.required != null);
  heading.append(node('strong', item.label), node('span', hasCredits
    ? `${displayCredits(item.applied)} / ${displayCredits(item.required)}`
    : translate(item.status ?? 'unknown')));
  element.append(heading);
  if (hasCredits && item.required > 0 && typeof item.applied === 'number') {
    const progress = node('progress');
    progress.max = item.required;
    progress.value = Math.min(item.applied, item.required);
    progress.setAttribute('aria-label', item.label);
    element.append(progress);
  }
  if (item.status === 'snapshot') element.append(node('p', translate('snapshot')));
  if (item.detail) element.append(node('p', item.detail));
  element.append(sourceLinks(item.sources));
  return element;
}

function courseCheck(item) {
  const element = node('article', null, 'course-check');
  element.dataset.status = item.status;
  const heading = node('div');
  heading.append(node('strong', item.code), node('span', translate(item.status)));
  element.append(heading, node('p', item.detail), sourceLinks(item.sources));
  return element;
}

function showResults() {
  if (!snapshot) return;
  const assumptions = scenario();
  const result = analyze({ ...snapshot, ...assumptions });
  baseline ??= analyze({ ...snapshot, language, mathGrade: null, waitlist: false, repeatMath: false });
  $('analysis-results').hidden = false;
  $('empty-result').hidden = true;
  $('repeat-grade-field').hidden = !assumptions.repeatMath;
  $('metric-gpa').textContent = displayGpa(result.gpa);
  $('metric-projected-gpa').textContent = displayGpa(result.projectedGpa);
  $('metric-earned').textContent = displayCredits(result.earned);
  $('metric-projected-earned').textContent = displayCredits(result.projectedEarned);
  $('metric-upper').textContent = displayCredits(result.upper);
  $('metric-planned').textContent = displayCredits(result.scenarioCredits);
  $('scenario-baseline').textContent = translate('scenarioBaseline', displayGpa(baseline.projectedGpa), displayCredits(baseline.scenarioCredits));
  const warnings = [...(result.warnings ?? [])];
  if (!result.supported) warnings.unshift(translate('unsupported'));
  $('warnings').replaceChildren(...[...new Set(warnings)].map((warning) => node('p', warning)));
  listOrMessage($('recommendations'), result.recommendations, recommendation, 'noRecommendations');
  listOrMessage($('requirements'), result.requirements, requirement, 'noRequirements');
  listOrMessage($('course-checks'), result.checks, courseCheck, 'noChecks');
}

function runAnalysis(event) {
  event?.preventDefault();
  let input;
  try {
    input = getSnapshot();
  } catch (error) {
    $('analysis-error').textContent = error.message;
    $('analysis-error').hidden = false;
    return;
  }
  const previous = { snapshot, baseline };
  try {
    snapshot = input;
    baseline = null;
    showResults();
    $('analysis-error').hidden = true;
    $('dirty-notice').hidden = true;
    $('results-title').focus({ preventScroll: true });
    $('results').scrollIntoView({ block: 'start' });
    highlightSection('results');
  } catch {
    ({ snapshot, baseline } = previous);
    $('analysis-error').textContent = translate('calcFailed');
    $('analysis-error').hidden = false;
  }
}

function appendRow(records, id, starter) {
  records.push(starter);
  renderEditors();
  $(id).lastElementChild.querySelector('input')?.focus();
  dirty();
}

function highlightSection(section) {
  document.querySelectorAll('.rail nav a').forEach((link) => {
    const current = link.dataset.section === section;
    link.classList.toggle('current', current);
    if (current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

for (const kind of sourceKinds) {
  $(`${kind}-file`).addEventListener('change', () => { void importPdf(kind); });
  $(`remove-${kind}`).addEventListener('click', () => clearImport(kind));
}
for (const key of scopeKeys) $(key).addEventListener('change', () => { scope[key] = $(key).value || null; scopeEdits[key] = true; dirty(); });
for (const id of ['goal', 'term', 'plan-input']) $(id).addEventListener('input', dirty);
for (const id of ['math-grade', 'waitlist', 'repeat-math', 'repeat-grade']) $(id).addEventListener('change', showResults);
for (const anchor of document.querySelectorAll('.rail nav a')) anchor.addEventListener('click', () => highlightSection(anchor.dataset.section));
$('planning').addEventListener('submit', runAnalysis);
$('add-attempt').addEventListener('click', () => appendRow(attempts, 'attempt-rows', { code: '', term: '', credits: '', grade: '' }));
$('add-audit').addEventListener('click', () => appendRow(audit, 'audit-rows', { id: `manual-${crypto.randomUUID()}`, label: '', required: '', applied: '', status: 'unknown' }));
$('language-toggle').addEventListener('click', () => { language = language === 'ko' ? 'en' : 'ko'; applyLanguage(); });
$('reset-session').addEventListener('click', () => {
  if (hasData() && !window.confirm(translate('resetConfirm'))) return;
  clearWorkspace();
  $('empty-result').textContent = translate('resetDone');
  $('profile-title').scrollIntoView({ block: 'nearest' });
  highlightSection('profile');
});
$('load-demo').addEventListener('click', () => {
  if (hasData() && !sample && !window.confirm(translate('demoConfirm'))) return;
  clearWorkspace();
  const example = structuredClone(demo);
  sample = true;
  attempts = example.attempts ?? [];
  audit = example.audit ?? [];
  scope = Object.fromEntries(scopeKeys.map((key) => [key, example[key]]));
  $('goal').value = language === 'en' ? 'I want to finish my machine learning prerequisites before Fairfax and protect my GPA.' : example.goal ?? '';
  $('term').value = example.term ?? '';
  $('plan-input').value = (example.plan ?? []).map(lineForCourse).join('\n');
  $('empty-result').textContent = translate('demoLoaded');
  syncScope();
  renderEditors();
  $('review-profile').open = true;
});
applyLanguage();
highlightSection('profile');
