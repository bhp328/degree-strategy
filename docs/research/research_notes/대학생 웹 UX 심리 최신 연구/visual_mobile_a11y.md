# 시각·모바일·접근성 디자인 근거 (대학생용 학기 계획 웹앱 기준)

조사일: 2026-12-08. 검색·원문 확인 15회 안팎. "(고전, 연도)" 표시는 2023년 이전 연구. "(약한 근거)"는 표본이 작거나 2차 출처뿐인 경우. "(이번에 원문 재확인 안 함)"은 잘 알려진 문헌이지만 이번 조사에서 페이지를 다시 열지 않은 것.

## 1. 첫인상과 미감: 시각 복잡도, 익숙함, 미니멀리즘, 미감-사용성 효과

### Takeaway
"보기 좋으면 쓰기 쉬워 보인다"는 효과는 2023년에도 재현됐지만, 상당 부분은 "처리 유창성"(한눈에 쉽게 읽히는가)과 시각적 명료성 때문이다. 장식이 아니라 정리된 화면(낮은 복잡도, 익숙한 배치)이 첫인상과 사용성 인식을 함께 올린다.

### Cited Findings
- CHI 2023 재현 연구: 도시 웹사이트에서 미감과 지각된 사용성의 상관은 .79였다. 처리 유창성을 통제하자 .34로 줄었다. 효과는 재현되지만 대부분 유창성 때문이라는 뜻이다 — [Preßler, Schmid & Hurtienne, CHI EA 2023](https://dl.acm.org/doi/10.1145/3544549.3585739)
- 미감과 지각된 사용성의 연결은 시각적 명료성(visual clarity)을 거친다는 재현 결과가 있다 — [Visual clarity as mediator between usability and aesthetics (GI)](https://dl.gi.de/items/c9944d19-317d-4076-82bb-6ae65b045e29)
- 스마트폰 앱에서도 미적으로 다듬은 버전이 미감과 사용성 모두에서 유의하게 높게 평가됐다. 데스크톱뿐 아니라 모바일에서도 후광 효과가 있다 — [Perrig et al., Frontiers in Psychology 2023 (ResearchGate)](https://www.researchgate.net/publication/371591890_Smartphone_app_aesthetics_influence_users'_experience_and_performance)
- 미감과 수행 성과의 첫 메타분석이 있다(세부 수치 미확인) — [Thielsch et al., Semantic Scholar](https://www.semanticscholar.org/paper/Visual-Aesthetics-and-Performance:-A-First-Thielsch-Scharfen/5d25d1f1b22833fcb113667bac91ce7173559b0c)
- 예쁜 디자인은 사소한 사용성 문제는 참게 만들지만 큰 문제는 가리지 못하고, 테스트에서 문제를 숨길 수 있다(NN/g 원문 미확인, 2차 요약) — [Aesthetic–usability effect (Wikipedia 요약)](https://en.wikipedia.org/wiki/Aesthetic%E2%80%93usability_effect)
- (고전, 2006) 사람은 웹페이지 미감 판단을 약 50ms 안에 내리고, 이 판단은 노출 시간을 늘려도 대체로 유지된다 — [Lindgaard et al., Behaviour & IT 2006](https://doi.org/10.1080/01449290500330448) (이번에 원문 재확인 안 함)
- (고전, 2012) 시각 복잡도가 낮고 원형성(그 장르답게 익숙한 배치)이 높은 사이트가 첫인상에서 더 매력적으로 평가됐다 — [Tuch et al., IJHCS 2012](https://doi.org/10.1016/j.ijhcs.2012.06.003) (이번에 원문 재확인 안 함)
- (고전, 2013) 지각된 시각 복잡도와 색채감으로 첫인상 미감을 예측할 수 있고, 선호하는 정도는 연령·문화권에 따라 다르다 — [Reinecke et al., CHI 2013](https://dl.acm.org/doi/10.1145/2470654.2481281) (이번에 원문 재확인 안 함)

### Inferences
- 첫 화면은 "익숙한 배치 + 요소 적게 + 한 곳에 시선"이 근거와 맞는다. 프로젝트의 "무채색 + 포인트 1색, 글 적게" 방향과 일치한다.
- 미감은 사용성 문제를 가릴 수 있으므로, 예쁘다는 평가를 사용성 검증으로 대체하면 안 된다(과제 성공률로 따로 확인).

### Gaps
- 2023~2026년에 "시각 복잡도 → 첫인상"을 직접 다시 측정한 연구는 이번 검색에서 찾지 못했다. 고전 연구(2006~2013)에 기대야 한다.
- 한국 대학생 대상 미감 선호 연구는 찾지 못했다.

## 2. 화면 글 읽기: 글자 크기, 줄 길이, 줄 간격, 한글(CJK), 숫자

### Takeaway
큰 글자(본문 16px 이상)가 읽기를 돕는다는 근거는 있으나 최신(2023~) 스마트폰 연구는 드물다. 한글은 `word-break: keep-all`, 넉넉한 줄 간격(약 1.6~1.75)이 실무 표준이며, 학점·학기 숫자는 고정폭 숫자(tabular figures)로 정렬하는 것이 맞다.

### Cited Findings
- (고전, 2016) 104명 시선추적: 글자가 커질수록 평균 고정 시간이 줄었고 22pt까지 계속 개선됐다. 18~26pt 사이에 최적점이 있을 수 있다. 줄 간격은 이해도에 영향을 줬고, 0.8과 1.8 같은 극단값은 불리했다 — [Rello et al., CHI 2016 "Make It Big!"](https://pielot.org/pubs/Rello2016-Fontsize.pdf)
- 이 연구에서 글자 크기와 줄 길이가 함께 바뀌어 효과가 섞여 있다. "50~75자" 규칙은 업체 블로그 수준의 2차 출처다(약한 근거) — [UXPin 2026](https://www.uxpin.com/studio/blog/optimal-line-length-for-readability/)
- 50~70세 중국어 사용자 60명 스마트폰 연구: 글자 크기가 모든 상황에서 유의했다. 작은 크기의 한자에는 줄 사이 6~8px, 글자 사이 2~4px를 권장했다(CJK지만 고령층 대상) — [Springer HCII 2022](https://link.springer.com/chapter/10.1007/978-3-031-06050-2_26)
- 한글은 띄어쓰기로 단어를 나누지만 줄바꿈이 단어 중간에서 일어나는 경우가 많고 하이픈을 쓰지 않는다. 이 때문에 `keep-all` 같은 줄바꿈 제어가 중요하다 — [W3C Requirements for Hangul Text Layout (klreq)](https://www.w3.org/TR/klreq/?lang=en)
- 브라우저의 한글 조판 부족 부분(줄 간격, 줄바꿈 등)은 W3C 갭 분석에 정리돼 있다 — [W3C Korean Layout Gap Analysis 2023](https://www.w3.org/TR/2023/DNOTE-kore-gap-20230720/)
- 실무 사례: Apple 한국 App Store CSS는 한국어 본문에 line-height 약 1.75, letter-spacing 0, `word-break: keep-all`, 제목에 1.16~1.24를 쓴다 — [apple.com/kr 스타일시트](https://www.apple.com/kr/app-store/styles/main.built.css)
- WCAG 1.4.12 글자 간격: 사용자가 줄 높이 1.5배, 문단 간격 2배, 자간 0.12배, 어간 0.16배로 바꿔도 내용이 잘리지 않아야 한다(AA) — [WCAG 2.2](https://www.w3.org/TR/WCAG22/#text-spacing)
- WCAG 1.4.4/1.4.10: 200% 확대, 320 CSS px 폭에서 가로 스크롤 없이 읽혀야 한다(표·도표 같은 2차원 내용은 예외) — [WCAG 2.2](https://www.w3.org/TR/WCAG22/#reflow)

### Inferences
- 본문 16~17px, 한글 본문 line-height 1.6~1.75, 제목 1.2~1.3, `word-break: keep-all` + `overflow-wrap: anywhere`(긴 과목코드 대비)를 기본값으로 삼는 것이 근거와 실무에 맞다.
- 학점·학기 수 비교 열에는 `font-variant-numeric: tabular-nums`로 자릿수를 맞춘다(타이포그래피 관행. 이번에 이를 다룬 실증 연구는 확인 못 함).
- 데스크톱 본문 폭은 대략 한글 35~45자(영문 60~75자 상당)로 제한하는 것이 관행이나, 이는 약한 근거다.

### Gaps
- 한글의 글자 크기·줄 간격·줄 길이를 읽기 속도로 측정한 2023년 이후 연구는 찾지 못했다.
- tabular figures의 읽기·비교 효과를 측정한 실증 연구는 찾지 못했다(관행으로만 존재).

## 3. 색: 포인트 1색, 대비(WCAG 2.2와 APCA/WCAG 3 상태), 다크 모드

### Takeaway
법적·실무 기준은 여전히 WCAG 2.x 대비(본문 4.5:1, 큰 글자·UI 요소 3:1)다. APCA는 WCAG 3 초안에서 2023년에 빠졌고 WCAG 3 대비 알고리즘은 "미정"이다. 다크 모드는 개인차가 크고, 일반 시력에서는 밝은 화면이 대체로 유리하므로 기본은 라이트, 다크는 선택 제공이 맞다.

### Cited Findings
- 저대비 텍스트는 2026년 상위 100만 홈페이지의 83.9%에서 발견된 1위 오류다 — [WebAIM Million 2026](https://webaim.org/projects/million/)
- WCAG 2.2 대비 기준: 1.4.3 본문 4.5:1, 큰 글자 3:1(AA), 1.4.11 UI 구성요소·그래픽 3:1(AA), 1.4.1 색만으로 정보를 전달하지 않기(A) — [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- WCAG 3는 아직 작업 초안(2025-09, 2026-03 갱신). 최종 요구사항은 초안과 다를 것이라고 W3C가 명시한다 — [W3C WCAG 3 Working Draft 2025-09](https://www.w3.org/TR/2025/WD-wcag-3.0-20250904), [WAI 2026-03 공지](https://www.w3.org/WAI/news/2026-03-03/wcag3)
- WCAG 3 대비 항목에는 "알고리즘 미정" 편집자 주가 있다. APCA는 2023년 실무그룹 지지를 얻지 못해 초안에서 빠졌다. 완성은 빨라야 2030년 무렵으로 추정된다(개인 전문가 의견) — [Adrian Roselli, WCAG3 Contrast as of April 2026](https://adrianroselli.com/2026/04/wcag3-contrast-as-of-april-2026.html)
- WCAG 3가 나와도 WCAG 2를 폐기하지 않는다 — [W3C WCAG 3 Introduction](https://www.w3.org/WAI/standards-guidelines/wcag/wcag3-intro)
- NN/g 문헌 검토: 일반 시력에서는 밝은 화면(positive polarity)이 대체로 유리하다. 낮 조명에서는 차이가 없었고, 백내장 등 일부 저시력 사용자에게는 다크 모드가 이로울 수 있다(2020, 고전) — [NN/g Dark Mode](https://www.nngroup.com/articles/dark-mode/)
- 2024 소규모 연구(n=30, 말레이시아 청년): 다크 모드에서 읽기 속도가 빨랐고 오류는 같았다(약한 근거) — [JHSMR](https://jhsmr.org/index.php/jhsmr/article/download/1095/1228)
- 2024 시각화 과제 연구: 어느 극성이 더 나은지는 개인마다 달랐고, 본인이 선호하는 모드와 늘 일치하지 않았다 — [arXiv 2409.10841](https://arxiv.org/abs/2409.10841v1)
- 고령층은 피로를 피하려 밝은 모드를, 젊은 층은 어두운 환경에서 미적 이유로 다크 모드를 선호한다는 2023 보고(2차 요약) — [위 검색 결과 요약: White Rose eprint](https://eprints.whiterose.ac.uk/id/eprint/231852/7/The%20dark%20side%20of%20the%20interface%20%20examining%20the%20influence%20of%20different%20background%20modes%20on%20cognitive%20performance.pdf)

### Inferences
- 포인트 1색은 "행동(주 버튼)·현재 선택"에만 쓰고, 상태(위험·주의)는 색 + 아이콘/글자로 함께 표시해야 1.4.1을 지킨다.
- 포인트 색이 흰 바탕 위 글자·버튼 바탕으로 쓰이면 4.5:1, 테두리·아이콘·그래프 막대면 3:1을 확인한다. APCA는 참고용으로만 쓰고 합격 기준으로 삼지 않는다.
- 대학생은 밤에 쓰는 경우가 많을 수 있으므로 `prefers-color-scheme`에 따른 다크 모드는 "있으면 좋음"이지만, 근거상 필수는 아니다.

### Gaps
- 대학생의 다크 모드 실제 사용률(2023~)에 대한 신뢰할 만한 1차 조사는 찾지 못했다.
- "포인트 1색" 자체의 효과를 측정한 연구는 찾지 못했다. 근거는 시각 복잡도·명료성 연구에서 간접적으로 나온다.

## 4. 모바일: 엄지 영역, 바텀 시트, 하단 고정 바, 터치 크기

### Takeaway
"화면 아래쪽이 엄지에 가장 쉽다"는 통념은 NN/g가 반박한다(가운데가 가장 누르기 쉽다). 고정 바는 항상 화면을 차지하므로 최소 높이로, 하나만 둔다. 터치 크기는 법적 최소 24×24 CSS px(WCAG 2.2 2.5.8), 실무 권장 44pt(Apple)·48dp(Material)다.

### Cited Findings
- NN/g(2023-06): 바텀 시트가 도달성을 높인다는 생각은 "대체로 틀렸다". 사람마다 쥐는 방식이 달라 아래쪽이 늘 쉬운 것은 아니며, 화면 가운데가 가장 누르기 쉽다 — [NN/g Bottom Sheets](https://www.nngroup.com/articles/bottom-sheet/)
- 같은 글: 바텀 시트는 짧은 작업·임시 정보에 쓰고 긴 내용이나 늘 필요한 정보에는 쓰지 않는다. 시스템 뒤로가기로 닫혀야 하고, 상단에 보이는 닫기 버튼을 둔다(손잡이만으로는 부족). 시트를 겹치지 않는다. 페이지 간 이동 흐름에 쓰지 않는다 — [NN/g Bottom Sheets](https://www.nngroup.com/articles/bottom-sheet/)
- Material: 긴 시트를 처음부터 전체 화면으로 열지 말 것(위쪽이 손에 닿지 않음). eBay: 긴 내용은 시트 대신 전체 모달로 — [Material bottom sheets](https://material.io/components/sheets-bottom), [eBay Playbook](https://playbook.ebay.com/design-system/components/bottom-sheet)
- NN/g sticky header: 고정 헤더는 화면을 영구히 차지하므로 모바일에서는 최대한 작게, 읽히는 글자와 누를 수 있는 크기만큼만. 스크롤 시 물러나는 "부분 고정"을 권장 — [NN/g Sticky Headers](https://www.nngroup.com/articles/sticky-headers/) (검색 요약으로 확인, 원문 전체는 미확인)
- Adobe XD 가이드: 모바일 고정 요소는 세로 100px 이하 권장. Better Ads Standard는 고정 광고를 화면 높이 30% 이하로 제한(광고 기준) — [Adobe XD fixed elements](https://xd.adobe.com/ideas/process/ui-design/best-practices-designing-fixed-elements), [CafeMedia 요약](https://cafemedia.com/best-practices-for-sticky-elements-in-ux-design/)
- 가로 모드나 확대 시 고정 영역이 화면 대부분을 차지할 수 있어, 미디어 쿼리로 고정을 해제하는 기법이 W3C에 있다 — [W3C Technique C34](https://www.w3.org/WAI/WCAG21/Techniques/css/C34)
- WCAG 2.2 2.4.11 Focus Not Obscured(AA): 포커스된 요소가 작성자 콘텐츠(예: 고정 바·쿠키 배너)에 완전히 가려지면 안 된다 — [W3C What's New in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- WCAG 2.2 2.5.8 Target Size(Minimum, AA): 24×24 CSS px 이상, 또는 간격·동일 기능 대체·문장 속 링크 예외 — [W3C What's New in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- Apple: 최소 44×44pt. Android/Material: 최소 48×48dp. WCAG 2.5.5(AAA)는 44×44 CSS px. 웹에서 1pt ≈ 1dp ≈ 1 CSS px로 봐도 무방 — [Apple design tips](https://developer.apple.com/design/tips), [Android Accessibility Help](https://support.google.com/accessibility/android/answer/7101858?hl=en-GB), [W3C Mobile A11y TF](https://www.w3.org/WAI/GL/mobile-a11y-tf/wiki/Proposed_SC_Target_Size)
- 아이콘 크기를 키우지 않고 패딩·가상 요소로 터치 영역을 넓힐 수 있다 — [Shopify dev](https://shopify.dev/docs/storefronts/themes/best-practices/performance/increase-tap-target-size)

### Inferences
- 390px 폭(높이 약 844px, 브라우저 UI 제외 시 실제 약 660~750px) 기준으로, 상단 헤더 48px + 하단 고정 바 64px만 둬도 화면의 15~17%가 고정된다. 고정 바는 하나만, 64px 이하, `env(safe-area-inset-bottom)` 반영이 적절하다(계산은 추정).
- 주 행동 버튼은 하단 고정이 반드시 더 쉽다는 근거는 약하다. 장점은 "항상 보인다"는 점이며, 그 대가는 화면 손실과 포커스 가림(2.4.11)이다. 결과 화면에서는 스크롤 끝에 일반 버튼 + 필요한 순간에만 고정 바가 균형점이다.
- 바텀 시트는 "과목 상세 보기" 같은 짧은 확인에만, 계획 비교 같은 긴 내용은 전체 화면으로.
- 모든 버튼·칩·체크박스는 44×44 이상을 목표로, 최소 24×24는 반드시 지킨다.

### Gaps
- 2023년 이후 엄지 도달 영역(thumb zone)을 실제로 측정한 동료심사 연구는 찾지 못했다. Hoober(2013) 등 고전 관찰 연구는 이번에 다시 확인하지 않았다.
- 하단 고정 CTA가 전환율·완료율에 주는 효과의 공개 실험 결과는 찾지 못했다.

## 5. 데이터 시각화: 3~5개 안 비교, 학기 타임라인, 범례, 색각이상 대응

### Takeaway
선택지가 5개 미만이면 "열 = 선택지, 행 = 속성"인 고정 비교표가 표준이며, 스크롤 시 선택지 이름이 따라오는 sticky 헤더가 비교 문제를 크게 줄인다. 휴대폰에서는 2개씩 비교하거나 카드로 바꾼다. 색은 반드시 글자·패턴과 함께 쓴다(남성 약 8%가 적록 색각이상).

### Cited Findings
- NN/g: 비교표는 열에 상품, 행에 속성. 미리 고른 고정 비교표는 5개 미만 소규모 선택에 적합하고, 사용자가 고르는 동적 비교표는 대규모 목록에 적합. 휴대폰에서는 2개 비교로 줄여야 할 수 있다(일부는 2차 요약) — [NN/g Comparison Tables](https://nngroup.com/articles/comparison-tables/), [NN/g 3 Rules video](https://www.nngroup.com/videos/ux-rules-comparison-tables/)
- Baymard 테스트: 선택지 이름(썸네일·가격)을 표 상단에 고정하는 "sticky column headings"가 스크롤 중 어느 열이 무엇인지 잃는 문제를 해결했다 — [Baymard comparison tools](https://baymard.com/blog/user-friendly-comparison-tools)
- Baymard: 비교표는 같은 값 행을 숨기거나 차이를 강조해 훑어보기 쉽게 해야 한다 — [Baymard guideline 2142](https://baymard.com/guidelines/2142-scanability-of-comparison-tables) (제목·요약 수준 확인)
- Sky UI: 고정 헤더 내용은 최소(이름 정도)로, 접히는 헤더 안에는 링크·버튼을 두지 않는다(접근성 처리 충돌). Contentsquare는 반대로 CTA를 고정하라고 권해 출처 간 충돌이 있다 — [Sky UI comparison table](https://sky-ui.cf.sky.com/components/comparison-table/usage), [Contentsquare](https://contentsquare.com/blog/product-comparison-ui-ux/)
- 색각이상 유병률: 유럽계 남성 약 8%, 여성 약 0.4%, 중국·일본계 남성 4~6.5% — [Birch, JOSA A 2012 (PubMed)](https://pubmed.ncbi.nlm.nih.gov/22472762/)
- 2025 메타분석(아동·청소년 선천성 색각이상): 남성 4.38%, 여성 0.64% — [Ophthalmology 2025 (PubMed)](https://pubmed.ncbi.nlm.nih.gov/40769301/)
- WCAG 1.4.1: 색만으로 정보를 전달하지 않는다. 1.4.11: 그래프 요소도 인접 색과 3:1 — [WCAG 2.2](https://www.w3.org/TR/WCAG22/#use-of-color)
- 1.4.10 Reflow는 표·도표처럼 2차원 배치가 필요한 내용은 가로 스크롤 예외를 둔다 — [WCAG 2.2](https://www.w3.org/TR/WCAG22/#reflow)

### Inferences
- 3~5개 학기 계획 비교: 데스크톱은 열 = 계획(최대 4~5), 행 = 졸업 학기·총 학점·위험도·학기별 부하 등. 같은 값 행은 "차이만 보기"로 접고, 계획 이름은 sticky. 휴대폰(390px)은 계획 카드를 가로로 넘기거나 "2개 고르기 비교"로 전환.
- 학기 타임라인(간트 비슷한 띠): 학기를 가로 칸, 과목을 블록으로 두되 색은 과목 종류(전공·교양 등) 구분에만 쓰고 블록 안에 글자 라벨을 직접 넣는다(범례 의존 줄이기). 범례가 필요하면 그래프 바로 위에 붙인다. 휴대폰에서는 가로 띠 대신 학기별 세로 목록이 1.4.10과 읽기에 더 안전하다.
- 위험·지연 표시는 빨강/초록 대비 대신 무채색 + 포인트 1색 + 아이콘/글자("지연 1학기")로.
- 색각이상 안전 팔레트(예: Okabe-Ito)는 실무에서 널리 쓰이나 이번 조사에서 1차 출처를 확인하지 못했다.

### Gaps
- 비교표 vs 카드 레이아웃을 직접 비교한 2023년 이후 동료심사 연구는 찾지 못했다. NN/g·Baymard 실무 연구가 주 근거다.
- 학기 계획·타임라인 시각화를 학생 대상으로 평가한 연구는 찾지 못했다.
- 범례 위치(직접 라벨 vs 범례)의 효과 연구는 이번에 확인하지 못했다.

## 6. 로딩·대기: 스켈레톤, 진행 표시, 응답 시간 기준

### Takeaway
반응 속도 기준은 0.1초(즉시)·1초(흐름 유지)·10초(주의 한계)의 고전 원칙과 웹 표준 INP 200ms 이하가 핵심이다. 스켈레톤이 스피너보다 낫다는 증거는 섞여 있고 작다. 몇 초 이상 걸리는 AI 응답에는 단계·진행률을 보여주는 쪽이 투명성 면에서 낫다.

### Cited Findings
- (고전, 1993/2014) 응답 시간 3단계: 0.1초는 즉시로 느낌, 1초는 생각 흐름 유지, 10초는 주의 유지 한계. 10초 넘으면 진행 표시 필요 — [NN/g Response Times: The 3 Important Limits](https://www.nngroup.com/articles/response-times-3-important-limits/) (이번에 원문 재확인 안 함)
- INP(상호작용 후 다음 화면 표시) 기준: 200ms 이하 좋음, 500ms 초과 나쁨, 75번째 백분위로 모바일·데스크톱 같은 기준 — [web.dev Core Web Vitals thresholds](https://web.dev/articles/defining-core-web-vitals-thresholds), [web.dev Optimize INP](https://web.dev/articles/optimize-inp)
- Viget 2017(n=136): 스켈레톤이 모든 지표에서 가장 나빴다(체감 대기 더 길게). 저자는 낯섦을 원인 후보로 들었다(고전·업체 연구) — [Viget](https://viget.com/articles/a-bone-to-pick-with-skeleton-screens)
- 반대 결과: 스켈레톤이 빈 화면·스피너보다 약간 짧게 느껴졌으나 표본이 작아 단정 불가 — [UX Collective](https://uxdesign.cc/what-you-should-know-about-skeleton-screens-a820c45a571a)
- Drexel 석사논문(2024, n=134): 7가지 조합 중 "반복 애니메이션 + 스켈레톤"이 체감 대기를 가장 줄였고, 퍼센트 진행 표시는 명확성·투명성을 높였다(약한 근거, 학위논문) — [Drexel thesis](https://researchdiscovery.drexel.edu/esploro/outputs/graduate/Investigating-the-effects-of-different-feedback/991021889414404721)
- 왼쪽→오른쪽 흐르는 스켈레톤이 깜빡이는 것보다 짧게 느껴졌다는 단일 소규모 결과(약한 근거) — [DEV Community 요약](https://dev.to/helloashish99/skeleton-screens-vs-spinners-perceived-load-time-1nlj)
- 대기 길이에 따라 표시 방식을 고르라는 실무 가이드(짧으면 지연 표시, 길면 확정 진행률) — [AWS Builder Center](https://builder.aws.com/content/3M2CqltW6KlyigfOOolCKaohj0D/stop-treating-a-spinner-as-a-default-design-loading-feedback-by-how-long-the-wait-is) (실무 의견, 연구 아님)

### Inferences
- 코드 계산(계획 생성)은 즉시(0.1~1초) 보여주고, AI 상담(/api/advise)은 수 초~십수 초 걸릴 수 있으므로 "결과 화면은 먼저, AI 해설은 자리(스켈레톤) + 단계 글자"로 분리하는 것이 근거와 맞다.
- 1초 미만 대기에는 아무 표시도 하지 않거나 300ms 지연 후 표시해 깜빡임을 피한다(실무 관행, 약한 근거).
- 10초 넘을 수 있으면 취소·재시도 버튼과 진행 단계를 보여준다.
- 로딩 애니메이션은 `prefers-reduced-motion`에서 멈춘다(WCAG 2.3.3은 AAA, 운영체제 설정 존중은 관행).

### Gaps
- NN/g의 2023년 이후 스켈레톤 관련 정량 연구는 찾지 못했다.
- 생성형 AI 응답 대기(스트리밍 vs 한 번에 표시)에 대한 동료심사 연구는 이번 범위에서 확인하지 못했다.

## 7. 접근성: WCAG 2.2 신규 기준, 유럽 접근성법(EAA), 흔한 실패

### Takeaway
WCAG 2.2(2023-10)는 9개 기준을 추가했고, 모바일 앱에 바로 영향 주는 것은 2.5.8 터치 크기, 2.4.11 포커스 가림, 3.3.7 중복 입력 금지, 2.5.7 드래그 대체다. 2026년에도 홈페이지의 95.9%가 자동 검사에서 실패하며, 오류 6종(대비·대체텍스트·폼 라벨·빈 링크·빈 버튼·언어 선언)이 대부분이다.

### Cited Findings
- WCAG 2.2 신규 9개: 2.4.11 Focus Not Obscured(Min, AA), 2.4.12(Enhanced, AAA), 2.4.13 Focus Appearance(AAA), 2.5.7 Dragging Movements(AA), 2.5.8 Target Size Min(AA), 3.2.6 Consistent Help(A), 3.3.7 Redundant Entry(A), 3.3.8 Accessible Authentication Min(AA), 3.3.9(Enhanced, AAA). 4.1.1 Parsing 삭제 — [W3C What's New in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- WebAIM Million 2026(2026-02 수집): 홈페이지 95.9%에서 WCAG 실패 감지(2025년 94.8%), 페이지당 평균 56.1개 오류(2025년 51) — [WebAIM Million](https://webaim.org/projects/million/)
- 상위 오류: 저대비 텍스트 83.9%, 이미지 대체텍스트 없음 53.1%, 폼 라벨 없음 51%, 빈 링크 46.3%, 빈 버튼 30.6%, 문서 언어 없음 13.5% — [WebAIM Million](https://webaim.org/projects/million/)
- ARIA를 쓴 페이지 평균 오류 59.1개, 안 쓴 페이지 42개. ARIA 사용은 1년에 약 27% 증가. 페이지 복잡도도 일부 원인 — [WebAIM Million](https://webaim.org/projects/million/)
- 유럽 접근성법(Directive 2019/882): 2025-06-28부터 소비자 대상 제품·서비스(전자상거래 등)에 적용. 조화 표준 EN 301 549 준수 시 적합 추정. 현재 인용판은 WCAG 2.1 AA를 포함하며 WCAG 2.2 AA 반영판은 관보 게재 후 적용 — [NDA Ireland EAA](https://nda.ie/accessibility/european-accessibility-act), [Deque EAA](https://www.deque.com/?p=42677), [HSF Kramer 2025-06](https://www.hsfkramer.com/ru/insights/2025-06/accessibility-directive-final-countdown-before-application-on-28-june-2025)
- 예외·유예: 2025-06-28 이전 수정되지 않은 보관 콘텐츠, 업체가 통제하지 않는 제3자 콘텐츠 등. 기존 계약·제품 관련 서비스는 2030년까지 유예(출처 간 세부 차이 있음) — [Global Policy Watch](https://www.globalpolicywatch.com/2025/06/european-accessibility-act-june-2025-deadline-has-arrived/), [Greenberg Traurig](https://www.gtlaw.com/ar/insights/2025/7/european-accessibility-act-compliance-what-businesses-in-the-eu-market-need-to-know)

### Inferences
- 한국 대학생 대상 무료 서비스는 EAA 직접 적용 가능성이 낮다(EU 소비자 대상 상업 서비스 기준). 그래도 WCAG 2.2 AA를 품질 기준으로 쓰는 것이 세계 공통 최소선이다. 한국은 KWCAG 2.2(WCAG 2.0/2.1 기반)가 있으나 이번 조사에서 확인하지 않았다.
- 이 앱의 우선 점검 목록: (1) 포인트 색·회색 보조 글자의 4.5:1, (2) 아이콘 전용 버튼의 이름(aria-label), (3) 입력·동의 체크박스 라벨, (4) `<html lang="ko">`, (5) 하단 고정 바가 포커스를 가리지 않는지(2.4.11, `scroll-padding-bottom`), (6) 터치 24px 최소/44px 목표, (7) 입력 단계 사이에 같은 정보를 다시 묻지 않기(3.3.7), (8) 드래그로 과목을 옮기는 기능이 있다면 버튼 대안(2.5.7).
- ARIA는 많이 쓸수록 오류가 늘어나는 경향이 있으므로 기본 HTML 요소(button, label, table)를 먼저 쓴다.

### Gaps
- EN 301 549의 WCAG 2.2 반영 개정판이 EU 관보에 게재됐는지(2026-12 기준)는 확인하지 못했다.
- 한국 KWCAG 최신 개정과 국내 법 적용 범위는 이번 범위 밖이라 확인하지 않았다.
- 모션: `prefers-reduced-motion` 사용률이나 학생 대상 모션 선호에 대한 최신 연구는 찾지 못했다.
