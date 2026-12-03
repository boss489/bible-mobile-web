"""통합 성경 역사 연대표 데이터 검증·빌드 파이프라인 단위 테스트."""

from __future__ import annotations

import copy
import json
import pathlib
import sys
import tempfile
import unittest

TOOLS_DIR = pathlib.Path(__file__).resolve().parent
PROJECT_ROOT = TOOLS_DIR.parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from validate_history_data import validate_and_compile_history_data  # noqa: E402
from validate_study_data import load_max_verses_lookup, validate_sources  # noqa: E402


class HistoryDataPipelineTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.manifest_path = PROJECT_ROOT / "public" / "data" / "bible" / "manifest.json"
        cls.max_verses = load_max_verses_lookup(cls.manifest_path)
        cls.sources = validate_sources(PROJECT_ROOT / "content" / "sources.json")
        cls.history_path = PROJECT_ROOT / "content" / "history" / "timeline.json"

    def test_validates_production_history_dataset_and_required_coverage(self) -> None:
        compiled = validate_and_compile_history_data(
            self.history_path, self.sources, self.max_verses
        )
        self.assertEqual(len(compiled["eras"]), 12)
        self.assertGreaterEqual(len(compiled["items"]), 85)

        item_names = {it["nameKo"] for it in compiled["items"]}
        # 요구사항 §2 필수 신약·구약 인물 및 통치자 포함 검증
        for required_name in (
            "예수 그리스도",
            "베드로 (시몬)",
            "사도 요한",
            "스데반",
            "바울 (사울)",
            "바나바",
            "실라 (실루아노)",
            "디모데",
            "누가",
            "아모스",
            "오바댜",
            "요엘",
            "이사야",
            "본디오 빌라도",
        ):
            self.assertIn(required_name, item_names)

        isaiah = next(it for it in compiled["items"] if it["id"] == "item-isaiah")
        isaiah_chapters = next(mp for mp in compiled["chapterMappings"] if mp["id"] == "history-23-1-39")
        self.assertEqual(isaiah["endYear"], -701)
        self.assertEqual(isaiah_chapters["focusEndYear"], -701)
        self.assertIn("사망 연도는 미상", isaiah["dateHypothesesKo"])

        # 역사 정보가 없는 지혜서는 임의 매핑 금지 검증
        mapped_books = {mp["book"] for mp in compiled["chapterMappings"]}
        for unanchored_book in (18, 20, 21, 22):
            self.assertNotIn(unanchored_book, mapped_books)

        for item_id, book, last_chapter, year in (
            ("item-obadiah", 31, 1, -850),
            ("item-joel", 29, 3, -830),
        ):
            prophet = next(it for it in compiled["items"] if it["id"] == item_id)
            mapping = next(mp for mp in compiled["chapterMappings"] if mp["book"] == book)
            self.assertEqual(prophet["eraIds"], ["divided_kingdom"])
            self.assertEqual(prophet["startYear"], year)
            self.assertEqual(prophet["endYear"], year)
            self.assertEqual(prophet["datePrecision"], "estimated")
            self.assertIn("이른 연대설", prophet["displayPeriodKo"])
            self.assertTrue(prophet["divergentViewsKo"])
            self.assertTrue(prophet["passages"])
            self.assertEqual(mapping["primaryItemIds"], [item_id])
            self.assertEqual(mapping["eraId"], "divided_kingdom")
            self.assertEqual(mapping["focusStartYear"], year)
            self.assertEqual(mapping["focusEndYear"], year)
            self.assertEqual((mapping["chapterStart"], mapping["chapterEnd"]), (1, last_chapter))

        # 12시대 전체 연대 산출 근거 노트(anchorBasisKo, studyNotesKo) 및 특집 연대기 검증
        for era in compiled["eras"]:
            self.assertTrue(era.get("anchorBasisKo"))
            self.assertGreaterEqual(len(era.get("studyNotesKo") or []), 1)

        specials = {sp["id"]: sp for sp in compiled.get("specialChronicles") or []}
        self.assertIn("sanctuary_history", specials)
        self.assertIn("redemption_festivals", specials)
        self.assertIn("passion_week", specials)
        self.assertEqual(list(specials), ["sanctuary_history", "redemption_festivals", "passion_week"])
        self.assertEqual(specials["sanctuary_history"]["layout"], "stages")
        self.assertEqual(specials["redemption_festivals"]["layout"], "day_columns")
        self.assertEqual(len(specials["redemption_festivals"]["events"]), 11)
        self.assertEqual(specials["redemption_festivals"]["events"][0]["titleKo"], "대림절")
        self.assertEqual(specials["redemption_festivals"]["events"][-1]["titleKo"], "성령강림절")
        self.assertEqual(specials["passion_week"]["layout"], "day_columns")
        self.assertEqual(len(specials["passion_week"]["groups"]), 8)

    def test_rejects_year_zero_and_primeval_bc_dates_and_invalid_verses(self) -> None:
        base_raw = json.loads(self.history_path.read_text(encoding="utf-8"))

        # 1) 역사적 0년(Year 0) 차단
        bad_zero = copy.deepcopy(base_raw)
        for it in bad_zero["items"]:
            if it["id"] == "person-jesus":
                it["startYear"] = 0
                break
        with tempfile.NamedTemporaryFile("w", suffix=".json", encoding="utf-8") as tf:
            json.dump(bad_zero, tf, ensure_ascii=False)
            tf.flush()
            with self.assertRaisesRegex(ValueError, "0년"):
                validate_and_compile_history_data(
                    pathlib.Path(tf.name), self.sources, self.max_verses
                )

        # 2) 원역사(primeval) 임의 BC 연도 부여 차단
        bad_primeval = copy.deepcopy(base_raw)
        for it in bad_primeval["items"]:
            if "primeval" in it["eraIds"]:
                it["startYear"] = -4004
                it["endYear"] = -4000
                it["datePrecision"] = "estimated"
                break
        with tempfile.NamedTemporaryFile("w", suffix=".json", encoding="utf-8") as tf:
            json.dump(bad_primeval, tf, ensure_ascii=False)
            tf.flush()
            with self.assertRaisesRegex(ValueError, "원역사"):
                validate_and_compile_history_data(
                    pathlib.Path(tf.name), self.sources, self.max_verses
                )

        # 3) 존재하지 않는 성경 구절 차단
        bad_verse = copy.deepcopy(base_raw)
        for it in bad_verse["items"]:
            if it["passages"]:
                it["passages"][0]["verseId"] = "AMOS.99.1"
                break
        with tempfile.NamedTemporaryFile("w", suffix=".json", encoding="utf-8") as tf:
            json.dump(bad_verse, tf, ensure_ascii=False)
            tf.flush()
            with self.assertRaises(ValueError):
                validate_and_compile_history_data(
                    pathlib.Path(tf.name), self.sources, self.max_verses
                )

    def test_judges_narrative_events_have_passages_and_relative_dates(self) -> None:
        compiled = validate_and_compile_history_data(self.history_path, self.sources, self.max_verses)
        events = [item for item in compiled["items"] if "conquest_judges" in item["eraIds"] and item["category"] == "event"]
        self.assertEqual(len(events), 42)
        for event in events:
            self.assertIsNone(event["startYear"])
            self.assertIsNone(event["endYear"])
            self.assertTrue(event["passages"])
        for event in events:
            if event["id"].startswith("event-ruth-"):
                self.assertIn("시기 미상", event["shortLabelKo"])

    def test_rejects_invalid_reflection_questions(self) -> None:
        raw = json.loads(self.history_path.read_text(encoding="utf-8"))
        event = next(item for item in raw["items"] if item["id"] == "event-red-sea")
        for invalid in (" ", 1, None):
            event["reflectionQuestionKo"] = invalid
            with tempfile.NamedTemporaryFile("w", suffix=".json", encoding="utf-8") as tf:
                json.dump(raw, tf, ensure_ascii=False)
                tf.flush()
                with self.assertRaisesRegex(ValueError, "reflectionQuestionKo"):
                    validate_and_compile_history_data(pathlib.Path(tf.name), self.sources, self.max_verses)

    def test_exile_and_return_events_and_mission_durations(self) -> None:
        compiled = validate_and_compile_history_data(self.history_path, self.sources, self.max_verses)
        by_id = {item["id"]: item for item in compiled["items"]}
        for era, count in [("exile", 6), ("return_persian", 12)]:
            events = [item for item in compiled["items"] if era in item["eraIds"] and item["category"] == "event"]
            self.assertEqual(len(events), count)
            self.assertTrue(all(item["passages"] for item in events))
        for item_id in ["event-fiery-furnace", "event-nebuchadnezzar-restored", "event-dry-bones"]:
            self.assertEqual(by_id[item_id]["periodScale"], "uncertainty_window")
        dry_bones = by_id["event-dry-bones"]
        # 연도 단위의 추정 범위에는 함락이 일어난 해의 이후 시점도 포함된다.
        self.assertGreaterEqual(dry_bones["startYear"], by_id["item-jerusalem-fall"]["startYear"])
        self.assertLessEqual(dry_bones["startYear"], dry_bones["endYear"])
        self.assertLessEqual(dry_bones["endYear"], by_id["item-ezekiel"]["endYear"])
        self.assertIn("함락 이후", by_id["event-dry-bones"]["displayPeriodKo"])
        for item_id in ["event-fiery-furnace", "event-nebuchadnezzar-restored"]:
            self.assertIn("함락 전후 미정", by_id[item_id]["displayPeriodKo"])
        ordered = ["event-cyrus-decree", "event-altar-restored", "event-temple-foundation", "event-temple-work-resumed", "item-temple-complete", "event-ezra-return", "event-nehemiah-return"]
        years = [by_id[item_id]["startYear"] for item_id in ordered]
        self.assertEqual(years, sorted(years))
        for item_id in ["item-first-journey", "item-second-journey", "item-third-journey", "item-rome-journey", "item-rome-custody"]:
            self.assertEqual(by_id[item_id]["periodScale"], "actual_duration")

    def test_enforces_chronological_accuracy_and_duration_semantics(self) -> None:
        base_raw = json.loads(self.history_path.read_text(encoding="utf-8"))
        compiled = validate_and_compile_history_data(
            self.history_path, self.sources, self.max_verses
        )
        by_id = {it["id"]: it for it in compiled["items"]}
        self.assertIn("두려움", by_id["event-red-sea"]["reflectionQuestionKo"])

        # 1) 아브라함과 요셉 동시대 분리 및 상대 슬롯 비겹침 검증
        abr = by_id["item-abraham"]
        jos = by_id["item-joseph"]
        self.assertNotIn("item-joseph", abr.get("contemporaryItemIds", []))
        self.assertNotIn("item-abraham", jos.get("contemporaryItemIds", []))
        self.assertLessEqual(
            abr["relativeOrder"] + abr.get("relativeSpan", 1),
            jos["relativeOrder"],
        )

        # 2) 모세·아론·여호수아·출애굽·시내산이 250년짜리 가짜 BC 활동 막대로 표시되지 않음을 검증
        for pre_id in ("item-moses", "item-aaron", "item-joshua", "item-exodus", "item-sinai"):
            item = by_id[pre_id]
            self.assertEqual(item["datePrecision"], "undetermined")
            self.assertIsNone(item["startYear"])
            self.assertIsNone(item["endYear"])
            self.assertNotIn("1450–1200", item["displayPeriodKo"])

        self.assertIn("40년", by_id["item-moses"]["displayPeriodKo"])
        self.assertIn("110세", by_id["item-joshua"]["displayPeriodKo"])

        # 3) 아브라함-요셉 억지 동시대 지정 시 검증기가 즉시 차단하는지 확인
        bad_contemp = copy.deepcopy(base_raw)
        for it in bad_contemp["items"]:
            if it["id"] == "item-abraham":
                it["contemporaryItemIds"] = ["item-isaac", "item-joseph"]
                break
        with tempfile.NamedTemporaryFile("w", suffix=".json", encoding="utf-8") as tf:
            json.dump(bad_contemp, tf, ensure_ascii=False)
            tf.flush()
            with self.assertRaisesRegex(ValueError, "아브라함과 요셉"):
                validate_and_compile_history_data(
                    pathlib.Path(tf.name), self.sources, self.max_verses
                )

        # 4) 250년짜리 비정상 개인 사역 기간(actual_duration) 및 '722–722' 중복 연도 표기 차단 확인
        bad_span = copy.deepcopy(base_raw)
        for it in bad_span["items"]:
            if it["id"] == "item-isaiah":
                it["startYear"] = -950
                it["endYear"] = -700
                it["periodScale"] = "actual_duration"
                break
        with tempfile.NamedTemporaryFile("w", suffix=".json", encoding="utf-8") as tf:
            json.dump(bad_span, tf, ensure_ascii=False)
            tf.flush()
            with self.assertRaisesRegex(ValueError, "비정상적으로 깁니다"):
                validate_and_compile_history_data(
                    pathlib.Path(tf.name), self.sources, self.max_verses
                )

        bad_dup_year = copy.deepcopy(base_raw)
        for it in bad_dup_year["items"]:
            if it["id"] == "item-samaria-fall":
                it["displayPeriodKo"] = "약 BC 722–722년"
                break
        with tempfile.NamedTemporaryFile("w", suffix=".json", encoding="utf-8") as tf:
            json.dump(bad_dup_year, tf, ensure_ascii=False)
            tf.flush()
            with self.assertRaisesRegex(ValueError, "중복된 범위"):
                validate_and_compile_history_data(
                    pathlib.Path(tf.name), self.sources, self.max_verses
                )


if __name__ == "__main__":
    unittest.main()
