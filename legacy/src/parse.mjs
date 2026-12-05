const termPattern = /(?:Fall|Spring|Summer|Winter)\s+20\d{2}/i;
const creditPattern = /(?:^|\|)\s*(\d+(?:\.\d+)?)\s+credits(?:\s|$)/i;
const gmuGrade = /^(?:[ABCDF][+-]?|[SUWPI]|IT|AU|NC|NR|XS|X[CFP]|T[A-DF]?|TR|AB|IN)$/i;

export const cleanCode = value => String(value ?? '').toUpperCase().trim().replace(/^([A-Z]{2,5})\s*(\d{3}[A-Z]?)$/, '$1 $2');
export const isCode = value => /^[A-Z]{2,5} \d{3}[A-Z]?$/.test(value);

export const requirementsSpec = [
  ['total','Total degree credits',120], ['upper','Upper-Level Coursework',45],
  ['core','Core Required Courses',16], ['extended','Extended Core Courses with CDS 101 & 102',24],
  ['extended-other','Extended Core Courses without CDS 101 & 102',24],
  ['math','Mathematics',10], ['stat','Statistics',6], ['science','Science or Engineering',6],
  ['natural','Natural Science',7], ['arts','Arts',3], ['history','Global History',3],
  ['context','Global Contexts',3], ['literature','Literature',3], ['social','Social and Behavioral Sciences',3],
  ['apex','Mason Apex',3], ['residency','Upper Level Major Residency',12],
];

function transcriptRows(lines) {
  let term = '';
  let inProgress = false;
  let isTransfer = false;
  const attempts = [];
  let skipped = 0;
  for (const line of lines) {
    if (/^TRANSFER CREDIT ACCEPTED/i.test(line)) isTransfer = true;
    if (/^(INSTITUTION CREDIT|COURSE\(S\) IN PROGRESS)/i.test(line)) isTransfer = false;
    if (/^COURSE\(S\) IN PROGRESS/i.test(line)) inProgress = true;
    const headingTerm = line.match(/^(?:Period|Term):\s*(.+)/i)?.[1].match(termPattern)?.[0];
    if (headingTerm) term = headingTerm;
    const fields = line.split('|').map(field => field.trim());
    const [subject, number, level] = fields;
    const code = cleanCode(subject + ' ' + number);
    if (level !== 'UG' || !isCode(code)) continue;
    const repeatFlag = /^[EI]$/i.test(fields.at(-1)) && /^\d+(?:\.\d+)?$/.test(fields.at(-2));
    const gradeAt = fields.length - (repeatFlag ? 4 : 3);
    const grade = inProgress ? 'IP' : fields[gradeAt]?.toUpperCase();
    const credits = Number(inProgress ? fields.at(-1) : fields[gradeAt+1]);
    if (!grade || (!inProgress && !gmuGrade.test(grade)) || !Number.isFinite(credits) || credits < 0 || credits > 30) {
      skipped++;
      continue;
    }
    attempts.push({code, term, grade, credits, repeated: !inProgress && repeatFlag && fields.at(-1)==='E',
      ...(isTransfer ? {transfer:true} : {})});
  }
  return {attempts,skipped};
}

function auditRows(lines) {
  const result = [];
  for (const [id,label,required] of requirementsSpec) {
    const index = lines.findIndex(line => {
      const cells = line.split('|').map(cell => cell.trim());
      if (id==='total') return cells.includes('120 Credits');
      if (id==='context') return cells.includes('Global Context Course');
      return cells.includes(label);
    });
    if (index < 0) continue;
    const line = lines[index];
    let raw = line.match(creditPattern)?.[1];
    if (id==='upper' || id==='total' || !raw && ['core','extended','extended-other','math','stat','arts','history','literature','social','apex'].includes(id)) {
      raw = lines[index-1]?.match(creditPattern)?.[1];
    }
    if (id==='natural') {
      const legs = ['Natural Science Lecture/Lab (4 credits)','Natural Science Lab or Nonlab (3 credits)']
        .map(section=>lines.findIndex(row=>row===section))
        .map(i=>i<0 ? undefined : lines[i-1]?.match(creditPattern)?.[1]);
      raw = legs.every(value=>value!==undefined) ? legs.reduce((sum,value)=>sum+Number(value),0) : undefined;
    }
    if (raw===undefined || Number(raw) > required && id!=='total' && id!=='upper') continue;
    result.push({id,label,required,applied:Number(raw),status:'snapshot'});
  }
  const extended=result.find(row=>row.id==='extended');
  const other=result.find(row=>row.id==='extended-other');
  if (extended && other) {
    if (extended.applied===0 || other.applied>0) extended.status='alternative';
    if (other.applied===0 || extended.applied>0) other.status='alternative';
  }
  return result;
}

export function parseLines(rawLines, expected) {
  const lines = rawLines.map(line=>line.trim()).filter(Boolean);
  const joined = lines.join('\n');
  const isTranscript = /Unofficial (?:Academic )?Transcript|TRANSCRIPT TOTALS/i.test(joined);
  const isAudit = /stellic\.gmu\.edu\/app\/audit|George Mason University - Degree Audit|Applied Version:\s*Catalog/i.test(joined);
  if (!joined.trim()) throw new Error('no-text');
  if (expected==='transcript' && !isTranscript || expected==='audit' && !isAudit) throw new Error('wrong-document');
  let catalog = null;
  if (expected==='audit') catalog = joined.match(/Applied Version:\s*Catalog\s+(20\d{2})/i)?.[1] ?? null;
  const program = expected==='audit'
    ? (/\[(?:SC-)?BS-CDS\]/i.test(joined) ? 'CDS' : null)
    : (lines.some(line=>/^College of Science\s*\|\s*Computational\s*&\s*Data Sciences(?:\s|$)/i.test(line)) ? 'CDS' : null);
  const campus = /\bGMU Korea\b|\bMason Korea\b/i.test(joined) ? 'Korea' : null;
  const {attempts,skipped}=expected==='transcript' ? transcriptRows(lines) : {attempts:[],skipped:0};
  const audit = expected==='audit' && catalog==='2025' && program==='CDS' ? auditRows(lines) : [];
  const warnings = [];
  if (expected==='transcript' && !attempts.length || expected==='audit' && !audit.length) warnings.push('unrecognized-rows');
  if (skipped) warnings.push('partial-transcript');
  if (expected==='transcript' && attempts.some(row=>row.transfer)) warnings.push('transfer-review');
  return {kind:expected,attempts,audit,catalog,program,campus,warnings};
}

export function pageLines(items) {
  const rows = Map.groupBy(items.filter(item=>item.str?.trim()), item=>Math.round(item.transform[5]));
  return [...rows.entries()].sort((a,b)=>b[0]-a[0])
    .map(([,row])=>row.sort((a,b)=>a.transform[4]-b.transform[4]).map(item=>item.str).join(' | '));
}
