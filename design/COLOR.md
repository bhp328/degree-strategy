# Degree Strategy 색상 시스템 (cool-neutral, 거의 무채색)

기준일 2026-12-05. 따뜻한 색(크림·주황·테라코타·앰버)은 쓰지 않는다.

## 1. 조사 요약
- 좋은 시스템은 회색을 "용도별 단계"로 쓴다. Geist·Radix는 1-2 배경, 3-5 컴포넌트 배경, 6-8 테두리, 9-10 솔리드, 11-12 글자로 역할이 정해져 있다.
- 회색은 순수 회색이 아니라 푸른 기가 살짝 있다(Radix slate, Toss grey `#f2f4f6~#191f28`, Linear 청회색). 채도 있는 색은 accent 하나뿐이다.
- 글자는 3단계(primary/secondary/tertiary)로 위계를 만든다. Linear는 base·accent·contrast 3변수에서 테마 전체를 만든다.

출처: Geist https://vercel.com/geist/colors · Radix https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale (hex: https://raw.githubusercontent.com/radix-ui/colors/main/src/light.ts, dark.ts) · Toss https://tossmini-docs.toss.im/tds-mobile/foundation/colors/ · Linear https://linear.app/now/how-we-redesigned-the-linear-ui (3변수 분석은 비공식: https://www.thedjpetersen.com/llm-thoughts/linear-theme/) · Stripe https://docs.stripe.com/stripe-apps/design (색 제한 원칙만 확인)
- 확인 못 한 것: Apple HIG(https://developer.apple.com/design/human-interface-guidelines/color)는 본문이 수집되지 않았고, Notion은 공식 색 문서를 찾지 못했다. 이 팔레트에는 반영하지 않았다.

## 2. 추천 팔레트 (Radix slate + indigo 기반, 라이트)
```css
:root {
  --bg: #ffffff;  --bg-sub: #f9f9fb;  --surface: #ffffff; /* 카드는 border로 구분 */
  /* 회색 10단계 (slate) */
  --gray-1: #f9f9fb; --gray-2: #f0f0f3; --gray-3: #e8e8ec; --gray-4: #e0e1e6;
  --gray-5: #d9d9e0; --gray-6: #cdced6; --gray-7: #b9bbc6; --gray-8: #8b8d98;
  --gray-9: #60646c; --gray-10: #1c2024;
  --text: #1c2024;  --text-2: #60646c;  --text-3: #6b6f78; /* slate10 #80838d보다 어둡게: 4.5:1 확보 */
  --border: #d9d9e0;  --border-strong: #8b8d98; /* 입력창 */
  /* accent: indigo, 유일한 색 */
  --accent: #3e63dd;  --accent-hover: #3358d4;
  --accent-subtle: #edf2fe;  /* 선택된 행, 칩 */
  --accent-text: #3a5bc7;    /* 링크, 강조 글자 */
  --danger: #ce2c31;  --danger-subtle: #feebec;
  --success: #218358;        /* 글자·아이콘만, 배경 금지 */
  --focus-ring: 0 0 0 2px #fff, 0 0 0 4px #3e63dd;
}
```
accent는 채도 높은 보라(Linear #5E6AD2 계열) 대신 청색 쪽 indigo(hue 약 260)를 쓴다. 그라데이션 금지.

## 3. 대비 비율 (WCAG 2.x, 직접 계산)
| 조합 | 비율 | 판정 |
|---|---|---|
| text / bg, bg-sub | 16.4, 15.6 | AAA |
| text-2 / bg, bg-sub, gray-2 | 5.9, 5.7, 5.2 | AA |
| text-3 / bg, bg-sub | 5.0, 4.8 | AA (12px 이상에서만) |
| 흰 글자 / accent, accent-hover | 5.2, 6.0 | AA |
| accent-text / bg, accent-subtle | 6.0, 5.4 | AA |
| danger / bg, danger-subtle | 5.2, 4.5 | AA |
| success / bg | 4.7 | AA (subtle 배경 위는 4.2라 금지) |
| border / bg | 1.4 | 장식용. 입력창은 border-strong 3.3 (UI 3:1 통과) |
- gray-8 `#8b8d98`은 글자로 쓰지 않는다(3.3).

## 4. 경고 표현 (앰버 없이)
- 경고: `--danger-subtle` 배경 + `--danger` 글자 + 아이콘(!) 또는 "주의" 라벨. 색만으로 구분하지 않는다.
- 약한 주의(예: 선수과목 미확인): 흰 배경 + 1px `--text` 검정 테두리 + 아이콘. 색 없이 형태로 구분한다.
- 완료: 초록 글자와 체크 아이콘만. 배경은 채우지 않는다.

## 5. 사용 규칙
- accent는 화면당 3곳 이내: (1) 주 버튼 1개, (2) 선택/현재 상태 1종(accent-subtle + accent-text), (3) 링크·포커스 링.
- 채운 accent 버튼은 한 화면에 1개. 나머지 버튼은 `--border-strong` 테두리 또는 글자만.
- 빨강은 오류·충돌·졸업 요건 미충족에만 쓴다. 장식 금지.
- 카드는 그림자 대신 1px `--border`. 배경 단차는 bg → bg-sub 한 단계만.
- 진행 막대·차트는 gray-9 채움 + gray-3 바탕, 강조 1개만 accent. 범례 색을 늘리지 않는다.
- 컴포넌트에서 hex 직접 사용 금지. 변수만 쓴다.

## 6. 다크 모드 (선택, Radix slateDark·indigoDark 값)
```css
[data-theme="dark"] {
  --bg: #111113; --bg-sub: #18191b; --surface: #18191b;
  --gray-1: #18191b; --gray-2: #212225; --gray-3: #272a2d; --gray-4: #2e3135; --gray-5: #363a3f;
  --gray-6: #43484e; --gray-7: #5a6169; --gray-8: #696e77; --gray-9: #b0b4ba; --gray-10: #edeef0;
  --text: #edeef0; --text-2: #b0b4ba; --text-3: #8b8f97;
  --border: #363a3f; --border-strong: #696e77;
  --accent: #3e63dd; --accent-hover: #5472e4; --accent-subtle: #182449; --accent-text: #9eb1ff;
  --danger: #ff9592; --danger-subtle: #3b1219; --success: #3dd68c;
  --focus-ring: 0 0 0 2px #111113, 0 0 0 4px #9eb1ff;
}
```
다크 대비: text 16.3, text-2 9.1, text-3 5.8, accent-text 9.2, danger 9.0, success 10.1, 흰 글자/accent 5.2.
