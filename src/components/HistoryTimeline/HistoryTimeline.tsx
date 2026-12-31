import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  buildDedicatedEraChartLayout,
  buildProportionalAxisTicks,
  DATE_PRECISION_LABELS_KO,
  getProportionalStartX,
  getRecommendedZoomIndexForEra,
  getTotalCanvasWidth,
  historicalSpanYears,
  packTimelineTracks,
  PERIOD_KIND_LABELS_KO,
  PERIOD_SCALE_LABELS_KO,
  RECORD_TYPE_LABELS_KO,
  relativeOrderToSegment,
  resolveContemporaryItems,
  resolveRelatedPeopleItems,
  TIMELINE_ZOOM_PRESETS,
  yearToX,
} from '../../services/historyDataService';
import { trackInk } from './chartAtlas';
import { ChartLegend } from './ChartLegend';
import { EraFocus } from './EraFocus';
import { focusGroups, scaleNote } from '../../services/eraFocus';
import type { BibleMapMeta, ScriptureRef, TranslationId } from '../../types/bible';
import type {
  ActiveChronicleTarget,
  BibleHistoryDataset,
  ChapterHistoryMapping,
  HistoryEraId,
  HistoryPassageLink,
  SpecialChronicle,
  SpecialChronicleEvent,
  SpecialChronicleId,
  TimelineCategoryFilter,
  TimelineDisplayMode,
  TimelineEra,
  TimelineItem,
  TimelineSelection,
  TimelineViewState,
} from '../../types/history';
import { canonicalIdToScriptureRef } from '../../utils/verseId';
import { getCurrentChurchSeason } from '../../utils/churchCalendar';
import { DedicatedEraChartView } from './DedicatedEraChartView';
import { TimelineStudyNotesView } from './TimelineStudyNotesView';
import { TimelineVerticalView } from './TimelineVerticalView';

interface HistoryTimelineProps {
  dataset: BibleHistoryDataset;
  translation: TranslationId;
  variant?: 'page' | 'embedded' | 'modal';
  anchorMapping?: ChapterHistoryMapping | null;
  initialViewState?: TimelineViewState | null;
  preferredMode?: Exclude<TimelineDisplayMode, 'all'>;
  journeyMap?: BibleMapMeta;
  preferredTarget?: string;
  onViewStateChange?: (state: TimelineViewState) => void;
  onSelectPassage: (ref: ScriptureRef, currentState: TimelineViewState) => void;
  onOpenFullTimeline?: () => void;
}

const SUB_LANE_HEIGHT_PX = 34;
const TRACK_PAD_Y_PX = 6;

const PRIMARY_MODES = [
  { mode: 'focus', labelKo: '시대 맞춤', shortDescKo: '시대별 주요 인물과 사건' },
  { mode: 'era', labelKo: '차트', shortDescKo: '시대별 가로 연대표' },
] as const;

const MODAL_MODES: readonly {
  mode: TimelineDisplayMode;
  labelKo: string;
  shortDescKo: string;
}[] = [
  { mode: 'era', labelKo: '🔍 시대별 차트', shortDescKo: '맞춤 행·가변 축척' },
  { mode: 'vertical', labelKo: '📱 세로 읽기', shortDescKo: '모바일 세로 카드' },
  { mode: 'notes', labelKo: '📖 연대 노트', shortDescKo: '시대별 역사 해설' },
];

