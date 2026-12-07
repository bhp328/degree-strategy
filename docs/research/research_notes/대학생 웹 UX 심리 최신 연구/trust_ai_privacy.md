# 신뢰·AI 설명·불확실성 전달·동의 설계 (개인 추천 웹 도구, 2023–2026)

조사일: 2026-12-08. 검색 18회(웹 검색 + 페이지 1건 직접 확인: Pew 2026). 대부분은 검색 요약·초록 수준에서 확인했고 원문 전체를 읽은 것은 Pew뿐이다. 근거 강도 표기: [강]=동료심사·대규모·사전등록, [중]=동료심사 소규모 또는 공식 가이드, [약]=프리프린트·파일럿·2차 요약·업계 자료.

## 1. 사이트의 숫자·추천을 믿거나 못 믿게 만드는 것 (출처, 출처 표시, 오류)

### Takeaway
출처 표시(인용)는 내용과 상관없이 신뢰를 올리고, 사용자가 직접 확인해 틀린 것을 발견하면 신뢰가 크게 떨어진다. 그래서 링크를 다는 것만으로는 부족하고, 링크가 실제로 그 숫자를 뒷받침해야 한다. "AI 생성" 표시만 붙여도 믿음이 줄어드는데, 사람들이 전부 AI가 만들었다고 짐작하기 때문이다. 따라서 무엇을 코드가 계산했고 무엇을 AI가 썼는지 나눠서 표시하는 것이 맞다.

