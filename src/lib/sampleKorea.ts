/**
 * SYNTHETIC sample student shown by "예시로 30초 체험": an anonymized composite Mason Korea (Songdo) student.
 * Not real data. Same text format pdf.ts produces from Stellic and the unofficial transcript.
 *
 * Scenario: Computational & Data Sciences BS (Catalog 2025), entered Spring 2026 in Songdo.
 * Completed Spring 2026 (15 earned credits, 0 upper-level, GPA 3.73); Fall 2026 in progress (16 credits).
 * Natural Science (7/7), Oral Communication, and Quantitative Reasoning are complete; Written Lower and IT are
 * in progress; remaining Mason Core and CDS requirements are open.
 */

export const SAMPLE_NAME = 'Minjun Park'

export const SAMPLE_DEFAULT_QUICK: {
  next: 'study' | 'leave' | 'military' | 'intern'
  awayStart?: string
  awayTerms?: number
  internClasses?: boolean
  fairfax: 'no' | 'lastTwo' | 'term' | 'unsure'
  fairfaxTerm?: string
  load: 12 | 15 | 18 | null
  aims: ('fast' | 'gpa' | 'transfer' | 'career')[]
} = {
  next: 'military',
  awayStart: 'Fall 2027',
  awayTerms: 3,
  fairfax: 'lastTwo',
  load: null,
  aims: ['gpa'],
}

export const SAMPLE_GOAL_EXTRA: { ko: string; en: string } = {
  ko: 'Spring 2027 등록(13학점): MATH 203, ENGH 201, CDS 302, CDS 151, STAT 250. COS 301은 대기(3학점). 학점·장학금 유지와 Fairfax 비용 최소화 희망.',
  en: 'Spring 2027 registered (13 cr): MATH 203, ENGH 201, CDS 302, CDS 151, STAT 250. COS 301 is waitlisted (3 cr). Want to protect GPA/scholarship and minimize Fairfax cost.',
}

export const SAMPLE_TRANSCRIPT = `George Mason University
Unofficial Academic Transcript
This is not an official transcript. Courses which are in progress may also be included on this transcript.
Transcript Data
STUDENT INFORMATION
Name
${SAMPLE_NAME}
Current Program
Bachelor of Science
College | Major
College of Science | Computational and Data Sciences
INSTITUTION CREDIT
Period: Spring 2026
Academic Standing
Good Standing
Subject | Course | Level | Title | Grade | Credit | Quality | R
Hours | Points
CDS | 101 | UG | Intro Computatnl/Data Sciences | A | 3.000 | 12.00
CDS | 102 | UG | Intro Comp/Data Sciences Lab | A- | 1.000 | 3.67
COMM | 101 | UG | Fundamentals of Communication | A- | 3.000 | 11.01
EVPP | 108 | UG | Ecosphere-Intro Env Sci I-Lect | A | 3.000 | 12.00
MATH | 113 | UG | Analytic Geometry/Calculus I | B+ | 4.000 | 13.32
RECR | 145 | UG | Weight Training/Conditioning | A | 1.000 | 4.00
Period Totals | Attempt Hours | Passed Hours | Earned Hours | GPA Hours | Quality Points | GPA
(Undergraduate)
Current Period | 15.000 | 15.000 | 15.000 | 15.000 | 56.00 | 3.73
Cumulative | 15.000 | 15.000 | 15.000 | 15.000 | 56.00 | 3.73
TRANSCRIPT TOTALS
Transcript Totals | Attempt Hours | Passed Hours | Earned Hours | GPA Hours | Quality Points | GPA
(Undergraduate)
Total Institution | 15.000 | 15.000 | 15.000 | 15.000 | 56.00 | 3.73
Total Transfer | 0.000 | 0.000 | 0.000 | 0.000 | 0.00 | 0.00
Overall | 15.000 | 15.000 | 15.000 | 15.000 | 56.00 | 3.73
COURSE(S) IN PROGRESS
Term: Fall 2026
Subject | Course | Level | Title | Credit Hours
ACCT | 203 | UG | Survey of Accounting | 3.000
BUS | 210 | UG | Business Analytics I | 3.000
CDS | 130 | UG | Computing for Scientists | 3.000
ENGH | 101 | UG | Composition | 3.000
MATH | 114 | UG | Analytic Geom and Calc II | 4.000`

