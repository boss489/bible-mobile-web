import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BibleSearchModal } from './components/BibleSearchModal/BibleSearchModal';
import { ChapterView, type VerseStudyOpenMode } from './components/ChapterView/ChapterView';
import { CommentarySheet } from './components/CommentarySheet/CommentarySheet';
import { EntryGate } from './components/EntryGate/EntryGate';
import { StoryContinuation, StoryGuide } from './components/HistoryTimeline/StoryGuide';
import { buildStoryGuide, type StoryStep } from './services/storyGuide';
import { HistoryTimeline } from './components/HistoryTimeline/HistoryTimeline';
import { HistoryTimelineModal } from './components/HistoryTimeline/HistoryTimelineModal';
import { MainHome } from './components/MainHome/MainHome';
import { MyRecordsModal } from './components/MyRecordsModal/MyRecordsModal';
import { PassageNavigator } from './components/PassageNavigator/PassageNavigator';
import { ReaderHeader } from './components/ReaderHeader/ReaderHeader';
import { VerseStudySheet, type VerseStudyTabKey } from './components/VerseStudySheet/VerseStudySheet';
import { formatVerseRef, getChapterLabel, getTranslationLabel } from './config/books';
import { DEFAULT_START_POSITION } from './config/siteConfig';
import {
  loadBibleHistoryDataset,
  loadChapterCommentary,
  loadChapterData,
  loadCommentaryIndex,
  loadReadingFacts,
  loadStudyIndex,
  prefetchAdjacentChapters,
} from './services/dataLoader';
import { findChapterHistoryContext } from './services/historyDataService';
import {
  addUnderlineRecords,
  isSessionUnlocked,
  loadChronology,
  loadFontSize,
  loadLastReadPosition,
  loadPersonalRecords,
  removePersonalRecord,
  saveChronology,
  saveFontSize,
  saveLastReadPosition,
  saveUnlockedSession,
  togglePersonalRecord,
} from './services/storage';
import { resolveVerseInChapter } from './services/verseResolver';
import type {
  ChapterCommentary,
  ChapterData,
  CommentaryIndex,
  FontSizeLevel,
  PersonalRecord,
  PersonalRecordType,
  ReadingFact,
  ReadingPosition,
  ReturnOriginState,
  ScriptureRef,
  StudyIndex,
  VerseItem,
  TranslationId,
} from './types/bible';
import type {
  BibleHistoryDataset,
  ChapterHistoryMapping,
  TimelineViewState,
} from './types/history';

export type AppScreen = 'home' | 'canon' | 'timeline' | 'story' | 'reader';

interface PendingVerseIntent {
  verse: number;
  isTranslationSwitch: boolean;
  shouldHighlight: boolean;
  shouldScroll: boolean;
  exactScrollY?: number;
}

interface ReaderReturnSnapshot extends ReadingPosition {
  scrollY: number;
}

function parseScreenFromHash(hash: string): AppScreen {
  if (hash === '#/timeline/story') return 'story';
  if (hash.startsWith('#/timeline')) return 'timeline';
  if (hash.startsWith('#/canon')) return 'canon';
  if (hash.startsWith('#/read')) return 'reader';
  return 'home';
}

function screenToHash(screen: AppScreen): string {
  switch (screen) {
    case 'story':
      return '#/timeline/story';
    case 'timeline':
      return '#/timeline';
    case 'canon':
      return '#/canon';
    case 'reader':
      return '#/read';
    case 'home':
    default:
      return '#/';
  }
}

// A previously saved vertical page is migrated to the remaining page view.
function normalizeTimelinePageState(state: TimelineViewState | null): TimelineViewState | null {
  if (!state) return null;
  const normalized = state.specialBackgroundOrigin === 'vertical'
    ? { ...state, specialBackgroundOrigin: 'era' as const }
    : state;
  if (state.displayMode !== 'vertical') return normalized;
  const mode = state.activeChronicle?.kind === 'special' ? 'era' : 'focus';
  return { ...normalized, displayMode: mode, scrollLeft: 0, scrollTop: 0, isDetailOpen: false };
}

