# College students and Gen Z (18–25) on websites and web apps: behavior, expectations, frustrations

Researcher notes, compiled 2026-12-08. Scope: worldwide, preferring 2023–2026 evidence. Budget-limited run (about 15 web calls). Several primary reports (EDUCAUSE 2025/2026 full text, Ofcom 2025 pages, the Jisc 2024/25 PDF body) were paywalled, returned 403, or could not be parsed, so some numbers come from secondary summaries and are marked as such.

Evidence strength labels used below:
- **[Primary]**: the original publisher's page was read.
- **[Secondary]**: the number comes from a news or university summary of the primary report. Check it before quoting it publicly.
- **[Industry/lead]**: a vendor or platform survey. Treat it as a lead, not as fact.
- **[Old]**: the evidence predates 2023. Its year is given.

---

## 1. How do 18–25 year olds scan, read, click, and abandon pages?

### Takeaway
The best direct usability evidence on this age group (NN/g, 91 participants in 7 countries, 2016) shows confident, fast, "click first" users who dislike large blocks of text and leave anything that looks like a waste of time. Newer evidence on how attention breaks up (Gloria Mark, pooled 2016–2020) is about how often people switch screens, not about a short biological attention span. No 2023–2026 controlled study of 18–25 page-reading behavior was found.