### Cited Findings
- 실시간 Q&A 실험에서 인용 0·1·5개, 관련/무작위 인용을 비교했다. 인용이 있으면 자기보고 신뢰가 유의하게 올랐고 **무작위(관련 없는) 인용이어도 올랐다**. 참가자가 인용을 실제로 확인하면 신뢰가 유의하게 떨어졌다. 저자들은 신뢰 상승이 실제 채택·의존으로 이어진다는 보장은 없다고 적었다. [중] — [Ding et al., AAAI 2025](https://ojs.aaai.org/index.php/AAAI/article/view/34550) / [arXiv](https://arxiv.org/abs/2501.01303v1)
- 미국 인구 대표 표본으로 사전등록한 무작위 실험에서, 참조 링크·인용은 **틀리거나 환각된 것이어도** GenAI 신뢰를 유의하게 높였다. [약: 프리프린트] — [Li & Aral, "Human Trust in AI Search", arXiv 2025](https://arxiv.org/abs/2504.06435)
- 워크숍 논문은 ChatGPT 인용의 약 25%가 답을 뒷받침하지 않으며, 불일치를 확인한 사용자는 신뢰가 크게 떨어진다고 정리했다. [약: 워크숍] — [Sohn et al., CIKM 2025 HCAI workshop](https://xai.kaist.ac.kr/static/files/2025_hcai_workshop/paper_29.pdf)
- 미국·영국 4,976명이 참여한 사전등록 실험 2건에서 헤드라인에 "AI 생성" 표시를 붙이면, 내용이 참이든 거짓이든, 사람이 썼든 AI가 썼든 정확하다고 느끼는 정도와 공유 의향이 낮아졌다. 효과(2.66%p)는 "거짓" 표시 효과(9.33%p)의 약 1/3이다. 원인은 표시된 콘텐츠를 **AI가 전부 생성했다고 가정**하는 데 있다. [강] — [Altay & Gilardi, PNAS Nexus 2024](https://academic.oup.com/pnasnexus/article/3/10/pgae403/7795946); 유럽 27개국 연구도 비슷한 결과를 보고했다 — [PNAS Nexus 2026 (PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12964124/)
- Gilardi는 AI 생성 여부보다 문제 있는 콘텐츠와 문제없는 콘텐츠를 구분하는 표시가 더 의미 있다고 말했다. [의견] — [EurekAlert 보도자료](https://www.eurekalert.org/news-releases/1060210)

### Inferences
- 졸업 요건 숫자(학점, 남은 과목)에는 **확인 가능한 출처**(학칙·요람 페이지와 기준 연도)를 붙인다. 출처가 확인을 견딜 때만 신뢰가 유지된다. 관련 없는 링크를 다는 것은 비윤리적이고, 사용자가 확인하는 순간 신뢰도 무너진다.
- AI 표시는 영역 단위로 한다. 예: "계획·숫자: 학칙 기준 자동 계산 / 상담 문장: AI 작성". 화면 전체에 "AI" 딱지를 붙이면 코드가 계산한 숫자까지 할인되어 보일 위험이 있다(Altay & Gilardi의 "전부 AI" 가정 효과).

### Gaps
- 2023–2026년 연구 중 "최종 업데이트 날짜"나 "기준 학기" 표시가 신뢰에 주는 효과를 직접 측정한 연구는 찾지 못했다. 고전적 근거는 Stanford Web Credibility 지침(Fogg, 2002, 업데이트 표시·연락처·오탈자 회피)인데, 이번에는 원문을 다시 확인하지 않았다: https://credibility.stanford.edu/guidelines/ (오래되었고 미검증).
- 계산기·플래너 사이트에서 사용자가 "작은 오류를 발견했을 때" 신뢰가 어떻게 회복되는지 측정한 연구는 찾지 못했다(HAX의 "틀렸을 때" 지침 참고, 2절).

## 2. AI 설명: 업계 가이드와 최근 CHI/FAccT 연구 (과의존, 확신도 표시)

### Takeaway
LLM의 설명은 맞는 답과 틀린 답 모두에 대한 의존을 높이고, 길수록 더 믿게 만든다. 과의존을 줄이는 쪽으로 검증된 방법은 (a) 1인칭으로 불확실성 표현하기("확실하지 않지만…"), (b) 실제 확신도에 맞춘 설명 문구, (c) 확인 가능한 출처이다. 업계 가이드(PAIR, HAX, Apple)도 같은 방향이다. 할 수 있는 것과 없는 것을 먼저 말하고, 신뢰를 "최대"가 아니라 "적정"으로 맞추며, 틀렸을 때 고치고 넘길 수 있게 한다.

### Cited Findings
- **설명은 과의존을 키운다**: N=308 실험에서 LLM 설명은 맞는 답과 틀린 답 모두에 대한 의존을 높였다. 출처 제시는 맞는 답에 대한 적절한 의존을 (설명보다는 약하게) 높이고 틀린 답에 대한 과의존은 줄였다. [중] — [Kim, Vaughan, Liao, Lombrozo, Russakovsky, CHI 2025 (검색 요약 기준)](https://arxiv.org/pdf/2502.08554)
- **1인칭 불확실성 표현**: LLM 기반 의료 검색 과제에서 "I'm not sure, but…" 같은 1인칭 불확실성 표현은 틀린 답에 대한 과의존을 줄였고(완전히 없애지는 못함) 과제 정확도를 높였다. 불확실성을 "일반적 관점"으로 표현하면 효과가 더 약했고, 정확한 문구가 중요했다. [중] — [Kim, Liao, Vorvoreanu, Ballard, Wortman Vaughan, FAccT 2024](https://arxiv.org/abs/2405.00623) / [Microsoft Research](https://www.microsoft.com/en-us/research/?p=1030965)
- **보정 격차(calibration gap)**: 사람들은 LLM 답의 정확도를 과대평가하고, 기본 설명에서 특히 그렇다. 설명이 길수록 정확도와 상관없이 더 믿었다. 설명 문구를 모델의 내부 확신도(낮음/중간/높음)에 맞추면 보정 격차와 변별 격차가 모두 유의하게 줄었다. [강] — [Steyvers et al., Nature Machine Intelligence 2025 (arXiv판)](https://arxiv.org/abs/2401.13835); [UC Irvine 보도](https://www.socsci.uci.edu/newsevents/news/2025/2025-01-22-steyvers-uci-study-finds-mismatch-between-human-perception-and-reliability-of-ai-assisted-language-tools.php)
- **Google PAIR Guidebook**(Explainability + Trust): AI는 통계·확률에 기반하므로 사용자가 시스템을 완전히 믿어서는 안 된다고 본다. 팀이 상호작용·결과·설명을 "신뢰 없음"부터 "과신"까지의 스펙트럼에 놓고 검토하라고 권한다. 확신도를 계산할지, 언제 어떻게 보여줄지가 사용자의 결정과 신뢰 보정에 결정적일 수 있다고 한다. [중: 업계 가이드, 2019·2021 개정] — [PAIR 챕터](https://pair.withgoogle.com/chapter/explainability-trust/) / [PDF](https://pair.withgoogle.com/chapter/People%20+%20AI%20Guidebook%20-%20Explainability%20+%20Trust.pdf)
- **Microsoft HAX 18개 지침**(CHI 2019, 디자이너 49명이 20개 제품에 적용해 검증): 지침은 처음 사용할 때 / 사용 중 / **틀렸을 때** / 시간이 지나며의 4단계로 나뉜다. 1번은 "Make clear what the system can do"이다. 틀렸을 때 단계에는 효율적 호출·무시·수정, 불확실하면 범위를 좁히기(scope services when in doubt)가 있고, 행동 결과 알리기, 전역 제어, 변경 알림도 포함된다. [중] — [HAX Toolkit 지침](https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/); [Amershi et al., CHI 2019](https://www.microsoft.com/en-us/research/publication/guidelines-for-human-ai-interaction/)
- **Apple HIG Generative AI**: AI 기능이 할 수 있는 것과 없는 것을 명확히 해서 사용자가 정확한 멘탈 모델을 갖게 하라고 한다. 생성 결과에 오류가 있을 수 있다고 알리라고 한다(날짜·인물 정보 등). AI 기능을 쓰지 않거나 쓸 수 없을 때도 좋은 경험을 보장하라고 한다(비AI 대체 경로). [중] — [Apple HIG: Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- 확신도를 명제 형태(문장)로 제시하면 특징 그래프보다 신뢰 보정에 도움이 되었다는 연구가 리뷰에 정리되어 있다. 점추정과 신뢰구간을 함께 제시하면 점추정만 줄 때보다 결정이 나았다. [약: 리뷰 내 인용] — [Naiseh et al., "Explainable recommendation: when design meets trust calibration" (PMC)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8327305/)
- Material Design의 AI 전용 가이드: 이번 조사에서 확인하지 못했다(Gaps 참조).

### Inferences
- 이 서비스의 구조(코드가 계산하고 AI는 상담 1회)는 연구가 권하는 "출처·계산 근거는 코드, 해석은 AI" 분리와 잘 맞는다. AI 상담문이 숫자를 새로 말하지 않고 코드 결과를 **인용**하게 하면 Kim 2025가 말한 "설명이 틀린 답 의존까지 키우는" 위험이 줄어든다.
- AI 상담문은 짧게 쓴다(긴 설명은 근거 없이 신뢰를 올림, Steyvers). 확실하지 않은 부분(예: 개설 여부, 교수 재량)은 1인칭 한 문장으로 쓴다("이 부분은 확실하지 않아요. 학과 사무실에 확인해 보세요").
- HAX의 "틀렸을 때" 지침을 반영한다. 사용자가 이수 과목·학점을 직접 고칠 수 있는 수정 경로와 "이 결과가 이상해요" 신고를 둔다.
- Apple의 "AI 없이도 동작" 원칙에 따라, AI 상담을 끄거나 동의하지 않아도 계획 결과는 그대로 보여준다(동의 설계와도 연결, 5절).

### Gaps
- 비전문가(대학생)를 대상으로 **학업 계획** 영역에서 LLM 과의존을 측정한 연구는 찾지 못했다. 근거는 의료 검색·일반 퀴즈 과제에서 가져왔다.
- Material Design 3의 AI·생성형 UI 가이드 원문은 확인하지 못했다.
- Kim et al. CHI 2025의 정확한 수치(효과 크기)는 검색 요약에서만 봤다. 원문 확인이 필요하다.

## 3. 불확실성 전달: 범위 vs 점추정 vs 말로 된 주의 문구, 과도한 면책 문구

### Takeaway
숫자 범위로 불확실성을 보여주면 숫자와 출처에 대한 신뢰가 거의 떨어지지 않는다. 반면 "추정치일 수 있음" 같은 말로 된 주의 문구는 신뢰를 더 떨어뜨린다. "AI는 실수할 수 있습니다" 같은 일반 면책 문구는 습관화되어 효과가 약하다. 구체적인 행동 문구("이 항목은 학과에 확인")가 낫다.

### Cited Findings
- 실험 5개(BBC 현장 실험과 사전등록 전국 반복 실험 포함, 총 5,780명)에서 불확실성을 전달하면 사람들은 그만큼 불확실성을 더 크게 인지했다. 하지만 숫자와 출처에 대한 신뢰는 **조금만** 떨어졌다. 감소는 주로 **말로 된** 불확실성 표현에서 나타났다. 숫자 범위는 숫자에 대한 신뢰를 조금만 낮추고 출처 신뢰에는 유의한 변화가 없었다. [강] — [van der Bles et al., PNAS 2020](https://research.rug.nl/en/publications/the-effects-of-communicating-uncertainty-on-public-trust-in-facts/) / [원문 PDF](https://core.ac.uk/download/305110478.pdf); 형식별 차이 정리 — [AI Impacts 요약 [약]](https://blog.aiimpacts.org/p/paper-summary-the-effects-of-communicating)
- BBC 현장 연구에서는 "추정치"라고 표시하고 숫자 범위를 함께 보여줄 때 결과가 가장 좋았다(예: 실업률 추정치와 범위). — [ScienceDaily (Cambridge 보도자료)](https://sciencedaily.com/releases/2020/03/200323152106.htm)
- 반론: 수치화된 불확실성을 말하는 화자를 오히려 과신할 수 있다는 지적이 있으나, 이 연구에서는 검증되지 않았다. [약: 커뮤니티 의견] — [LessWrong 요약](https://lesswrong.com/posts/oNxPqB3kyCd2kYnXH/paper-summary-the-effects-of-communicating-uncertainty-on)
- 생성형 AI 사용자 조사에서 "AI can make mistakes", "inaccurate" 같은 일반 문구는 낮은 평가를 받았다. 사용자는 "double-check for accuracy", "verify results" 같은 구체적 행동 문구를 선호했고, 위험은 대체로 이미 알고 있었다. [약: arXiv 프리프린트, 서지 미검증] — [Why and How People Check Generative AI Output for Mistakes](https://arxiv.org/pdf/2609.38186)
- 반복된 경고는 습관화되어 더 이상 인지되지 않는다. "부정확할 수 있음" 문구가 정직함으로 읽혀 오히려 신뢰를 높일 수 있다는 주장이 있다. [약: 탐색적 프리프린트] — [The Transparency Trap, arXiv](https://arxiv.org/pdf/2608.07493)
- AI가 틀릴 수 있다는 것을 알면서도 답을 확인하지 않고 의존하는 경우가 있다. "의심"과 "검증"은 다르다는 것이다. [약: 언론 보도 속 리뷰] — [TechRepublic](https://www.techrepublic.com/article/news-ai-chatbot-warning-labels/)
- ChatGPT 오류 면책 문구를 더 눈에 띄게 하면 응답 시간이 길어지고 자기조절 행동이 늘었다. [약: ICIS 2025 파일럿] — [AIS eLibrary](https://aisel.aisnet.org/icis2025/user_behav/user_behav/29)
- Google AI Overviews가 건강 면책 문구를 눈에 덜 띄게 배치한 문제가 비판받았다(면책 문구의 위치·현저성 문제). [약: 보도] — [MIT Media Lab 기사 링크](https://www.media.mit.edu/articles/google-puts-users-at-risk-by-downplaying-health-disclaimers-under-ai-overviews/)

### Inferences
- 졸업 시점이나 지연 학기처럼 불확실한 결과는 "8학기 졸업 (조건: 매 학기 18학점, ○○ 과목 개설 시)"처럼 **조건을 명시한 숫자**나 범위("8–9학기")로 보여준다. 말로 된 "정확하지 않을 수 있습니다"를 붙이는 것보다 낫다.
- 확정된 것(학칙에 따른 요건 계산)과 불확실한 것(개설·수강 신청 성공)을 시각적으로 구분하고, 불확실성은 그 항목 옆에만 표시한다. 전역 면책 문구는 한 곳에 한 줄로 둔다.
- 면책 문구는 "무엇을, 어디서 확인"하는 행동형으로 쓴다(예: "최종 확인: 학과 졸업사정"). 같은 경고를 여러 번 반복하지 않는다(습관화).

### Gaps
- 2023–2026년에 van der Bles 2020을 직접 반복 검증한 대규모 연구는 찾지 못했다.
- "면책 문구 개수와 신뢰·이탈"의 용량-반응 관계를 측정한 연구는 찾지 못했다. 위 근거는 대부분 프리프린트와 파일럿이다.
- arXiv 2608.07493, 2609.38186은 2026년 하반기 프리프린트로 보이며 서지를 직접 확인하지 않았다.

## 4. 젊은 층(학생·10대)의 교육용 AI 도구 태도 (2024–2026 조사)

### Takeaway
학생 대부분은 이미 AI를 공부에 쓴다(전 세계 86%, 영국 학부생 92–95%, 미국 10대 54%가 숙제에 사용). 동시에 부정행위로 의심받을까 걱정하고, 과의존·비판적 사고 저하를 우려하며, 자신의 AI 능력이 부족하다고 느낀다. "AI를 쓴다"는 것 자체는 거부감이 적다. 신경 쓸 지점은 "믿어도 되는지"와 "내 데이터가 어디로 가는지"이다.

### Cited Findings
- **DEC Global AI Student Survey 2024**(16개국 3,839명): 86%가 공부에 AI를 정기적으로 사용하고 54%는 매주 사용한다. ChatGPT 사용이 66%로 가장 많다. 58%는 AI 지식·기술이 부족하다고 느끼고, 48%는 AI 시대 직장에 대한 준비가 부족하다고 느낀다. 약 80%는 대학의 AI 도입이 기대에 못 미친다고 답했다. [중: 업계 단체 조사, 방법론 공개 제한적] — [DEC](https://www.digitaleducationcouncil.com/post/what-students-want-key-results-from-dec-global-ai-student-survey-2024); [Campus Technology](https://campustechnology.com/articles/2024/08/28/survey-86-of-students-already-use-ai-in-their-studies.aspx)
- 같은 조사에서 55%는 수업에서 AI를 과하게 쓰면 교육의 가치가 떨어진다고 봤고, 52%는 AI가 학업 성과에 부정적 영향을 준다고 답했다. — [Times Higher Education](https://timeshighereducation.com/news/students-fear-over-reliance-ai-devalues-higher-education)
- **HEPI/Kortext 2025**(영국 전일제 학부생 1,041명, Savanta, 오차 약 ±3%): 92%가 AI를 사용한다. 직원이 AI에 잘 대비되어 있다고 본 비율은 18%(2024)에서 42%(2025)로 올랐다. 2차 요약에 따르면 2024년 사용률은 66%였고, 58%는 개념 설명에 사용하며, 53%는 부정행위로 고발될까 걱정한다. [중; 2차 요약 수치는 약] — [HEPI 2025](https://www.hepi.ac.uk/reports/student-generative-ai-survey-2025/); [보도자료](https://www.hepi.ac.uk/2025/02/26/hepi-kortext-ai-survey-shows-explosive-increase-in-the-use-of-generative-ai-tools-by-students/); 2차 요약: [Adobe (기업 자료)](https://www.adobe.com/uk/acrobat/resources/ai-in-higher-education.html)
- **HEPI/Kortext 2026**(1,054명): 95%가 어떤 형태로든 AI를 사용하고, 94%는 평가 과제에 생성형 AI를 활용한다. 후원사 Kortext는 교육 콘텐츠 기업이다. [중, 후원 주의] — [HEPI Report 199 (2026)](https://www.hepi.ac.uk/reports/student-generative-ai-survey-2026/)
- **Pew 2026.02 보고서**(미국 13–17세 1,458명과 부모, 2025.9.25–10.9, ±3.3%p): 64%가 챗봇을 사용하고 약 30%는 매일 쓴다. 54%가 숙제에 사용했다(10% 대부분, 21% 일부, 23% 조금). 59%는 학교 학생들이 AI로 부정행위를 한다고 봤다. AI가 부정적 영향을 줄 것으로 보는 10대 중 34%는 과의존과 비판적 사고·창의성 저하를 이유로 들었다. 약 25%만 챗봇 사용에 매우 자신 있다고 답했다. [강] — [Pew Research Center](https://www.pewresearch.org/internet/2026/02/24/how-teens-use-and-view-ai/)
- Pew 2025.01: 미국 10대의 ChatGPT 숙제 사용은 13%(2023)에서 26%(2024)로 늘었다. [강] — [Pew short read](https://www.pewresearch.org/short-reads/2025/01/15/about-a-quarter-of-us-teens-have-used-chatgpt-for-schoolwork/)

### Inferences
- 대상 사용자(대학생)에게 AI 상담은 익숙한 기능이라 따로 설득할 필요가 거의 없다. 다만 "AI가 시키는 대로 하면 되나?"라는 과의존 걱정과 "학교에 문제 되나?"라는 걱정이 있으니, AI는 참고용이고 최종 판단은 학과 졸업사정이라는 점을 한 줄로 밝히는 것이 맞다.
- AI 능력에 자신 없다고 답한 학생이 절반 이상이다. 그래서 프롬프트를 쓰게 하기보다 버튼 하나로 상담을 받게 하는 지금 구조가 적합하다.

### Gaps
- EDUCAUSE 2025 학생 조사와 한국 대학생 대상 조사(예: KERIS, 대학신문 설문)는 이번에 확인하지 못했다.
- 학생들이 **학사 계획·진로 조언**에 AI를 얼마나 믿는지 직접 묻는 문항은 찾지 못했다(Pew 2026은 챗봇 정보 신뢰를 따로 보고하지 않음).

## 5. 개인정보·동의: EU AI Act, GDPR/EDPB 다크패턴, FTC, 동의 묶기와 이탈

### Takeaway
법적·실무적 기준은 일치한다. 목적이 다르면 동의도 따로 받는다. 서비스 이용을 불필요한 동의의 조건으로 걸지 않는다. 거절도 수락만큼 쉬워야 한다. 챗봇은 AI라는 것을 대화 시작 시점에 알려야 한다. 실험 연구에서는 거절 버튼을 숨기거나 세분화를 없애면 동의율이 크게 오르는데, 그것이 바로 다크패턴으로 규정된 방식이다.

### Cited Findings
- **EU AI Act 제50조**(2026-08-02 시행): 사람이 실제 사람이 아닌 AI(챗봇 등)와 상호작용한다는 사실을 명확히 알려야 한다. 맥락상 명백한 경우는 예외이다. 고위험 시스템만이 아니라 대상 상황의 모든 AI 시스템에 적용되고, 위반 시 최대 1,500만 유로 또는 전 세계 매출 3%의 과징금이 부과된다. 고지는 대화 전이나 시작 시점에 하고, 시작 시 고지와 AI 아이콘을 함께 쓰는 예시가 있다. 위원회가 2026년 7월 가이드라인을 발표했다. [중: 위원회 뉴스 + 로펌 해설, 조문·가이드라인 원문은 미확인] — [European Commission](https://commission.europa.eu/news-and-media/news/safer-and-more-transparent-ai-2026-08-02_en); [artificialintelligenceact.eu 해설](https://artificialintelligenceact.eu/transparency-rules-article-50/); [CMS 사례](https://cms.law/en/gbr/legal-updates/eu-ai-act-transparency-real-world-examples); [DLA Piper](https://www.dlapiper.com/insights/publications/2026/08/the-eus-new-guidelines-on-ai-transparency)
- **EDPB 동의 지침 05/2020**: 처리 목적이 다르면 목적별로 **세분화된 동의**를 받아야 한다. 필수가 아닌 처리에 대한 동의를 서비스 이용의 조건으로 거는 것(조건부 동의)은 자유로운 동의가 아니다. "사용자 경험 개선" 같은 모호한 목적은 특정성이 부족하다. [강: 공식 지침] — [EDPB Guidelines 05/2020](https://www.edpb.europa.eu/documents/215_en); [EDPB 요약(2026)](https://www.edpb.europa.eu/system/files/2026-11/edpb_guidelines-at-a-glance_consent-regulation_en.pdf). "Consent or pay" 의견도 여러 목적을 한 번에 묶은 동의 요청을 받지 않을 자유를 강조한다 — [EDPB Opinion 08/2024](https://www.edpb.europa.eu/system/files/2024-04/edpb_opinion_202408_consentorpay_en.pdf)
- **EDPB 다크패턴 지침 03/2022 v2.0**(2023-02-14 채택): 과부하(overloading), 방해(obstructing), 변덕스러운 디자인(fickle) 등으로 유형을 나누고, GDPR 위반 인터페이스를 피하기 위한 권고를 담았다. 대상은 소셜미디어지만 유형 분류는 일반 서비스에도 쓰인다. [강] — [EDPB](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-032022-deceptive-design-patterns-social-media_en)
- **FTC·ICPEN·GPEN 2024 점검**: 구독 서비스 사이트·앱 642개 중 약 76%에서 다크패턴이 1개 이상 발견되었고, 약 67%에서 여러 개가 발견되었다. GPEN 개인정보 점검에서는 1,000개 이상 중 약 97%에서 개인정보를 더 내도록 유도하는 패턴이 1개 이상 발견되었다. 위법 여부는 판단하지 않았다. [중] — [FTC 보도자료](https://ftc.gov/news-events/news/press-releases/2024/07/ftc-icpen-gpen-announce-results-review-use-dark-patterns-affecting-subscription-services-privacy)
- **동의 UI 실험(CHI 2020)**: 첫 화면에서 거부 버튼을 없애면 동의가 22–23%p 늘었다. 첫 화면에 세분화된 선택지를 주면 동의가 8–20%p 줄었다. 즉 묶음 동의는 동의율을 올리지만, 그만큼 원치 않는 동의가 섞인다는 뜻이다. [중, 소규모] — [Nouwens et al., CHI 2020](https://arxiv.org/pdf/2001.02479)
- **현장 실험(2025)**: "모두 거부"를 첫 화면에서 숨기면 거부 확률이 설문 방문에서 17.1%, 자연 방문에서 9.4% 줄었다. 사용자 선호를 따르는 배너는 가장 흔한 배너보다 후생을 11% 높이면서 동의율은 17% 낮췄다. '설정 사용자화' 클릭 비용은 선호 선택에서 얻는 효용보다 50% 컸다. [중: 워킹페이퍼] — [Farronato, Fradkin, Lin (FTC PrivacyCon)](https://www.ftc.gov/system/files/ftc_gov/pdf/linfarronatofradkin.pdf); [Berkeley 버전](https://sics.haas.berkeley.edu/pdf_2025/paper_ffl.pdf)
- **USENIX Security 2024**(프랑스 3,947명): 앞서 본 배너 디자인이 이후 중립 배너에서의 선택까지 바꿨다(이월 효과). 인용된 다른 연구에서는 영국 사용자 동의율이 다크패턴 노출 시 94%, 대안 디자인에서 53%였다. [강] — [Bielova et al., USENIX Sec 2024](https://usenix.org/system/files/usenixsecurity24-bielova.pdf)
- 독일 사이트 8만 명 이상 대상 현장 연구는 목적 범주별 opt-in 고지를 권고했다. [중] — [Utz et al., CCS 2019](https://ar5iv.labs.arxiv.org/html/1909.02638)

### Inferences
- 이 서비스의 "필수 동의 2개(AI 전송, 365일 저장)"는 법적 근거와 연결해 점검해야 한다. AI 상담이 서비스의 핵심 기능이라면 AI 전송 동의를 그 기능의 조건으로 거는 것은 정당하다. 그러나 **계획 계산(코드)까지** 그 동의 없이는 못 쓰게 하면 EDPB가 말하는 조건부 동의 문제와 비슷해진다. 동의 범위를 "AI 상담 이용"에 정확히 묶는 것이 안전하다. (이 프로젝트 지침은 동의 2개를 필수로 유지하라고 하므로, 바꾸지 말고 **문구와 범위를 명확히** 하는 방향을 권한다.)
- "365일 저장"과 향후의 "서비스 개선·학습 재사용" 동의를 한 체크박스에 묶지 않는다. 재사용·학습 동의를 추가한다면 별도 선택 항목으로, 기본값은 해제 상태로 둔다(EDPB 세분화 원칙, CHI 2020 실험).
- 동의 화면에서 "동의"만 강조하고 "나중에·거부"를 숨기는 비대칭 디자인은 피한다. 대신 "동의하지 않으면 할 수 있는 것과 없는 것"을 한 줄로 쓴다(예: "동의하지 않아도 샘플 계획은 볼 수 있어요").
- 서비스 대상은 한국 대학생이므로 직접 적용 법은 한국 개인정보보호법이다. EU AI Act 제50조의 "AI임을 시작 시 고지"는 국제 기준으로 그대로 따르기 쉽다(상담 영역에 "AI 상담" 라벨과 아이콘).

### Gaps
- **기능 동의와 재사용·학습 동의를 묶었을 때 신뢰와 이탈**을 직접 비교한 2023–2026년 실험은 찾지 못했다. 위 근거는 쿠키 배너 동의율 연구에서 유추한 것이다.
- 한국 개인정보보호법(2023 개정, 동의 방식 개선·"필수/선택 구분")과 개인정보위의 다크패턴 자율규제 가이드라인(2024)은 이번 범위(전 세계 문헌)에서 확인하지 못했다. 한국 서비스라면 별도 확인이 필요하다.
- EU AI Act 제50조 가이드라인(2026.7) 원문과 정확한 예외 문구는 확인하지 못했다(2차 해설만 확인).
- FTC 2022 보고서 "Bringing Dark Patterns to Light"와 2024년 이후 FTC 집행 사례(예: click-to-cancel 규칙의 2025년 법원 판단)는 이번에 확인하지 못했다.
