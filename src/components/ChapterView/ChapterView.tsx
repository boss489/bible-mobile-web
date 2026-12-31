import { Fragment, useEffect, useRef, useState } from 'react';
import {
  formatVerseRef,
  getAdjacentChapter,
  getChapterLabel,
  getTranslationLabel,
} from '../../config/books';
import { FONT_SIZE_OPTIONS } from '../../config/siteConfig';
import { makeRecordId } from '../../services/storage';
import {
  copyTextToClipboard,
  formatVerseClipboardText,
  shareOrCopyText,
  shareOrCopyVerse,
} from '../../services/studyDataService';
import type {
  ChapterCommentary,
  ChapterData,
  FontSizeLevel,
  PersonalRecordType,
  ReadingFact,
  ReadingPosition,
  ScriptureRef,
  VerseItem,
} from '../../types/bible';
import type { BibleHistoryDataset, ChapterHistoryMapping } from '../../types/history';
import { CommentarySheet } from '../CommentarySheet/CommentarySheet';
import { ChapterHistorySection } from '../HistoryTimeline/ChapterHistorySection';
import { ReadingFactDialog } from './ReadingFactDialog';

export type VerseStudyOpenMode = 'default' | 'translations';

interface ChapterViewProps {
  continuation?: { verse: number; content: React.ReactNode };
  chapterData: ChapterData | null;
  loading: boolean;
  error: string | null;
  fontSize: FontSizeLevel;
  highlightedVerse: number | null;
  selectedVerse: number | null;
  verseNotice: string | null;
  returnOrigin: ReadingPosition | null;
  recordIds: ReadonlySet<string>;
  studyVersesInChapter?: ReadonlySet<number>;
  chapterCommentary?: ChapterCommentary | null;
  isChapterExplanationOpen: boolean;
  onChapterExplanationOpenChange: (open: boolean) => void;
  readingFacts?: readonly ReadingFact[];
  historyDataset?: BibleHistoryDataset | null;
  chapterHistoryContext?: ChapterHistoryMapping | null;
  onDismissNotice: () => void;
  onSelectVerse: (verse: number | null) => void;
  onToggleRecord: (type: PersonalRecordType, verse: number, text: string) => void;
  onAddUnderlines: (verses: readonly VerseItem[]) => void;
  onOpenVerseStudy?: (verse: number, mode: VerseStudyOpenMode, verses?: readonly number[]) => void;
  onSelectHistoryPassage?: (ref: ScriptureRef) => void;
  onOpenHistoryModal?: () => void;
  onNavigateChapter: (book: number, chapter: number, verse: number) => void;
  onReturnToOrigin: () => void;
}

