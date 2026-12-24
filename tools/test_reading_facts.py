"""Verse anchors, source links, and complete coverage for reading notes."""

import copy
import unittest
from pathlib import Path

from validate_reading_facts import validate_book_facts, validate_reading_facts

ROOT = Path(__file__).resolve().parent.parent


class ReadingFactsTest(unittest.TestCase):
    def setUp(self):
        self.book = {"book": 65, "chapters": 1}
        self.data = {"1": [
            {"verse": 3, "term": "믿음", "text": "공동체가 전해 받은 복음의 내용을 가리킵니다.", "sourceUrl": "https://biblehub.com/commentaries/jude/1-3.htm"},
            {"verse": 1, "term": "유다", "text": "자신을 야고보의 형제로 소개합니다.", "sourceUrl": "https://biblehub.com/commentaries/jude/1-1.htm"},
        ]}

    def test_preserves_multiple_notes_and_orders_by_verse(self):
        data = validate_book_facts(self.data, self.book, ROOT / "public/data/bible/kr")
        self.assertEqual([note["verse"] for note in data["65_1"]], [1, 3])

    def test_rejects_missing_chapters_and_empty_notes(self):
        for data in ({}, {"1": []}, {"1": self.data["1"], "2": self.data["1"]}):
            with self.subTest(data=data), self.assertRaises(ValueError):
                validate_book_facts(data, self.book, ROOT / "public/data/bible/kr")

    def test_rejects_bad_fields_anchors_sources_and_duplicates(self):
        for field, value in (("verse", 26), ("verse", True), ("text", " "), ("sourceUrl", "javascript:alert(1)"), ("sourceUrl", "https://user:secret@example.com")):
            data = copy.deepcopy(self.data)
            data["1"][0][field] = value
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                validate_book_facts(data, self.book, ROOT / "public/data/bible/kr")
        self.data["1"].append(self.data["1"][0])
        with self.assertRaises(ValueError):
            validate_book_facts(self.data, self.book, ROOT / "public/data/bible/kr")

    def test_rejects_omitted_verse(self):
        data = {str(c): [dict(self.data["1"][0], verse=1)] for c in range(1, 17)}
        data["9"][0]["verse"] = 44
        with self.assertRaises(ValueError):
            validate_book_facts(data, {"book": 41, "chapters": 16}, ROOT / "public/data/bible/kr")

    def test_all_production_books_and_chapters(self):
        data = validate_reading_facts(ROOT / "content/reading-facts", ROOT / "public/data/bible/kr")
        self.assertEqual(len(data), 1189)
        self.assertEqual({int(key.split("_")[0]) for key in data}, set(range(1, 67)))


if __name__ == "__main__":
    unittest.main()
