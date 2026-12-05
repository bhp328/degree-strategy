import {knowledge} from './knowledge.mjs';
import {cleanCode,isCode} from './parse.mjs';

const points = {'A+':4,A:4,'A-':3.67,'B+':3.33,B:3,'B-':2.67,'C+':2.33,C:2,'C-':1.67,D:1,F:0};
export const grades = [...Object.keys(points),'IP','W','S','U','P','XS','XP','TR','AU','IN'];
const passing = new Set(['S','P','XS','XP','TR']);
const terms = {winter:0,spring:1,summer:2,fall:3};
const numberTerm = value => {
  const match = String(value ?? '').trim().match(/^(winter|spring|summer|fall)\s+(20\d{2})$/i);
  return match ? Number(match[2])*4+terms[match[1].toLowerCase()] : null;
};
const point = grade => Object.hasOwn(points,grade) ? points[grade] : null;
const codeNames = knowledge.courses;
const isEarned = row => point(row.grade)>0 || passing.has(row.grade) || row.transfer && /^T[A-D]$/.test(row.grade);
const validCredits = value => value !== '' && value != null && Number.isFinite(Number(value)) && Number(value)>=0 && Number(value)<=30;
const roundGpa = (quality,hours) => hours ? Number((quality/hours).toFixed(3)) : null;

function totals(rows) {
  const latest = new Map();
  const credited = new Map();
  for (const row of [...rows].sort((a,b)=>(numberTerm(a.term) ?? 0)-(numberTerm(b.term) ?? 0))) {
    if (row.repeatable) continue;
    if (isEarned(row) && !row.repeated) credited.set(row.code,row);
    if (point(row.grade)!==null && !row.repeated && !row.transfer) latest.set(row.code,row);
  }
  const scores = [...latest.values()];
  const hours = scores.reduce((sum,row)=>sum+row.credits,0);
  return {gpa:roundGpa(scores.reduce((sum,row)=>sum+row.credits*point(row.grade),0),hours),
    earned:rows.length ? [...credited.values()].reduce((sum,row)=>sum+row.credits,0) : null,
    upper:rows.length ? [...credited.values()].filter(row=>Number(row.code.match(/\d{3}/)?.[0])>=300)
      .reduce((sum,row)=>sum+row.credits,0) : null};
}

const copy = {
  missing: ['과목명·학기·성적을 확인하세요. 입력되지 않은 선수과목, 편입 동등 인정 및 예외는 학교에서 확인해야 합니다.','Review course, term, and grade entries. Confirm unlisted prerequisites, transfer equivalencies, and exceptions with Mason.'],
  outside: ['전공별 분석은 Mason Korea CDS BS의 Catalog 2025에 제공됩니다. 프로필을 확인하세요.','Program-specific analysis covers Mason Korea CDS BS, Catalog 2025. Review your profile.'],
  snapshot: ['Audit 적용 학점에는 수강 중 과목이 포함될 수 있습니다. 과목 인정, 제한 및 예외는 원본 Stellic에서 확인하세요.','Audit-applied credits may include in-progress courses. Check allocations, restrictions, and exceptions in Stellic.'],
  noAudit: ['Audit를 추가하면 현재 요건별 적용 학점을 비교할 수 있습니다.','Add an audit to compare credits applied to individual requirements.'],
  limitedGpa: ['가정 GPA에는 입력한 예상 성적만 반영됩니다. 성적을 입력하지 않은 수강 과목이 있습니다.','Scenario GPA includes the grades you supplied. Some in-progress or planned courses have no estimated grade.'],
  duplicate: ['반복 과목의 학기·제외 표기를 확인하세요. 반복 취득 가능 과목과 성적 대체 예외는 대학 규정을 확인하세요.','Check terms and exclusion markers on repeated courses. Verify repeat-for-credit courses and grade replacement exceptions with Mason.'],
  creditCheck: ['계획 학점 일부를 읽을 수 없습니다. 과목 학점이나 코드가 필요한 항목을 확인하세요.','Some plan credits are unknown. Check entries with a missing credit value or course code.'],
  offerings: ['강의 목록은 공개 개설 스냅샷입니다. 실시간 정원, 등록 상태, 시간·장소 변경은 Patriot Web에서 확인하세요.','Public listings are a snapshot. Check Patriot Web for seats, enrollment, and time or location changes.'],
  olderGrades: ['목표 학기와 같거나 이후인 성적은 목표 학기의 선수조건에 사용할 수 없습니다.','Grades from the plan term or later do not meet earlier prerequisites.'],
  unknownGrades: ['일부 성적의 학점/GPA 반영 여부는 학교에서 확인해야 합니다. 입력 가능한 성적 유형은 계산에 적용됩니다.','Mason must confirm credit and GPA treatment for some grades. The estimate uses supported grade types.'],
};

