# 이야기 따라 읽기

## 읽기 범위

창세기에서 사도행전까지 12시대를 따라 주요 본문 30곳을 읽는다. 신구약 중간기는 외부 역사로 연결한다. 각 시대의 제일 앞 구절이 중심 본문이며 뒤에 이어지는 구절은 같은 사건을 다른 책에서 살피거나 다음 장면으로 넘어가는 역할을 한다. 본문을 열거나 다음 구간으로 이동해도 완독으로 표시하지 않는다.

[생터성경사역원 소개](https://info.ahaja.org/content/about), [호주 사역원 안내](https://ahaja.com.au/home/), [출판사 책 소개](https://www.yes24.com/Product/Goods/106401246)에서 여러 책을 하나의 이야기로 읽고 역사적 배경을 함께 살피는 접근을 참고했다. 구간 구성과 설명은 이 앱의 연대표를 바탕으로 새로 작성했다.

## 자료와 연결 근거

`src/services/storyGuide.ts`에 읽을 순서와 설명을 둔다. 시대 순서와 기간, 구절 표기, 중간기 사건은 기존 `content/history/timeline.json`에서 생성한 자료를 사용한다. 29곳은 시대별 주요 구절, 인물·사건, 고난주간 특집에 있는 범위와 일치한다. 고린도전서 1장 10–13절은 고린도 교회의 분쟁을 직접 다룬 구간으로 추가했다. 개역개정 마가복음 15장 28절은 기존 본문의 생략 표시를 유지한다.

| 시대 | 본문과 근거 |
| --- | --- |
| 원역사·족장 | 창 1, 11, 12, 45, 46장. 연대가 정해지지 않은 구간은 창세기의 사건과 세대를 따른다. 야곱의 이동은 `event-jacob-egypt`에 연결된다. |
| 출애굽·정복과 사사 | 출 12, 19장과 삿 2장, 룻 4장. 룻 1장 1절은 사사 시대를 배경으로 밝힌다. 룻 4장 17절은 오벳과 다윗의 관계를 설명한다. |
| 통일왕국 | `event-nathan-rebuke`와 `item-david`. [시편 51편 표제](https://bible.usccb.org/bible/psalms/51)가 삼하 12장의 나단 방문을 언급한다. 표제를 집필 연대의 근거로 삼지 않는다. |
| 분열왕국·유다 단독왕국 | [역사서 개론](https://bible.usccb.org/bible/historicalintroduction/0)과 [열왕기 개론](https://bible.usccb.org/bible/1kings/0)의 남북 왕국 흐름을 따른다. 왕하 14장과 호 1장의 요아스의 아들 여로보암, 왕하 19장과 사 37장의 히스기야의 기도가 각각 연결점이다. |
| 포로·귀환 | `event-first-deportation`, `event-second-deportation`, `event-dry-bones`, `item-cyrus`. [다니엘서 개론](https://bible.usccb.org/bible/daniel/0)은 포로기의 이야기와 책의 형성 시기를 구별한다. [에스라서 개론](https://bible.usccb.org/bible/ezra/0)은 에스라와 느헤미야의 활동 순서에 관한 논의를 소개한다. |
| 신구약 중간기 | `external-alexander`, `external-maccabean`, `external-roman-conquest`의 연대와 사건명, `item-herod-great`의 통치 배경을 사용한다. |
| 예수님의 생애 | [복음서 개론](https://bible.usccb.org/bible/gospelsintroduction/0)과 특집 `pw-trials-crucifixion`. 막 15장과 요 19장은 십자가 사건의 병행 기록이며, 눅 24장의 증인 이야기는 사도행전으로 이어진다. |
| 초대교회 | `item-second-journey`와 `epistle-46`. [고린도전서 개론](https://bible.usccb.org/bible/1corinthians/0)은 행 18장의 체류 이후 에베소에서 편지를 쓴 배경을 설명한다. 편지의 정확한 작성 연도는 표시하지 않는다. |

## 상태와 검증

- `bible_web_v1:chronology`에 선택한 시대, 구절, 보기 방식, 연대표 대상을 저장한다. 일반 읽기 위치와 개인 기록은 기존 저장 방식을 유지한다.
- 같은 세션에서 연대표로 복귀하면 선택 항목, 확대 수준, 보기 범위, 스크롤을 복원한다. 새로고침 후에는 시대 또는 특집과 보기 방식을 다시 연다.
- `npm run test -- src/__tests__/storyGuide.test.tsx`로 두 번역본의 구간, 중간기, 본문 이동, 보기 복원, 손상된 저장값 처리를 확인한다.
