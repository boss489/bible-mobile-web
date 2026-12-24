# 본문 읽기 설명

개역개정 본문의 어려운 표현·관습·지명·단위를 해당 절 아래에서 설명한다. 각 설명에는 근거 자료로 이동하는 출처 링크가 있다. 같은 장과 같은 절에 여러 설명을 표시할 수 있다.

## 데이터

- `content/reading-facts/1.json`부터 `66.json`까지 권별로 작성한다.
- 각 파일은 장 번호를 키로 사용하며, 값은 `verse`, `term`, `text`, `sourceUrl`을 가진 설명 배열이다.
- `public/data/reading-facts/index.json`은 읽기 화면에서 사용하는 생성 파일이다.
- `docs/reading-facts-research/`에는 권별 조사 출처와 검토 기록이 있다.
- [권별 수록 현황과 검증 결과](reading-facts-research.md)에서 전체 조사 결과를 확인한다.
- 장별 수록 현황은 `docs/chapter-resource-audit.md`에서 확인한다.

```json
{
  "1": [
    {
      "verse": 6,
      "term": "궁창",
      "text": "물 사이를 가르는 하늘의 펼쳐진 공간을 가리킨다.",
      "sourceUrl": "https://www.biblegateway.com/passage/?search=Genesis%201&version=NET"
    }
  ]
}
```

## 작성과 검증

로컬 개역개정 본문에서 표시할 절을 확인하고, 실제 읽은 외부 자료와 대조해 설명을 작성한다. 단순한 단어 일치로 인물이나 지명의 의미를 연결하지 않는다. 여러 의미가 있는 표현은 그 절의 문맥에 맞춰 풀이한다. 주석의 해석을 역사적 사실로 단정하지 않는다.

설명을 수정한 뒤 `npm run data:reading-facts`로 배포 데이터를 생성한다. 검증기는 66권과 각 장의 누락, 존재하지 않거나 생략된 절, 빈 설명, 같은 절의 중복 제목, HTTPS가 아닌 출처 주소를 거부한다. `npm run data:resources`는 같은 검증을 거쳐 장별 조사 보고서도 갱신한다.

## 대한성서공회 자료

2026-11-25 조사에서 대한성서공회 공개 사이트맵의 주소 1,769개 중 1,767개 페이지를 수집했다. 수집 자료는 `content/bskorea-resource-catalog.json`, 검색용 목록은 `content/bskorea-resource-index.json`에 있다. 확인하지 못한 2개 주소는 `docs/chapter-resource-audit.md`에 기록한다.

`docs/chapter-resource-audit.json`의 `resourceCandidates`는 본문과 자료 제목의 문자열 일치 후보다. 실제 설명으로 자동 배포하지 않는다. `readyFacts`는 권별 작성 파일에서 검증한 설명이다. 과거 `content/bskorea-inline-facts.json`을 본문 전체에 자동 연결하던 배포 방식은 권별 작성 데이터로 교체했다.
