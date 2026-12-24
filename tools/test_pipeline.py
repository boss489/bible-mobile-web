"""변환 및 해설 검증 파이프라인 단위 테스트."""

from __future__ import annotations

import copy
import json
import pathlib
import sys
import unittest

TOOLS_DIR = pathlib.Path(__file__).resolve().parent
PROJECT_ROOT = TOOLS_DIR.parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from convert_lfa import parse_lfa_archive  # noqa: E402


class ConvertLfaPipelineTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.kr_path = pathlib.Path("/Users/lotte/Downloads/kornkrv.lfa")
        cls.en_path = pathlib.Path("/Users/lotte/Downloads/engNIV.lfa")
        cls.patches = json.loads(
            (PROJECT_ROOT / "patches" / "kornkrv-fixes.json").read_text(encoding="utf-8")
        )
        cls.kr_data, cls.kr_stats = parse_lfa_archive(
            cls.kr_path, "kr", patches=cls.patches, normalize_fullwidth_colon=False
        )
        cls.en_data, cls.en_stats = parse_lfa_archive(
            cls.en_path, "en", patches=None, normalize_fullwidth_colon=True
        )

    def test_total_books_and_chapters(self) -> None:
        self.assertEqual(self.kr_stats.chapter_files, 1189)
        self.assertEqual(self.en_stats.chapter_files, 1189)
        self.assertEqual(self.kr_stats.replacement_chars, 0)
        self.assertEqual(self.en_stats.replacement_chars, 0)

    def test_kornkrv_patches_prevent_overwrite_and_split_isaiah_40_16(self) -> None:
        # 1. 창세기 29:28 & 29:29 모두 보존
        gen29 = {v["verse"]: v["text"] for v in self.kr_data[(1, 29)]["verses"]}
        self.assertTrue(gen29[28].startswith("야곱이 그대로 하여"))
        self.assertTrue(gen29[29].startswith("라반이 또 그의 여종 빌하를"))

        # 2. 출애굽기 40:7 보존 및 40:17 복원
        exo40 = {v["verse"]: v["text"] for v in self.kr_data[(2, 40)]["verses"]}
        self.assertTrue(exo40[7].startswith("또 물두멍을 회막과 제단 사이에 놓고"))
        self.assertTrue(exo40[17].startswith("둘째 해 첫째 달"))

        # 3. 다니엘 3:9 보존 및 3:19 복원
        dan3 = {v["verse"]: v["text"] for v in self.kr_data[(27, 3)]["verses"]}
        self.assertIn("왕이여 만수무강 하옵소서", dan3[9])
        self.assertTrue(dan3[19].startswith("느부갓네살이 분이 가득하여"))

        # 4. 이사야 40:15-16 분리
        isa40 = {v["verse"]: v["text"] for v in self.kr_data[(23, 40)]["verses"]}
        self.assertFalse("16" in isa40[15])
        self.assertTrue(isa40[16].startswith("레바논은 땔감에도 부족하겠고"))

        # 5. 에스겔 16:63 원본 누락 메타데이터 기록
        self.assertEqual(self.kr_data[(26, 16)]["missingVerses"], [63])

    def test_niv_fullwidth_colon_normalized(self) -> None:
        gen1 = {v["verse"]: v["text"] for v in self.en_data[(1, 1)]["verses"]}
        self.assertNotIn("：", gen1[11])
        self.assertIn("vegetation: seed-bearing", gen1[11])
        self.assertEqual(self.en_stats.fullwidth_colons_normalized, 2657)

    def test_verified_korean_text_corrections(self) -> None:
        exo35 = self.kr_data[(2, 35)]["verses"][6]["text"]
        peter2 = self.kr_data[(60, 2)]["verses"][6]["text"]
        peter3 = self.kr_data[(60, 3)]["verses"][6]["text"]
        self.assertIn("해달의 가죽", exo35)
        self.assertTrue(peter2.endswith("머릿돌이 되고"))
        self.assertTrue(peter3.endswith("이는 너희 기도가 막히지 아니하게 하려 함이라"))
        self.assertNotIn("또는 그 아내를", peter3)
        matthew19 = self.kr_data[(40, 19)]["verses"][28]["text"]
        self.assertTrue(matthew19.endswith("또 영생을 상속하리라"))
        self.assertEqual(sum("대조 출처" in fix for fix in self.kr_stats.applied_fixes), 4)

    def test_text_patch_rejects_unexpected_source_text(self) -> None:
        patches = copy.deepcopy(self.patches)
        patches["textFixes"][0]["expectedText"] = "다른 원문"
        with self.assertRaisesRegex(ValueError, "본문 패치 검증 불일치"):
            parse_lfa_archive(self.kr_path, "kr", patches=patches)

    def test_omitted_verses_marked(self) -> None:
        acts8 = {v["verse"]: v for v in self.kr_data[(44, 8)]["verses"]}
        self.assertTrue(acts8[37]["isOmitted"])
        self.assertEqual(len(self.kr_stats.omitted_verses), 14)

    def test_commentary_validation_all_66_books_and_chapters(self) -> None:
        from validate_commentaries import (
            validate_book_overviews,
            validate_chapter_commentaries,
            validate_maps,
        )
        from books_meta import BOOKS_META

        maps = validate_maps(PROJECT_ROOT / "content" / "maps-meta.json")
        self.assertGreaterEqual(len(maps), 6)
        overviews = validate_book_overviews(
            PROJECT_ROOT / "content" / "book-overviews", set(maps.keys())
        )
        self.assertEqual(len(overviews), 66)
        chapters, keys = validate_chapter_commentaries(PROJECT_ROOT / "content" / "commentaries")
        self.assertEqual(len(chapters), 1189)
        for book in BOOKS_META:
            for chapter in range(1, book["chapters"] + 1):
                key = f"{book['book']}_{chapter}"
                self.assertIn(key, keys)
        for key, chapter in chapters.items():
            self.assertEqual(set(chapter), {"book", "chapter", "summary"}, key)
            source = PROJECT_ROOT / "content" / "commentaries" / f"{int(chapter['book']):02}_{chapter['chapter']}.json"
            self.assertEqual(set(json.loads(source.read_text(encoding="utf-8"))), {"book", "chapter", "summary"}, key)
            self.assertEqual(set(chapter["summary"]), {"reviewed", "flow", "statedFacts", "interpretations", "keyVerses", "sources"}, key)
            self.assertTrue(chapter.get("summary", {}).get("reviewed"), f"{key}: summary")
            for ref in chapter["summary"]["keyVerses"]:
                verses = {verse["verse"] for verse in self.kr_data[(ref["book"], ref["chapter"])]["verses"]}
                self.assertIn(ref["verseStart"], verses, f"{key}: {ref['label']}")
                if "verseEnd" in ref:
                    self.assertIn(ref["verseEnd"], verses, f"{key}: {ref['label']}")
        self.assertIn("44_8", keys)


if __name__ == "__main__":
    unittest.main()
