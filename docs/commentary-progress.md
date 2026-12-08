# 장별 해설 진행 상황

## 목표

- 구약 39권 929장에 장별 해설을 넣는다.
- 신약 27권 260장에 장별 해설을 넣는다.
- 권별로 본문을 대조하고 완성한 뒤 검증한다.
- 앞으로 작성할 장은 `summary`만 작성한다. 기존 장에서도 사용하지 않는 네 항목을 삭제했다.
- 화면의 ‘이 장의 해설’은 발행된 장별 요약을 본문 읽기 화면에 표시한다.

## 본문 읽기 화면

- ‘이 장의 해설’은 접기·펴기를 유지한다.
- ‘장별 요약’ 탭 버튼은 표시하지 않는다. 장별 요약 내용은 ‘요약 위치 표시’ 아래에 한 번만 표시한다. 역사 위치 데이터가 없는 장에서도 요약 내용을 표시한다.
- ‘시대 배경’, ‘사건·연표’, ‘인물 설명’, ‘관련 장절’ 장별 항목은 원본과 발행 데이터에서 삭제했다. 본문 읽기 화면에도 표시하지 않는다. 권별 개관의 시대 배경은 유지한다.
- 장별 요약이 있는 장에서는 위치 표시 아래의 별도 역사 시점 설명과 인물·사건 목록을 표시하지 않는다. 장별 요약이 없는 장에서는 기존 역사 해설을 표시한다.
- ‘핵심 구절과 선정 이유’는 본문 읽기 화면의 장별 요약에서 표시하지 않는다. 원본 데이터의 `keyVerses`는 유지한다.
- ‘근거 장절 및 참고자료’는 대부분 현재 장을 가리키지만, 다른 본문이나 대한성서공회 해설 자료를 함께 적은 장도 있다. 예를 들어 창세기 12장은 갈라디아서 3:8과 대한성서공회 창세기 해설을 포함한다. 이 항목은 현재 표시 상태를 유지한다.
- 표시 구현은 `src/components/ChapterView/ChapterView.tsx`, `src/components/HistoryTimeline/ChapterHistorySection.tsx`, `src/components/CommentarySheet/CommentarySheet.tsx`에 있다.

## 완료 범위

| 권 | 장별 요약 |
| --- | --- |
| 창세기 | 1–50장 완료 |
| 출애굽기 | 1–40장 완료 |
| 레위기 | 1–27장 완료 |
| 민수기 | 1–36장 완료 |
| 신명기 | 1–34장 완료 |
| 여호수아 | 1–24장 완료 |
| 사사기 | 1–21장 완료 |
| 룻기 | 1–4장 완료 |
| 사무엘상 | 1–31장 완료 |
| 사무엘하 | 1–24장 완료 |
| 열왕기상 | 1–22장 완료 |
| 열왕기하 | 1–25장 완료 |
| 역대상 | 1–29장 완료 |
| 역대하 | 1–36장 완료 |
| 에스라 | 1–10장 완료 |
| 느헤미야 | 1–13장 완료 |
| 에스더 | 1–10장 완료 |
| 욥기 | 1–42장 완료 |
| 시편 | 1–150편 완료 |
| 잠언 | 1–31장 완료 |
| 전도서 | 1–12장 완료 |
| 아가 | 1–8장 완료 |
| 이사야 | 1–66장 완료 |
| 신약 | 마태복음–야고보서 20권 222장 완료 |

현재 발행된 장별 해설은 967장이다. 구약 창세기–이사야 23권 745장과 신약 마태복음–야고보서 20권 222장이다. 다음 구약 권은 **예레미야**, 다음 신약 권은 **베드로전서**다.

## 파일 구조

- 원본: `content/commentaries/01_2.json`처럼 **책 번호 두 자리 + 장 번호**로 저장한다. 출애굽기 1장은 `content/commentaries/02_1.json`이다.
- 본문 대조: `public/data/bible/kr/2/1.json`처럼 **책 번호 + 장 번호** 경로에서 절을 확인한다.
- 성경 권 번호와 장 수: `tools/books_meta.py`.
- 검증 및 발행: `tools/validate_commentaries.py`. `npm run data:commentary`를 실행하면 `public/data/commentary/chapters/2_1.json`과 `public/data/commentary/index.json`이 갱신된다. 발행 파일도 변경 사항에 포함한다.
- 테스트: `tools/test_pipeline.py`의 `test_commentary_validation_all_66_books_and_chapters`는 창세기부터 이사야까지의 전 장이 있는지, 발행된 모든 장에 `summary`가 있는지, 핵심 구절이 실제 본문에 있는지, 원본과 발행 결과에 삭제한 네 항목이 없는지 확인한다.
- 표시 경로: `src/App.tsx` → `src/services/dataLoader.ts` → `src/components/ChapterView/ChapterView.tsx` → `src/components/CommentarySheet/CommentarySheet.tsx`.

## 작성 순서

1. 작업할 권의 장 수를 `tools/books_meta.py`에서 확인한다. 기존 원본 파일이 있으면 유지하면서 빠진 장만 작성한다.
2. 각 장의 `public/data/bible/kr/<책>/<장>.json`을 읽고 사건 순서와 핵심 구절을 확인한다. 인접 장도 확인해 앞뒤 연결을 잘못 설명하지 않도록 한다.
3. 기존 원본 JSON의 `summary` 구조를 따라 작성한다. 장별 파일은 `book`, `chapter`, `summary`만 넣는다.
4. `summary`에는 `reviewed`, `flow`, `statedFacts`, `interpretations`, `keyVerses`, `sources`가 필요하다. 화면에는 표시하지 않는 `keyVerses`도 현재 발행 도구가 요구한다. 각 핵심 구절에는 `book`, `chapter`, `verseStart`, `label`, `reason`을 넣는다.
5. 원본을 본문과 대조한 뒤 `reviewed: true`로 발행한다. `reviewed`가 없거나 `false`인 항목은 발행 도구가 제외한다. 본문에 없는 위치·연대·인물 관계를 단정하지 않는다.
6. 한 권을 마치면 아래 검증을 실행하고 결과와 미완료 범위를 보고한다. 다음 권은 새 작업 단위로 진행한다.

## 검증

```sh
npm run data:commentary
python3 -m unittest tools.test_pipeline -v
npm test
npm run build
```

전체 원본으로 발행 도구를 실행했고, 데이터 테스트 19개와 프런트엔드 테스트 64개, 빌드가 통과했다. 발행된 967장의 핵심 구절이 모두 로컬 개역개정 본문에 존재한다. 내용의 외부 성경 전문가 감수는 아직 받지 않았다.

## 주의 사항

- `AGENTS.md`의 콘텐츠 표현 규칙을 지킨다. 화면에 보이는 문장에 작성·검토 과정이나 불필요한 괄호 설명을 넣지 않는다. 판단 근거는 작업 보고에 적는다.
- `public/data/commentary/index.json`에 키가 없으면 `loadChapterCommentary`가 그 장의 파일을 불러오지 않는다. 원본만 추가하고 발행 명령을 빠뜨리지 않는다.
- 지도 자산 문서 2개의 삭제와 추적되지 않은 `AGENTS.md`는 해설 작업과 별개이므로 임의로 복구하거나 수정하지 않는다.
- 다음 권은 `summary`를 정확하게 작성한다. 장별 파일에 삭제한 네 항목을 다시 추가하지 않는다.
