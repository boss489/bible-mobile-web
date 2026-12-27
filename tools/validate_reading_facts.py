"""Validate curated verse notes and bundle them for the reading view."""

from __future__ import annotations

import json
from pathlib import Path
from urllib.parse import urlsplit

from books_meta import BOOKS_META

ROOT = Path(__file__).resolve().parent.parent


def validate_book_facts(data: dict, book: dict, bible_dir: Path) -> dict:
    number = book["book"]
    expected = {str(chapter) for chapter in range(1, book["chapters"] + 1)}
    if not isinstance(data, dict) or set(data) != expected:
        raise ValueError(f"{number}: 모든 장의 설명이 필요합니다.")
    result = {}
    for chapter in range(1, book["chapters"] + 1):
        notes = data[str(chapter)]
        key = f"{number}_{chapter}"
        if not isinstance(notes, list) or not notes:
            raise ValueError(f"{key}: 설명 배열이 비어 있습니다.")
        text = json.loads((bible_dir / str(number) / f"{chapter}.json").read_text(encoding="utf-8"))
        verses = {v["verse"]: v["text"] for v in text["verses"] if not v.get("isOmitted")}
        seen = set()
        for note in notes:
            if not isinstance(note, dict) or set(note) - {"anchor"} != {"verse", "term", "text", "sourceUrl"}:
                raise ValueError(f"{key}: 설명 필드가 올바르지 않습니다.")
            if type(note["verse"]) is not int or note["verse"] not in verses:
                raise ValueError(f"{key}: 본문에 없는 절입니다: {note['verse']}")
            for field in ("term", "text", "sourceUrl"):
                if not isinstance(note[field], str) or not note[field].strip() or note[field] != note[field].strip():
                    raise ValueError(f"{key}: {field} 값이 올바르지 않습니다.")
            anchor_text = note.get("anchor", note["term"])
            if not isinstance(anchor_text, str) or not anchor_text.strip() or anchor_text != anchor_text.strip() or anchor_text not in verses[note["verse"]]:
                raise ValueError(f"{key}: 각주를 연결할 본문 표현이 없습니다: {anchor_text}")
            source = urlsplit(note["sourceUrl"])
            if source.scheme != "https" or not source.hostname or source.username or source.password:
                raise ValueError(f"{key}: HTTPS 출처 주소가 필요합니다.")
            anchor = (note["verse"], note["term"])
            if anchor in seen:
                raise ValueError(f"{key}: 같은 절에 중복된 설명 제목입니다: {anchor}")
            seen.add(anchor)
        result[key] = sorted(notes, key=lambda note: note["verse"])
    return result


def validate_reading_facts(facts_dir: Path, bible_dir: Path) -> dict:
    expected = {f"{book['book']}.json" for book in BOOKS_META}
    if {path.name for path in facts_dir.glob("*.json")} != expected:
        raise ValueError("읽기 설명은 1.json부터 66.json까지 모두 필요합니다.")
    result = {}
    for book in BOOKS_META:
        data = json.loads((facts_dir / f"{book['book']}.json").read_text(encoding="utf-8"))
        result.update(validate_book_facts(data, book, bible_dir))
    return result


if __name__ == "__main__":
    facts = validate_reading_facts(ROOT / "content/reading-facts", ROOT / "public/data/bible/kr")
    output = ROOT / "public/data/reading-facts/index.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(facts, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"books=66 chapters={len(facts)} notes={sum(map(len, facts.values()))}")
