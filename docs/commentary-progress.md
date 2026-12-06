# 장별 해설 진행 상황

## 목표

- 구약 39권 929장에 장별 해설을 넣는다.
- 권별로 본문을 대조하고 완성한 뒤 검증한다.
- 기존 해설과 같은 다섯 항목을 각 장에 작성한다: `summary`, `background`, `mapTimeline`, `characters`, `relatedPassages`.
- 화면의 ‘이 장의 해설’은 발행된 장별 요약을 본문 읽기 화면에 표시한다.

## 본문 읽기 화면

- ‘이 장의 해설’은 접기·펴기를 유지한다.
- ‘장별 요약’ 탭 버튼은 표시하지 않는다. 장별 요약 내용은 ‘요약 위치 표시’ 아래에 한 번만 표시한다. 역사 위치 데이터가 없는 장에서도 요약 내용을 표시한다.
- ‘시대 배경’, ‘사건·연표’, ‘인물 설명’, ‘관련 장절’ 탭과 해당 내용은 본문 읽기 화면에서 표시하지 않는다. 원본 데이터의 다섯 항목은 이후 해설 작업을 위해 유지한다.
- 장별 요약이 있는 장에서는 위치 표시 아래의 별도 역사 시점 설명과 인물·사건 목록을 표시하지 않는다. 장별 요약이 없는 장에서는 기존 역사 해설을 표시한다.
- ‘핵심 구절과 선정 이유’는 본문 읽기 화면의 장별 요약에서 표시하지 않는다. 원본 데이터의 `keyVerses`는 유지한다.
- ‘근거 장절 및 참고자료’는 대부분 현재 장을 가리키지만, 다른 본문이나 대한성서공회 해설 자료를 함께 적은 장도 있다. 예를 들어 창세기 12장은 갈라디아서 3:8과 대한성서공회 창세기 해설을 포함한다. 이 항목은 현재 표시 상태를 유지한다.
- 표시 구현은 `src/components/ChapterView/ChapterView.tsx`, `src/components/HistoryTimeline/ChapterHistorySection.tsx`, `src/components/CommentarySheet/CommentarySheet.tsx`에 있다. 관련 프런트엔드 테스트 18개와 빌드가 통과했다.

## 완료 범위

| 권 | 상태 | 비고 |
| --- | --- | --- |
| 창세기 1–50장 | 완료 | 2–11장, 13–50장 신규 작성. 기존 1장에 인물 설명 추가. 기존 12장 유지. 모든 장에 다섯 항목이 있다. |
| 출애굽기 1–40장 | 완료 | 기존 14장을 유지하고 나머지 39장을 작성했다. 모든 장에 다섯 항목이 있다. |
| 레위기 1–27장 | 완료 | 전 장을 신규 작성했다. 모든 장에 다섯 항목이 있다. |
| 민수기 1–36장 | 완료 | 전 장을 신규 작성했다. 모든 장에 다섯 항목이 있다. |
| 신명기 1–34장 | 완료 | 전 장을 신규 작성했다. 모든 장에 다섯 항목이 있다. |
| 여호수아 1–24장 | 완료 | 전 장을 신규 작성했다. 모든 장에 다섯 항목이 있다. |
| 사사기 1–21장 | 완료 | 전 장을 신규 작성했다. 모든 장에 다섯 항목이 있다. |
| 룻기 1–4장 | 완료 | 전 장을 신규 작성했다. 모든 장에 다섯 항목이 있다. |
| 시편 23장 | 기존 데이터 | 시편의 나머지 장은 아직 작성하지 않았다. |
| 신약 4장 | 기존 데이터 | 마태복음 2장, 요한복음 1장, 사도행전 8·16장. 이번 구약 작업 범위 밖이다. |

현재 발행된 장별 해설은 241장이다. 창세기 50장, 출애굽기 40장, 레위기 27장, 민수기 36장, 신명기 34장, 여호수아 24장, 사사기 21장, 룻기 4장, 시편 1장, 신약 4장이다. 다음 권은 **사무엘상**이다.

## 파일 구조