const termBefore = (row,target) => {
  const completed = numberTerm(row.term);
  return completed!==null && target!==null && completed<target;
};

function checkCourse(entry, rows, enrolled, scope, target, t) {
  const rule = codeNames[entry.code];
  if (!scope || !rule) return {code:entry.code,status:'verify',detail:t('지원 범위 또는 검증된 과목 규정을 확인하세요.','Verify scope or this course’s rules.')};
  const groups = rule.prereq ?? [];
  let hasAssumption=false;
  const unmet = [];
  for (const alternatives of groups) {
    const satisfies = row=>alternatives.some(option=>row.code===option.course &&
      (point(row.grade)!==null && point(option.min ?? 'D')!==null && point(row.grade)>0 && point(row.grade)>=point(option.min ?? 'D') ||
        ['XS','XP'].includes(option.min) && row.grade===option.min ||
        row.transfer && option.transferOnly===true && isEarned(row)) &&
      (!option.transferOnly || row.transfer));
    if (rows.some(row=>!row.assumed && satisfies(row))) continue;
    const concurrentPossible=alternatives.some(option=>option.concurrent &&
      enrolled.some(planned=>planned.code===option.course));
    if (rows.some(satisfies) || concurrentPossible) {hasAssumption=true;continue;}
    unmet.push(alternatives);
  }
  const detail = unmet.map(options=>options.map(option=>[option.course,option.min].filter(Boolean).join(' ≥ ')).join(' / ')).join(' + ');
  if (unmet.length) {
    const groupStatuses=unmet.map(options=>{
      const relevant=rows.filter(row=>options.some(item=>item.course===row.code));
      if (relevant.some(row=>row.grade==='IP')) return 'conditional';
      if (relevant.some(row=>point(row.grade)!==null)) return 'blocked';
      return 'verify';
    });
    const status=['blocked','verify','conditional'].find(value=>groupStatuses.includes(value));
    return {code:entry.code,status,
      detail:t('확정 성적 또는 동등 인정 확인: ','Confirm grades or equivalent credit: ')+detail};
  }
  if (rule.manual) return {code:entry.code,status:'verify',detail:t('분반 또는 추가 조건을 확인하세요.','Confirm section or additional conditions.') + (rule.note?' '+rule.note:'')};
  if (hasAssumption) return {code:entry.code,status:'conditional',detail:t('가정 성적 또는 허용된 동시수강을 확인하세요.','Verify the assumed grade or explicitly permitted concurrent enrollment.')};
  if (typeof rule.recommended==='string') {
    return {code:entry.code,status:'recommended',detail:t('공식 권장 준비: ','Recommended preparation: ')+rule.recommended};
  }
  return {code:entry.code,status:'met',detail:t('확인한 카탈로그 선수조건 기준.','Based on published catalog prerequisites.')};
}

function timeOverlap(left,right) {
  return left?.start && right?.start && Array.isArray(left.days) && Array.isArray(right.days) &&
    left.days.some(day=>right.days.includes(day)) && left.start<right.end && right.start<left.end;
}
function overlap(left,right) {
  return [left,...(left.linked ?? [])].some(a=>[right,...(right.linked ?? [])].some(b=>timeOverlap(a,b)));
}
function allSectionsConflict(left,right) {
  return left.length && right.length && left.every(a=>right.every(b=>overlap(a,b)));
}