export function ChapterView({
  chapterData,
  loading,
  error,
  fontSize,
  highlightedVerse,
  selectedVerse,
  verseNotice,
  returnOrigin,
  recordIds,
  studyVersesInChapter,
  chapterCommentary,
  isChapterExplanationOpen,
  onChapterExplanationOpenChange,
  readingFacts = [],
  continuation,
  historyDataset = null,
  chapterHistoryContext = null,
  onDismissNotice,
  onSelectVerse,
  onToggleRecord,
  onAddUnderlines,
  onOpenVerseStudy,
  onSelectHistoryPassage,
  onOpenHistoryModal,
  onNavigateChapter,
  onReturnToOrigin,
}: ChapterViewProps) {
  const [multiSelected, setMultiSelected] = useState<ReadonlySet<number>>(
    () => new Set(selectedVerse === null ? [] : [selectedVerse]),
  );
  const [multiFeedback, setMultiFeedback] = useState<string | null>(null);
  const [activeFact, setActiveFact] = useState<{ fact: ReadingFact; number: number } | null>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const fontMeta = FONT_SIZE_OPTIONS.find((f) => f.level === fontSize) ?? FONT_SIZE_OPTIONS[2];

  useEffect(() => {
    setActiveFact(null);
  }, [chapterData?.book, chapterData?.chapter, chapterData?.translation, loading, error]);

  useEffect(() => {
    setMultiSelected((prev) => selectedVerse === null
      ? new Set()
      : prev.has(selectedVerse) ? prev : new Set([selectedVerse]));
  }, [selectedVerse]);

  const showMultiFeedback = (msg: string) => {
    setMultiFeedback(msg);
    window.setTimeout(() => setMultiFeedback((prev) => (prev === msg ? null : prev)), 1800);
  };

  const toggleMultiVerse = (verse: number) => {
    const next = new Set(multiSelected);
    if (next.has(verse)) next.delete(verse);
    else next.add(verse);
    setMultiSelected(next);
    onSelectVerse(next.has(verse) ? verse : [...next].at(-1) ?? null);
    setMultiFeedback(null);
  };

  if (loading && !chapterData) {
    return (
      <main className="chapter-main">
        <p className="chapter-status-msg">본문을 불러오는 중입니다...</p>
      </main>
    );
  }

  if (error || !chapterData) {
    return (
      <main className="chapter-main">
        <p className="chapter-status-msg chapter-error-msg" role="alert">
          {error ?? '본문을 표시할 수 없습니다.'}
        </p>
      </main>
    );
  }

  const prevTarget = getAdjacentChapter(chapterData.book, chapterData.chapter, 'prev');
  const nextTarget = getAdjacentChapter(chapterData.book, chapterData.chapter, 'next');
  const hasChapterCommentary = Boolean(chapterCommentary?.summary?.reviewed);
  const selectedItems = chapterData.verses.filter((verse) => !verse.isOmitted && multiSelected.has(verse.verse));
  const singleSelected = selectedItems.length === 1 ? selectedItems[0] : null;
  const singleBookmarked = singleSelected !== null && recordIds.has(
    makeRecordId('bookmark', chapterData.translation, chapterData.book, chapterData.chapter, singleSelected.verse),
  );
  const singleUnderlined = singleSelected !== null && recordIds.has(
    makeRecordId('underline', chapterData.translation, chapterData.book, chapterData.chapter, singleSelected.verse),
  );
  const multiTitle = `${getChapterLabel(chapterData.book, chapterData.chapter, chapterData.translation)} ${selectedItems.map((verse) => verse.verse).join(', ')}절 (${getTranslationLabel(chapterData.translation)})`;
  const multiText = `${multiTitle}\n${selectedItems.map((verse) => `${verse.verse} ${verse.text}`).join('\n')}`;
  const numberedFacts = chapterData.translation === 'kr'
    ? chapterData.verses.filter((verse) => !verse.isOmitted).flatMap((verse) =>
      readingFacts.filter((fact) => fact.verse === verse.verse).flatMap((fact) => {
        const anchor = fact.anchor ?? fact.term;
        const start = verse.text.indexOf(anchor);
        return anchor && start >= 0 ? [{ fact, offset: start + anchor.length }] : [];
      }).sort((a, b) => a.offset - b.offset),
    ).map((entry, index) => ({ ...entry, number: index + 1 }))
    : [];

  return (
    <main
      className={`chapter-main ${selectedItems.length > 0 ? 'chapter-main-multi' : ''}`}
      style={{
        ['--verse-font-size' as string]: fontMeta.remSize,
        ['--verse-line-height' as string]: fontMeta.lineHeight,
      }}
    >
      {returnOrigin ? (
        <div className="return-origin-banner" role="region" aria-label="관련 본문 열람 복귀 안내">
          <div className="return-origin-info">
            <span className="return-badge">관련 구절 전체 읽기</span>
            <span className="return-desc">
              출발 위치: {formatVerseRef(returnOrigin.book, returnOrigin.chapter, returnOrigin.verse, 'kr')} (
              {getTranslationLabel(returnOrigin.translation)})
            </span>
          </div>
          <button type="button" className="return-origin-btn" onClick={onReturnToOrigin}>
            원래 본문으로 돌아가기
          </button>
        </div>
      ) : null}

      {verseNotice ? (
        <div className="verse-diff-banner" role="status" aria-live="polite">
          <p className="verse-diff-text">{verseNotice}</p>
          <button
            type="button"
            className="verse-diff-close"
            onClick={onDismissNotice}
            aria-label="절 번호 안내 닫기"
          >
            확인
          </button>
        </div>
      ) : null}

      <h1 className="chapter-heading-title">
        {getChapterLabel(chapterData.book, chapterData.chapter, chapterData.translation)}
      </h1>

      {(historyDataset && chapterHistoryContext) || hasChapterCommentary ? (
        <ChapterHistorySection
          dataset={historyDataset}
          context={chapterHistoryContext}
          translation={chapterData.translation}
          chapterKey={`${chapterData.book}_${chapterData.chapter}`}
          isOpen={isChapterExplanationOpen}
          onOpenChange={onChapterExplanationOpenChange}
          onSelectPassage={onSelectHistoryPassage}
          onOpenTimelineModal={() => onOpenHistoryModal?.()}
        >
          {hasChapterCommentary ? (
            <CommentarySheet
              inline
              isOpen
              book={chapterData.book}
              chapter={chapterData.chapter}
              translation={chapterData.translation}
              chapterCommentary={chapterCommentary ?? null}
              bookOverview={null}
              onReadFullRelatedChapter={(ref) => onSelectHistoryPassage?.(ref)}
              onClose={() => onChapterExplanationOpenChange(false)}
            />
          ) : null}
        </ChapterHistorySection>
      ) : null}

      <div
        className="verses-list"
        role="list"
        onTouchStart={(event) => {
          swipeStart.current = event.touches.length === 1
            ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
            : null;
        }}
        onTouchMove={(event) => {
          if (event.touches.length !== 1) swipeStart.current = null;
        }}
        onTouchEnd={(event) => {
          const start = swipeStart.current;
          swipeStart.current = null;
          if (!start || event.changedTouches.length !== 1) return;
          const deltaX = event.changedTouches[0].clientX - start.x;
          const deltaY = event.changedTouches[0].clientY - start.y;
          if (Math.abs(deltaX) < 60 || Math.abs(deltaX) <= Math.abs(deltaY) * 1.5) return;
          const target = deltaX < 0 ? nextTarget : prevTarget;
          if (target) onNavigateChapter(target.book, target.chapter, 1);
        }}
        onTouchCancel={() => { swipeStart.current = null; }}
      >
        {chapterData.verses.map((v) => {
          const isBookmarked = recordIds.has(
            makeRecordId('bookmark', chapterData.translation, chapterData.book, chapterData.chapter, v.verse),
          );
          const isUnderlined = recordIds.has(
            makeRecordId('underline', chapterData.translation, chapterData.book, chapterData.chapter, v.verse),
          );
          const hasStudyNotes = !v.isOmitted && studyVersesInChapter?.has(v.verse);
          const isSelected = multiSelected.has(v.verse);
          const isHighlighted = highlightedVerse === v.verse;
          const verseFacts = numberedFacts.filter(({ fact }) => fact.verse === v.verse);

          return (
            <div
              key={v.verse}
              id={`verse-${v.verse}`}
              data-verse={v.verse}
              role="listitem"
              className={`verse-row ${isHighlighted ? 'verse-row-highlighted' : ''} ${
                isSelected ? 'verse-row-selected' : ''
              } ${v.isOmitted ? 'verse-row-omitted' : ''}`}
            >
              <div className="verse-tap-area" onClick={() => { if (!v.isOmitted) toggleMultiVerse(v.verse); }}>
                <button
                  id={`verse-btn-${v.verse}`}
                  type="button"
                  className="verse-num-wrap"
                  aria-pressed={isSelected}
                  disabled={v.isOmitted}
                  aria-label={`${v.verse}절 ${isSelected ? '선택 해제' : '선택'}${isBookmarked ? ', 책갈피됨' : ''}${
                    isUnderlined ? ', 밑줄됨' : ''
                  }`}
                >
                  <span className="verse-num">{v.verse}</span>
                  {isBookmarked ? (
                    <span className="bookmark-indicator" aria-label="책갈피 표시됨" title="책갈피">
                      🔖
                    </span>
                  ) : null}
                </button>
                <span className="verse-text">
                  {verseFacts.map((entry, index) => {
                    const text = v.text.slice(index === 0 ? 0 : verseFacts[index - 1].offset, entry.offset);
                    const wordStart = text.lastIndexOf(' ') + 1;
                    return (
                      <Fragment key={entry.fact.term}>
                        <span
                          className={isUnderlined ? 'verse-text-underlined' : ''}
                          data-underlined={isUnderlined ? 'true' : 'false'}
                        >{text.slice(0, wordStart)}</span>
                        <span className="reading-fact-anchor">
                          <span
                            className={isUnderlined ? 'verse-text-underlined' : ''}
                            data-underlined={isUnderlined ? 'true' : 'false'}
                          >{text.slice(wordStart)}</span>
                          <button
                            type="button"
                            className="reading-fact-ref"
                            aria-label={`${v.verse}절 각주 ${entry.number}: ${entry.fact.term}`}
                            aria-haspopup="dialog"
                            onClick={(event) => { event.stopPropagation(); setActiveFact(entry); }}
                          >
                            [{entry.number}]
                          </button>
                        </span>
                      </Fragment>
                    );
                  })}
                  <span
                    className={isUnderlined ? 'verse-text-underlined' : ''}
                    data-underlined={isUnderlined ? 'true' : 'false'}
                  >{v.text.slice(verseFacts.at(-1)?.offset ?? 0)}</span>
                  {hasStudyNotes && onOpenVerseStudy ? (
                    <button
                      type="button"
                      className="study-verse-ref"
                      aria-label={`${v.verse}절 본문 탐구`}
                      aria-haspopup="dialog"
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus({ preventScroll: true });
                        onOpenVerseStudy(v.verse, 'default');
                      }}
                    >
                      [탐구]
                    </button>
                  ) : null}
                </span>
              </div>
              {continuation?.verse === v.verse && continuation.content}
            </div>
          );
        })}
      </div>

      {activeFact ? (
        <ReadingFactDialog
          fact={activeFact.fact}
          number={activeFact.number}
          verseLabel={formatVerseRef(chapterData.book, chapterData.chapter, activeFact.fact.verse, 'kr')}
          onClose={() => setActiveFact(null)}
        />
      ) : null}

      {selectedItems.length > 0 ? (
        <div className="multi-verse-toolbar" role="toolbar" aria-label="선택 구절 도구">
          {onOpenVerseStudy ? (
            <>
              {singleSelected && studyVersesInChapter?.has(singleSelected.verse) ? (
                <button type="button" onClick={() => onOpenVerseStudy(singleSelected.verse, 'default')}>
                  본문 탐구
                </button>
              ) : null}
              <button type="button" onClick={() => onOpenVerseStudy(
                selectedItems[0].verse, 'translations', selectedItems.map((item) => item.verse),
              )}>번역 비교</button>
            </>
          ) : null}
          {singleSelected ? (
            <button type="button" aria-pressed={singleBookmarked} onClick={() =>
              onToggleRecord('bookmark', singleSelected.verse, singleSelected.text)
            }>{singleBookmarked ? '책갈피 해제' : '책갈피 추가'}</button>
          ) : null}
          <button type="button" aria-pressed={singleUnderlined} onClick={() => {
            if (singleSelected) {
              onToggleRecord('underline', singleSelected.verse, singleSelected.text);
            } else {
              onAddUnderlines(selectedItems);
              showMultiFeedback('밑줄을 그었습니다');
            }
          }}>{singleUnderlined ? '밑줄 해제' : '밑줄 긋기'}</button>
          <button type="button" onClick={async () => {
            const text = singleSelected
              ? formatVerseClipboardText(chapterData.book, chapterData.chapter, singleSelected.verse,
                chapterData.translation, singleSelected.text)
              : multiText;
            showMultiFeedback(await copyTextToClipboard(text) ? '복사됨' : '복사 실패');
          }}>복사</button>
          <button type="button" onClick={async () => {
            const result = singleSelected
              ? await shareOrCopyVerse({ book: chapterData.book, chapter: chapterData.chapter,
                verse: singleSelected.verse, translation: chapterData.translation, text: singleSelected.text })
              : await shareOrCopyText(multiTitle, multiText);
            if (result !== 'failed') showMultiFeedback(result === 'shared' ? '공유됨' : '클립보드에 복사됨');
          }}>공유</button>
          {multiFeedback ? <span role="status" aria-live="polite">{multiFeedback}</span> : null}
        </div>
      ) : null}

      <nav className="chapter-bottom-nav" aria-label="이전 장 및 다음 장 이동">
        <button
          type="button"
          className="chapter-nav-btn"
          disabled={!prevTarget}
          onClick={() => prevTarget && onNavigateChapter(prevTarget.book, prevTarget.chapter, 1)}
        >
          <span className="nav-dir-label">← 이전 장</span>
          <span className="nav-target-name">
            {prevTarget ? getChapterLabel(prevTarget.book, prevTarget.chapter, 'kr') : '첫 장입니다'}
          </span>
        </button>

        <button
          type="button"
          className="chapter-nav-btn chapter-nav-next"
          disabled={!nextTarget}
          onClick={() => nextTarget && onNavigateChapter(nextTarget.book, nextTarget.chapter, 1)}
        >
          <span className="nav-dir-label">다음 장 →</span>
          <span className="nav-target-name">
            {nextTarget ? getChapterLabel(nextTarget.book, nextTarget.chapter, 'kr') : '마지막 장입니다'}
          </span>
        </button>
      </nav>
    </main>
  );
}