export function HistoryTimeline({
  dataset,
  translation,
  variant = 'page',
  anchorMapping = null,
  initialViewState = null,
  journeyMap,
  preferredMode,
  preferredTarget,
  onViewStateChange,
  onSelectPassage,
  onOpenFullTimeline,
}: HistoryTimelineProps) {
  const erasById = useMemo(
    () => new Map<HistoryEraId, TimelineEra>(dataset.eras.map((e) => [e.id, e])),
    [dataset.eras],
  );
  const itemsById = useMemo(
    () => new Map<string, TimelineItem>(dataset.items.map((i) => [i.id, i])),
    [dataset.items],
  );
  const specials = useMemo(() => dataset.specialChronicles ?? [], [dataset.specialChronicles]);
  const specialsById = useMemo(
    () => new Map<SpecialChronicleId, SpecialChronicle>(specials.map((s) => [s.id, s])),
    [specials],
  );

  // 초기 확대 수준 및 초기 선택 결정
  const defaultZoomIndex = useMemo(() => {
    if (initialViewState) return initialViewState.zoomIndex;
    if (anchorMapping) {
      const anchorEra = erasById.get(anchorMapping.eraId);
      return anchorEra ? Math.max(3, getRecommendedZoomIndexForEra(anchorEra)) : 3;
    }
    return 3;
  }, [initialViewState, anchorMapping, erasById]);

  const preferredEra = dataset.eras.find(era => era.id === preferredTarget);
  const preferredSpecial = specials.find(sp => sp.id === preferredTarget);
  const defaultEraId: HistoryEraId =
    initialViewState?.activeEraId ?? preferredEra?.id ?? anchorMapping?.eraId ?? 'divided_kingdom';

  const defaultSelection = useMemo<TimelineSelection | null>(() => {
    if (initialViewState?.selection) return initialViewState.selection;
    if (preferredEra) return { kind: 'era', id: preferredEra.id };
    if (anchorMapping) {
      const firstPrimary = anchorMapping.primaryItemIds[0];
      if (firstPrimary && itemsById.has(firstPrimary)) {
        return { kind: 'item', id: firstPrimary };
      }
      return { kind: 'era', id: anchorMapping.eraId };
    }
    return { kind: 'era', id: 'divided_kingdom' };
  }, [initialViewState, anchorMapping, itemsById, preferredEra]);

  const [displayMode, setDisplayMode] = useState<TimelineDisplayMode>(
    initialViewState?.displayMode && initialViewState.displayMode !== 'all'
      ? initialViewState.displayMode
      : preferredMode ?? (variant === 'page' && !preferredSpecial &&
        window.matchMedia?.('(max-width: 768px), (max-width: 1024px) and (max-height: 520px)').matches ? 'focus' : 'era'),
  );
  const [activeChronicle, setActiveChronicle] = useState<ActiveChronicleTarget>(
    initialViewState?.activeChronicle ?? (preferredSpecial
      ? { kind: 'special', id: preferredSpecial.id }
      : { kind: 'era', id: defaultEraId }),
  );
  const [verticalScope, setVerticalScope] = useState<'selected' | 'all'>(
    initialViewState?.verticalScope ?? 'selected',
  );
  const [notesScope, setNotesScope] = useState<'selected' | 'all'>(initialViewState?.notesScope ?? 'all');
  const [zoomIndex, setZoomIndex] = useState<number>(defaultZoomIndex);
  const [earlyChurchScope, setEarlyChurchScope] = useState<'all' | 'acts'>(initialViewState?.earlyChurchScope ?? 'all');
  const categoryFilter: TimelineCategoryFilter = 'ALL';
  const [activeEraId, setActiveEraId] = useState<HistoryEraId | null>(defaultEraId);
  const [selection, setSelection] = useState<TimelineSelection | null>(defaultSelection);
  const [focusGroup, setFocusGroup] = useState(initialViewState?.focusGroup);
  const [focusYear, setFocusYear] = useState(initialViewState?.focusYear);
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    const nextMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const timer = window.setTimeout(() => setToday(new Date()), nextMidnight.getTime() - Date.now() + 100);
    return () => window.clearTimeout(timer);
  }, [today]);

  // 모바일 가시 면적 확보를 위한 바텀시트·전체화면·기준안내 접힘 상태
  const [isDetailSheetOpen, setIsDetailSheetOpen] = useState<boolean>(() => {
    if (typeof initialViewState?.isDetailOpen === 'boolean') {
      return initialViewState.isDetailOpen;
    }
    return (
      initialViewState?.selection?.kind === 'item' ||
      initialViewState?.selection?.kind === 'special_event'
    );
  });
  const [isScaleNoticeOpen, setIsScaleNoticeOpen] = useState<boolean>(false);
  const [showAnchor, setShowAnchor] = useState(initialViewState?.showAnchor ?? true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useBodyScrollLock(isFullscreen);

  const viewportRef = useRef<HTMLDivElement>(null);
  const chroniclePillsRef = useRef<HTMLDivElement>(null);
  const modePositions = useRef<NonNullable<TimelineViewState['positions']>>({ ...initialViewState?.positions });
  const [specialBackgroundOrigin, setSpecialBackgroundOrigin] = useState<'era' | 'vertical'>(
    initialViewState?.specialBackgroundOrigin ?? 'era',
  );
  const backgroundControlRef = useRef<HTMLButtonElement>(null);
  const focusBackgroundControl = useRef(false);
  const pendingItem = useRef<string | null>(null);
  const pendingYear = useRef<number | null>(null);
  const openChart = useRef(initialViewState == null);
  const pendingScrollLeftRef = useRef<number | null>(
    initialViewState ? initialViewState.scrollLeft : null,
  );
  const pendingScrollTopRef = useRef<number | null>(
    initialViewState ? initialViewState.scrollTop : null,
  );
  const pendingChronicleScrollRef = useRef<ActiveChronicleTarget | null>(
    !initialViewState && displayMode === 'notes' ? activeChronicle : null,
  );
  const didInitialAutoScrollRef = useRef<boolean>(false);
  const pillDragRef = useRef({ pointerId: -1, startX: 0, startLeft: 0, moved: false });
  const suppressPillClickRef = useRef(false);

  // PC 마우스 드래그 패닝 상태
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    startScrollLeft: number;
    startScrollTop: number;
  }>({
    active: false,
    moved: false,
    startClientX: 0,
    startClientY: 0,
    startScrollLeft: 0,
    startScrollTop: 0,
  });

  const zoom = TIMELINE_ZOOM_PRESETS[zoomIndex] ?? TIMELINE_ZOOM_PRESETS[2];
  const canvasWidth = useMemo(() => getTotalCanvasWidth(zoom), [zoom]);
  const propStartX = useMemo(() => getProportionalStartX(zoom), [zoom]);
  const axisTicks = useMemo(() => buildProportionalAxisTicks(zoom), [zoom]);

  const packedTracks = useMemo(
    () => packTimelineTracks(dataset.items, zoom, categoryFilter),
    [dataset.items, zoom, categoryFilter],
  );

  // 시대별 전용 차트 레이아웃 (맞춤 행 + 가변 축척 압축)
  const dedicatedEraObj = useMemo(() => {
    const eid =
      activeChronicle.kind === 'era'
        ? activeChronicle.id
        : activeEraId ?? 'divided_kingdom';
    return erasById.get(eid) ?? dataset.eras[0];
  }, [activeChronicle, activeEraId, dataset.eras, erasById]);

  const dedicatedEraLayout = useMemo(() => {
    if (displayMode !== 'era' || activeChronicle.kind !== 'era') return null;
    return buildDedicatedEraChartLayout(
      dedicatedEraObj,
      dataset.items,
      zoomIndex,
      categoryFilter,
      earlyChurchScope,
    );
  }, [activeChronicle, categoryFilter, dataset.items, dedicatedEraObj, displayMode, zoomIndex, earlyChurchScope]);

  const activeSpecialChronicle = useMemo(
    () =>
      activeChronicle.kind === 'special' ? specialsById.get(activeChronicle.id) ?? null : null,
    [activeChronicle, specialsById],
  );
  const comparisonYear = focusYear != null && dedicatedEraLayout &&
    dedicatedEraObj.startYear != null && dedicatedEraObj.endYear != null &&
    focusYear >= dedicatedEraObj.startYear && focusYear <= dedicatedEraObj.endYear
    ? focusYear : undefined;
  const currentAnchor = comparisonYear == null && anchorMapping &&
    activeChronicle.id === anchorMapping.eraId && showAnchor;
  const chartScale = activeSpecialChronicle?.nameKo ?? (
    earlyChurchScope === 'acts' && dedicatedEraObj.id === 'early_church'
      ? '서신은 동시대 집필 자료'
      : comparisonYear != null ? `비교 시점 · BC ${-comparisonYear}년경` : scaleNote(dedicatedEraObj.id)
  );
  const currentChurchSeason = getCurrentChurchSeason(today);
  const festivalTodayLabel = `오늘(${today.getMonth() + 1}.${today.getDate()}) · ${currentChurchSeason.label}`;

  // 12시대 + 특집 순차 탐색 목록
  const chronicleSequence = useMemo<ActiveChronicleTarget[]>(() => {
    const list: ActiveChronicleTarget[] = dataset.eras.map((e) => ({
      kind: 'era',
      id: e.id,
    }));
    for (const sp of specials) {
      list.push({ kind: 'special', id: sp.id });
    }
    return list;
  }, [dataset.eras, specials]);

  const currentChronicleSeqIndex = useMemo(() => {
    const idx = chronicleSequence.findIndex(
      (c) => c.kind === activeChronicle.kind && c.id === activeChronicle.id,
    );
    return idx >= 0 ? idx : 0;
  }, [activeChronicle, chronicleSequence]);

  const chroniclePositionLabel = `${currentChronicleSeqIndex + 1} / ${chronicleSequence.length}`;

  const getLeftColWidth = useCallback((): number => {
    if (typeof window !== 'undefined' && window.innerWidth <= 480) {
      return 86;
    }
    return 118;
  }, []);

  const currentPosition = useCallback(() => {
    const vp = viewportRef.current;
    return {
      scrollLeft: vp ? vp.scrollLeft : 0,
      scrollTop: vp ? vp.scrollTop : 0,
      zoomIndex,
      categoryFilter,
      activeEraId,
      selection,
      isDetailOpen: isDetailSheetOpen,
      displayMode, focusGroup, focusYear, showAnchor, specialBackgroundOrigin,
      activeChronicle,
      verticalScope,
      notesScope,
      earlyChurchScope,
    };
  }, [
    zoomIndex,
    categoryFilter,
    activeEraId,
    selection,
    isDetailSheetOpen,
    displayMode, focusGroup, focusYear, showAnchor, specialBackgroundOrigin,
    activeChronicle,
    verticalScope,
    notesScope,
    earlyChurchScope,
  ]);

  // Keep one flat snapshot per view when a passage unmounts the timeline.
  const buildCurrentState = useCallback((): TimelineViewState => ({
    ...currentPosition(),
    positions: { ...modePositions.current },
  }), [currentPosition]);

  // 상태 변경 시 부모에 최신 연대표 상태 동기화
  useEffect(() => {
    onViewStateChange?.(buildCurrentState());
  }, [buildCurrentState, onViewStateChange]);

  // Escape 키로 상세 바텀시트 -> 전체화면 순서대로 닫기
  useEffect(() => {
    if (!isDetailSheetOpen && !isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target instanceof Element && e.target.closest('dialog[open]'))) return;
      if (isDetailSheetOpen) {
        e.preventDefault();
        e.stopPropagation();
        setIsDetailSheetOpen(false);
        return;
      }
      if (isFullscreen) {
        e.preventDefault();
        e.stopPropagation();
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isDetailSheetOpen, isFullscreen]);

  const computeCenterScrollForX = useCallback(
    (targetCenterX: number): number => {
      const vp = viewportRef.current;
      const clientW = vp?.clientWidth || 640;
      const leftColW = getLeftColWidth();
      const usableW = Math.max(180, clientW - leftColW);
      return Math.max(0, Math.round(targetCenterX - usableW / 2));
    },
    [getLeftColWidth],
  );

  const getAnchorGeometry = useCallback(
    (targetZoom = zoom): { x: number; width: number; centerX: number; label: string } | null => {
      if (!anchorMapping) return null;
      if (
        anchorMapping.datePrecision === 'undetermined' ||
        anchorMapping.focusStartYear === null ||
        anchorMapping.focusEndYear === null
      ) {
        const seg = relativeOrderToSegment(
          anchorMapping.focusRelativeOrder ?? 1,
          1,
          targetZoom,
        );
        return {
          x: seg.x,
          width: Math.max(36, seg.width),
          centerX: seg.x + seg.width / 2,
          label: anchorMapping.displayPeriodKo,
        };
      }
      const x = yearToX(anchorMapping.focusStartYear, targetZoom);
      const span = historicalSpanYears(anchorMapping.focusStartYear, anchorMapping.focusEndYear);
      const width = Math.max(20, span * targetZoom.pxPerYear);
      return {
        x,
        width,
        centerX: x + width / 2,
        label: anchorMapping.displayPeriodKo,
      };
    },
    [anchorMapping, zoom],
  );

  const anchorGeometry = useMemo(() => getAnchorGeometry(zoom), [getAnchorGeometry, zoom]);

  const dedicatedAnchorXRange = useMemo(() => {
    if (comparisonYear != null && dedicatedEraLayout) {
      const x = dedicatedEraLayout.yearOrOrderToX(comparisonYear);
      return { x, width: 2, centerX: x };
    }
    if (!showAnchor || !anchorMapping || !dedicatedEraLayout || anchorMapping.eraId !== dedicatedEraLayout.era.id ||
      (anchorMapping.eraId === 'early_church' && earlyChurchScope === 'acts' && (anchorMapping.focusStartYear ?? 0) > 62)) {
      return null;
    }
    const g = dedicatedEraLayout.spanToGeometry(
      anchorMapping.focusStartYear,
      anchorMapping.focusEndYear,
      anchorMapping.focusRelativeOrder,
      1,
    );
    return {
      x: g.x,
      width: Math.max(24, g.width),
      centerX: g.x + g.width / 2,
    };
  }, [anchorMapping, dedicatedEraLayout, showAnchor, earlyChurchScope, comparisonYear]);

  useLayoutEffect(() => {
    const bar = chroniclePillsRef.current;
    const active = bar?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!bar || !active) return;
    const resize = () => {
      const rect = active.getBoundingClientRect();
      const area = bar.getBoundingClientRect();
      if (rect.left < area.left || rect.right > area.right) bar.scrollLeft += rect.left - area.left - (area.width - rect.width) / 2;
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [activeChronicle, displayMode, isFullscreen]);

  const revealItem = useCallback((id: string) => {
    const vp = viewportRef.current;
    const target = vp?.querySelector<HTMLElement>(`[data-item-id="${id}"]`);
    if (!vp || !target || !vp.clientWidth) return;
    const box = target.getBoundingClientRect();
    const bounds = vp.getBoundingClientRect();
    const ruler = vp.querySelector('.timeline-sticky-header')?.clientHeight ?? 0;
    const left = ruler ? getLeftColWidth() : 0;
    if (ruler) vp.scrollLeft += box.left - bounds.left - left + (box.width - (vp.clientWidth-left)) / 2;
    if (box.top < bounds.top + ruler || box.bottom > bounds.bottom) {
      vp.scrollTop += box.top - bounds.top - ruler - Math.max(0, (vp.clientHeight-ruler-box.height)/2);
    }
  }, [getLeftColWidth]);

  // 초기 마운트·뷰 전환·스크롤 복원 처리
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    if (pendingScrollLeftRef.current !== null || pendingScrollTopRef.current !== null) {
      if (pendingScrollLeftRef.current !== null) {
        vp.scrollLeft = pendingScrollLeftRef.current;
      }
      if (pendingScrollTopRef.current !== null) {
        vp.scrollTop = pendingScrollTopRef.current;
      }
      pendingScrollLeftRef.current = null;
      pendingScrollTopRef.current = null;
      didInitialAutoScrollRef.current = true;
      return;
    }

    if (!didInitialAutoScrollRef.current) {
      didInitialAutoScrollRef.current = true;
      if (displayMode === 'all') {
        if (anchorGeometry) {
          vp.scrollLeft = computeCenterScrollForX(anchorGeometry.centerX);
          return;
        }
        vp.scrollLeft = computeCenterScrollForX(yearToX(-800, zoom));
      }
    }
  }, [anchorGeometry, computeCenterScrollForX, displayMode, zoom, dedicatedEraLayout, activeChronicle]);

  useLayoutEffect(() => {
    if (pendingYear.current != null && dedicatedEraLayout && viewportRef.current) {
      const x = dedicatedEraLayout.yearOrOrderToX(pendingYear.current);
      viewportRef.current.scrollLeft = computeCenterScrollForX(x);
      pendingYear.current = null;
    }
    // Start with the first event visible past the contextual lead-in on narrow screens.
    if (openChart.current && dedicatedEraLayout) {
      openChart.current = false;
      if (!pendingItem.current &&
          viewportRef.current && viewportRef.current.clientWidth <= 480 && !dedicatedAnchorXRange) {
        if (dedicatedEraObj.id === 'jesus_life') pendingItem.current = 'event-jesus-birth';
        if (dedicatedEraObj.id === 'patriarchs') pendingItem.current = 'event-abraham-call';
        if (dedicatedEraObj.id === 'exodus') pendingItem.current = 'event-moses-call';
      }
    }
    if (!pendingItem.current) return;
    revealItem(pendingItem.current);
    pendingItem.current = null;
  }, [displayMode, activeChronicle, earlyChurchScope, zoomIndex, revealItem, dedicatedEraLayout, computeCenterScrollForX, dedicatedEraObj.id, dedicatedAnchorXRange]);

  useLayoutEffect(() => {
    const chronicle = pendingChronicleScrollRef.current;
    if (!chronicle) return;
    const vp = viewportRef.current;
    const target = vp?.querySelector<HTMLElement>(`[data-${chronicle.kind}-id="${chronicle.id}"]`);
    if (!vp || !target) return;
    vp.scrollTop += target.getBoundingClientRect().top - vp.getBoundingClientRect().top;
    pendingChronicleScrollRef.current = null;
  }, [activeChronicle, displayMode, verticalScope]);

  // 본문 화면에서 장이 바뀌어 anchorMapping이 달라지면 새 시점으로 자동 정렬
  const prevAnchorIdRef = useRef<string | null>(anchorMapping?.id ?? null);
  useEffect(() => {
    if (!anchorMapping || anchorMapping.id === prevAnchorIdRef.current) {
      prevAnchorIdRef.current = anchorMapping?.id ?? null;
      return;
    }
    prevAnchorIdRef.current = anchorMapping.id;
    const anchorEra = erasById.get(anchorMapping.eraId);
    const nextZoomIdx = anchorEra ? Math.max(3, getRecommendedZoomIndexForEra(anchorEra)) : 3;
    const nextZoom = TIMELINE_ZOOM_PRESETS[nextZoomIdx] ?? TIMELINE_ZOOM_PRESETS[2];
    setZoomIndex(nextZoomIdx);
    setActiveEraId(anchorMapping.eraId);
    setActiveChronicle({ kind: 'era', id: anchorMapping.eraId });
    const firstPrimary = anchorMapping.primaryItemIds[0];
    if (firstPrimary && itemsById.has(firstPrimary)) {
      setSelection({ kind: 'item', id: firstPrimary });
    } else {
      setSelection({ kind: 'era', id: anchorMapping.eraId });
    }
    if (displayMode === 'all') {
      const geom = getAnchorGeometry(nextZoom);
      if (geom) {
        pendingScrollLeftRef.current = computeCenterScrollForX(geom.centerX);
      }
    } else {
      pendingScrollLeftRef.current = 0;
      pendingScrollTopRef.current = 0;
    }
  }, [anchorMapping, computeCenterScrollForX, displayMode, erasById, getAnchorGeometry, itemsById]);

  const handleChangeDisplayMode = (nextMode: TimelineDisplayMode) => {
    if (nextMode === displayMode) return;
    modePositions.current[displayMode] = currentPosition();
    if (nextMode === 'focus') {
      setIsFullscreen(false);
      if (modePositions.current.focus?.activeChronicle?.id !== dedicatedEraObj.id) {
        setFocusGroup(undefined);
        setFocusYear(undefined);
      }
    }
    if (nextMode === 'focus' && activeChronicle.kind === 'special') {
      setActiveChronicle({ kind: 'era', id: dedicatedEraObj.id });
      setSelection({ kind: 'era', id: dedicatedEraObj.id });
    }
    setIsDetailSheetOpen(false);
    pendingChronicleScrollRef.current =
      nextMode === 'notes' || (nextMode === 'vertical' && verticalScope === 'all')
        ? activeChronicle
        : null;

    if (nextMode === 'all') {
      const targetEra =
        activeChronicle.kind === 'era'
          ? erasById.get(activeChronicle.id)
          : activeEraId
            ? erasById.get(activeEraId)
            : erasById.get('divided_kingdom');
      if (selection?.kind === 'special_event' && targetEra) {
        setSelection({ kind: 'era', id: targetEra.id });
      }
      if (targetEra) {
        let centerX = zoom.primevalWidthPx / 2;
        if (targetEra.datePrecision === 'undetermined' && targetEra.relativeRange) {
          const seg = relativeOrderToSegment(
            targetEra.relativeRange[0],
            targetEra.relativeRange[1] - targetEra.relativeRange[0] + 1,
            zoom,
          );
          centerX = seg.x + seg.width / 2;
        } else if (targetEra.startYear !== null && targetEra.endYear !== null) {
          centerX = (yearToX(targetEra.startYear, zoom) + yearToX(targetEra.endYear, zoom)) / 2;
        }
        pendingScrollLeftRef.current = computeCenterScrollForX(centerX);
      }
    } else {
      pendingScrollLeftRef.current = 0;
      pendingScrollTopRef.current = 0;
    }

    const saved = modePositions.current[nextMode];
    const sameTarget = saved?.activeChronicle?.id === activeChronicle.id;
    const sameGroup = saved?.focusGroup === focusGroup && saved?.focusYear === focusYear;
    openChart.current = nextMode === 'era' && !sameTarget;
    if (saved && sameTarget && sameGroup && JSON.stringify(saved.selection) === JSON.stringify(selection)) {
      pendingScrollTopRef.current = saved.scrollTop;
      pendingScrollLeftRef.current = saved.scrollLeft;
      pendingChronicleScrollRef.current = null;
    } else if (selection?.kind === 'item' && nextMode !== 'notes') {
      pendingItem.current = selection.id;
      pendingChronicleScrollRef.current = null;
      if (nextMode === 'focus') {
        setFocusGroup(undefined);
        setFocusYear(undefined);
      }
    }
    if (displayMode === 'focus' && nextMode === 'era' && selection?.kind !== 'item' && (!saved || !sameGroup)) {
      const group = focusGroups(dataset, dedicatedEraObj).find(g => g.label === focusGroup);
      if (focusYear != null) pendingYear.current = focusYear;
      else if (group) pendingItem.current = group.items.find(i => i.eraIds.includes(dedicatedEraObj.id))?.id ?? null;
      if (dedicatedEraObj.id === 'early_church' && group?.items.some(i => (i.startYear ?? 0) > 62)) {
        setEarlyChurchScope('all');
      }
    }
    setDisplayMode(nextMode);
  };

  const backgroundParent = activeSpecialChronicle ? specialBackgroundOrigin : 'focus';
  const activeMode = variant === 'page' && displayMode === 'notes' ? backgroundParent : displayMode;
  const toggleBackground = () => {
    if (displayMode !== 'notes') {
      setSpecialBackgroundOrigin(displayMode === 'vertical' ? 'vertical' : 'era');
    }
    focusBackgroundControl.current = true;
    handleChangeDisplayMode(displayMode === 'notes' ? backgroundParent : 'notes');
  };
  const backgroundLink = (
    <button type="button" className="era-background" ref={backgroundControlRef} onClick={toggleBackground}>
      역사적 배경 더 보기 <span aria-hidden="true">›</span>
    </button>
  );

  useLayoutEffect(() => {
    if (!focusBackgroundControl.current) return;
    focusBackgroundControl.current = false;
    backgroundControlRef.current?.focus({ preventScroll: true });
  }, [displayMode]);

  const handleChangeZoom = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(TIMELINE_ZOOM_PRESETS.length - 1, nextIdx));
    if (clamped === zoomIndex) return;

    const vp = viewportRef.current;
    const nextZoom = TIMELINE_ZOOM_PRESETS[clamped];
    if (vp && dedicatedEraLayout) {
      const next = buildDedicatedEraChartLayout(dedicatedEraObj, dataset.items, clamped, categoryFilter, earlyChurchScope);
      const half = Math.max(0, vp.clientWidth - getLeftColWidth()) / 2;
      const fraction = (vp.scrollLeft + half - dedicatedEraLayout.axisStart) / dedicatedEraLayout.axisWidth;
      pendingScrollLeftRef.current = next.axisStart + fraction * next.axisWidth - half;
      if (selection?.kind === 'item') pendingItem.current = selection.id;
    } else if (vp && displayMode === 'all') {
      const leftColW = getLeftColWidth();
      const usableW = Math.max(180, (vp.clientWidth || 640) - leftColW);
      const currentCenterX = vp.scrollLeft + usableW / 2;
      if (currentCenterX <= propStartX) {
        pendingScrollLeftRef.current = 0;
      } else {
        const ratio = (currentCenterX - propStartX) / zoom.pxPerYear;
        const nextCenterX = getProportionalStartX(nextZoom) + ratio * nextZoom.pxPerYear;
        pendingScrollLeftRef.current = Math.max(0, Math.round(nextCenterX - usableW / 2));
      }
    }
    setZoomIndex(clamped);
  };

  const scrollToItem = useCallback(
    (item: TimelineItem, targetZoomIdx?: number) => {
      if (displayMode !== 'all') return;
      const effectiveIdx = targetZoomIdx ?? zoomIndex;
      const effectiveZoom = TIMELINE_ZOOM_PRESETS[effectiveIdx] ?? zoom;
      let centerX = 0;
      if (item.datePrecision === 'undetermined' || item.startYear === null || item.endYear === null) {
        const seg = relativeOrderToSegment(
          item.relativeOrder ?? 1,
          item.relativeSpan ?? 1,
          effectiveZoom,
        );
        centerX = seg.x + seg.width / 2;
      } else {
        const startX = yearToX(item.startYear, effectiveZoom);
        const w = historicalSpanYears(item.startYear, item.endYear) * effectiveZoom.pxPerYear;
        centerX = startX + w / 2;
      }
      const nextScroll = computeCenterScrollForX(centerX);
      if (effectiveIdx !== zoomIndex) {
        pendingScrollLeftRef.current = nextScroll;
        setZoomIndex(effectiveIdx);
      } else if (viewportRef.current) {
        viewportRef.current.scrollLeft = nextScroll;
      }
    },
    [computeCenterScrollForX, displayMode, zoom, zoomIndex],
  );

  const handleJumpToEra = (era: TimelineEra) => {
    setFocusGroup(undefined);
    setFocusYear(undefined);
    modePositions.current = {};
    openChart.current = true;
    setActiveEraId(era.id);
    setActiveChronicle({ kind: 'era', id: era.id });
    setSelection({ kind: 'era', id: era.id });
    setIsDetailSheetOpen(false);

    if (displayMode !== 'all') {
      if (displayMode === 'notes' || (displayMode === 'vertical' && verticalScope === 'all')) {
        pendingChronicleScrollRef.current = { kind: 'era', id: era.id };
      } else if (viewportRef.current) {
        viewportRef.current.scrollLeft = 0;
        viewportRef.current.scrollTop = 0;
      }
      return;
    }

    const recommendedIdx = getRecommendedZoomIndexForEra(era);
    const nextIdx = zoomIndex < recommendedIdx ? recommendedIdx : zoomIndex;
    const targetZoom = TIMELINE_ZOOM_PRESETS[nextIdx] ?? zoom;

    let centerX = targetZoom.primevalWidthPx / 2;
    if (era.datePrecision === 'undetermined' && era.relativeRange) {
      const seg = relativeOrderToSegment(
        era.relativeRange[0],
        era.relativeRange[1] - era.relativeRange[0] + 1,
        targetZoom,
      );
      centerX = seg.x + seg.width / 2;
    } else if (
      era.datePrecision !== 'undetermined' &&
      era.startYear !== null &&
      era.endYear !== null
    ) {
      const sx = yearToX(era.startYear, targetZoom);
      const ex = yearToX(era.endYear, targetZoom);
      centerX = (sx + ex) / 2;
    }

    const nextScroll = computeCenterScrollForX(centerX);
    if (nextIdx !== zoomIndex) {
      pendingScrollLeftRef.current = nextScroll;
      setZoomIndex(nextIdx);
    } else if (viewportRef.current) {
      viewportRef.current.scrollLeft = nextScroll;
    }
  };

  const handleSelectSpecialChronicle = (sp: SpecialChronicle) => {
    setActiveChronicle({ kind: 'special', id: sp.id });
    setIsDetailSheetOpen(false);
    if (sp.events[0]) {
      setSelection({ kind: 'special_event', chronicleId: sp.id, eventId: sp.events[0].id });
    }
    if (displayMode === 'all' || displayMode === 'focus') {
      pendingScrollLeftRef.current = 0;
      pendingScrollTopRef.current = 0;
      setDisplayMode('era');
    } else if (displayMode === 'notes') {
      pendingChronicleScrollRef.current = { kind: 'special', id: sp.id };
    } else if (viewportRef.current) {
      viewportRef.current.scrollLeft = 0;
      viewportRef.current.scrollTop = 0;
    }
  };

  const handleStepChronicle = (delta: -1 | 1) => {
    if (chronicleSequence.length === 0) return;
    const nextIdx =
      (currentChronicleSeqIndex + delta + chronicleSequence.length) % chronicleSequence.length;
    const target = chronicleSequence[nextIdx];
    if (target.kind === 'era') {
      const er = erasById.get(target.id);
      if (er) handleJumpToEra(er);
    } else {
      const sp = specialsById.get(target.id);
      if (sp) handleSelectSpecialChronicle(sp);
    }
  };

  const handleReturnToCurrentPosition = () => {
    if (comparisonYear != null && selection?.kind !== 'item' && !anchorMapping && viewportRef.current && dedicatedEraLayout) {
      viewportRef.current.scrollLeft = computeCenterScrollForX(dedicatedEraLayout.yearOrOrderToX(comparisonYear));
      return;
    }
    if (!anchorMapping && selection?.kind === 'item' && displayMode !== 'all') {
      revealItem(selection.id);
      return;
    }
    if (anchorMapping) {
      setFocusYear(undefined);
      setFocusGroup(undefined);
      if ((anchorMapping.focusEndYear ?? 0) > 62) setEarlyChurchScope('all');
      const era = erasById.get(anchorMapping.eraId);
      setActiveEraId(anchorMapping.eraId);
      setActiveChronicle({ kind: 'era', id: anchorMapping.eraId });
      const firstPrimary = anchorMapping.primaryItemIds[0];
      if (firstPrimary && itemsById.has(firstPrimary)) {
        setSelection({ kind: 'item', id: firstPrimary });
        if (displayMode !== 'all') pendingItem.current = firstPrimary;
      }
      if (displayMode === 'all') {
        const targetIdx = era ? Math.max(zoomIndex, getRecommendedZoomIndexForEra(era)) : zoomIndex;
        const targetZoom = TIMELINE_ZOOM_PRESETS[targetIdx] ?? zoom;
        const geom = getAnchorGeometry(targetZoom);
        if (geom) {
          const nextScroll = computeCenterScrollForX(geom.centerX);
          if (targetIdx !== zoomIndex) {
            pendingScrollLeftRef.current = nextScroll;
            setZoomIndex(targetIdx);
          } else if (viewportRef.current) {
            viewportRef.current.scrollLeft = nextScroll;
          }
        }
      } else if (viewportRef.current) {
        viewportRef.current.scrollLeft = 0;
        viewportRef.current.scrollTop = 0;
      }
      return;
    }

    if (selection?.kind === 'item') {
      const it = itemsById.get(selection.id);
      if (it) {
        if (it.eraIds[0]) {
          setActiveEraId(it.eraIds[0]);
          setActiveChronicle({ kind: 'era', id: it.eraIds[0] });
        }
        scrollToItem(it);
        return;
      }
    }
    if (selection?.kind === 'era') {
      const er = erasById.get(selection.id);
      if (er) {
        handleJumpToEra(er);
      }
    }
  };

  const handleStepPan = (dir: -1 | 1) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const step = Math.max(220, Math.round((vp.clientWidth || 560) * 0.65));
    vp.scrollLeft = Math.max(0, vp.scrollLeft + dir * step);
    onViewStateChange?.(buildCurrentState());
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if ((e.target as HTMLElement).closest('button')) return;
    const vp = viewportRef.current;
    if (!vp) return;
    dragStateRef.current = {
      active: true,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startScrollLeft: vp.scrollLeft,
      startScrollTop: vp.scrollTop,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    const vp = viewportRef.current;
    if (!vp) return;
    const dx = e.clientX - st.startClientX;
    const dy = e.clientY - st.startClientY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      st.moved = true;
    }
    if (st.moved) {
      vp.scrollLeft = Math.max(0, st.startScrollLeft - dx);
      vp.scrollTop = Math.max(0, st.startScrollTop - dy);
    }
  };

  const handlePointerUp = () => {
    if (dragStateRef.current.active) {
      dragStateRef.current.active = false;
      onViewStateChange?.(buildCurrentState());
    }
  };

  const handlePillPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    suppressPillClickRef.current = false;
    pillDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startLeft: e.currentTarget.scrollLeft,
      moved: false,
    };
  };

  const handlePillPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = pillDragRef.current;
    if (drag.pointerId !== e.pointerId) return;
    const distance = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(distance) <= 5) return;
    if (!drag.moved) {
      drag.moved = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    e.currentTarget.scrollLeft = drag.startLeft - distance;
  };

  const handlePillPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = pillDragRef.current;
    if (drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    drag.pointerId = -1;
    suppressPillClickRef.current = drag.moved;
    window.setTimeout(() => { suppressPillClickRef.current = false; }, 0);
  };

  const handleSelectItem = (item: TimelineItem, shouldScroll = false) => {
    if ((item.startYear ?? 0) > 62 && item.eraIds.includes('early_church')) setEarlyChurchScope('all');
    setSelection({ kind: 'item', id: item.id });
    setIsDetailSheetOpen(true);
    const itemEraId = activeChronicle.kind === 'era' && item.eraIds.includes(activeChronicle.id)
      ? activeChronicle.id : item.eraIds[0];
    if (itemEraId) {
      setActiveEraId(itemEraId);
      if (
        displayMode === 'era' &&
        activeChronicle.kind === 'era' &&
        !item.eraIds.includes(activeChronicle.id)
      ) {
        setActiveChronicle({ kind: 'era', id: itemEraId });
      }
    }
    if (shouldScroll && displayMode === 'all') {
      const itemEra = item.eraIds[0] ? erasById.get(item.eraIds[0]) : undefined;
      const recIdx = itemEra
        ? Math.max(zoomIndex, getRecommendedZoomIndexForEra(itemEra))
        : zoomIndex;
      scrollToItem(item, recIdx);
    }
  };

  const handleSelectSpecialEvent = (chronicle: SpecialChronicle, ev: SpecialChronicleEvent) => {
    setSelection({ kind: 'special_event', chronicleId: chronicle.id, eventId: ev.id });
    setIsDetailSheetOpen(true);
  };

  const handlePassageClick = (link: HistoryPassageLink) => {
    const ref = canonicalIdToScriptureRef(link.verseId, translation, link.roleKo);
    if (!ref) return;
    onSelectPassage(ref, buildCurrentState());
  };

  const primaryHighlightIds = useMemo(
    () => new Set<string>(showAnchor ? anchorMapping?.primaryItemIds ?? [] : []),
    [anchorMapping, showAnchor],
  );
  const selectedItem = selection?.kind === 'item' ? itemsById.get(selection.id) ?? null : null;
  const relatedHighlightIds = useMemo(
    () =>
      new Set<string>([
        ...(selectedItem?.eraIds.includes('early_church') ? selectedItem.relatedItemIds ?? [] : []),
        ...(showAnchor ? [
          ...(anchorMapping?.contemporaryItemIds ?? []),
          ...(anchorMapping?.relatedItemIds ?? []),
        ] : []),
      ]),
    [anchorMapping, showAnchor, selectedItem],
  );

  const selectedSpecialPair = useMemo(() => {
    if (selection?.kind !== 'special_event') return null;
    const ch = specialsById.get(selection.chronicleId);
    if (!ch) return null;
    const ev = ch.events.find((e) => e.id === selection.eventId);
    if (!ev) return null;
    const grp = ch.groups.find((g) => g.key === ev.groupKey) ?? null;
    const linkedItem = ev.linkedItemId ? itemsById.get(ev.linkedItemId) ?? null : null;
    return { chronicle: ch, event: ev, group: grp, linkedItem };
  }, [itemsById, selection, specialsById]);

  const selectedEra =
    selection?.kind === 'era'
      ? erasById.get(selection.id) ?? null
      : selectedItem?.eraIds[0]
        ? erasById.get(activeEraId && selectedItem.eraIds.includes(activeEraId) ? activeEraId : selectedItem.eraIds[0]) ?? null
        : activeChronicle.kind === 'era'
          ? erasById.get(activeChronicle.id) ?? null
          : null;

  const contemporaries = useMemo(() => {
    if (!selectedItem) return [];
    return resolveContemporaryItems(dataset, selectedItem, 8);
  }, [dataset, selectedItem]);

  const relatedPeopleForSelected = useMemo(() => {
    if (!selectedItem) return [];
    return resolveRelatedPeopleItems(dataset, selectedItem, contemporaries);
  }, [dataset, selectedItem, contemporaries]);

  const relatedEventsForSelected = useMemo(() => {
    if (!selectedItem) return [];
    const out: TimelineItem[] = [];
    for (const rid of selectedItem.relatedItemIds ?? []) {
      const found = itemsById.get(rid);
      if (found && found.category === 'event') {
        out.push(found);
      }
    }
    return out;
  }, [itemsById, selectedItem]);

  // embedded 변형 직접 호출 시 하위 호환을 위한 동시대 인물·사건 목록
  const anchorContextPeopleAndEvents = useMemo(() => {
    if (!anchorMapping) return { people: [] as TimelineItem[], events: [] as TimelineItem[] };
    const allIds = [...anchorMapping.primaryItemIds, ...(anchorMapping.relatedItemIds ?? [])];
    const seen = new Set<string>();
    const people: TimelineItem[] = [];
    const events: TimelineItem[] = [];
    for (const id of allIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      const it = itemsById.get(id);
      if (!it) continue;
      if (it.category === 'event') events.push(it);
      else if (it.category !== 'polity') people.push(it);
    }
    return { people, events };
  }, [anchorMapping, itemsById]);

  const eraItemsPreview = useMemo(() => {
    if (!selectedEra) return [];
    return dataset.items.filter((it) => it.eraIds.includes(selectedEra.id)).slice(0, 12);
  }, [dataset.items, selectedEra]);

  const showZoomHud =
    displayMode === 'all' || (displayMode === 'era' && activeChronicle.kind === 'era');

  const compactChart = variant === 'page' && dedicatedEraLayout !== null;
  const sheetRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!compactChart || !isDetailSheetOpen || !sheetRef.current) return;
    const opener = document.activeElement;
    sheetRef.current.querySelector('button')?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [compactChart, isDetailSheetOpen]);

  const locateLabel = anchorMapping ? `현재 본문 시점 ${currentAnchor ? '켜짐' : '꺼짐'}` : '현재 위치 복귀';
  const locateButton = (
    <button
      type="button"
      aria-label={locateLabel}
      title={locateLabel}
      className={`timeline-ctrl-btn timeline-ctrl-locate ${currentAnchor ? 'timeline-ctrl-locate-active' : ''}`}
      aria-pressed={anchorMapping ? Boolean(currentAnchor) : undefined}
      onClick={() => {
        if (anchorMapping) {
          if (!currentAnchor) handleReturnToCurrentPosition();
          setShowAnchor(!currentAnchor);
        } else {
          handleReturnToCurrentPosition();
        }
      }}
    >
      {compactChart && <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" />
        <path d="M12 1v5m0 12v5M1 12h5m12 0h5" />
      </svg>}
      <span>{locateLabel}</span>
    </button>
  );
  const fullscreenButton = variant === 'page' && displayMode !== 'focus' && (
    <button
      type="button"
      className={`timeline-hud-btn timeline-fullscreen-btn ${
        isFullscreen ? 'timeline-fullscreen-btn-active' : ''
      }`}
      aria-label={isFullscreen ? '전체화면 종료' : '크게 보기'}
      title={isFullscreen ? '전체화면 종료' : '크게 보기'}
      aria-pressed={isFullscreen}
      onClick={() => setIsFullscreen((prev) => !prev)}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
        <path d={isFullscreen ? 'M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6' : 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'} />
      </svg>
      <span>{isFullscreen ? '전체화면 종료' : '크게 보기'}</span>
    </button>
  );
  const panButton = (direction: -1 | 1) => (
    <button type="button" className="timeline-hud-btn" onClick={() => handleStepPan(direction)}
      aria-label={direction < 0 ? '연대표 왼쪽으로 스크롤' : '연대표 오른쪽으로 스크롤'}>
      {direction < 0 ? '←' : '→'}
    </button>
  );
  const zoomControls = (
    <>
      <button
        type="button"
        className="timeline-hud-btn"
        disabled={zoomIndex <= 0}
        onClick={() => handleChangeZoom(zoomIndex - 1)}
        aria-label="연대표 축소"
      >
        −
      </button>
      <span className="timeline-zoom-label" aria-live="polite">
        <span className="chart-zoom-name">배율: {zoom.labelKo}</span>
        {compactChart && <span aria-hidden="true" className="chart-zoom-level">
          <small>배율</small>{zoomIndex + 1} / {TIMELINE_ZOOM_PRESETS.length}
        </span>}
      </span>
      <button
        type="button"
        className="timeline-hud-btn"
        disabled={zoomIndex >= TIMELINE_ZOOM_PRESETS.length - 1}
        onClick={() => handleChangeZoom(zoomIndex + 1)}
        aria-label="연대표 확대"
      >
        +
      </button>
    </>
  );
  const actsScope = displayMode === 'era' && activeChronicle.kind === 'era' && activeChronicle.id === 'early_church' ? (
    <div className="timeline-acts-scope" role="group" aria-label="초대교회 연대표 범위">
      {(['all', 'acts'] as const).map((scope) => (
        <button
          key={scope}
          aria-label={scope === 'all' ? '초대교회 전체' : '사도행전 · AD 30–62년경'}
          type="button"
          className={`vertical-scope-btn ${earlyChurchScope === scope ? 'vertical-scope-btn-active' : ''}`}
          aria-pressed={earlyChurchScope === scope}
          onClick={() => {
            if (earlyChurchScope === scope) return;
            const selected = selection?.kind === 'item' ? itemsById.get(selection.id) : undefined;
            if (selected && (scope === 'all' || (selected.startYear ?? 0) <= 62)) {
              pendingItem.current = selected.id;
            } else {
              pendingScrollLeftRef.current = 0;
              pendingScrollTopRef.current = 0;
              setSelection({ kind: 'era', id: 'early_church' });
            }
            setEarlyChurchScope(scope);
            setIsDetailSheetOpen(false);
          }}
        >
          {compactChart ? (scope === 'all' ? '전체' : '사도행전')
            : scope === 'all' ? '초대교회 전체' : '사도행전 · AD 30–62년경'}
        </button>
      ))}
    </div>
  ) : null;

  const variantClass =
    variant === 'embedded'
      ? 'history-timeline-embedded'
      : variant === 'modal'
        ? 'history-timeline-modal'
        : 'history-timeline-page';

  return (
    <section
      className={`history-timeline-root ${variantClass} ${
        isFullscreen ? 'history-timeline-fullscreen' : ''
      }`}
      data-view={displayMode}
      data-chart={compactChart || undefined}
      aria-label="성경 역사 연대표"
    >
      {/* 상단 압축 컨트롤 영역: 표시 방식 + 시대·특집 선택 + 현재 위치 복귀 */}
      <div className="timeline-top-bars">
        {/* 0. 표시 방식 선택 */}
        <div className="era-modes">
          <div className="timeline-mode-switch-bar" role="group" aria-label="연대표 표시 방식 선택">
            {(variant === 'page' ? PRIMARY_MODES : MODAL_MODES).map((tab) => {
              const active = activeMode === tab.mode;
              return (
                <button
                  key={tab.mode}
                  type="button"
                  className={`timeline-mode-tab ${tab.mode === 'focus' ? 'ef-tab' : ''} ${active ? 'timeline-mode-tab-active' : ''}`}
                  aria-pressed={active}
                  aria-label={tab.labelKo}
                  title={tab.shortDescKo}
                  onClick={() => handleChangeDisplayMode(tab.mode)}
                >
                  {variant === 'page' ? tab.labelKo : <>
                    <span className="tl-wide-label">{tab.labelKo}</span>
                    <span className="tl-short-label" aria-hidden="true" data-short={tab.mode === 'era' ? '차트' : tab.mode === 'vertical' ? '세로' : '노트'} />
                  </>}
                </button>
              );
            })}
          </div>
          {variant === 'page' && (
            <button type="button" className="era-vertical-option" aria-pressed={activeMode === 'vertical'}
              onClick={() => handleChangeDisplayMode('vertical')}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="2" y="2" width="12" height="4.5" rx="1" />
                <rect x="2" y="9.5" width="12" height="4.5" rx="1" />
              </svg>
              세로 읽기
            </button>
          )}
          {!compactChart && fullscreenButton}
        </div>

        {compactChart && (
          <div className="chart-actions" role="group" aria-label="차트 도구">
            {locateButton}
            <ChartLegend layout={dedicatedEraLayout} scale={chartScale} notice={dataset.overviewNoticeKo} />
            {fullscreenButton}
          </div>
        )}

        {/* 1. 12시대 + 특집 빠른 이동 개요 바 */}
        <div className="timeline-era-jump-box">
          {compactChart && <button type="button" className="chart-step" aria-label="이전 시대 연대기"
            onClick={() => handleStepChronicle(-1)}>‹</button>}
          <div
            ref={chroniclePillsRef}
            className="timeline-era-pills"
            role="navigation"
            aria-label="시대 빠른 이동"
            onPointerDown={handlePillPointerDown}
            onPointerMove={handlePillPointerMove}
            onPointerUp={handlePillPointerUp}
            onPointerCancel={handlePillPointerUp}
            onClickCapture={(e) => {
              if (!suppressPillClickRef.current) return;
              e.preventDefault();
              e.stopPropagation();
              suppressPillClickRef.current = false;
            }}
          >
            {dataset.eras.map((era) => {
              const isEraActive =
                activeChronicle.kind === 'era'
                  ? displayMode === 'all'
                    ? (selection?.kind === 'era' && selection.id === era.id) ||
                      (selection?.kind !== 'era' && activeEraId === era.id)
                    : activeChronicle.id === era.id
                  : false;
              return (
                <button
                  key={era.id}
                  type="button"
                  className={`timeline-era-pill ${isEraActive ? 'timeline-era-pill-active' : ''}`}
                  style={
                    isEraActive
                      ? { backgroundColor: era.color, borderColor: era.color, color: '#ffffff' }
                      : undefined
                  }
                  aria-pressed={isEraActive}
                  onClick={() => handleJumpToEra(era)}
                >
                  <span className="timeline-era-pill-num" aria-hidden="true">
                    {era.order}.
                  </span>{' '}
                  {era.shortNameKo}
                </button>
              );
            })}

            {specials.length > 0 ? (
              <span className="timeline-era-pills-sep" aria-hidden="true" />
            ) : null}

            {specials.map((sp) => {
              const isSpActive = activeChronicle.kind === 'special' && activeChronicle.id === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  className={`timeline-era-pill timeline-special-pill ${
                    isSpActive ? 'timeline-era-pill-active' : ''
                  }`}
                  style={
                    isSpActive
                      ? { backgroundColor: sp.color, borderColor: sp.color, color: '#ffffff' }
                      : undefined
                  }
                  aria-pressed={isSpActive}
                  onClick={() => handleSelectSpecialChronicle(sp)}
                >
                  ✦ {sp.shortNameKo}
                </button>
              );
              })}
          </div>

          {compactChart && <button type="button" className="chart-step" aria-label="다음 시대 연대기"
            onClick={() => handleStepChronicle(1)}>›</button>}

          {!compactChart && (
            <>
              <div className="timeline-scale-meta-row">
                {variant === 'page' && displayMode === 'notes' ? (
                  <div className="era-background-heading">
                    <button type="button" ref={backgroundControlRef} onClick={toggleBackground}>
                      <span aria-hidden="true">‹</span>
                      {backgroundParent === 'focus' ? '시대 맞춤으로 돌아가기'
                        : backgroundParent === 'vertical' ? '세로 읽기로 돌아가기' : '특집 차트로 돌아가기'}
                    </button>
                    <strong>역사적 배경</strong>
                  </div>
                ) : variant === 'page' && activeSpecialChronicle ? (
                  backgroundLink
                ) : (
                  <span className="timeline-scale-short">
                    {displayMode === 'era' ? chartScale
                      : displayMode === 'vertical' ? '시대별 역사와 관련 말씀'
                      : displayMode === 'notes' ? '성경 시대별 역사 해설'
                      : '왕정 이전은 사건 순서 · 통일왕국 이후는 연도'}
                  </span>
                )}
                <div className="timeline-scale-actions">
                  {(displayMode === 'era' || displayMode === 'vertical') && locateButton}
                  <button
                    type="button"
                    className="timeline-info-toggle-btn"
                    aria-expanded={isScaleNoticeOpen}
                    onClick={() => setIsScaleNoticeOpen((prev) => !prev)}
                  >
                    {isScaleNoticeOpen ? '기준 접기 ▴' : 'ⓘ 기준 안내'}
                  </button>
                </div>
              </div>

              {isScaleNoticeOpen ? (
                <p className="timeline-scale-notice">
                  {dataset.overviewNoticeKo}
                  {displayMode === 'era' && !activeSpecialChronicle && <>
                    {' '}◆ 주요 본문과 연결된 사건　● 사건　━ 기간　┄ 추정 연대　▨ 가능한 시기　⋯ 성경 밖의 역사　≈ 축척 변경
                    <span className="atlas-key">
                      {dedicatedEraLayout?.tracks.map(row =>
                        <span key={row.key} style={{ borderColor: trackInk(row.key) }}>{row.labelKo}</span>)}
                    </span>
                    {dedicatedEraObj.id === 'exile' && ' 연보라색 바탕은 포로기 앞뒤의 배경입니다.'}
                  </>}
                  {!activeSpecialChronicle && dedicatedEraObj.id === 'jesus_life' && ' 공생애의 연도와 사건 순서는 추정이며 수난 연대에는 AD 30년설과 33년설이 있습니다.'}
                </p>
              ) : null}
            </>
          )}
        </div>
        {compactChart && (
          <div className="chart-zoom" role="group" aria-label="연대표 배율">
            {zoomControls}
          </div>
        )}
      </div>

      {!compactChart && actsScope}

      {/* 3. 메인 뷰포트 프레임 */}
      <div className="timeline-viewport-frame">
        {displayMode === 'focus' && (
          <EraFocus dataset={dataset} era={dedicatedEraObj} translation={translation}
            group={focusGroup} year={focusYear} map={journeyMap}
            selectedId={selection?.kind === 'item' ? selection.id : undefined}
            viewport={viewportRef} onScroll={() => onViewStateChange?.(buildCurrentState())}
            onChange={(group, year) => {
              setFocusGroup(group);
              setFocusYear(year);
              setSelection({ kind: 'era', id: dedicatedEraObj.id });
              if (viewportRef.current) viewportRef.current.scrollTop = 0;
            }}
            backgroundLink={backgroundLink}
            onExile={() => {
              const exile = erasById.get('exile');
              if (exile) handleJumpToEra(exile);
            }}
            onPassion={() => {
              const special = specialsById.get('passion_week');
              if (special) handleSelectSpecialChronicle(special);
            }}
            onItem={handleSelectItem} onPassage={handlePassageClick} />
        )}
        {/* A. 전체 12시대 통합 가로 차트 */}
        {displayMode === 'all' ? (
          <div
            ref={viewportRef}
            className="timeline-viewport"
            onScroll={() => onViewStateChange?.(buildCurrentState())}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            role="region"
            aria-label="좌우 스크롤 가능한 통합 역사 시간축"
          >
            <div
              className="timeline-grid-table"
              style={{ width: `calc(var(--tl-label-col-w) + ${canvasWidth}px)` }}
            >
              {/* 상단 고정 시대 띠 & 비례 연도 눈금자 */}
              <div className="timeline-sticky-header">
                <div className="timeline-corner-cell">구분 · 시간축</div>
                <div className="timeline-ruler-cell" style={{ width: `${canvasWidth}px` }}>
                  <svg
                    className="timeline-ruler-svg"
                    width={canvasWidth}
                    height={54}
                    viewBox={`0 0 ${canvasWidth} 54`}
                    aria-hidden="true"
                  >
                    {/* 왕정 이전(절대 연도 미확정 · 성경 본문 상대 순서 구간) 4개 시대 띠 */}
                    {dataset.eras
                      .filter((e) => e.datePrecision === 'undetermined' && e.relativeRange)
                      .map((era) => {
                        const [slotStart, slotEnd] = era.relativeRange!;
                        const seg = relativeOrderToSegment(
                          slotStart,
                          slotEnd - slotStart + 1,
                          zoom,
                        );
                        return (
                          <g key={era.id}>
                            <rect
                              x={seg.x}
                              y={4}
                              width={seg.width}
                              height={20}
                              rx={5}
                              fill={era.color}
                              opacity={activeEraId === era.id ? 0.96 : 0.8}
                            />
                            {seg.width >= 44 ? (
                              <text
                                x={seg.x + seg.width / 2}
                                y={18}
                                textAnchor="middle"
                                fill="#ffffff"
                                fontSize="10.8"
                                fontWeight="700"
                              >
                                {era.shortNameKo}
                              </text>
                            ) : null}
                          </g>
                        );
                      })}

                    <text
                      x={zoom.primevalWidthPx / 2}
                      y={41}
                      textAnchor="middle"
                      fill="#5c5449"
                      fontSize="10.5"
                      fontWeight="700"
                    >
                      왕정 이전 · 성경 본문 순서
                    </text>

                    {/* 상대 순서 구간 / 비례 연도축 구분 파선 */}
                    <line
                      x1={zoom.primevalWidthPx + 12}
                      y1={4}
                      x2={zoom.primevalWidthPx + 12}
                      y2={52}
                      stroke="#9a4d24"
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                    />

                    {/* 비례 시간축 시대 띠 */}
                    {dataset.eras
                      .filter(
                        (e) =>
                          e.datePrecision !== 'undetermined' &&
                          e.startYear !== null &&
                          e.endYear !== null,
                      )
                      .map((era) => {
                        const ex = yearToX(era.startYear!, zoom);
                        const ew = Math.max(
                          18,
                          historicalSpanYears(era.startYear!, era.endYear!) * zoom.pxPerYear,
                        );
                        return (
                          <g key={era.id}>
                            <rect
                              x={ex}
                              y={4}
                              width={ew}
                              height={20}
                              rx={5}
                              fill={era.color}
                              opacity={activeEraId === era.id ? 0.96 : 0.76}
                            />
                            {ew >= 54 ? (
                              <text
                                x={ex + ew / 2}
                                y={18}
                                textAnchor="middle"
                                fill="#ffffff"
                                fontSize="10.8"
                                fontWeight="700"
                              >
                                {era.shortNameKo}
                              </text>
                            ) : null}
                          </g>
                        );
                      })}

                    {/* 비례 연도 눈금선 및 연도 라벨 (BC/AD 사이 0년 없음) */}
                    <line
                      x1={propStartX}
                      y1={50}
                      x2={canvasWidth - 20}
                      y2={50}
                      stroke="#cfc5b4"
                      strokeWidth={1}
                    />
                    {axisTicks.map((tick) => (
                      <g key={tick.year}>
                        <line
                          x1={tick.x}
                          y1={28}
                          x2={tick.x}
                          y2={52}
                          stroke={tick.isBoundary ? '#9a4d24' : '#bfb4a2'}
                          strokeWidth={tick.isBoundary ? 1.8 : 1}
                        />
                        <text
                          x={tick.x}
                          y={41}
                          textAnchor="middle"
                          fill={tick.isBoundary ? '#9a4d24' : '#4a4339'}
                          fontSize="10.8"
                          fontWeight={tick.isBoundary ? '800' : '700'}
                        >
                          {tick.label}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>
              </div>

              {/* 행(Track) 목록 */}
              {packedTracks.map((track) => {
                const laneHeight = track.subLaneCount * SUB_LANE_HEIGHT_PX + TRACK_PAD_Y_PX * 2;
                return (
                  <div key={track.category} className="timeline-track-row">
                    <div className="timeline-track-label-cell">
                      <span className="timeline-track-name">{track.labelKo}</span>
                    </div>

                    <div
                      className="timeline-track-canvas"
                      style={{ width: `${canvasWidth}px`, height: `${laneHeight}px` }}
                    >
                      <svg
                        className="timeline-track-bg-svg"
                        width={canvasWidth}
                        height={laneHeight}
                        viewBox={`0 0 ${canvasWidth} ${laneHeight}`}
                        aria-hidden="true"
                      >
                        <rect
                          x={0}
                          y={0}
                          width={zoom.primevalWidthPx}
                          height={laneHeight}
                          fill="rgba(108, 117, 125, 0.05)"
                        />
                        <line
                          x1={zoom.primevalWidthPx + 12}
                          y1={0}
                          x2={zoom.primevalWidthPx + 12}
                          y2={laneHeight}
                          stroke="#9a4d24"
                          strokeWidth={1.2}
                          strokeDasharray="4 3"
                          opacity={0.55}
                        />
                        {axisTicks.map((tick) => (
                          <line
                            key={tick.year}
                            x1={tick.x}
                            y1={0}
                            x2={tick.x}
                            y2={laneHeight}
                            stroke={
                              tick.isBoundary
                                ? 'rgba(154, 77, 36, 0.35)'
                                : 'rgba(191, 180, 162, 0.36)'
                            }
                            strokeWidth={tick.isBoundary ? 1.5 : 1}
                          />
                        ))}
                        {anchorGeometry ? (
                          <g>
                            <rect
                              x={anchorGeometry.x}
                              y={0}
                              width={anchorGeometry.width}
                              height={laneHeight}
                              fill="rgba(217, 119, 6, 0.13)"
                            />
                            <line
                              x1={anchorGeometry.centerX}
                              y1={0}
                              x2={anchorGeometry.centerX}
                              y2={laneHeight}
                              stroke="#d97706"
                              strokeWidth={1.8}
                            />
                          </g>
                        ) : null}
                      </svg>

                      {track.items.map((packed) => {
                        const { item } = packed;
                        const isSelected = selection?.kind === 'item' && selection.id === item.id;
                        const isPrimaryContext = primaryHighlightIds.has(item.id);
                        const isRelatedContext = relatedHighlightIds.has(item.id);
                        const baseColor = item.accentColor ?? track.defaultColor;
                        const topPx = TRACK_PAD_Y_PX + packed.subLane * SUB_LANE_HEIGHT_PX;
                        const isEvent = item.category === 'event';
                        const isWindow = item.periodScale === 'uncertainty_window';
                        const isManassehEstimate = item.id.startsWith('event-manasseh-');
                        const isUncertain =
                          item.datePrecision === 'estimated' || item.datePrecision === 'range';
                        const isExternal = item.recordType === 'external_history';
                        const hasWhisker = isWindow || item.datePrecision === 'range';

                        return (
                          <button
                            key={item.id}
                            type="button"
                            data-item-id={item.id}
                            data-sub-lane={packed.subLane}
                            data-bar-x={Math.round(packed.barX)}
                            data-footprint-end={Math.round(packed.footprintEndX)}
                            className={`timeline-item-hit ${
                              isSelected ? 'timeline-item-hit-selected' : ''
                            } ${isPrimaryContext ? 'timeline-item-hit-primary' : ''} ${
                              isRelatedContext && !isPrimaryContext ? 'timeline-item-hit-related' : ''
                            }`}
                            style={{
                              left: `${packed.barX}px`,
                              top: `${topPx}px`,
                              width: `${packed.visualWidth}px`,
                            }}
                            aria-pressed={isSelected}
                            aria-label={`${item.nameKo}, ${item.roleLabelKo}, ${PERIOD_KIND_LABELS_KO[item.periodKind]} ${item.displayPeriodKo}`}
                            onClick={() => handleSelectItem(item, false)}
                          >
                            <span
                              className={`timeline-bar-shape ${
                                isEvent ? 'timeline-bar-event' : ''
                              } ${isWindow ? 'timeline-bar-window' : ''} ${
                                isUncertain ? 'timeline-bar-uncertain' : ''
                              } ${isManassehEstimate ? 'timeline-bar-manasseh-estimate' : ''} ${isExternal ? 'timeline-bar-external' : ''} ${
                                hasWhisker ? 'timeline-bar-whiskered' : ''
                              }`}
                              style={{
                                width: `${packed.barWidth}px`,
                                backgroundColor: isSelected
                                  ? '#c2590a'
                                  : isPrimaryContext
                                    ? '#b45309'
                                    : baseColor,
                              }}
                            >
                              {isEvent && packed.barWidth < 26 ? (
                                <span className="timeline-event-diamond" aria-hidden="true">
                                  ◆
                                </span>
                              ) : null}
                              {packed.labelInside ? (
                                <span className="timeline-bar-label-inside">
                                  {isEvent ? `◆ ${packed.displayLabel}` : packed.displayLabel}
                                </span>
                              ) : null}
                            </span>

                          {!packed.labelInside ? (
                              <span className="timeline-bar-label-outside">
                                {packed.displayLabel}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* B. 시대·특집 전용 차트 (맞춤형 좌측 행 + 가변 축척 + 성막사 단계 + 고난주간 일별 보드) */}
        {displayMode === 'era' ? (
          <DedicatedEraChartView
            mode={activeChronicle.kind}
            eraLayout={dedicatedEraLayout}
            specialChronicle={activeSpecialChronicle}
            currentFestivalEventId={currentChurchSeason.eventId}
            festivalTodayLabel={festivalTodayLabel}
            chroniclePositionLabel={chroniclePositionLabel}
            onPrevChronicle={() => handleStepChronicle(-1)}
            onNextChronicle={() => handleStepChronicle(1)}
            translation={translation}
            selection={selection}
            primaryHighlightIds={primaryHighlightIds}
            relatedHighlightIds={relatedHighlightIds}
            anchorXRange={dedicatedAnchorXRange}
            comparisonYear={comparisonYear}
            actsOnly={dedicatedEraObj.id === 'early_church' && earlyChurchScope === 'acts'}
            onLocate={revealItem}
            controls={compactChart ? { left: panButton(-1), right: panButton(1), scope: actsScope, scale: chartScale } : undefined}
            viewportRef={viewportRef}
            onScrollViewport={() => onViewStateChange?.(buildCurrentState())}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onSelectItem={(it) => handleSelectItem(it, false)}
            onSelectSpecialEvent={handleSelectSpecialEvent}
            onSelectPassage={handlePassageClick}
          />
        ) : null}

        {/* C. 모바일 전용 세로 읽기 뷰 (Phone Edition) */}
        {displayMode === 'vertical' ? (
          <TimelineVerticalView
            dataset={dataset}
            translation={translation}
            activeChronicle={activeChronicle}
            currentFestivalEventId={currentChurchSeason.eventId}
            festivalTodayLabel={festivalTodayLabel}
            verticalScope={verticalScope}
            categoryFilter={categoryFilter}
            selection={selection}
            primaryHighlightIds={primaryHighlightIds}
            scrollContainerRef={viewportRef}
            onScrollContainer={() => onViewStateChange?.(buildCurrentState())}
            onChangeVerticalScope={(next) => {
              setVerticalScope(next);
              if (viewportRef.current) viewportRef.current.scrollTop = 0;
            }}
            onJumpToItem={(item) => {
              setSelection({ kind: 'item', id: item.id });
              setIsDetailSheetOpen(false);
            }}
            onSelectItem={(it) => handleSelectItem(it, false)}
            onSelectSpecialEvent={handleSelectSpecialEvent}
            onSelectPassage={handlePassageClick}
          />
        ) : null}

        {/* D. 연대 산출 근거 · 학설 비교 연구 노트 뷰 (Study Notes) */}
        {displayMode === 'notes' ? (
          <TimelineStudyNotesView
            notesScope={notesScope}
            setNotesScope={setNotesScope}
            dataset={dataset}
            translation={translation}
            activeChronicle={activeChronicle}
            scrollContainerRef={viewportRef}
            onScrollContainer={() => onViewStateChange?.(buildCurrentState())}
            onOpenEraChart={(eraId) => {
              if (activeChronicle.id === eraId) {
                handleChangeDisplayMode('era');
              } else {
                const era = erasById.get(eraId);
                if (era) handleJumpToEra(era);
                pendingChronicleScrollRef.current = null;
                setDisplayMode('era');
              }
            }}
            onOpenSpecialChart={(specialId) => {
              const sp = specialsById.get(specialId);
              if (activeChronicle.id === specialId) {
                handleChangeDisplayMode('era');
              } else if (sp) {
                handleSelectSpecialChronicle(sp);
                pendingChronicleScrollRef.current = null;
                setDisplayMode('era');
              }
            }}
            onSelectPassage={handlePassageClick}
          />
        ) : null}

      </div>

      {!compactChart && showZoomHud && (
        <div className="timeline-floating-hud" role="group" aria-label="연대표 배율 및 화면 제어">
          <div className="timeline-zoom-group">
            {panButton(-1)}
            {zoomControls}
            {panButton(1)}
          </div>
        </div>
      )}

      {/* embedded 직접 사용 시 하위 호환 컨텍스트 스트립 */}
      {variant === 'embedded' && anchorMapping ? (
        <div className="timeline-embedded-context-strip">
          <div className="timeline-embedded-meta-row">
            <span className="comm-tag comm-tag-fact">
              {PERIOD_KIND_LABELS_KO[anchorMapping.periodKind]} · {anchorMapping.displayPeriodKo}
            </span>
            <span className="comm-tag comm-tag-neutral">
              {DATE_PRECISION_LABELS_KO[anchorMapping.datePrecision]}
            </span>
          </div>
          <p className="timeline-embedded-summary">{anchorMapping.contextSummaryKo}</p>
          {anchorContextPeopleAndEvents.people.length > 0 ? (
            <div className="timeline-chip-line">
              <span className="timeline-chip-line-title">동시대 인물:</span>
              {anchorContextPeopleAndEvents.people.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`evidence-chip-btn ${
                    selectedItem?.id === p.id ? 'timeline-chip-selected' : ''
                  }`}
                  onClick={() => handleSelectItem(p, true)}
                >
                  {p.nameKo}
                </button>
              ))}
            </div>
          ) : null}
          {onOpenFullTimeline ? (
            <button
              type="button"
              className="timeline-open-full-btn"
              onClick={onOpenFullTimeline}
            >
              <span>전체 역사 연대표 보기</span>
              <span aria-hidden="true">→</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* 5. 선택된 인물 · 사건 · 시대 · 특집 상세 바텀시트 */}
      {isDetailSheetOpen && (selectedSpecialPair || selectedItem || selectedEra) ? (
        <article
          ref={sheetRef}
          className={`timeline-detail-sheet${dedicatedEraLayout && selectedItem ? ' atlas-detail' : ''}`}
          aria-label="선택된 역사 항목 상세 정보"
          aria-live="polite"
        >
          <div className="timeline-sheet-handle-bar" aria-hidden="true">
            <span className="timeline-sheet-grabber" />
          </div>

          {selectedSpecialPair ? (
            <>
              <div className="timeline-sheet-header">
                <div className="timeline-sheet-head-main">
                  <div className="timeline-detail-badges">
                    <span className="comm-tag comm-tag-fact">
                      {selectedSpecialPair.event.timeLabelKo}
                    </span>
                    <span className="comm-tag comm-tag-neutral">
                      {selectedSpecialPair.chronicle.id === 'redemption_festivals'
                        ? '교회력 기념일'
                        : DATE_PRECISION_LABELS_KO[selectedSpecialPair.event.datePrecision]}
                    </span>
                    <span className="comm-tag comm-tag-interp">
                      특집 · {selectedSpecialPair.chronicle.shortNameKo}
                    </span>
                  </div>
                  <h3 className="timeline-detail-title">{selectedSpecialPair.event.titleKo}</h3>
                  <p className="timeline-detail-role">
                    {selectedSpecialPair.chronicle.nameKo}
                    {selectedSpecialPair.group ? ` · ${selectedSpecialPair.group.labelKo}` : ''}
                  </p>
                </div>

                <div className="timeline-sheet-actions">
                  <button
                    type="button"
                    className="timeline-sheet-close-btn"
                    aria-label="상세 시트 닫기"
                    onClick={() => setIsDetailSheetOpen(false)}
                  >
                    닫기
                  </button>
                </div>
              </div>

              <div className="timeline-sheet-body">
                {selectedSpecialPair.event.gospelTags &&
                selectedSpecialPair.event.gospelTags.length > 0 ? (
                  <div className="gospel-tag-row">
                    {selectedSpecialPair.event.gospelTags.map((gt) => (
                      <span key={gt} className={`gospel-mini-pill gospel-pill-${gt}`}>
                        {gt}복음 기록
                      </span>
                    ))}
                  </div>
                ) : null}

                <p className="comm-body-text">{selectedSpecialPair.event.summaryKo}</p>

                {selectedSpecialPair.chronicle.divergentViewsKo ? (
                  <div className="comm-card comm-card-views timeline-sub-alert">
                    <span className="comm-tag comm-tag-views">연대 · 복음서 조화 안내</span>
                    <p className="comm-body-text">
                      {selectedSpecialPair.chronicle.divergentViewsKo}
                    </p>
                  </div>
                ) : null}

                {selectedSpecialPair.linkedItem ? (
                  <div className="timeline-related-block">
                    <h4 className="timeline-sub-title">연결된 인물 · 역사 항목</h4>
                    <div className="timeline-chip-wrap">
                      <button
                        type="button"
                        className="evidence-chip-btn"
                        onClick={() => handleSelectItem(selectedSpecialPair.linkedItem!, false)}
                      >
                        {selectedSpecialPair.linkedItem.nameKo} 상세 보기
                      </button>
                    </div>
                  </div>
                ) : null}

                <div className="timeline-passages-block">
                  <h4 className="timeline-sub-title">
                    {selectedSpecialPair.event.titleKo} · 관련 말씀
                  </h4>
                  <div className="timeline-passage-list">
                    {selectedSpecialPair.event.passages.map((p) => (
                      <button
                        key={p.verseId}
                        type="button"
                        className="timeline-passage-card"
                        onClick={() => handlePassageClick(p)}
                      >
                        <div className="timeline-passage-main">
                          <strong className="timeline-passage-title">{p.titleKo}</strong>
                          <span className="timeline-passage-ref">
                            {translation === 'en' ? p.labelEn : p.labelKo}
                          </span>
                          <span className="timeline-passage-role">{p.roleKo}</span>
                        </div>
                        <span className="timeline-passage-go" aria-hidden="true">
                          본문 읽기 →
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : selectedItem ? (
            <>
              <div className="timeline-sheet-header">
                <div className="timeline-sheet-head-main">
                  <div className="timeline-detail-badges">
                    <span className="comm-tag comm-tag-fact">
                      {PERIOD_KIND_LABELS_KO[selectedItem.periodKind]}: {selectedItem.displayPeriodKo}
                    </span>
                    <span className="comm-tag comm-tag-neutral">
                      {DATE_PRECISION_LABELS_KO[selectedItem.datePrecision]}
                    </span>
                    {selectedItem.periodScale &&
                    selectedItem.periodScale !== 'actual_duration' ? (
                      <span className="comm-tag comm-tag-neutral">
                        {PERIOD_SCALE_LABELS_KO[selectedItem.periodScale]}
                      </span>
                    ) : null}
                    <span
                      className={`comm-tag ${
                        selectedItem.recordType === 'external_history'
                          ? 'comm-tag-views'
                          : 'comm-tag-interp'
                      }`}
                    >
                      {RECORD_TYPE_LABELS_KO[selectedItem.recordType]}
                    </span>
                  </div>
                  <h3 className="timeline-detail-title">{selectedItem.nameKo}</h3>
                  <p className="timeline-detail-role">
                    {selectedItem.roleLabelKo}
                    {selectedEra ? ` · ${selectedEra.nameKo}` : ''}
                  </p>
                </div>

                <div className="timeline-sheet-actions">
                  <button
                    type="button"
                    className="timeline-sheet-close-btn"
                    aria-label="상세 시트 닫기"
                    onClick={() => setIsDetailSheetOpen(false)}
                  >
                    닫기
                  </button>
                </div>
              </div>

              <div className="timeline-sheet-body">
                {selectedItem.secondaryPeriods && selectedItem.secondaryPeriods.length > 0 ? (
                  <div className="timeline-secondary-periods">
                    {selectedItem.secondaryPeriods.map((sp, idx) => (
                      <div key={idx} className="timeline-sec-period-item">
                        <strong>{PERIOD_KIND_LABELS_KO[sp.periodKind]}:</strong> {sp.displayKo}
                      </div>
                    ))}
                  </div>
                ) : null}

                <p className="comm-body-text">{selectedItem.summaryKo}</p>

                {selectedItem.divergentViewsKo ? (
                  <div className="comm-card comm-card-views timeline-sub-alert">
                    <span className="comm-tag comm-tag-views">연대·학설 견해 안내</span>
                    <p className="comm-body-text">{selectedItem.divergentViewsKo}</p>
                  </div>
                ) : null}

                {selectedItem.externalHistoryNoteKo ? (
                  <div className="comm-card comm-card-views timeline-sub-alert">
                    <span className="comm-tag comm-tag-views">신구약 중간기 · 외부 역사 구분</span>
                    <p className="comm-body-text">{selectedItem.externalHistoryNoteKo}</p>
                  </div>
                ) : null}

                {contemporaries.length > 0 ? (
                  <div className="timeline-related-block">
                    <h4 className="timeline-sub-title">동시대 인물</h4>
                    <div className="timeline-chip-wrap">
                      {contemporaries.map((person) => (
                        <button
                          key={person.id}
                          type="button"
                          className="evidence-chip-btn"
                          onClick={() => handleSelectItem(person, true)}
                        >
                          {person.nameKo}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {relatedPeopleForSelected.length > 0 ? (
                  <div className="timeline-related-block">
                    <h4 className="timeline-sub-title">계보 · 시대 연관 인물</h4>
                    <div className="timeline-chip-wrap">
                      {relatedPeopleForSelected.map((person) => (
                        <button
                          key={person.id}
                          type="button"
                          className="evidence-chip-btn"
                          onClick={() => handleSelectItem(person, true)}
                        >
                          {person.nameKo}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {relatedEventsForSelected.length > 0 ? (
                  <div className="timeline-related-block">
                    <h4 className="timeline-sub-title">연결된 사건 · 배경</h4>
                    <div className="timeline-chip-wrap">
                      {relatedEventsForSelected.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          className="evidence-chip-btn"
                          onClick={() => handleSelectItem(ev, true)}
                        >
                          ◆ {ev.nameKo}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="timeline-passages-block">
                  <h4 className="timeline-sub-title">{selectedItem.nameKo} · 관련 말씀</h4>
                  {selectedItem.passages.length === 0 ? (
                    <p className="timeline-no-passage-msg">
                      이 사건은 성경 시대의 외부 역사에 해당합니다.
                    </p>
                  ) : (
                    <div className="timeline-passage-list">
                      {selectedItem.passages.map((p) => (
                        <button
                          key={p.verseId}
                          type="button"
                          className="timeline-passage-card"
                          onClick={() => handlePassageClick(p)}
                        >
                          <div className="timeline-passage-main">
                            <strong className="timeline-passage-title">{p.titleKo}</strong>
                            <span className="timeline-passage-ref">
                              {translation === 'en' ? p.labelEn : p.labelKo}
                            </span>
                            <span className="timeline-passage-role">{p.roleKo}</span>
                          </div>
                          <span className="timeline-passage-go" aria-hidden="true">
                            본문 읽기 →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <footer className="comm-sources-box timeline-sources-footer">
                  <strong>근거 및 참고 출처:</strong>{' '}
                  {selectedItem.sourceIds
                    .map((sid) => dataset.sources[sid]?.title ?? sid)
                    .join(' · ')}
                </footer>
              </div>
            </>
          ) : selectedEra ? (
            <>
              <div className="timeline-sheet-header">
                <div className="timeline-sheet-head-main">
                  <div className="timeline-detail-badges">
                    <span className="comm-tag comm-tag-fact">{selectedEra.displayPeriodKo}</span>
                    <span className="comm-tag comm-tag-neutral">
                      {DATE_PRECISION_LABELS_KO[selectedEra.datePrecision]}
                    </span>
                  </div>
                  <h3 className="timeline-detail-title">{selectedEra.nameKo} 시대 개관</h3>
                </div>

                <div className="timeline-sheet-actions">
                  <button
                    type="button"
                    className="timeline-sheet-close-btn"
                    aria-label="상세 시트 닫기"
                    onClick={() => setIsDetailSheetOpen(false)}
                  >
                    닫기
                  </button>
                </div>
              </div>

              <div className="timeline-sheet-body">
                <p className="comm-body-text">{selectedEra.summaryKo}</p>

                {selectedEra.anchorBasisKo ? (
                  <div className="timeline-secondary-periods">
                    <div>
                      <strong>관련 구절 · 사료:</strong> {selectedEra.anchorBasisKo}
                    </div>
                  </div>
                ) : null}

                {selectedEra.studyNotesKo && selectedEra.studyNotesKo.length > 0 ? (
                  <div className="timeline-related-block">
                    <h4 className="timeline-sub-title">시대 역사 해설</h4>
                    <ol className="study-note-list">
                      {selectedEra.studyNotesKo.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ol>
                  </div>
                ) : null}

                {selectedEra.divergentViewsKo ? (
                  <div className="comm-card comm-card-views timeline-sub-alert">
                    <span className="comm-tag comm-tag-views">시대 연대 견해 안내</span>
                    <p className="comm-body-text">{selectedEra.divergentViewsKo}</p>
                  </div>
                ) : null}

                {displayMode !== 'era' ? (
                  <div>
                    <button
                      type="button"
                      className="study-note-jump-btn"
                      onClick={() => {
                        setActiveEraId(selectedEra.id);
                        setActiveChronicle({ kind: 'era', id: selectedEra.id });
                        setIsDetailSheetOpen(false);
                        pendingScrollLeftRef.current = 0;
                        pendingScrollTopRef.current = 0;
                        setDisplayMode('era');
                      }}
                    >
                      🔍 {selectedEra.nameKo} 연대표 보기
                    </button>
                  </div>
                ) : null}

                {eraItemsPreview.length > 0 ? (
                  <div className="timeline-related-block">
                    <h4 className="timeline-sub-title">이 시대의 주요 인물 · 사건 선택</h4>
                    <div className="timeline-chip-wrap">
                      {eraItemsPreview.map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          className="evidence-chip-btn"
                          onClick={() => handleSelectItem(it, true)}
                        >
                          {it.nameKo}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="timeline-passages-block">
                  <h4 className="timeline-sub-title">{selectedEra.nameKo} · 주요 말씀</h4>
                  {selectedEra.keyPassages.length === 0 ? (
                    <p className="timeline-no-passage-msg">
                      신구약 중간기는 구약 말라기 이후 세례 요한·예수님 탄생 이전의 외부 역사 시기로, 위 인물·사건 칩을 눌러 시대 배경을 살펴볼 수 있습니다.
                    </p>
                  ) : (
                    <div className="timeline-passage-list">
                      {selectedEra.keyPassages.map((kp) => (
                        <button
                          key={kp.verseId}
                          type="button"
                          className="timeline-passage-card"
                          onClick={() => handlePassageClick(kp)}
                        >
                          <div className="timeline-passage-main">
                            <strong className="timeline-passage-title">{kp.titleKo}</strong>
                            <span className="timeline-passage-ref">
                              {translation === 'en' ? kp.labelEn : kp.labelKo}
                            </span>
                            <span className="timeline-passage-role">{kp.roleKo}</span>
                          </div>
                          <span className="timeline-passage-go" aria-hidden="true">
                            본문 읽기 →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </article>
      ) : null}
    </section>
  );
}