### Cited Findings
- **[Old, 2016][Primary]** NN/g's young-adults study: 91 people aged 18–25 in 7 countries (Australia, Canada, Germany, Netherlands, Singapore, UK, USA). It used 79 in-person and 12 remote usability sessions covering 372 sites, two days of naturalistic laptop recordings, and a 4-day diary study logging 4 activities a day. It found no substantial differences between undergraduates, graduate students, young professionals, and non-graduates. — [NN/g, Young Adults/Millennials as Web Users (Ages 18–25), Kate Moran, 2016-04-10](https://www.nngroup.com/articles/young-adults-ux/)
- **[Old, 2016]** Young adults "often click first, and ask questions later". They are highly confident even with unfamiliar UI patterns, and that confidence makes them error-prone. — [NN/g 2016](https://www.nngroup.com/articles/young-adults-ux/)
- **[Old, 2016]** They multitask by switching quickly between activities one at a time. This loses context and lowers efficiency. They use many tabs for unrelated tasks ("parallel browsing") and "park" pages within one task more than older adults do. — [NN/g 2016](https://www.nngroup.com/articles/young-adults-ux/)
- **[Old, 2016]** Even strong readers among them dislike large amounts of text online and prefer scannable content. They value interactivity only when it serves the current task; unlike teens, they do not want games or quizzes for their own sake. — [NN/g 2016](https://www.nngroup.com/articles/young-adults-ux/)
- **[Old]** College students avoid page elements they see as "unknown" for fear of wasting time, and give themselves little time on any one site. — [NN/g summary of young-adult/college-student research, via search snippet](https://www.nngroup.com/reports/designing-for-young-adults/); older article: [NN/g, College Students on the Web](https://www.nngroup.com/articles/college-students-on-the-web/)
- The NN/g report "Designing for Young Adults (Ages 18–25)", 3rd edition, contains **81 design guidelines** drawn from testing on 370 websites, with in-person sessions in 7 countries. The full guideline list is paywalled and was not read. — [NN/g report page](https://www.nngroup.com/reports/designing-for-young-adults/)
- **[Interview, not peer-reviewed]** The average time attention stays on one screen before switching fell from about 2.5 minutes in Mark's early measurements (about 20+ years ago) to **47 seconds**, pooling studies from 2016–2020. About **half of the interruptions are self-initiated**. This applies to all ages, not students specifically. — [UC Newsroom interview with Gloria Mark, 2024](https://www.universityofcalifornia.edu/news/how-sharpen-your-attention-and-meet-your-goals-2024)

### Inferences
- A planning tool should expect users to tap the most prominent control before reading explanations. Destructive or confusing controls should not be the most tappable thing, and every action should be easy to undo, because "click first" users plus error-proneness means more wrong turns.
- Short sessions interrupted by self-initiated switching mean the tool should keep state across tab switches and returns (auto-save, resume where you left off), rather than assume one continuous sitting.
- "Scannable, not long text" is the most consistent finding. Video was **not** shown to be preferred for task tools; no evidence was found that 18–25 users want video explanations in a utility web app.

### Gaps
- No 2023–2026 eye-tracking or usability study specific to 18–25 web reading was found. The NN/g 3rd-edition report's date and new findings could not be confirmed beyond the report page.
- No reliable recent data on text-vs-video preference for *task* tools (as opposed to entertainment or social search).
- I did not verify the frequently quoted "53% of mobile visits abandoned after 3 seconds" figure (Google, about 2016–2018) in this run. Do not use it without checking it.

---

## 2. What do they trust or distrust on a website? What makes them leave?

### Takeaway
Young adults are more skeptical than teens and demand evidence for claims. When something goes wrong they blame the site, not themselves, and they are put off by condescending or "trying too hard" tone. Google-level simplicity is their benchmark.

### Cited Findings
- **[Old, 2016]** Young adults are "much more skeptical" of website information than teenagers and demand more evidence to support claims. — [NN/g 2016](https://www.nngroup.com/articles/young-adults-ux/)
- **[Old, 2016]** They rarely blame themselves when something goes wrong. They usually blame the site, and sometimes criticize the organization behind it. — [NN/g 2016](https://www.nngroup.com/articles/young-adults-ux/)
- **[Old, 2016]** They are sensitive to tone and feel insulted by content that talks down to them or tries too hard to seem cool. — [NN/g 2016](https://www.nngroup.com/articles/young-adults-ux/)
- **[Old, 2016]** They use Google as their standard for ease of use and simplicity. — [NN/g 2016](https://www.nngroup.com/articles/young-adults-ux/)
- **[Old, 2016]** Simple language helps everyone. Non-native English speakers spend extra effort on complex words and struggle with puns and colloquialisms. — [NN/g 2016](https://www.nngroup.com/articles/young-adults-ux/)
- **[Secondary/unverified]** The claim that "Gen Z is most frustrated by pop-up ads" is attributed to NN/g by a Clutch article citing a 2019 study. It could not be confirmed on NN/g's own pages, so treat it as unreliable. — [Clutch](https://clutch.co/resources/top-websites-for-millennials)
- **[Secondary]** In the generative-AI context, an EDUCAUSE researcher said **43%** of students do not use GenAI for courses, which she attributed to concerns about misuse. — [UMass IDEAS digest summarizing the 2026 EDUCAUSE report, 2026-05-26](https://www.umass.edu/ideas/digest/access-flexibility-and-intention-what-students-really-need-2026)

### Inferences
- For a graduation planner, "evidence for claims" means showing *why* a requirement counts as met or unmet: the rule, the course, the credit count. A bare verdict is not enough. This fits the project's existing structure, where code computes facts and AI only advises.
- Because users blame the site, a single wrong number (credits, requirement status) is likely to destroy trust in the whole tool. Show sources and "last updated" dates for rule data.
- Tone should be plain and respectful: no slang, no exaggerated friendliness, no talking down.

### Gaps
- No 2023–2026 study was found that measures specifically what makes 18–25 users abandon a utility or academic web app (for example load time thresholds, sign-up walls, or consent screens).
- Stanford's "lateral reading" and civic online reasoning work on how students judge sites was not retrieved in this run.

---

## 3. Device use: phone vs laptop for school tasks (registration, planning, LMS), by country

### Takeaway
Young adults rely on smartphones more than older adults. In the US, about 27% of 18–29 year olds are "smartphone dependent" (no home broadband), versus 16% of all adults (2025). In the UK, most online time is spent on a smartphone. However, no survey was found that gives the phone-vs-laptop split *for academic planning or registration* in any country. In Korea, university notices show registration works on mobile but some schools explicitly tell students to use a PC.

### Cited Findings
- **US [Primary chart]**: **27%** of US adults aged 18–29 are smartphone dependent (own a smartphone but no home broadband), versus **16%** of all adults. Survey fielded Feb 5 – Jun 18, 2025. — [Pew Research chart: Young adults… more likely to rely on smartphones for internet](https://www.pewresearch.org/chart/young-adults-hispanic-adults-those-with-lower-incomes-are-more-likely-to-rely-on-smartphones-for-internet/)
- **US**: The overall smartphone-dependent share was **15%** in 2024 (unchanged from 2023 and 2021), roughly double 2013 (8%). The 18–29 figure was 28% in 2018. — [Pew Mobile Fact Sheet](https://www.pewresearch.org/internet/fact-sheet/mobile/); [Pew, Americans' Use of Mobile Technology and Home Broadband, 2024-01-31](https://www.pewresearch.org/internet/2024/01/31/americans-use-of-mobile-technology-and-home-broadband/)
- **UK [Secondary]**: Adults average about **4.5 hours online a day** (Online Nation 2025). The youngest group averages about **6h20m** versus 3h20m for 65+. The search summary was unclear whether that group is 16–24 or 18–24, so check it. — [Ofcom Online Nation 2025 (PDF mirror)](https://www.ot.gr/wp-content/uploads/2026/01/online-nations-report-2025.pdf); [Ofcom, From apps to AI search: how the UK goes online in 2025](https://www.ofcom.org.uk/media-use-and-attitudes/online-habits/from-apps-to-ai-search-how-the-uk-goes-online-in-2025?language=en)
- **UK [Secondary]**: Most online time is spent on a smartphone; adults use an average of **41 apps a month**. — [Ofcom 2025, as summarized in search results](https://www.ofcom.org.uk/media-use-and-attitudes/online-habits/from-apps-to-ai-search-how-the-uk-goes-online-in-2025?language=en)
- **UK [Secondary]**: **18%** of internet users go online *only* via smartphone (2025 Media Use and Attitudes), and **19%** of adults in the 2026 report. The years are not directly comparable, and no age breakdown was found. — [ISPreview on Ofcom 2025](https://www.ispreview.co.uk/index.php/2025/05/ofcom-find-internet-access-levels-in-the-uk-remain-stable-in-2024.html); [The Register on Ofcom 2026](https://www.theregister.com/on-prem/2026/04/07/brits-are-falling-out-of-love-with-the-internet/5225103)
- **UK HE students [Primary]**: **37%** of students lacked access to a suitable device at some point, which affected their learning. **60%** had wifi problems on or off campus. These barriers were worse for international and minority-ethnic students. Sample: n = 15,398, 30 organisations, Oct 2024 – Apr 2025. — [Jisc 2024/25 HE student DEI findings](https://digitalinsights.jisc.ac.uk/reports-and-briefings/our-reports/2024-25-uk-higher-education-students-digital-experience-insights-survey-findings/)
- **Korea [Secondary]**: The 2024 Internet Usage Survey (published 2025-03-30; 25,509 households, 60,229 people aged 3+) found internet use at **94.5%** of people aged 3+. Household computer ownership (desktop, laptop, or tablet) was **77.2%**, down 0.9 percentage points. No 20s-specific device split was found. — [e-나라지표 idx 1346](https://www.index.go.kr/unify/idx-info.do?idxCd=1346); [Economist Korea](https://economist.co.kr/article/view/ecn202503300014)
- **Korea, registration practice [Primary, school notices]**:
  - Sahmyook University tells students that errors when registering by smartphone cannot be fixed, and that they must register on a PC. — [삼육대 공지](https://www.syu.ac.kr/?p=208929)
  - Korea University's graduate registration guide offers an app, and says simultaneous PC + mobile login is blocked (only the last device works). — [고려대 GPA 안내](https://gpa.korea.ac.kr/bbs/gpa/275/181482/download.do)
  - Myongji University uses the same URL for PC and mobile. — [명지대 매뉴얼](https://class.mju.ac.kr/download/manual_ko.pdf)
- **[Old context]** Early years of University of Central Florida's mobile-learning surveys found students used laptops more than mobile devices for academic purposes. — [EDUCAUSE Review, 2023-01](https://er.educause.edu/articles/2023/1/the-evolving-landscape-of-students-mobile-learning-practices-in-higher-education)

### Inferences
- A planner must work fully on a phone, because a meaningful minority of young adults are phone-dependent and 37% of UK students hit device gaps. Heavy tasks such as comparing whole multi-semester plans will likely also happen on laptops. Design phone-first for checking ("am I on track? what next term?") and make sure the laptop view supports side-by-side comparison.
- In Korea, high-stakes registration is still PC-oriented by institutional instruction. This suggests students may *plan* on phones but *execute* on PCs, so a phone-to-PC handoff (shareable link, saved plan) is useful. This is an inference; no data confirms it.

### Gaps
- No 2023–2026 survey gives phone-vs-laptop shares for registration, degree planning, or LMS use, in any country. EDUCAUSE's device data for 2025/2026 is members-only and was not accessible.
- No Korean university-student survey on devices for academic tasks was found. KISDI's Korea Media Panel and NIA raw data (data.go.kr) may contain 20s device splits but were not retrieved.
- Ofcom's 16–24 smartphone-only share was not found.

---

## 4. What do student surveys say about digital tools for academics and what students want?

### Takeaway
Large surveys show students are broadly satisfied with institutional tech but rate it as only "average" at enhancing learning. Their asks are basic: reliable connectivity and devices, usable platforms, clear communication, flexibility. Generative AI use is mixed. Many students do not use it for coursework, and those who do use it for brainstorming and organizing.

### Cited Findings
- **Jisc 2024/25 (UK HE) [Primary]**: n = 15,398 from 30 organisations (24 universities, 6 colleges), Oct 2024 – Apr 2025.
  - **86%** rated their digital learning environment above average.
  - **84%** rated the quality of their digital learning positively.
  - **77%** rated learning-technology support above average (up 5 points).
  - Only **34%** used AI tools in their learning, and **23%** were given AI platforms by their institution.
  - **55%** received guidance on course-related digital skills.
  - **48%** prefer blended or wholly online learning, and **72%** say teaching is mainly on campus.
  - **39%** do paid work that may affect their studies.
  - Students asked for better platform usability, wifi, device access, training, and clearer communication about support.
  - Source: [Jisc 2024/25 HE findings](https://digitalinsights.jisc.ac.uk/reports-and-briefings/our-reports/2024-25-uk-higher-education-students-digital-experience-insights-survey-findings/); [Jisc news release](https://www.jisc.ac.uk/news/all/students-rate-digital-learning-but-call-for-better-connectivity)
- **EDUCAUSE 2025 (US) [Secondary]**: About **40,000** undergraduates from more than 160 institutions. **69%** were satisfied with institutional tech services, and **72%** rated their institution's use of tech to enhance learning as only "average". Themes: GenAI, modality preferences, workforce preparation. The full report is members-only. — [EDUCAUSE 2025 report page](https://library.educause.edu/resources/2025/4/2025-educause-students-and-technology-report); [Poets&Quants summary](https://poetsandquantsforundergrads.com/news/students-demand-more-than-just-wi-fi-report-highlights-gaps-in-tech-integration-career-readiness/)
- **EDUCAUSE 2026, "Steady through Change" [Secondary]**:
  - Sample: **8,622** undergraduates, 41 institutions.
  - Satisfaction with tech services rose from **34%** (students who see their institution as lagging) to **85%** (those who see it as a leader).
  - **70%** say engagement expectations in hybrid courses were clear.
  - **43%** don't use GenAI for courses. Users' top uses: brainstorming (33%), refining ideas (24%), organizing work (24%).
  - A 45-point satisfaction gap depends on whether instructors use tech creatively.
  - Caveat: the 69%/72% figures also appear in 2025 coverage, so check whether they were repeated.
  - Sources: [EDUCAUSE 2026 report page](https://library.educause.edu/resources/2026/3/2026-educause-students-and-technology-report-steady-through-change); [UMass IDEAS digest 2026-05-26](https://www.umass.edu/ideas/digest/access-flexibility-and-intention-what-students-really-need-2026); [eCampus News 2026-02-20](https://www.ecampusnews.com/student-wellbeing/2026/02/20/6-things-to-know-about-the-student-experience-today/)

### Inferences
- Students' stated needs are reliability and clarity, not novelty. For a degree planner, the bar is "correct and clear" more than "feature-rich".
- The "organizing work" GenAI use (24%) suggests students do accept AI help with planning and structure. The 43% non-use and misuse concerns suggest AI output should be optional and clearly separated from the computed facts.

### Gaps
- None of the surveys found ask specifically about degree audit, course-planning, or registration tools. EDUCAUSE may cover advising tech in the member report, but it was not accessible.
- No Korean national student survey on academic digital tools was found in this run.
- Pew 2023–2026 teen and young-adult social media reports were not retrieved (out of budget).

---

## 5. Gen Z expectations shaped by TikTok, Instagram, Notion, Duolingo, Toss: evidence vs hype

### Takeaway
The commonly cited claim that "Gen Z searches on TikTok instead of Google" rests mostly on platform and vendor surveys with incompatible definitions, and recent figures conflict. No peer-reviewed or independent evidence was found that apps like Toss, Duolingo, or Notion change what students expect from *utility* web tools in measurable ways. The 2016 NN/g data says Google-like simplicity is the benchmark.

### Cited Findings
- **[Industry/lead]** Google's internal data (2022, as reported): nearly **40%** of young people prefer TikTok or Instagram for some searches, mainly light topics such as food and fashion. Heavier topics stay on Google. — [ABC/Yahoo report](https://www.yahoo.com/gma/gen-z-bypassing-google-tiktok-203608106.html)
- **[Industry/lead]** **45%** of Gen Z are more likely to use "social searching" than Google, per a Forbes Advisor + Talker Research survey (April 2024). — [Fortune, 2024-09-10](https://fortune.com/2024/09/10/gen-z-google-verb-social-media-instagram-tiktok-search-engine/)
- **[Industry/lead, platform-sponsored]** **86%** of Gen Z internet users search on TikTok weekly versus 90% for the leading search engine. This is a WARC study with TikTok, so treat it as sponsored. — [Mediaweek AU, 2025](https://www.mediaweek.com.au/adspend/warc-gen-z-turns-to-tiktok-for-search-almost-as-often-as-google)
- **[Industry/lead]** No single social search platform dominates. About **60%** of Gen Z social searchers used YouTube in the previous month, ahead of TikTok and Instagram. — [eMarketer](https://www.emarketer.com/content/isn-t-clear-go-to-platform-social-search-among-gen-z)
- **[Industry/lead, vendor]** The share of Gen Z preferring TikTok *over* Google fell from **8% (2024) to 4% (2026)** in Adobe Express's survey. This contradicts the "TikTok replaces Google" framing. — [Adobe Express](https://www.adobe.com/express/learn/blog/using-tiktok-as-a-search-engine)
- **[Old, 2016]** Young adults hold different views on visual appeal (flat design) than adults 35+, based on a survey of 229 young adults vs 228 adults aged 35+. Young adults treat social networks as places for friends and family, not for organizations. — [NN/g 2016](https://www.nngroup.com/articles/young-adults-ux/)

### Inferences
- The defensible design takeaway from the "app-shaped" expectations narrative is speed, scannability, and low friction, which NN/g already shows. Claims about "TikTok-style" feeds, gamification streaks (Duolingo), or a fintech tone (Toss) are not supported by evidence for academic utility tools and should be treated as style choices, not research findings.
- Social and video search is used for *light* topics. Graduation requirements are a high-stakes "heavy" topic, where users still expect authoritative, verifiable sources.

### Gaps
- No independent or peer-reviewed study was found on Notion, Duolingo, or Toss shaping UX expectations. Korean "Toss UX" influence is widely discussed in industry blogs, but no evidence was gathered here.
- CHI/CSCW 2023–2026 papers on Gen Z and academic planning tools were not retrieved in this run. This is a known gap.

---

## 6. Differences vs older adults that should change design

### Takeaway
The documented differences are confidence and error-proneness, blaming the site, heavy tab-switching, Google as the benchmark, different visual taste, and more phone dependence. Most usability principles (clarity, simple language, scannability) help all ages, so a student tool does not need a separate "youth" design language.

### Cited Findings
- **[Old, 2016]** Compared with adults 35+, young adults are more confident, more error-prone, quicker to blame the site, more likely to use Google as a reference point, use tabs and page-parking more intensively, and differ in visual preferences (flat-design survey). — [NN/g 2016](https://www.nngroup.com/articles/young-adults-ux/)
- **[Old, 2016]** NN/g states that teen guidelines do not transfer to young adults. Young adults are more skeptical and less interested in playful interactivity. — [NN/g 2016](https://www.nngroup.com/articles/young-adults-ux/); [NN/g report page](https://www.nngroup.com/reports/designing-for-young-adults/)
- **US**: 18–29 year olds are smartphone dependent at 27% versus 16% for all adults (2025). — [Pew chart](https://www.pewresearch.org/chart/young-adults-hispanic-adults-those-with-lower-incomes-are-more-likely-to-rely-on-smartphones-for-internet/)
- **UK [Secondary]**: The youngest age group spends about 6h20m a day online versus 3h20m for 65+ (Online Nation 2025; age band to verify). — [Ofcom Online Nation 2025 PDF mirror](https://www.ot.gr/wp-content/uploads/2026/01/online-nations-report-2025.pdf)

### Inferences
- Design changes justified by evidence:
  1. Forgiving interactions (undo, confirmations only on destructive steps), because of the click-first, error-prone pattern.
  2. Visible reasoning and sources, because of skepticism and blaming the site.
  3. Phone-complete core flows, because of smartphone dependence.
  4. Plain, non-condescending tone.
- Not justified: removing explanatory content entirely, or adopting game-like or feed-like patterns. Young adults want interactivity only when it serves the task.

### Gaps
- The main age-comparison source is from 2016. No 2023–2026 controlled comparison of 18–25 vs older adults on web tasks was found.
