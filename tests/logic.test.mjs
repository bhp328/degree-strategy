import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze, demo} from '../src/strategy.mjs';
import {parseLines} from '../src/parse.mjs';

test('transcript separates finalized and in-progress grades and detects missing catalog', () => {
  const result = parseLines([
    'Unofficial Academic Transcript', 'Computational & Data Sciences', 'Period: Spring 2026',
    'CDS | 101 | UG | Title | A | 3.000 | 12.00', 'COURSE(S) IN PROGRESS', 'Term: Fall 2026',
    'MATH | 114 | UG | Title | 4.000'
  ], 'transcript');
  assert.equal(result.catalog, null);
  assert.deepEqual(result.attempts.map(r => [r.code,r.grade,r.credits]),[['CDS 101','A',3],['MATH 114','IP',4]]);
});

test('audit title alone supplies neither allocation nor recognized catalog', () => {
  const result = parseLines(['https://stellic.gmu.edu/app/audit | 1/1','Catalog 2019 & Forward'], 'audit');
  assert.equal(result.catalog,null);
  assert.equal(result.audit.length,0);
});

test('audit allocated and required credits stay separate from earned GPA', () => {
  const result = parseLines(['https://stellic.gmu.edu/app/audit', 'GMU Korea', 'Computational & Data Sciences [BS-CDS]', 'Applied Version: Catalog 2025', '30 | 31 credits', '120 Credits', '01 | Science or Engineering | 3 credits'], 'audit');
  assert.deepEqual(result.audit.map(row => [row.id,row.applied,row.required]),[['total',31,120],['science',3,6]]);
  assert.equal(result.attempts.length,0);
});

test('conditional C permits MATH 203; C- blocks; waitlist remains distinct', () => {
  const a = analyze({...demo, mathGrade:'C',waitlist:false});
  const b = analyze({...demo, mathGrade:'C-',waitlist:true});
  assert.equal(a.checks.find(row => row.code==='MATH 203').status,'conditional');
  assert.equal(b.checks.find(row => row.code==='MATH 203').status,'blocked');
  assert.equal(a.registeredCredits,b.registeredCredits);
  assert.equal(b.scenarioCredits,a.scenarioCredits+3);
});

test('last graded attempt counts once and a later hypothetical repeat cannot qualify same-term prerequisites', () => {
  const result = analyze({...demo, mathGrade:'F',repeatMath:true});
  assert.equal(result.checks.find(row=>row.code==='MATH 203').status,'blocked');
  assert.ok(result.projectedGpa > result.gpa || result.projectedGpa > analyze({...demo,mathGrade:'F'}).projectedGpa);
  assert.equal(result.projectedEarned, analyze({...demo,mathGrade:'A'}).projectedEarned);
});

test('other catalog cannot offer catalog-specific approval', () => {
  const result=analyze({...demo,catalog:'2026',mathGrade:'A'});
  assert.equal(result.supported,false);
  assert.ok(result.checks.every(row=>row.status==='verify'));
});

test('simulating MATH 114 does not invent a missing previous term or substitute passing grade elsewhere', () => {
  const result=analyze({...demo,attempts:[],mathGrade:'A'});
  assert.equal(result.gpa,null);
  assert.equal(result.projectedGpa,null);
  assert.equal(result.checks.find(row=>row.code==='MATH 203').status,'verify');
});

test('registered alternative sections and linked recitations are evaluated without inventing seat status', () => {
  const output=analyze({...demo,language:'en',plan:[{code:'MATH 114',status:'registered'},
    {code:'STAT 250',status:'registered',section:'K01'},{code:'ENGH 201',status:'registered',section:'K01'}]});
  assert.ok(output.recommendations.some(row=>row.title.includes('MATH 114 overlaps with STAT 250')));
  assert.ok(output.recommendations.some(row=>row.title.includes('MATH 114 overlaps with ENGH 201')));
  assert.equal(output.registeredCredits,10);
});

test('same-term prerequisites and longer audits stay distinct', () => {
  const output=analyze({...demo,language:'en',
    attempts:[...demo.attempts,{code:'MATH 203',term:'Spring 2027',grade:'A',credits:3}],
    audit:[{id:'total',label:'Total',applied:42,required:120,status:'snapshot'}],
    plan:[{code:'CDS 403',status:'registered'},{code:'CDS 303',status:'registered',grade:'A'}]});
  assert.equal(output.checks[0].status,'verify');
  assert.equal(output.requirements[0].applied,42);
});

test('latest lower passing grade replaces earlier GPA while earned credit is counted once', () => {
  const output=analyze({...demo,attempts:[
    {code:'MATH 114',term:'Spring 2026',grade:'A',credits:4,repeated:true},
    {code:'MATH 114',term:'Fall 2026',grade:'C',credits:4},
  ],repeatMath:true,repeatGrade:'D'});
  assert.deepEqual([output.gpa,output.earned,output.projectedGpa,output.projectedEarned],[2,4,1,4]);
});

test('a missing transcript keeps the cumulative projection unavailable', () => {
  const output=analyze({...demo,attempts:[],plan:[{code:'CDS 151',status:'registered',grade:'A'}]});
  assert.equal(output.projectedGpa,null);
  assert.equal(output.projectedEarned,null);
});

test('a failed mandatory prerequisite wins over a pending mandatory prerequisite', () => {
  const output=analyze({...demo,attempts:[
    ...demo.attempts,{code:'CDS 230',grade:'F',credits:3,term:'Fall 2026'},
    {code:'MATH 203',grade:'IP',credits:3,term:'Fall 2026'},
    {code:'CDS 303',grade:'A',credits:3,term:'Fall 2026'},
  ],plan:[{code:'CDS 403',status:'registered',grade:'A'}]});
  assert.equal(output.checks[0].status,'blocked');
  assert.equal(output.projectedGpa,null);
});

test('the retake scenario updates an already registered retake without adding credits again', () => {
  const output=analyze({...demo,attempts:[{code:'MATH 114',grade:'C',credits:4,term:'Fall 2026'}],
    plan:[{code:'MATH 114',status:'registered'}],repeatMath:true,repeatGrade:'A'});
  assert.deepEqual([output.registeredCredits,output.scenarioCredits,output.projectedGpa],[4,4,4]);
});

test('a recognizable but malformed transcript row flags partial extraction', () => {
  const result=parseLines(['Unofficial Academic Transcript','Period: Spring 2025',
    'CDS | 101 | UG | Course | A | 3.000 | 12.00','MATH | 114 | UG | Course | unreadable | 4.000 | 0.00'],'transcript');
  assert.deepEqual(result.warnings,['partial-transcript']);
});

test('science waiver suppresses advice premised on an open science requirement', () => {
  const output=analyze({...demo,goal:'Other',plan:[],audit:[
    {id:'science',label:'Science',required:6,applied:0,status:'complete'}]});
  assert.ok(!output.recommendations.some(row=>row.title.includes('COS 301')));
  assert.ok(output.warnings.some(warning=>warning.includes('주제를 찾지 못했습니다')));
});

test('course names cannot identify a declared degree and explicit concurrent enrollment is conditional', () => {
  const document=parseLines(['Unofficial Academic Transcript','College of Science | Biology',
    'CDS | 101 | UG | Computational & Data Sciences | A | 3.000 | 12.00'],'transcript');
  assert.equal(document.program,null);
  const output=analyze({...demo,plan:[{code:'EVPP 108',status:'registered'},{code:'EVPP 109',status:'registered'}]});
  assert.equal(output.checks.find(row=>row.code==='EVPP 109').status,'conditional');
});