export function analyze(input={}) {
  const t=(ko,en)=>input.language==='en'?en:ko;
  const supported=input.program==='CDS' && /^2025(?:[–-](?:26|2026))?$/.test(String(input.catalog ?? '')) &&
    /^(?:Mason |GMU )?Korea$/i.test(String(input.campus ?? ''));
  const attempts = (input.attempts ?? []).map(row=>({...row,code:cleanCode(row.code),grade:String(row.grade??'').toUpperCase()}))
    .filter(row=>isCode(row.code)&&validCredits(row.credits)&&row.grade).map(row=>({...row,credits:Number(row.credits)}));
  const target=numberTerm(input.term);
  const termKey=String(input.term??'').trim().toLowerCase().replace(/^\w/,c=>c.toUpperCase());
  const planMap=new Map();
  for (const row of input.plan ?? []) {
    const code=cleanCode(row.code);
    if (!isCode(code) || planMap.has(code)) continue;
    const credits=validCredits(row.credits) ? Number(row.credits) : codeNames[code]?.credits;
    planMap.set(code,{...row,code,credits,status:row.status ?? 'candidate',grade:String(row.grade ?? '').toUpperCase()});
  }
  const plan=[...planMap.values()];
  const records = attempts.filter(row=>!row.repeated && row.term && termBefore(row,target));
  const recentMath=records.filter(row=>row.code==='MATH 114').sort((a,b)=>numberTerm(b.term)-numberTerm(a.term))[0];
  const mathAssumed=Boolean(recentMath && input.mathGrade && point(input.mathGrade)!==null);
  const useRepeatedMath=Boolean(input.repeatMath && recentMath && (mathAssumed || point(recentMath.grade)!==null));
  const previousRows=records.map(row=>mathAssumed && row===recentMath ? {...row,grade:input.mathGrade,assumed:true} : row);
  const prereqRows=[...new Map(previousRows.sort((a,b)=>numberTerm(a.term)-numberTerm(b.term)).filter(row=>!['W','AU','IN','NR'].includes(row.grade)).map(row=>[row.code,row])).values()];
  const scheduledPlan=plan.filter(row=>row.status==='registered' || row.status==='waitlisted' && input.waitlist);
  const checks=plan.map(row=>{
    const outcome=checkCourse(row,prereqRows,scheduledPlan,supported,target,t);
    const source=supported && knowledge.sources[codeNames[row.code]?.source];
    return {...outcome,sources:source?[source]:[]};
  });
  const registered=plan.filter(row=>row.status==='registered');
  const included=[...scheduledPlan];
  if (useRepeatedMath) {
    const retake=included.findIndex(row=>row.code==='MATH 114');
    const projectedGrade=input.repeatGrade && point(input.repeatGrade)!==null ? input.repeatGrade : 'A';
    if (retake<0) included.push({code:'MATH 114',credits:recentMath.credits,grade:projectedGrade});
    else included[retake]={...included[retake],grade:projectedGrade};
  }
  const base=totals(attempts);
  const hypothetical=included.filter(row=>validCredits(row.credits) && point(row.grade)!==null &&
    checks.find(check=>check.code===row.code)?.status!=='blocked' && target!==null).map(row=>({...row,term:termKey}));
  const semesterRows=attempts.map(row=>mathAssumed && row===recentMath ? {...row,grade:input.mathGrade} : row);
  const priorSemesterRows=semesterRows.filter(row=>termBefore(row,target));
  const projection=mathAssumed || hypothetical.length && priorSemesterRows.length ? totals([...priorSemesterRows,...hypothetical]) : null;
  const creditTotal=list=>list.some(row=>!validCredits(row.credits))?null:list.reduce((sum,row)=>sum+Number(row.credits),0);
  const warnings=[];
  const warn=key=>warnings.push(t(...copy[key]));
  if (!supported) warn('outside');
  if (!attempts.length || target===null && plan.length) warn('missing');
  if (input.audit?.length) warn('snapshot'); else warn('noAudit');
  if (hypothetical.length && !priorSemesterRows.length) warn('missing');
  if (projection && (priorSemesterRows.some(row=>row.grade==='IP') || included.some(row=>point(row.grade)===null))) warn('limitedGpa');
  if (new Set(attempts.map(row=>row.code)).size!==attempts.length || useRepeatedMath) warn('duplicate');
  if (attempts.some(row=>point(row.grade)===null && !passing.has(row.grade) && !['IP','W','AU','IN','NR','U'].includes(row.grade))) warn('unknownGrades');
  if (attempts.some(row=>target!==null && numberTerm(row.term)>=target && point(row.grade)!==null)) warn('olderGrades');
  if (plan.some(row=>!validCredits(row.credits))) warn('creditCheck');
  if (useRepeatedMath && planMap.has('MATH 203')) warnings.push(t(
    'MATH 114 재수강 시나리오에서도 기존 계획의 등록 상태는 직접 바꿔야 합니다.',
    'If a MATH 114 retake changes your registration, edit the existing plan statuses.'));
  if (attempts.some(row=>row.transfer)) warnings.push(t(
    '편입 학점 동등 인정과 대학 GPA 반영을 학교 공식 기록으로 확인하세요.',
    'Check the official record for transfer credit equivalencies and institutional GPA treatment.'));
  const schedule=supported ? knowledge.offerings?.[termKey] : null;
  if (schedule) warn('offerings');

  const recommendations=[];
  const add=(severity,title,detail,...keys)=>recommendations.push({severity,title:t(...title),detail:t(...detail),
    sources:[...new Set(keys)].map(key=>knowledge.sources[key]).filter(Boolean)});
  const goal=String(input.goal??'').trim().toLowerCase();
  const gradeGoal=/재수강|repeat|retake|gpa|평점|장학|scholar|transfer|편입/.test(goal);
  const timingGoal=/군|휴학|복학|fairfax|leave|return|military|intern|인턴|transfer|편입/.test(goal);
  const machineLearningGoal=/머신|기계학습|\bml\b|machine learning|cds\s*403/.test(goal);
  if (goal && !gradeGoal && !timingGoal && !machineLearningGoal) warnings.push(t(
    '목표 입력에서 지원하는 주제를 찾지 못했습니다. GPA·재수강, 휴학·Fairfax, 머신러닝 선수과목 주제를 인식하며 아래 결과는 입력된 프로필과 과목을 확인합니다.',
    'No supported topic was recognized in your goal. Free text covers GPA or retakes, leave or Fairfax, and ML prerequisites. The results below use your profile and courses.'));
  if (/부전공|복수전공|전공 변경|minor|change major|double major/.test(goal)) warnings.push(t(
    '전공 변경이나 Minor 요건은 Stellic What-if 및 advisor에서 검토하세요.',
    'Use Stellic What-if and advising to review a program change or minor.'));

  if (supported) {
    const coursesBelowDegreeMinimum=prereqRows.filter(row=>point(codeNames[row.code]?.degreeMin)!==null && point(row.grade)!==null &&
      point(row.grade)<point(codeNames[row.code].degreeMin));
    for (const row of coursesBelowDegreeMinimum) add('high',
      [row.code+' 전공 계획 최소 성적 확인','Check the degree-plan minimum for '+row.code],
      ['이 성적으로 과목 학점을 받아도 4년 계획에서 요구하는 성적 기준을 충족하지 못할 수 있습니다. Stellic의 실제 적용과 재수강 필요성을 확인하세요.','A passing grade can earn credit and still fall below the four-year plan minimum. Check audit placement and whether you need to retake it.'],
      'fairfax',codeNames[row.code].source);
    const mathCheck=checks.find(row=>row.code==='MATH 203');
    if (mathCheck && mathCheck.status!=='met') add(mathCheck.status==='blocked'?'high':'medium',
      ['선형대수 등록을 미적분 II 성적으로 확인','Confirm Calculus II before keeping Linear Algebra'],
      ['MATH 114가 C 미만이고 다른 선수조건 충족 경로가 없다면 MATH 203 대신 MATH 114 재수강 또는 CDS 230을 검토하세요. 같은 학기 재수강 성적은 MATH 203의 사전 이수에 반영되지 않습니다. CDS 230과 MATH 203은 이후 CDS 403의 서로 다른 선수조건입니다.','If MATH 114 is below C and there is no other qualifying route, consider a MATH 114 retake or CDS 230 before MATH 203. A same-term retake cannot meet prior completion. CDS 230 and MATH 203 are separate prerequisites for CDS 403.'], 'math','cds');
    if (schedule) {
      const sections=row=>(schedule.sections[row.code]??[]).filter(section=>!row.section || row.section===section.section);
      for (const [i,left] of included.entries()) {
        for (const right of included.slice(i+1)) {
          if (allSectionsConflict(sections(left),sections(right))) add('high',
            [left.code+'와 '+right.code+'의 분반 시간이 겹칩니다',left.code+' overlaps with '+right.code],
            ['공개된 후보 분반 조합에서 시간이 겹칩니다. 둘 중 하나를 다음 학기로 옮기거나 Patriot Web에서 다른 분반을 확인하세요.','The listed sections overlap in every available pairing for this plan. Move one course or check for another section in Patriot Web.'],schedule.source);
        }
      }
      if (planMap.has('MATH 203') && planMap.get('CDS 230')?.status!=='registered' &&
          allSectionsConflict(sections(planMap.get('MATH 203')),sections({code:'CDS 230'}))) {
        add('medium',['CDS 230은 MATH 203의 교체 후보','CDS 230 is a swap candidate for MATH 203'],
          ['이번 학기 공개 분반 시간이 겹칩니다. CDS 230으로 교체하면 선형대수 개설을 다음 후보 학기에 다시 확인하세요.','The listed sections overlap this term. If you take CDS 230 instead, verify when Linear Algebra is next available.'],schedule.source,'cds');
      }
    }
    const audit=input.audit ?? [];
    const natural=audit.find(row=>row.id==='natural');
    const science=audit.find(row=>row.id==='science');
    if (natural && (natural.status==='complete'||natural.applied>=natural.required)) add('low',
      ['이미 적용된 자연과학 학점 활용','Use the Natural Science credits already applied'],
      ['이 Audit에서는 Mason Core Natural Science가 채워져 있습니다. 별도 Science or Engineering 칸이 남았다면 추가 실험 과목부터 고정하기 전에 인정 속성으로 후보를 비교하세요.','This audit shows Mason Core Natural Science filled. If Science or Engineering remains open, compare eligible attributes before adding another lab.'],'catalog');
    const scienceOpen=science && !['complete','waived','alternative'].includes(science.status) && science.applied<science.required;
    if (scienceOpen || planMap.has('COS 301')) add('medium',
      ['COS 301의 두 가지 효과와 대기 대안','COS 301 may address two goals'],
      ['COS 301은 상급 3학점이며 Natural Science Overview 속성이 있어 Science or Engineering 후보입니다. 배정은 Stellic에서 확인하고 대기 중이면 실제 등록 학점과 구분하세요. 자리가 없으면 개설표에서 자연과학 후보를 찾거나 상급·다른 Mason Core가 우선인지 비교하세요.','COS 301 carries three upper-level credits and a Natural Science Overview attribute, making it a Science or Engineering candidate. Verify placement in Stellic and keep waitlist credits separate. If there is no seat, compare listed science alternatives against an upper-level or another Mason Core priority.'],'catalog','cos',...(schedule?[schedule.source]:[]));
    if (schedule && (scienceOpen || planMap.get('COS 301')?.status==='waitlisted') && !input.waitlist) {
      const available=['EVPP 201','CLIM 101','MUSI 301'].filter(code=>(schedule.sections[code]??[]).length && !planMap.has(code))
        .filter(code=>!included.some(row=>allSectionsConflict(schedule.sections[code],(schedule.sections[row.code]??[]).filter(section=>!row.section||row.section===section.section))));
      if (available.length) add('medium',['공개 시간표에서 대기 대안을 찾았습니다','Published alternatives if the waitlist stays closed'],
        [available.join(', ')+'. EVPP 201·CLIM 101은 Science or Engineering 후보이며, MUSI 301은 Arts와 상급 학점 후보입니다. 등록 가능 여부와 요건 배정을 확인하세요.',
         available.join(', ')+'. EVPP 201 and CLIM 101 are Science or Engineering candidates. MUSI 301 targets Arts and upper-level credits. Check seats and audit placement.'],
         schedule.source,'catalog');
    }
    if (planMap.has('CDS 302')) add('low',
      ['CDS 302로 전공과 작문 요건을 함께 확인','Check the major and writing benefit of CDS 302'],
      ['CDS 302는 전공 필수이자 Writing Intensive 후보이며 상급 학점에도 기여합니다. Audit 배정을 확인하세요.','CDS 302 is a major core and Writing Intensive course and contributes upper-level credit. Verify the audit placement.'],'catalog','cds');
    if (useRepeatedMath || gradeGoal) add('medium',
      ['재수강은 GMU GPA와 외부 평가를 따로 비교','Compare the Mason GPA and outside evaluation'],
      ['일반 GMU 동일 과목 재수강은 최신 성적을 적용합니다. 원래 성적은 기록에 남고 취득 학점은 중복 반영하지 않습니다. 편입·장학 규칙과 성적 반영 시점은 해당 기관 기준을 확인하세요.','Mason generally applies the latest grade for a repeated course. The previous attempt remains on the record and degree credit is counted once. Verify transfer and scholarship treatment and timing with the receiving program.'],'repeat');
    if (timingGoal) add('medium',
      ['복학·Fairfax 전에 남은 이수 순서를 점검','Review sequence before return and Fairfax'],
      ['휴학이나 인턴십을 넣는다면 CDS 선수과목을 어느 학기에 마칠지 먼저 배치하세요. Fairfax 전환 신청과 전공별 4년 계획을 advisor와 대조하고 필수 과목의 다음 개설, 휴학·복학 처리와 졸업 지연 가능성을 확인하세요.','If you add leave or an internship, place the CDS prerequisites before their dependent courses. Review the Fairfax application and four-year plan with advising and confirm return procedure, next offerings, and graduation timing.'],'fairfax','military','reenroll','cds');
    if (machineLearningGoal) add('medium',
      ['머신러닝 전에 세 과목을 배치','Sequence three courses before Machine Learning'],
      ['CDS 403 전에 CDS 230, MATH 203, CDS 303을 각각 기준 성적으로 이수해야 합니다. 현재 학기에 함께 넣은 과목은 다음 학기부터 선수조건으로 계산하세요.','Finish CDS 230, MATH 203 and CDS 303 with qualifying grades before CDS 403. Count courses taken together toward prerequisites in a later term.'],'cds');
    if (!recommendations.length && !plan.length) add('low',['다음 학기 후보를 추가하세요','Add next-term candidates'],
      ['CDS 151·230·302처럼 Core에 적용되는 후보를 추가하고 공개 개설표와 대조하세요.','Add core candidates such as CDS 151, 230 or 302 and check the public schedule.'],'catalog');
  }
  const severity={high:0,medium:1,low:2};
  recommendations.sort((a,b)=>severity[a.severity]-severity[b.severity]);
  return {supported,...base,projectedGpa:projection?.gpa ?? null,projectedEarned:projection?.earned ?? null,
    projectedUpper:projection?.upper ?? null,registeredCredits:creditTotal(registered),scenarioCredits:creditTotal(included),
    requirements:(input.audit ?? []).filter(row=>typeof row.label==='string' && row.label.trim()),
    recommendations,checks,warnings};
}