- 원본: `content/commentaries/01_2.json`처럼 **책 번호 두 자리 + 장 번호**로 저장한다. 출애굽기 1장은 `content/commentaries/02_1.json`이다.
- 본문 대조: `public/data/bible/kr/2/1.json`처럼 **책 번호 + 장 번호** 경로에서 절을 확인한다.
- 성경 권 번호와 장 수: `tools/books_meta.py`.
- 검증 및 발행: `tools/validate_commentaries.py`. `npm run data:commentary`를 실행하면 `public/data/commentary/chapters/2_1.json`과 `public/data/commentary/index.json`이 갱신된다. 발행 파일도 변경 사항에 포함한다.
- 테스트: `tools/test_pipeline.py`의 `test_commentary_validation_all_66_books_and_chapters`가 창세기부터 룻기까지 전 장의 다섯 항목과 핵심·관련 구절의 실제 존재 여부를 확인한다. 권을 완성할 때 해당 권의 전 장 검사도 추가한다.
- 표시 경로: `src/App.tsx` → `src/services/dataLoader.ts` → `src/components/ChapterView/ChapterView.tsx` → `src/components/CommentarySheet/CommentarySheet.tsx`.

## 작성 순서

1. 작업할 권의 장 수를 `tools/books_meta.py`에서 확인한다. 기존 원본 파일이 있으면 유지하면서 빠진 장만 작성한다.
2. 각 장의 `public/data/bible/kr/<책>/<장>.json`을 읽고 사건 순서, 인물, 핵심 구절을 확인한다. 인접 장도 확인해 앞뒤 연결을 잘못 설명하지 않도록 한다.
3. 기존 `content/commentaries/01_12.json`, `content/commentaries/02_14.json`의 구조를 따라 원본 JSON을 작성한다. 다섯 항목을 모두 넣는다. 사건·연표에 근거 없는 지도를 붙이지 않는다.
4. `summary`에는 `reviewed`, `flow`, `statedFacts`, `interpretations`, `keyVerses`, `sources`가 필요하다. 핵심 구절에는 `book`, `chapter`, `verseStart`, `label`, `reason`을 넣는다.
5. `background`에는 `reviewed`, `statedFacts`, `interpretations`, `sources`를 넣는다. `mapTimeline`에는 `reviewed`, `events`, `sources`를 넣는다. 각 사건의 `step`, `description`을 적고 본문에서 확인한 절 범위를 `verseRef`로 적는다.
6. `characters`에는 `reviewed`, `items`, `sources`를 넣는다. 인물마다 `name`, `role`, `relationships`, `actionsInChapter`를 구체적으로 적는다. 동명이인은 `disambiguation`으로 구별한다.
7. `relatedPassages`에는 `reviewed`, `items`를 넣는다. 각 항목의 `book`, `chapter`, `verseStart`, `label`, `connectionType`, `reason`을 실제 연결에 맞게 적는다. 관련 장절은 해당 장에 실제 존재하는 절인지 확인한다.
8. 원본을 본문과 대조한 뒤 `reviewed: true`로 발행한다. `reviewed`가 없거나 `false`인 항목은 발행 도구가 제외한다. 본문에 없는 위치·연대·인물 관계를 단정하지 않는다.
9. 한 권을 마치면 아래 검증을 실행하고 결과와 미완료 범위를 보고한다. 다음 권은 새 작업 단위로 진행한다.

## 검증

```sh
npm run data:commentary
python3 -m unittest tools.test_pipeline -v
npm test
npm run build
```

룻기까지 작업 완료 후 이 네 명령이 모두 통과했다. 파이프라인 테스트 5개와 프런트엔드 테스트 62개가 통과했다. 창세기부터 룻기까지 전 장의 핵심·관련 구절이 로컬 개역개정 본문에 존재하는지도 확인했다. 내용의 외부 성경 전문가 감수는 아직 받지 않았다.

## 주의 사항

- `AGENTS.md`의 콘텐츠 표현 규칙을 지킨다. 화면에 보이는 문장에 작성·검토 과정이나 불필요한 괄호 설명을 넣지 않는다. 판단 근거는 작업 보고에 적는다.
- `public/data/commentary/index.json`에 키가 없으면 `loadChapterCommentary`가 그 장의 파일을 불러오지 않는다. 원본만 추가하고 발행 명령을 빠뜨리지 않는다.
- 기존 작업 트리에 지도 자산 문서 2개의 삭제와 추적되지 않은 `AGENTS.md`가 있다. 이번 해설 작업과 별개이므로 임의로 복구하거나 수정하지 않는다.
- 창세기 해설은 기본 항목을 모두 채웠지만 장마다 사건과 인물 수가 다르다. 다음 권에서도 근거 없는 항목을 억지로 늘리지 말고 각 항목의 내용을 정확하게 작성한다.