export const SAMPLE_AUDIT = `11/30/26, 9:10 AM | George Mason University - Degree Audit : ${SAMPLE_NAME} | George Mason University
${SAMPLE_NAME} | Level | Campus | Success Team
G00000000 | Freshman | GMU Korea | Example Advisor
Courses Progress | 6 taken | 5 Registered | 31 remaining
Milestones Progress | 0 taken | 1 remaining
15 | 1 | BS Computational&Data Sciences [SC-BS-CDS]
15 | Bachelor of Science (SC) Catalog 2025
PGPA | 3.73
Count courses only from the given course set:
Level: Undergraduate
15 | Credit Hours
15 | 120 Credits | 15 credits
CDS 101 | Intro Computatnl/Data Sciences | 3 CREDITS | TAKEN IN SPRING '26 | A
CDS 102 | Intro Comp/Data Sciences Lab | 1 CREDITS | TAKEN IN SPRING '26 | A-
COMM 101 | Fundamentals of Communication | 3 CREDITS | TAKEN IN SPRING '26 | A-
EVPP 108 | Ecosphere-Intro Env Sci I-Lect | 3 CREDITS | TAKEN IN SPRING '26 | A
MATH 113 | Analytic Geometry/Calculus I | 4 CREDITS | TAKEN IN SPRING '26 | B+
RECR 145 | Weight Training/Conditioning | 1 CREDITS | TAKEN IN SPRING '26 | A
ACCT 203 | Survey of Accounting | 3 CREDITS
CURRENTLY TAKING IN FALL '26
BUS 210 | Business Analytics I | 3 CREDITS
CURRENTLY TAKING IN FALL '26
CDS 130 | Computing for Scientists | 3 CREDITS
CURRENTLY TAKING IN FALL '26
ENGH 101 | Composition | 3 CREDITS
CURRENTLY TAKING IN FALL '26
MATH 114 | Analytic Geom and Calc II | 4 CREDITS
CURRENTLY TAKING IN FALL '26
Cumulative GPA | CGPA | 3.73
15 | Upper-Level Coursework | 0 credits
Take at least 45 credits that match the following:
Course with an attribute Undergraduate - Upper Division [UUU]
** 3~ to ** 6~; *** 3~ to *** 6~; **** 3~ to **** 6~
https://stellic.gmu.edu/app/audit | 1/4
<page>
11/30/26, 9:10 AM | George Mason University - Degree Audit : ${SAMPLE_NAME} | George Mason University
06 | Mason Core (SC) Catalog 2025
PGPA | 3.73
Foundation Requirements
Written Communication (Lower-Level)
Take at least 1 course that matches the following:
ENGH 100 | ENGH 101 | ENGH 123
ENGH 101 | Composition | 3 CREDITS
CURRENTLY TAKING IN FALL '26
Oral Communication | 3 credits
Take at least 1 credits that match the following:
COMM 101 | INTS 101 | INTS 202 | with attribute | Oral Communication [UOC]
COMM 101 | Fundamentals of Communication | 3 CREDITS | TAKEN IN SPRING '26 | A-
Quantitative Reasoning | 4 credits
Take at least 3 credits that match the following:
Course with an attribute Quantitative Reasoning [UQR]
MATH 113 | Analytic Geometry/Calculus I | 4 CREDITS | TAKEN IN SPRING '26 | B+
Information Technology and Computing
Information Technology and Computing Course | 3 credits
Take at least 1 course that matches the following:
Course with one of these attributes: Info Tech and Computing [UITG]; Info Tech (complete) [UITC];
Info Tech (without Ethics) [UITT]
CDS 130 | Computing for Scientists | 3 CREDITS
CURRENTLY TAKING IN FALL '26
06 | Exploration Requirements
01 | Arts | 0 credits
Take at least 3 credits that match the following:
Course with an attribute Arts [UFA]
01 | Global History | 0 credits
Take at least 3 credits that match the following:
Course with an attribute Global History [UGLH]
01 | Global Contexts
01 | Global Context Course | 0 credits
Take at least 3 credits that match the following:
Course with an attribute Global Contexts [UGCX]
02 | Global Gateway Global Contexts
Take at least 2 courses that match the following:
GEOC 108
GEOC 109 | with attribute | Global Contexts [UGCX]
01 | Literature | 0 credits
Take at least 3 credits that match the following:
Course with an attribute Literature [ULIT]
Natural Science
Natural Science Lecture/Lab (4 credits) | 4 credits
CDS 101 | Intro Computatnl/Data Sciences | 3 CREDITS | TAKEN IN SPRING '26 | A
CDS 102 | Intro Comp/Data Sciences Lab | 1 CREDITS | TAKEN IN SPRING '26 | A-
Natural Science Lab or Nonlab (3 credits) | 3 credits
EVPP 108 | Ecosphere-Intro Env Sci I-Lect | 3 CREDITS | TAKEN IN SPRING '26 | A
01 | Social and Behavioral Sciences | 0 credits
Take at least 3 credits that match the following:
Course with an attribute Social/Behavioral Sciences [USBS]
https://stellic.gmu.edu/app/audit | 2/4
<page>
11/30/26, 9:10 AM | George Mason University - Degree Audit : ${SAMPLE_NAME} | George Mason University
03 | Integration Requirements
01 | Written Communication (Upper-Level)
Take at least 1 course that matches the following:
ENGH 302
Courses with C- or D or D+ or D- or XP grade may not count.
01 | Writing Intensive
Take at least 1 course that matches the following:
Course with an attribute Writing Intensive in Major [UWIM]
01 | Mason Apex | 0 credits
Take at least 3 credits that match the following:
Course with an attribute Mason Apex [UAPX]
16 | 1 | Computational & Data Sciences [BS-CDS]
16 credits | PGPA | 3.80
Applied Version: Catalog 2025 | • BS | • Undergraduate
Catalog Term: Spring 2026
Count courses only from the given course set:
Level: Undergraduate
05 | Core Required Courses | 0 credits
CDS 130 | Computing for Scientists | 3 CREDITS
CURRENTLY TAKING IN FALL '26
CDS 151 | Data Ethics in an Information Society | 1 CREDITS
CDS 230 | Modeling and Simulation I | 3 CREDITS
CDS 301 | Scientific Information and Data Visualization | 3 CREDITS
CDS 302 | Scientific Data and Databases | 3 CREDITS
CDS 303 | Scientific Data Mining | 3 CREDITS
07 | Extended Core Courses
07 | Extended Core Courses with CDS 101 & 102 | 4 credits
Take at least 24 credits that match the following:
CDS 101 | CDS 102 | CDS 201 | CDS 205 | CDS 251 | CDS 292 | CDS 321 | CDS 351 | CDS 403
CDS 411 | CDS 421 | CDS 461 | CDS 468 | CSI 500 | CSI 501
Take at least 1 course that matches the following:
CDS 101
Take at least 1 course that matches the following:
CDS 102
CDS 101 | Intro Computatnl/Data Sciences | 3 CREDITS | TAKEN IN SPRING '26 | A
CDS 102 | Intro Comp/Data Sciences Lab | 1 CREDITS | TAKEN IN SPRING '26 | A-
08 | Extended Core Courses without CDS 101 & 102 | 0 credits
Take at least 24 credits that match the following:
CDS 201 | CDS 205 | CDS 251 | CDS 292 | CDS 321 | CDS 351 | CDS 403 | CDS 411 | CDS 421
CDS 461 | CDS 468 | CSI 500 | CSI 501
https://stellic.gmu.edu/app/audit | 3/4
<page>
11/30/26, 9:10 AM | George Mason University - Degree Audit : ${SAMPLE_NAME} | George Mason University
03 | Extended Multidisciplinary Core Courses | 7 credits
Mathematics | 4 credits
Take at least 10 credits that match the following:
CDS 410 | MATH 113 | MATH 114 | MATH 125 | MATH 203 | MATH 446 | MATH 447
Take at most 1 course that matches the following:
CDS 410 | MATH 446 | MATH 447
MATH 113 | Analytic Geometry/Calculus I | 4 CREDITS | TAKEN IN SPRING '26 | B+
MATH 114 | Analytic Geom and Calc II | 4 CREDITS
CURRENTLY TAKING IN FALL '26
02 | Statistics | 0 credits
Take at least 6 credits that match the following:
STAT 250 | STAT 344 | STAT 346 | STAT 350
01 | Science or Engineering | 3 credits
Take at least 6 credits that match the following:
Course with one of these attributes: Info Tech and Computing [UITG]; Info Tech (complete) [UITC]; Info Tech
Ethics [UITE]; Info Tech (without Ethics) [UITT]; Natural Science Overview [UNSO]; Natural Science with Lab
[UNSL]
EVPP 108 | Ecosphere-Intro Env Sci I-Lect | 3 CREDITS | TAKEN IN SPRING '26 | A
Writing Intensive | Additional Check | 0 credits
Take at least 1 course that matches the following:
CDS 302 | with attribute | Writing Intensive in Major [UWIM]
Upper Level Major Residency | 0 credits
Take at least 12 credits that match the following:
Course with an attribute Undergraduate - Upper Division [UUU]
** 3~ to ** 6~; *** 3~ to *** 6~; **** 3~ to **** 6~
Courses with transfer grades may not count.
No unmatched courses
https://stellic.gmu.edu/app/audit | 4/4`