export const demo={
  program:'CDS',catalog:'2025',campus:'Korea',term:'Spring 2027',
  goal:'Fairfax 전에 머신러닝 선수과목을 마치고 GPA를 지키고 싶어요.',
  attempts:[
    {code:'CDS 130',term:'Spring 2026',credits:3,grade:'A'},
    {code:'MATH 113',term:'Spring 2026',credits:4,grade:'B'},
    {code:'CDS 101',term:'Spring 2026',credits:3,grade:'A-'},
    {code:'CDS 102',term:'Spring 2026',credits:1,grade:'A'},
    {code:'MATH 114',term:'Fall 2026',credits:4,grade:'IP'}
  ],
  audit:[
    {id:'total',label:'Total degree credits',required:120,applied:15,status:'snapshot'},
    {id:'upper',label:'Upper-Level Coursework',required:45,applied:0,status:'open'},
    {id:'math',label:'Mathematics',required:10,applied:8,status:'snapshot'},
    {id:'natural',label:'Natural Science',required:7,applied:4,status:'snapshot'},
    {id:'science',label:'Science or Engineering',required:6,applied:3,status:'snapshot'}
  ],
  plan:[{code:'MATH 203',status:'registered'},{code:'CDS 302',status:'registered'},
    {code:'CDS 230',status:'candidate'},{code:'COS 301',status:'waitlisted'}]
};