export function App() {
  const initialSavedPos = useMemo(() => loadLastReadPosition(), []);
  const startPos = initialSavedPos ?? DEFAULT_START_POSITION;

  const [unlocked, setUnlocked] = useState<boolean>(() => isSessionUnlocked());
  const [screen, setScreen] = useState<AppScreen>(() =>
    typeof window !== 'undefined' ? parseScreenFromHash(window.location.hash) : 'home',
  );
  const [lastReadPos, setLastReadPos] = useState<ReadingPosition | null>(initialSavedPos);

  const [translation, setTranslation] = useState<TranslationId>(() => {
    const saved = screen === 'timeline' ? window.history.state?.timelineTranslation : undefined;
    return saved === 'kr' || saved === 'en' ? saved : startPos.translation;
  });
  useEffect(() => {
    if (screen === 'timeline' && window.history.state?.timelineTranslation !== translation) {
      window.history.replaceState({ ...window.history.state, timelineTranslation: translation }, '');
    }
  }, [screen, translation]);

  const [book, setBook] = useState<number>(startPos.book);
  const [chapter, setChapter] = useState<number>(startPos.chapter);
  const [activeVerse, setActiveVerse] = useState<number>(startPos.verse);
  const activeVerseRef = useRef<number>(startPos.verse);

  const [fontSize, setFontSize] = useState<FontSizeLevel>(() => loadFontSize());
  const [records, setRecords] = useState<PersonalRecord[]>(() => loadPersonalRecords());

  const [chapterData, setChapterData] = useState<ChapterData | null>(null);
  const [loadingChapter, setLoadingChapter] = useState<boolean>(false);
  const [chapterError, setChapterError] = useState<string | null>(null);

  const [selectedVerse, setSelectedVerse] = useState<number | null>(null);
  const [highlightedVerse, setHighlightedVerse] = useState<number | null>(
    initialSavedPos && initialSavedPos.verse > 1 ? initialSavedPos.verse : null,
  );
  const [verseNotice, setVerseNotice] = useState<string | null>(null);
  const [returnOrigin, setReturnOrigin] = useState<ReturnOriginState | null>(null);

  const [isNavigatorOpen, setIsNavigatorOpen] = useState<boolean>(false);
  const [isCommentaryOpen, setIsCommentaryOpen] = useState<boolean>(false);
  const [isChapterExplanationOpen, setIsChapterExplanationOpen] = useState(false);

  useEffect(() => setIsChapterExplanationOpen(false), [book, chapter]);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState<boolean>(false);
  const [isRecordsOpen, setIsRecordsOpen] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [searchInitialQuery, setSearchInitialQuery] = useState<string>('');
  const [studyVerse, setStudyVerse] = useState<number | null>(null);
  const [studyInitialTab, setStudyInitialTab] = useState<VerseStudyTabKey>('references');
  const [studyComparisonVerses, setStudyComparisonVerses] = useState<readonly number[] | undefined>();

  const [commentaryIndex, setCommentaryIndex] = useState<CommentaryIndex | null>(null);
  const [readingFacts, setReadingFacts] = useState<Record<string, ReadingFact[]>>({});
  const [chapterCommentary, setChapterCommentary] = useState<ChapterCommentary | null>(null);
  const [studyIndex, setStudyIndex] = useState<StudyIndex | null>(null);

  const [historyDataset, setHistoryDataset] = useState<BibleHistoryDataset | null>(null);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // 연대표 상태 보존 및 양방향 이동 복귀 상태
  const latestTimelineStateRef = useRef<TimelineViewState | null>(null);
  const [savedTimelineState, setSavedTimelineState] = useState<TimelineViewState | null>(
    () => screen === 'timeline' ? window.history.state?.timeline ?? null : null,
  );
  const timelineSaveTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timelineSaveTimer.current), []);
  const [timelineAnchorOverride, setTimelineAnchorOverride] =
    useState<ChapterHistoryMapping | null>(null);
  const [readerBackSource, setReaderBackSource] = useState<'timeline' | 'story' | 'canon' | null>(
    () => screen === 'reader' && window.history.state?.fromStory ? 'story' : null,
  );
  const [chronology, setChronology] = useState(loadChronology);
  const storyScroll = useRef(0);
  const steps = useMemo(() => historyDataset ? buildStoryGuide(historyDataset, translation) : [],
    [historyDataset, translation]);
  const storyIndex = Math.max(0, steps.findIndex(s => s.era.id === chronology.era));
  const story = steps[storyIndex];
  const reading = story?.readings.find(r => r.id === chronology.reading);

  useEffect(() => {
    if (unlocked) saveChronology(chronology);
  }, [chronology, unlocked]);

  useEffect(() => {
    if (unlocked && (screen === 'story' || screen === 'timeline')) {
      setChronology(prev => prev.view === screen ? prev : { ...prev, view: screen });
    }
  }, [screen, unlocked]);

  const [timelineBackToReader, setTimelineBackToReader] = useState<ReaderReturnSnapshot | null>(
    null,
  );

  const pendingIntentRef = useRef<PendingVerseIntent>({
    verse: startPos.verse,
    isTranslationSwitch: false,
    shouldHighlight: Boolean(initialSavedPos && initialSavedPos.verse > 1),
    shouldScroll: startPos.verse > 1,
  });

  const scrollTargetVerseRef = useRef<number | null>(null);
  const exactScrollRestoreRef = useRef<number | null>(null);
  const fontAnchorRef = useRef<{ verse: number; offsetFromHeader: number } | null>(null);

  const persistLastRead = useCallback((pos: ReadingPosition) => {
    saveLastReadPosition(pos);
    setLastReadPos(pos);
  }, []);

  const updateActiveVerse = useCallback((v: number) => {
    activeVerseRef.current = v;
    setActiveVerse(v);
  }, []);

  const navigateScreen = useCallback((nextScreen: AppScreen, replace = false) => {
    setScreen(nextScreen);
    if (typeof window !== 'undefined') {
      const targetHash = screenToHash(nextScreen);
      if (window.location.hash !== targetHash) {
        if (replace) {
          window.history.replaceState({ screen: nextScreen }, '', targetHash);
        } else {
          window.history.pushState({ screen: nextScreen }, '', targetHash);
        }
      }
    }
  }, []);

  // 브라우저 뒤로 가기(popstate) 시 화면 및 연대표 스크롤·필터·선택 상태 복원
  useEffect(() => {
    const onPopState = () => {
      const next = parseScreenFromHash(window.location.hash);
      window.clearTimeout(timelineSaveTimer.current);
      if (next === 'timeline') {
        setSavedTimelineState(window.history.state?.timeline ?? latestTimelineStateRef.current);
      }
      if (next === 'reader' && window.history.state?.fromStory) setReaderBackSource('story');
      setScreen(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // 해설 인덱스, 본문 탐구 인덱스, 역사 연대표 데이터 로드 (정적 JSON 1회)
  const fetchHistory = useCallback(() => {
    setHistoryLoading(true);
    setHistoryError(null);
    loadBibleHistoryDataset()
      .then((ds) => {
        setHistoryDataset(ds);
        setHistoryLoading(false);
      })
      .catch((err: unknown) => {
        setHistoryLoading(false);
        setHistoryError(
          err instanceof Error ? err.message : '역사 연대표 데이터를 불러오지 못했습니다.',
        );
      });
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    loadCommentaryIndex()
      .then((idx) => setCommentaryIndex(idx))
      .catch(() => setCommentaryIndex(null));
    loadStudyIndex()
      .then((idx) => setStudyIndex(idx))
      .catch(() => setStudyIndex(null));
    loadReadingFacts()
      .then(setReadingFacts)
      .catch(() => setReadingFacts({}));
    fetchHistory();
  }, [unlocked, fetchHistory]);

  // 현재 장의 장별 상세 해설 로드 (본문 읽기 화면일 때)
  useEffect(() => {
    if (!unlocked || screen !== 'reader') return;
    let cancelled = false;
    loadChapterCommentary(book, chapter, commentaryIndex?.chaptersWithCommentary)
      .then((comm) => {
        if (!cancelled) setChapterCommentary(comm);
      })
      .catch(() => {
        if (!cancelled) setChapterCommentary(null);
      });
    return () => {
      cancelled = true;
    };
  }, [unlocked, screen, book, chapter, commentaryIndex]);

  // 현재 장 본문 로드 및 절 검증 (본문 읽기 화면일 때만 실행 — 메인 화면 진입 시 이어읽기 기록 오염 방지!)
  useEffect(() => {
    if (!unlocked || screen !== 'reader') return;
    let cancelled = false;
    setLoadingChapter(true);
    setChapterError(null);

    const intent = pendingIntentRef.current;

    loadChapterData(translation, book, chapter)
      .then((data) => {
        if (cancelled) return;
        const resolution = resolveVerseInChapter(data, intent.verse, {
          isTranslationSwitch: intent.isTranslationSwitch,
        });

        setChapterData(data);
        setLoadingChapter(false);
        setSelectedVerse(null);
        setVerseNotice(resolution.notice);
        updateActiveVerse(resolution.resolvedVerse);
        setHighlightedVerse(
          intent.shouldHighlight || Boolean(resolution.notice) ? resolution.resolvedVerse : null,
        );

        exactScrollRestoreRef.current =
          typeof intent.exactScrollY === 'number' ? intent.exactScrollY : null;
        scrollTargetVerseRef.current = intent.shouldScroll ? resolution.resolvedVerse : 0;

        if (!returnOrigin) {
          persistLastRead({
            translation,
            book,
            chapter,
            verse: resolution.resolvedVerse,
          });
        }

        prefetchAdjacentChapters(translation, book, chapter);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadingChapter(false);
        setChapterError(err instanceof Error ? err.message : '본문을 불러오지 못했습니다.');
      });

    return () => {
      cancelled = true;
    };
  }, [unlocked, screen, translation, book, chapter, returnOrigin, updateActiveVerse, persistLastRead]);

  // 장 전환·번역 전환·절 점프 후 목표 절 또는 출발 스크롤 위치로 복원
  useLayoutEffect(() => {
    if (screen !== 'reader' || !chapterData || scrollTargetVerseRef.current === null) return;
    const targetV = scrollTargetVerseRef.current;
    const exactY = exactScrollRestoreRef.current;
    scrollTargetVerseRef.current = null;
    exactScrollRestoreRef.current = null;

    if (exactY !== null) {
      window.scrollTo(0, Math.max(0, exactY));
      return;
    }

    if (readerBackSource === 'story') {
      document.getElementById(`verse-btn-${targetV}`)?.focus({ preventScroll: true });
    }
    if (targetV <= 1) {
      window.scrollTo(0, 0);
      return;
    }

    const verseEl = document.getElementById(`verse-${targetV}`);
    if (!verseEl) return;

    const headerEl = document.getElementById('reader-sticky-header');
    const headerHeight = headerEl ? headerEl.getBoundingClientRect().height : 0;
    const targetTop = window.scrollY + verseEl.getBoundingClientRect().top - headerHeight - 12;
    window.scrollTo(0, Math.max(0, targetTop));
  }, [screen, chapterData, readerBackSource]);

  // 글자 크기 변경 직후 읽던 절이 화면 같은 위치에 남도록 스크롤 보정
  useLayoutEffect(() => {
    if (screen !== 'reader') return;
    const anchor = fontAnchorRef.current;
    if (!anchor) return;
    fontAnchorRef.current = null;

    const verseEl = document.getElementById(`verse-${anchor.verse}`);
    if (!verseEl) return;

    const headerEl = document.getElementById('reader-sticky-header');
    const headerBottom = headerEl ? headerEl.getBoundingClientRect().bottom : 0;
    const currentOffsetFromHeader = verseEl.getBoundingClientRect().top - headerBottom;
    const delta = currentOffsetFromHeader - anchor.offsetFromHeader;

    if (Math.abs(delta) > 0.5) {
      window.scrollTo(0, Math.max(0, window.scrollY + delta));
    }
  }, [fontSize, screen]);

  const isAnySheetOpen =
    isNavigatorOpen ||
    isCommentaryOpen ||
    isHistoryModalOpen ||
    isRecordsOpen ||
    isSearchOpen ||
    studyVerse !== null;

  // 본문 스크롤 시 현재 읽고 있는 절 추적
  useEffect(() => {
    if (!unlocked || screen !== 'reader' || !chapterData || isAnySheetOpen) {
      return;
    }

    let rafId = 0;
    const detectVisibleVerse = () => {
      const headerEl = document.getElementById('reader-sticky-header');
      const thresholdY = (headerEl ? headerEl.getBoundingClientRect().bottom : 0) + 16;
      const rows = document.querySelectorAll<HTMLElement>('[data-verse]');

      let foundVerse: number | null = null;
      for (const row of rows) {
        const rect = row.getBoundingClientRect();
        if (rect.bottom > thresholdY) {
          const parsed = Number(row.dataset.verse);
          if (!Number.isNaN(parsed)) {
            foundVerse = parsed;
            break;
          }
        }
      }

      if (foundVerse !== null && foundVerse !== activeVerseRef.current) {
        updateActiveVerse(foundVerse);
        if (!returnOrigin) {
          persistLastRead({
            translation,
            book,
            chapter,
            verse: foundVerse,
          });
        }
      }
    };

    const onScroll = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(detectVisibleVerse);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    unlocked,
    screen,
    chapterData,
    isAnySheetOpen,
    returnOrigin,
    translation,
    book,
    chapter,
    updateActiveVerse,
    persistLastRead,
  ]);

  const handleUnlockSuccess = () => {
    saveUnlockedSession();
    setUnlocked(true);
    navigateScreen('home', true);
  };

  const navigateTo = useCallback(
    (
      nextTranslation: TranslationId,
      nextBook: number,
      nextChapter: number,
      nextVerse: number,
      opts?: {
        isSwitch?: boolean;
        highlight?: boolean;
        clearReturnOrigin?: boolean;
        exactScrollY?: number;
        openReader?: boolean;
      },
    ) => {
      if (opts?.clearReturnOrigin) {
        setReturnOrigin(null);
      }

      const targetOpenReader = opts?.openReader ?? true;
      const alreadyInReader = screen === 'reader';
      const sameChapterAndTranslation =
        alreadyInReader &&
        nextTranslation === translation &&
        nextBook === book &&
        nextChapter === chapter &&
        chapterData?.translation === nextTranslation &&
        chapterData?.book === nextBook &&
        chapterData?.chapter === nextChapter;

      pendingIntentRef.current = {
        verse: nextVerse,
        isTranslationSwitch: Boolean(opts?.isSwitch),
        shouldHighlight: Boolean(opts?.highlight ?? nextVerse > 1),
        shouldScroll: true,
        exactScrollY: opts?.exactScrollY,
      };

      if (targetOpenReader && !alreadyInReader) {
        navigateScreen('reader');
      }

      if (sameChapterAndTranslation && chapterData) {
        const resolution = resolveVerseInChapter(chapterData, nextVerse, {
          isTranslationSwitch: Boolean(opts?.isSwitch),
        });
        setVerseNotice(resolution.notice);
        updateActiveVerse(resolution.resolvedVerse);
        setHighlightedVerse(
          opts?.highlight || resolution.resolvedVerse > 1 ? resolution.resolvedVerse : null,
        );
        setSelectedVerse(null);

        if (typeof opts?.exactScrollY === 'number') {
          window.scrollTo(0, Math.max(0, opts.exactScrollY));
        } else {
          const verseEl = document.getElementById(`verse-${resolution.resolvedVerse}`);
          if (verseEl && resolution.resolvedVerse > 1) {
            const headerEl = document.getElementById('reader-sticky-header');
            const headerHeight = headerEl ? headerEl.getBoundingClientRect().height : 0;
            const targetTop =
              window.scrollY + verseEl.getBoundingClientRect().top - headerHeight - 12;
            window.scrollTo(0, Math.max(0, targetTop));
          } else {
            window.scrollTo(0, 0);
          }
        }

        if (!returnOrigin || opts?.clearReturnOrigin) {
          persistLastRead({
            translation: nextTranslation,
            book: nextBook,
            chapter: nextChapter,
            verse: resolution.resolvedVerse,
          });
        }
        return;
      }

      setTranslation(nextTranslation);
      setBook(nextBook);
      setChapter(nextChapter);
    },
    [
      screen,
      translation,
      book,
      chapter,
      chapterData,
      returnOrigin,
      navigateScreen,
      updateActiveVerse,
      persistLastRead,
    ],
  );

  const handleSwitchTranslation = (nextTranslation: TranslationId) => {
    if (screen !== 'reader') {
      setTranslation(nextTranslation);
      return;
    }
    const currentReadingVerse = studyVerse ?? selectedVerse ?? activeVerseRef.current;
    navigateTo(nextTranslation, book, chapter, currentReadingVerse, {
      isSwitch: true,
      highlight: true,
    });
  };

  const handleChangeFontSize = (nextSize: FontSizeLevel) => {
    const anchorVerse = selectedVerse ?? activeVerseRef.current;
    const verseEl = document.getElementById(`verse-${anchorVerse}`);
    const headerEl = document.getElementById('reader-sticky-header');
    const headerBottom = headerEl ? headerEl.getBoundingClientRect().bottom : 0;
    const offsetFromHeader = verseEl ? verseEl.getBoundingClientRect().top - headerBottom : 0;

    fontAnchorRef.current = { verse: anchorVerse, offsetFromHeader };
    setFontSize(nextSize);
    saveFontSize(nextSize);
  };

  const handleSelectVerseInBody = (verse: number | null) => {
    setSelectedVerse(verse);
    if (verse !== null) {
      updateActiveVerse(verse);
      if (!returnOrigin) {
        persistLastRead({ translation, book, chapter, verse });
      }
    }
  };

  const handleOpenVerseStudy = (verse: number, mode: VerseStudyOpenMode, verses?: readonly number[]) => {
    setStudyInitialTab(mode === 'translations' ? 'translations' : 'references');
    setStudyComparisonVerses(mode === 'translations' && verses && verses.length > 1 ? verses : undefined);
    setStudyVerse(verse);
  };

  const handleChangeVerseInStudySheet = (nextVerse: number) => {
    setStudyComparisonVerses(undefined);
    setStudyVerse(nextVerse);
    setSelectedVerse(nextVerse);
    updateActiveVerse(nextVerse);
    if (!returnOrigin) {
      persistLastRead({ translation, book, chapter, verse: nextVerse });
    }
  };

  const captureCurrentScrollY = (): number => {
    if (document.body.style.position === 'fixed' && document.body.style.top) {
      const parsed = Math.abs(parseFloat(document.body.style.top));
      if (!Number.isNaN(parsed)) return parsed;
    }
    return window.scrollY;
  };

  const handleToggleRecord = (type: PersonalRecordType, verse: number, text: string) => {
    setRecords((prev) =>
      togglePersonalRecord(prev, {
        type,
        translation,
        book,
        chapter,
        verse,
        previewText: text,
      }),
    );
  };

  const handleAddUnderlines = (verses: readonly VerseItem[]) => {
    setRecords((prev) => addUnderlineRecords(prev, { translation, book, chapter, verses }));
  };

  const handleRemoveRecord = (id: string) => {
    setRecords((prev) => removePersonalRecord(prev, id));
  };

  const handleOpenSearch = (initialQuery = '') => {
    setSearchInitialQuery(initialQuery);
    setIsSearchOpen(true);
  };

  const handleSelectSearchResult = (
    targetTranslation: TranslationId,
    nextBook: number,
    nextChapter: number,
    nextVerse: number,
  ) => {
    if (screen === 'reader') {
      const originToSave: ReturnOriginState = returnOrigin ?? {
        translation,
        book,
        chapter,
        verse: selectedVerse ?? activeVerseRef.current,
        scrollY: captureCurrentScrollY(),
        reopenStudyVerse: null,
      };
      setReturnOrigin(originToSave);
      setIsCommentaryOpen(false);
      setIsHistoryModalOpen(false);
      setIsNavigatorOpen(false);
      setStudyVerse(null);
      navigateTo(targetTranslation, nextBook, nextChapter, nextVerse, {
        highlight: true,
        openReader: true,
      });
      return;
    }

    setReaderBackSource(
      screen === 'timeline' || screen === 'story' || screen === 'canon' ? screen : null,
    );
    navigateTo(targetTranslation, nextBook, nextChapter, nextVerse, {
      highlight: true,
      clearReturnOrigin: true,
      openReader: true,
    });
  };

  const handleReadFullRelatedChapter = (ref: ScriptureRef, originStudyVerse?: number) => {
    const originToSave: ReturnOriginState = returnOrigin ?? {
      translation,
      book,
      chapter,
      verse: originStudyVerse ?? selectedVerse ?? activeVerseRef.current,
      scrollY: captureCurrentScrollY(),
      reopenStudyVerse: originStudyVerse ?? null,
    };
    setReturnOrigin(originToSave);
    setIsCommentaryOpen(false);
    setIsHistoryModalOpen(false);
    setStudyVerse(null);
    navigateTo(translation, ref.book, ref.chapter, ref.verseStart, {
      highlight: true,
    });
  };

  const handleReturnToOrigin = () => {
    if (!returnOrigin) return;
    const dest = returnOrigin;
    setReturnOrigin(null);
    const cleanPos: ReadingPosition = {
      translation: dest.translation,
      book: dest.book,
      chapter: dest.chapter,
      verse: dest.verse,
    };
    persistLastRead(cleanPos);
    navigateTo(dest.translation, dest.book, dest.chapter, dest.verse, {
      highlight: true,
      clearReturnOrigin: true,
      exactScrollY: dest.scrollY,
    });
  };

  const currentChapterHistoryContext = useMemo(
    () =>
      findChapterHistoryContext(
        historyDataset,
        book,
        chapter,
        selectedVerse ?? activeVerse,
      ),
    [historyDataset, book, chapter, selectedVerse, activeVerse],
  );

  // 역사 연대표 모달에서 전체 화면으로 이동
  const handleOpenFullTimelineFromReader = () => {
    setIsHistoryModalOpen(false);
    setTimelineBackToReader({
      translation,
      book,
      chapter,
      verse: selectedVerse ?? activeVerseRef.current,
      scrollY: captureCurrentScrollY(),
    });
    setSavedTimelineState(null);
    setTimelineAnchorOverride(currentChapterHistoryContext);
    navigateScreen('timeline');
    window.scrollTo(0, 0);
  };

  // 연대표에서 말씀 클릭 -> 본문 화면으로 이동 (뒤로 가기용 연대표 상태 저장)
  const handleSelectPassageFromTimeline = (ref: ScriptureRef, viewState: TimelineViewState) => {
    latestTimelineStateRef.current = viewState;
    window.clearTimeout(timelineSaveTimer.current);
    if (screen === 'timeline') {
      window.history.replaceState({ ...window.history.state, timeline: viewState }, '');
    }
    setSavedTimelineState(viewState);
    setReaderBackSource('timeline');
    setTimelineBackToReader(null);
    navigateTo(translation, ref.book, ref.chapter, ref.verseStart, {
      highlight: true,
      clearReturnOrigin: true,
      openReader: true,
    });
  };

  function openStory(step?: StoryStep, passage?: StoryStep['readings'][number]) {
    if (step) {
      setChronology(prev => ({ ...prev, view: 'story', era: step.era.id, reading: passage?.id }));
    }
    storyScroll.current = screen === 'story' && passage ? window.scrollY : 0;
    if (passage) {
      const { book, chapter, verseStart } = passage.ref;
      setReaderBackSource('story');
      navigateTo(translation, book, chapter, verseStart, { highlight: true, clearReturnOrigin: true });
      window.history.replaceState({ screen: 'reader', fromStory: true }, '');
    } else {
      navigateScreen('story');
    }
  }

  function openTimeline(eraId?: StoryStep['era']['id']) {
    setTimelineBackToReader(null);
    setTimelineAnchorOverride(null);
    const latest = latestTimelineStateRef.current;
    if (eraId && (latest?.activeChronicle?.id !== eraId || latest.displayMode !== 'era')) {
      setSavedTimelineState({
        scrollLeft: 0, scrollTop: 0, zoomIndex: 3, categoryFilter: 'ALL', displayMode: 'era',
        activeEraId: eraId, activeChronicle: { kind: 'era', id: eraId }, selection: { kind: 'era', id: eraId },
      });
    } else {
      setSavedTimelineState(latest);
    }
    navigateScreen('timeline');
    window.scrollTo(0, 0);
  }

  // 본문 화면 헤더에서 '← 연대표' 또는 '← 성경 목차' 클릭 시 복귀
  const handleReaderBack = () => {
    if (readerBackSource === 'story') {
      navigateScreen('story');
      return;
    }
    if (readerBackSource === 'timeline') {
      if (latestTimelineStateRef.current) {
        setSavedTimelineState(latestTimelineStateRef.current);
      }
      navigateScreen('timeline');
      return;
    }
    if (readerBackSource === 'canon') {
      navigateScreen('canon');
      window.scrollTo(0, 0);
    }
  };

  const recordIdSet = useMemo(() => new Set(records.map((r) => r.id)), [records]);
  const studyVersesInChapter = useMemo(() => {
    const arr = studyIndex?.studyVersesByChapter[`${book}_${chapter}`] ?? [];
    return new Set<number>(arr);
  }, [studyIndex, book, chapter]);

  const resumeLabel = lastReadPos
    ? `${formatVerseRef(
        lastReadPos.book,
        lastReadPos.chapter,
        lastReadPos.verse,
        'kr',
      )} · ${getTranslationLabel(lastReadPos.translation)}`
    : null;

  if (!unlocked) {
    return (
      <EntryGate
        hasResumeRecord={Boolean(lastReadPos)}
        resumeSummaryLabel={resumeLabel}
        onUnlockSuccess={handleUnlockSuccess}
      />
    );
  }

  const currentBookOverview = commentaryIndex?.bookOverviews[String(book)] ?? null;

  // 마지막 읽던 위치 기준의 연대표 기본 앵커 (메인 -> 연대순 읽기 직접 진입 시 '현재 위치 복귀' 기준점 지원)
  const fallbackAnchorFromLastRead = lastReadPos
    ? findChapterHistoryContext(
        historyDataset,
        lastReadPos.book,
        lastReadPos.chapter,
        lastReadPos.verse,
      )
    : null;

  return (
    <>
      {screen === 'home' ? (
        <MainHome
          translation={translation}
          lastReadPos={lastReadPos}
          recordsCount={records.length}
          onSelectCanonicalPath={() => {
            navigateScreen('canon');
            window.scrollTo(0, 0);
          }}
          onSelectChronologicalPath={() => openTimeline()}
          onOpenStory={() => openStory()}
          preferTimeline={chronology.view === 'timeline'}
          storyLabel={chronology.era === story?.era.id ? reading?.ref.label ?? story?.era.nameKo : undefined}
          onResumeReading={(pos) => {
            setReaderBackSource(null);
            navigateTo(pos.translation, pos.book, pos.chapter, pos.verse, {
              highlight: pos.verse > 1,
              clearReturnOrigin: true,
              openReader: true,
            });
          }}
          onSwitchTranslation={handleSwitchTranslation}
          onOpenSearch={() => handleOpenSearch('')}
          onOpenRecords={() => setIsRecordsOpen(true)}
        />
      ) : null}

      {screen === 'canon' ? (
        <PassageNavigator
          isOpen
          mode="page"
          currentBook={book}
          currentChapter={chapter}
          currentVerse={activeVerse}
          translation={translation}
          onSwitchTranslation={handleSwitchTranslation}
          onSearchFullText={(q) => handleOpenSearch(q)}
          onSelectPassage={(nextB, nextC, nextV) => {
            setReaderBackSource('canon');
            navigateTo(translation, nextB, nextC, nextV, {
              highlight: nextV > 1,
              clearReturnOrigin: true,
              openReader: true,
            });
          }}
          onClose={() => {
            navigateScreen('home');
            window.scrollTo(0, 0);
          }}
        />
      ) : null}

      {screen === 'timeline' || screen === 'story' ? (
        <div className="timeline-page-shell">
          <header className="subpage-header">
            <div className="subpage-header-left">
              <button
                type="button"
                className={screen === 'timeline' ? 'nav-back-btn timeline-home-btn' : 'nav-back-btn'}
                onClick={() => {
                  setTimelineBackToReader(null);
                  navigateScreen('home');
                  window.scrollTo(0, 0);
                }}
                aria-label={screen === 'timeline' ? '홈' : '메인 홈 화면으로 이동'}
              >
                {screen === 'timeline' ? (
                  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 10.5 12 3l9 7.5M5 9v12h5v-7h4v7h5V9" />
                  </svg>
                ) : '홈'}
              </button>

              {screen === 'timeline' && timelineBackToReader ? (
                <button
                  type="button"
                  className="reader-back-route-btn"
                  onClick={() => {
                    const dest = timelineBackToReader;
                    setTimelineBackToReader(null);
                    navigateTo(dest.translation, dest.book, dest.chapter, dest.verse, {
                      highlight: dest.verse > 1,
                      exactScrollY: dest.scrollY,
                      openReader: true,
                    });
                  }}
                >
                  ← 읽던 본문 <span>({getChapterLabel(timelineBackToReader.book, timelineBackToReader.chapter, 'kr')})</span>
                </button>
              ) : null}

              <div>
                <h1 className="subpage-title">
                  {screen === 'story' ? '이야기 따라 읽기' : <><span>연대순 읽기 · </span>역사 연대표</>}
                </h1>
                <p className="subpage-subtitle">
                  {screen === 'story' ? '12시대의 주요 본문 30곳을 따라 읽습니다.' : '시대 · 왕국 · 인물 · 사건을 선택해 연결된 성경 본문으로 바로 이동합니다'}
                </p>
              </div>
              {screen === 'story' && (
                <button type="button" className="nav-back-btn story-switch"
                  onClick={() => openTimeline(chronology.target ? undefined : story?.era.id)}>
                  역사 연대표
                </button>
              )}
            </div>

            <div className="subpage-header-right">
              {screen === 'story' && (
                <div className="translation-toggle" role="group" aria-label="번역본 선택">
                  <button
                    type="button"
                    className={`tr-btn ${translation === 'kr' ? 'tr-btn-active' : ''}`}
                    aria-pressed={translation === 'kr'}
                    onClick={() => {
                      if (translation !== 'kr') handleSwitchTranslation('kr');
                    }}
                  >
                    개역개정
                  </button>
                  <button
                    type="button"
                    className={`tr-btn ${translation === 'en' ? 'tr-btn-active' : ''}`}
                    aria-pressed={translation === 'en'}
                    onClick={() => {
                      if (translation !== 'en') handleSwitchTranslation('en');
                    }}
                  >
                    NIV
                  </button>
                </div>
              )}

              <button
                type="button"
                className="toolbar-action-btn"
                onClick={() => handleOpenSearch('')}
                aria-label="본문 검색 열기"
              >
                검색
              </button>

              {screen === 'story' && (
                <button
                  type="button"
                  className="toolbar-action-btn"
                  onClick={() => setIsRecordsOpen(true)}
                  aria-label={`내 기록 열기${records.length > 0 ? ` (${records.length}개)` : ''}`}
                >
                  <span>내 기록</span>
                  {records.length > 0 ? <span className="records-badge">{records.length}</span> : null}
                </button>
              )}
            </div>
          </header>

          <main className="timeline-page-main">
            {historyLoading && !historyDataset ? (
              <div className="study-state-box">
                <p className="study-state-text">역사 연대표를 불러오는 중입니다...</p>
              </div>
            ) : historyError || !historyDataset ? (
              <div className="study-state-box study-error-box" role="alert">
                <p className="study-error-text">
                  {historyError ?? '역사 연대표를 표시할 수 없습니다.'}
                </p>
                <button type="button" className="study-retry-btn" onClick={fetchHistory}>
                  다시 시도
                </button>
              </div>
            ) : screen === 'story' ? (
              <StoryGuide steps={steps} index={storyIndex} dataset={historyDataset} savedId={reading?.id}
                onChoose={openStory} onChart={openTimeline} scrollY={storyScroll.current} />
            ) : (
              <HistoryTimeline
                journeyMap={commentaryIndex?.maps['paul-mediterranean']}
                preferredTarget={timelineAnchorOverride || timelineBackToReader ? undefined : chronology.target}
                preferredMode={timelineAnchorOverride || timelineBackToReader ? 'era' : chronology.mode === 'vertical'
                  ? historyDataset.specialChronicles?.some(special => special.id === chronology.target) ? 'era' : 'focus'
                  : chronology.mode}
                variant="page"
                dataset={historyDataset}
                translation={translation}
                anchorMapping={timelineAnchorOverride ?? fallbackAnchorFromLastRead}
                initialViewState={normalizeTimelinePageState(savedTimelineState)}
                onViewStateChange={(st) => {
                  latestTimelineStateRef.current = st;
                  // Keep per-entry scroll/zoom without writing every scroll event to local storage.
                  window.clearTimeout(timelineSaveTimer.current);
                  timelineSaveTimer.current = window.setTimeout(() => {
                    if (window.location.hash === '#/timeline') {
                      window.history.replaceState({ ...window.history.state, screen: 'timeline', timeline: st }, '');
                    }
                  }, 100);
                  const mode = st.displayMode;
                  const target = st.activeChronicle?.id;
                  if (mode && mode !== 'all' && !timelineBackToReader &&
                    (mode !== chronology.mode || target !== chronology.target)) {
                    setChronology(prev => ({ ...prev, mode, target }));
                  }
                }}
                onSelectPassage={handleSelectPassageFromTimeline}
              />
            )}
          </main>
        </div>
      ) : null}

      {screen === 'reader' ? (
        <div className="app-shell">
          <ReaderHeader
            book={book}
            chapter={chapter}
            translation={translation}
            fontSize={fontSize}
            recordsCount={records.length}
            backLabel={
              readerBackSource === 'story' ? '이야기 따라 읽기'
                : readerBackSource === 'timeline' ? '연대표'
                : readerBackSource === 'canon' ? '성경 목차' : null
            }
            onBack={readerBackSource ? handleReaderBack : null}
            onGoHome={() => {
              setIsNavigatorOpen(false);
              setIsCommentaryOpen(false);
              setIsHistoryModalOpen(false);
              setIsSearchOpen(false);
              setStudyVerse(null);
              navigateScreen('home');
              window.scrollTo(0, 0);
            }}
            onOpenNavigator={() => setIsNavigatorOpen(true)}
            onSwitchTranslation={handleSwitchTranslation}
            onChangeFontSize={handleChangeFontSize}
            onOpenCommentary={() => setIsCommentaryOpen(true)}
            onOpenSearch={() => handleOpenSearch('')}
            onOpenRecords={() => setIsRecordsOpen(true)}
          />

          <ChapterView
            key={`${translation}:${book}:${chapter}`}
            chapterData={chapterData}
            loading={loadingChapter}
            error={chapterError}
            fontSize={fontSize}
            highlightedVerse={highlightedVerse}
            selectedVerse={selectedVerse}
            verseNotice={verseNotice}
            returnOrigin={returnOrigin}
            recordIds={recordIdSet}
            studyVersesInChapter={studyVersesInChapter}
            chapterCommentary={
              chapterCommentary?.book === book && chapterCommentary.chapter === chapter
                ? chapterCommentary
                : null
            }
            isChapterExplanationOpen={isChapterExplanationOpen}
            onChapterExplanationOpenChange={setIsChapterExplanationOpen}
            continuation={readerBackSource === 'story' && !returnOrigin &&
              reading?.ref.book === book && reading.ref.chapter === chapter ? {
                verse: reading.ref.verseEnd ?? reading.ref.verseStart,
                content: <StoryContinuation steps={steps} index={storyIndex} reading={reading} onChoose={openStory} />,
              } : undefined}
            readingFacts={readingFacts[`${book}_${chapter}`]}
            historyDataset={historyDataset}
            chapterHistoryContext={currentChapterHistoryContext}
            onDismissNotice={() => setVerseNotice(null)}
            onSelectVerse={handleSelectVerseInBody}
            onToggleRecord={handleToggleRecord}
            onAddUnderlines={handleAddUnderlines}
            onOpenVerseStudy={handleOpenVerseStudy}
            onSelectHistoryPassage={(ref) => handleReadFullRelatedChapter(ref)}
            onOpenHistoryModal={() => setIsHistoryModalOpen(true)}
            onNavigateChapter={(nextB, nextC, nextV) =>
              navigateTo(translation, nextB, nextC, nextV, { highlight: false })
            }
            onReturnToOrigin={handleReturnToOrigin}
          />

          <PassageNavigator
            isOpen={isNavigatorOpen}
            mode="sheet"
            currentBook={book}
            currentChapter={chapter}
            currentVerse={activeVerse}
            translation={translation}
            onSearchFullText={(q) => handleOpenSearch(q)}
            onSelectPassage={(nextB, nextC, nextV) =>
              navigateTo(translation, nextB, nextC, nextV, {
                highlight: nextV > 1,
                clearReturnOrigin: true,
              })
            }
            onClose={() => setIsNavigatorOpen(false)}
          />

          <VerseStudySheet
            isOpen={studyVerse !== null}
            book={book}
            chapter={chapter}
            verse={studyVerse ?? activeVerse}
            translation={translation}
            chapterData={chapterData}
            chapterCommentary={chapterCommentary}
            bookOverview={currentBookOverview}
            recordIds={recordIdSet}
            initialTab={studyInitialTab}
            comparisonVerses={studyComparisonVerses}
            onChangeVerse={handleChangeVerseInStudySheet}
            onToggleRecord={handleToggleRecord}
            onSwitchTranslation={handleSwitchTranslation}
            onNavigateToRelated={(ref, originVerse) =>
              handleReadFullRelatedChapter(ref, originVerse)
            }
            onOpenBookOverview={() => setIsCommentaryOpen(true)}
            onClose={() => setStudyVerse(null)}
          />

          <CommentarySheet
            isOpen={isCommentaryOpen}
            book={book}
            chapter={chapter}
            translation={translation}
            chapterCommentary={null}
            bookOverview={currentBookOverview}
            onReadFullRelatedChapter={(ref) => handleReadFullRelatedChapter(ref)}
            onClose={() => setIsCommentaryOpen(false)}
          />

          <HistoryTimelineModal
            isOpen={isHistoryModalOpen}
            book={book}
            chapter={chapter}
            translation={translation}
            dataset={historyDataset}
            anchorMapping={currentChapterHistoryContext}
            onSelectPassage={(ref) => handleReadFullRelatedChapter(ref)}
            onOpenFullTimeline={handleOpenFullTimelineFromReader}
            onClose={() => setIsHistoryModalOpen(false)}
          />
        </div>
      ) : null}

      <MyRecordsModal
        isOpen={isRecordsOpen}
        records={records}
        onJumpToRecord={(pos) => {
          setReaderBackSource(null);
          navigateTo(pos.translation, pos.book, pos.chapter, pos.verse, {
            highlight: true,
            clearReturnOrigin: true,
            openReader: true,
          });
        }}
        onRemoveRecord={handleRemoveRecord}
        onClose={() => setIsRecordsOpen(false)}
      />

      <BibleSearchModal
        isOpen={isSearchOpen}
        initialQuery={searchInitialQuery}
        translation={translation}
        currentBook={screen === 'reader' ? book : lastReadPos?.book ?? null}
        isFromReader={screen === 'reader'}
        onSelectResult={handleSelectSearchResult}
        onClose={() => {
          setIsSearchOpen(false);
          setSearchInitialQuery('');
        }}
      />
    </>
  );
}
