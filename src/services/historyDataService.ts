import type {
  BibleHistoryDataset,
  ChapterHistoryMapping,
  DatePrecision,
  HistoricalPeriodKind,
  HistoricalRecordType,
  HistoryEraId,
  PeriodScaleKind,
  TimelineCategoryFilter,
  TimelineEra,
  TimelineItem,
  TimelineItemCategory,
} from '../types/history';

export const PERIOD_KIND_LABELS_KO: Readonly<Record<HistoricalPeriodKind, string>> = {
  polity_span: '존속 기간',
  reign: '통치·재위 기간',
  ministry: '활동·사역 기간',
  lifespan: '생존 기간',
  event: '사건 시점',
  narrative_time: '본문 사건 시점',
  composition_time: '본문 작성 시기',
};

export const PERIOD_SCALE_LABELS_KO: Readonly<Record<PeriodScaleKind, string>> = {
  actual_duration: '실제 지속 기간',
  point_or_brief: '단기·발생 시점',
  uncertainty_window: '발생·작성 가능 범위',
  relative_sequence: '본문 상대 순서',
};

export const DATE_PRECISION_LABELS_KO: Readonly<Record<DatePrecision, string>> = {
  confirmed: '사료·역사 확정 연대',
  estimated: '추정 연대',
  range: '범위·학설 병기',
  undetermined: '연대 미상',
};

export const RECORD_TYPE_LABELS_KO: Readonly<Record<HistoricalRecordType, string>> = {
  biblical_record: '성경 본문 기록',
  external_history: '성경 밖 역사·전승',
  epistle_background: '서신 작성·역사 배경',
};

export const CATEGORY_META: readonly {
  key: TimelineItemCategory;
  labelKo: string;
  shortLabelKo: string;
  defaultColor: string;
}[] = [
  { key: 'polity', labelKo: '왕국 · 제국', shortLabelKo: '왕국·제국', defaultColor: '#526b7a' },
  { key: 'ruler', labelKo: '왕 · 통치자', shortLabelKo: '왕·통치자', defaultColor: '#4c6f94' },
  {
    key: 'prophet_priest',
    labelKo: '선지자 · 사사 · 제사장',
    shortLabelKo: '선지자·사사',
    defaultColor: '#8f6b3e',
  },
  {
    key: 'person',
    labelKo: '사도 · 주요 인물',
    shortLabelKo: '사도·인물',
    defaultColor: '#2c6252',
  },
  {
    key: 'event',
    labelKo: '사건 · 전도여행 · 서신',
    shortLabelKo: '사건·서신',
    defaultColor: '#9a4d24',
  },
];

export interface ZoomPreset {
  index: number;
  labelKo: string;
  pxPerYear: number;
  primevalWidthPx: number;
  majorTickStepYears: number;
}

export const TIMELINE_ZOOM_PRESETS: readonly ZoomPreset[] = [
  { index: 0, labelKo: '전체 흐름', pxPerYear: 0.88, primevalWidthPx: 640, majorTickStepYears: 200 },
  { index: 1, labelKo: '기본', pxPerYear: 1.95, primevalWidthPx: 920, majorTickStepYears: 100 },
  { index: 2, labelKo: '중간 확대', pxPerYear: 4.3, primevalWidthPx: 1280, majorTickStepYears: 50 },
  { index: 3, labelKo: '상세', pxPerYear: 9.6, primevalWidthPx: 1720, majorTickStepYears: 25 },
  { index: 4, labelKo: '초상세 (신약·왕정)', pxPerYear: 20.0, primevalWidthPx: 2240, majorTickStepYears: 10 },
];

export const TIMELINE_MIN_YEAR = -1110;
export const TIMELINE_MAX_YEAR = 105;
export const PRIMEVAL_GAP_PX = 28;
export const TIMELINE_RIGHT_PAD_PX = 160;
export const RELATIVE_MAX_ORDER = 25;

/**
 * 역사적 연도(BC는 음수, AD는 양수, 0년 없음!)를 연속 실수 축으로 변환한다.
 * 예:
 *   BC 2 (-2) -> -1
 *   BC 1 (-1) ->  0
 *   AD 1 (+1) -> +1
 * 따라서 BC 1년 시작점과 AD 1년 시작점 사이의 간격은 정확히 1년이며, 역사적 0년이 존재하지 않는다.
 */
export function yearToContinuous(year: number): number {
  if (year === 0) {
    throw new Error('역사적 연대에는 0년(Year 0)이 존재하지 않습니다.');
  }
  return year < 0 ? year + 1 : year;
}

export function continuousToHistoricalYear(continuous: number): number {
  const rounded = Math.round(continuous);
  return rounded <= 0 ? rounded - 1 : rounded;
}

export function formatHistoricalYearKo(year: number): string {
  if (year === 0) {
    throw new Error('역사적 연대에는 0년(Year 0)이 존재하지 않습니다.');
  }
  return year < 0 ? `BC ${Math.abs(year)}` : `AD ${year}`;
}

/**
 * 종료 연도는 해당 연도 말(포함 구간)까지를 나타내므로 +1년 폭을 부여한다.
 * 예: AD 51–52 재임 -> [yearToContinuous(51), yearToContinuous(52) + 1] = 2년 간격.
 */
export function historicalSpanYears(startYear: number, endYear: number): number {
  return Math.max(1, yearToContinuous(endYear) + 1 - yearToContinuous(startYear));
}

export function getProportionalStartX(zoom: ZoomPreset): number {
  return zoom.primevalWidthPx + PRIMEVAL_GAP_PX;
}

export function yearToX(year: number, zoom: ZoomPreset): number {
  const originCont = yearToContinuous(TIMELINE_MIN_YEAR);
  const targetCont = yearToContinuous(year);
  return getProportionalStartX(zoom) + (targetCont - originCont) * zoom.pxPerYear;
}

export function getTotalCanvasWidth(zoom: ZoomPreset): number {
  const maxCont = yearToContinuous(TIMELINE_MAX_YEAR) + 1;
  const minCont = yearToContinuous(TIMELINE_MIN_YEAR);
  return (
    getProportionalStartX(zoom) +
    (maxCont - minCont) * zoom.pxPerYear +
    TIMELINE_RIGHT_PAD_PX
  );
}

/**
 * 왕정 이전 상대 순서 구간(원역사 1..4 · 족장 5..12 · 출애굽 13..16 · 정복·사사 17..25)을
 * 비례 연도가 아닌 본문 내 선후·세대 슬롯 좌표로 변환한다.
 */
export function relativeOrderToSegment(
  order: number,
  span = 1,
  zoom: ZoomPreset,
): { x: number; width: number } {
  const leftPad = 14;
  const usable = Math.max(320, zoom.primevalWidthPx - leftPad * 2);
  const slotW = usable / RELATIVE_MAX_ORDER;
  const x = leftPad + (Math.max(1, order) - 1) * slotW;
  const width = Math.max(18, Math.min(usable - (x - leftPad), span * slotW - 6));
  return { x, width };
}

export interface AxisTick {
  year: number;
  x: number;
  label: string;
  isBoundary?: boolean;
}

export function buildProportionalAxisTicks(zoom: ZoomPreset): AxisTick[] {
  const step = zoom.majorTickStepYears;
  const ticks: AxisTick[] = [];
  const firstBcTick = -Math.floor(1100 / step) * step;

  for (let y = firstBcTick; y <= -step; y += step) {
    ticks.push({
      year: y,
      x: yearToX(y, zoom),
      label: `BC ${Math.abs(y)}`,
    });
  }

  // BC/AD 경계(AD 1년 시작점, 0년 없음)는 항상 명시
  ticks.push({
    year: 1,
    x: yearToX(1, zoom),
    label: 'AD 1',
    isBoundary: true,
  });

  if (step <= 100) {
    for (let ad = step; ad <= 100; ad += step) {
      ticks.push({
        year: ad,
        x: yearToX(ad, zoom),
        label: `AD ${ad}`,
      });
    }
  } else {
    ticks.push({
      year: 100,
      x: yearToX(100, zoom),
      label: 'AD 100',
    });
  }

  return ticks;
}

/** 한글(가-힣)·영문 폭을 보수적으로 추정해 어떤 확대 배율에서도 막대와 글자가 절대 겹치지 않게 한다. */
export function estimateLabelWidthPx(text: string): number {
  let width = 18;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0x3130 && code <= 0x318f) ||
      code > 0x2e80
    ) {
      width += 12.8;
    } else if (ch === ' ') {
      width += 4.5;
    } else {
      width += 7.6;
    }
  }
  return Math.ceil(width);
}

export interface PackedTimelineItem {
  item: TimelineItem;
  barX: number;
  barWidth: number;
  visualWidth: number;
  footprintEndX: number;
  labelInside: boolean;
  subLane: number;
  displayLabel: string;
}

export interface PackedCategoryTrack {
  category: TimelineItemCategory;
  labelKo: string;
  shortLabelKo: string;
  defaultColor: string;
  subLaneCount: number;
  items: PackedTimelineItem[];
}

const MIN_BAR_VISUAL_PX = 14;
const MIN_TOUCH_TARGET_PX = 44;
const HORIZONTAL_LANE_GAP_PX = 12;

export function packTimelineTracks(
  items: readonly TimelineItem[],
  zoom: ZoomPreset,
  categoryFilter: TimelineCategoryFilter,
): PackedCategoryTrack[] {
  const categories =
    categoryFilter === 'ALL'
      ? CATEGORY_META
      : CATEGORY_META.filter((c) => c.key === categoryFilter);

  return categories.map((catMeta) => {
    const catItems = items.filter((it) => it.category === catMeta.key);

    const measured = catItems.map((item) => {
      const displayLabel = item.shortLabelKo ?? item.nameKo;
      let barX = 0;
      let barWidth = MIN_BAR_VISUAL_PX;

      if (item.datePrecision === 'undetermined' || item.startYear === null || item.endYear === null) {
        const seg = relativeOrderToSegment(
          item.relativeOrder ?? 1,
          item.relativeSpan ?? 1,
          zoom,
        );
        barX = seg.x;
        barWidth =
          item.category === 'event' && (item.relativeSpan ?? 1) <= 1
            ? Math.min(22, Math.max(MIN_BAR_VISUAL_PX, seg.width))
            : Math.max(MIN_BAR_VISUAL_PX, seg.width);
      } else {
        const startX = yearToX(item.startYear, zoom);
        const spanYears = historicalSpanYears(item.startYear, item.endYear);
        barX = startX;
        barWidth =
          item.periodScale === 'point_or_brief'
            ? Math.max(MIN_BAR_VISUAL_PX, Math.min(24, spanYears * zoom.pxPerYear))
            : Math.max(MIN_BAR_VISUAL_PX, spanYears * zoom.pxPerYear);
      }

      const labelPx = estimateLabelWidthPx(displayLabel);
      const labelInside = barWidth >= labelPx + 14;
      const totalInteractiveWidth = labelInside
        ? Math.max(barWidth, MIN_TOUCH_TARGET_PX)
        : Math.max(MIN_TOUCH_TARGET_PX, barWidth + 8 + labelPx);

      return {
        item,
        displayLabel,
        barX,
        barWidth,
        labelInside,
        visualWidth: totalInteractiveWidth,
        footprintEndX: barX + totalInteractiveWidth,
      };
    });

    measured.sort((a, b) => {
      if (a.barX !== b.barX) return a.barX - b.barX;
      return b.barWidth - a.barWidth;
    });

    const laneEnds: number[] = [];
    const packed: PackedTimelineItem[] = [];

    for (const m of measured) {
      let chosenLane = -1;
      for (let i = 0; i < laneEnds.length; i++) {
        if (laneEnds[i] + HORIZONTAL_LANE_GAP_PX <= m.barX) {
          chosenLane = i;
          laneEnds[i] = m.footprintEndX;
          break;
        }
      }
      if (chosenLane === -1) {
        chosenLane = laneEnds.length;
        laneEnds.push(m.footprintEndX);
      }
      packed.push({
        ...m,
        subLane: chosenLane,
      });
    }

    return {
      category: catMeta.key,
      labelKo: catMeta.labelKo,
      shortLabelKo: catMeta.shortLabelKo,
      defaultColor: catMeta.defaultColor,
      subLaneCount: Math.max(1, laneEnds.length),
      items: packed,
    };
  });
}

/** 특정 시대에 가장 읽기 좋은 기본 확대 단계 추천 */
export function getRecommendedZoomIndexForEra(era: TimelineEra): number {
  if (era.datePrecision === 'undetermined' || era.startYear === null || era.endYear === null) {
    return 2;
  }
  const span = historicalSpanYears(era.startYear, era.endYear);
  if (span <= 80) return 4; // 예수님의 생애, 초대교회, 포로기
  if (span <= 180) return 3; // 통일왕국, 유다 단독왕국, 귀환기
  if (span <= 360) return 2; // 분열왕국
  return 1; // 신구약 중간기
}

/** 특정 본문(권·장·절)에 해당하는 역사적 배경 매핑 조회 (역사 정보가 없는 본문은 null 반환 — 임의 연대 표시 금지) */
export function findChapterHistoryContext(
  dataset: BibleHistoryDataset | null,
  book: number,
  chapter: number,
  verse?: number | null,
): ChapterHistoryMapping | null {
  if (!dataset) return null;
  const candidates = dataset.chapterMappings.filter(
    (m) => m.book === book && chapter >= m.chapterStart && chapter <= m.chapterEnd,
  );
  if (candidates.length === 0) return null;

  if (typeof verse === 'number' && verse >= 1) {
    const verseMatched = candidates.find(
      (m) =>
        typeof m.verseStart === 'number' &&
        typeof m.verseEnd === 'number' &&
        verse >= m.verseStart &&
        verse <= m.verseEnd,
    );
    if (verseMatched) return verseMatched;
  }

  candidates.sort((a, b) => {
    const aHasVerse = typeof a.verseStart === 'number' ? 1 : 0;
    const bHasVerse = typeof b.verseStart === 'number' ? 1 : 0;
    if (aHasVerse !== bHasVerse) return aHasVerse - bHasVerse;
    return a.chapterEnd - a.chapterStart - (b.chapterEnd - b.chapterStart);
  });
  return candidates[0] ?? null;
}

/**
 * 보수적 동시대 인물 산출 (TIMELINE_ACCURACY_REVIEW.md §3 반영):
 * 1. 성경 본문 또는 사료로 실제 생존·활동 겹침이 검증되어 등록된 contemporaryItemIds를 최우선 반영한다.
 * 2. 수치 연대 기반 자동 보완은 두 항목 모두 'actual_duration'(실제 지속 기간)이고
 *    확정/추정 연대(confirmed/estimated)이며 최소 2년 이상(또는 단기 재위 전체) 실제 겹치는 경우에만 허용한다.
 * 3. 발생 가능 범위(uncertainty_window)나 상대 순서(undetermined)만으로 같은 시대에 속한 인물은
 *    결코 자동으로 '동시대 인물'로 묶지 않는다.
 */
export function resolveContemporaryItems(
  dataset: BibleHistoryDataset,
  target: TimelineItem,
  maxCount = 8,
): TimelineItem[] {
  const byId = new Map(dataset.items.map((i) => [i.id, i]));
  const result: TimelineItem[] = [];
  const seen = new Set<string>([target.id]);

  for (const cid of target.contemporaryItemIds ?? []) {
    const found = byId.get(cid);
    if (found && !seen.has(found.id) && found.category !== 'polity' && found.category !== 'event') {
      seen.add(found.id);
      result.push(found);
    }
  }

  const targetScale = target.periodScale ?? 'actual_duration';
  if (
    result.length < maxCount &&
    targetScale === 'actual_duration' &&
    (target.datePrecision === 'confirmed' || target.datePrecision === 'estimated') &&
    target.startYear !== null &&
    target.endYear !== null
  ) {
    const tStart = yearToContinuous(target.startYear);
    const tEnd = yearToContinuous(target.endYear) + 1;
    const tSpan = tEnd - tStart;

    const overlapping = dataset.items.filter((cand) => {
      if (seen.has(cand.id)) return false;
      if (cand.category === 'polity' || cand.category === 'event') return false;
      const candScale = cand.periodScale ?? 'actual_duration';
      if (candScale !== 'actual_duration') return false;
      if (cand.datePrecision !== 'confirmed' && cand.datePrecision !== 'estimated') return false;
      if (cand.startYear === null || cand.endYear === null) return false;

      const cStart = yearToContinuous(cand.startYear);
      const cEnd = yearToContinuous(cand.endYear) + 1;
      const overlap = Math.min(tEnd, cEnd) - Math.max(tStart, cStart);
      const minRequired = Math.min(2, tSpan, cEnd - cStart);
      return overlap >= minRequired;
    });

    overlapping.sort((a, b) => {
      const aMid = ((a.startYear ?? 0) + (a.endYear ?? 0)) / 2;
      const bMid = ((b.startYear ?? 0) + (b.endYear ?? 0)) / 2;
      const tMid = (target.startYear! + target.endYear!) / 2;
      return Math.abs(aMid - tMid) - Math.abs(bMid - tMid);
    });

    for (const ov of overlapping) {
      if (result.length >= maxCount) break;
      seen.add(ov.id);
      result.push(ov);
    }
  }

  return result.slice(0, maxCount);
}

/**
 * 동시대 인물로 단정하지는 않으나 계보·시대·문맥상 연결된 인물(예: 아브라함 <-> 요셉, 룻 <-> 다윗 등)을
 * 동시대 목록과 분리하여 반환한다.
 */
export function resolveRelatedPeopleItems(
  dataset: BibleHistoryDataset,
  target: TimelineItem,
  contemporaries: readonly TimelineItem[],
): TimelineItem[] {
  const byId = new Map(dataset.items.map((i) => [i.id, i]));
  const contempSet = new Set<string>([target.id, ...contemporaries.map((c) => c.id)]);
  const out: TimelineItem[] = [];

  for (const rid of target.relatedItemIds ?? []) {
    if (contempSet.has(rid)) continue;
    const found = byId.get(rid);
    if (found && found.category !== 'polity' && found.category !== 'event') {
      contempSet.add(found.id);
      out.push(found);
    }
  }
  return out;
}

// ============================================================================
// 시대별 독립 차트 (1~12 시리즈) · 맞춤 행(Track) · 가변 축척(Scale-Break) · 세로 읽기 엔진
// ============================================================================

export interface EraCustomTrackDef {
  key: string;
  labelKo: string;
  subLabelKo: string;
  color: string;
}

export const ERA_CUSTOM_TRACKS: Readonly<Record<HistoryEraId, readonly EraCustomTrackDef[]>> = {
  primeval: [
    { key: 'prim_creation', labelKo: '창조 · 에덴', subLabelKo: '창 1–4장', color: '#6d727c' },
    { key: 'prim_flood', labelKo: '홍수 · 무지개 언약', subLabelKo: '창 6–9장', color: '#4c6f94' },
    { key: 'prim_babel', labelKo: '바벨 · 열방 분화', subLabelKo: '창 10–11장', color: '#8f6b3e' },
  ],
  patriarchs: [
    { key: 'pat_abraham', labelKo: '아브라함 (1대)', subLabelKo: '언약의 시조 · 창 12–25장', color: '#8b5e34' },
    { key: 'pat_isaac', labelKo: '이삭 (2대)', subLabelKo: '언약 계승 · 창 21–35장', color: '#9a713e' },
    { key: 'pat_jacob', labelKo: '야곱 · 이스라엘', subLabelKo: '3대 · 12지파 조상 · 창 25–50장', color: '#517555' },
    { key: 'pat_joseph', labelKo: '요셉 (4대)', subLabelKo: '애굽 총리 · 창 30–50장', color: '#4c6f94' },
  ],
  exodus: [
    { key: 'exo_events', labelKo: '주요 사건', subLabelKo: '구원 · 언약 · 광야 여정', color: '#9a4d24' },
    { key: 'exo_moses', labelKo: '모세', subLabelKo: '백성의 인도자 · 약 80–120세', color: '#2c6252' },
    { key: 'exo_aaron', labelKo: '아론', subLabelKo: '대변자 · 초대 대제사장', color: '#8f6b3e' },
    { key: 'exo_joshua', labelKo: '여호수아', subLabelKo: '동역자에서 후계자로', color: '#4c6f94' },
  ],
  conquest_judges: [
    { key: 'jud_leaders', labelKo: '정복 지도자 · 사사', subLabelKo: '', color: '#517555' },
    { key: 'jud_context', labelKo: '사사 시대의 혼란', subLabelKo: '사사기 17–21장 · 연대순 부록', color: '#9a4d24' },
    { key: 'jud_prophets', labelKo: '선지자', subLabelKo: '사사 시대의 선지자 활동', color: '#2c6252' },
    { key: 'jud_ruth', labelKo: '룻', subLabelKo: '사사 시대 배경 · 시기 미상', color: '#735c70' },
  ],
  united_kingdom: [
    { key: 'uk_events', labelKo: '언약 · 성전 사건', subLabelKo: '주요 사건', color: '#9a4d24' },
    { key: 'uk_kings', labelKo: '이스라엘 왕', subLabelKo: '', color: '#4c6f94' },
    { key: 'uk_prophets', labelKo: '선지자', subLabelKo: '', color: '#8f6b3e' },
  ],
  divided_kingdom: [
    { key: 'dk_events', labelKo: '분열 · 함락 사건', subLabelKo: '역사 분기점', color: '#9a4d24' },
    { key: 'dk_israel', labelKo: '북이스라엘 왕', subLabelKo: '', color: '#476b88' },
    { key: 'dk_judah', labelKo: '남유다 왕', subLabelKo: '다윗 왕조 계승', color: '#7d5260' },
    { key: 'dk_prophets', labelKo: '선지자 · 제사장', subLabelKo: '', color: '#8f6b3e' },
    { key: 'dk_polities', labelKo: '주변 왕국 · 통치자', subLabelKo: '', color: '#526b7a' },
  ],
  judah_alone: [
    { key: 'ja_events', labelKo: '개혁 · 포로 · 함락', subLabelKo: '성전 소실까지', color: '#9a4d24' },
    { key: 'ja_judah', labelKo: '남유다 왕', subLabelKo: '', color: '#7d5260' },
    { key: 'ja_prophets', labelKo: '유다 선지자', subLabelKo: '', color: '#8f6b3e' },
    { key: 'ja_empires', labelKo: '주변 제국 · 통치자', subLabelKo: '', color: '#526b7a' },
  ],
  exile: [
    { key: 'exl_events', labelKo: '함락 · 회복 분기', subLabelKo: '핵심 사건', color: '#9a4d24' },
    { key: 'exl_empires', labelKo: '바벨론 · 바사 제국', subLabelKo: '제국과 황제', color: '#526b7a' },
    { key: 'exl_exiles', labelKo: '포로기 왕족 · 인물', subLabelKo: '', color: '#2c6252' },
    { key: 'exl_prophets', labelKo: '포로기 선지자', subLabelKo: '', color: '#8f6b3e' },
  ],
  return_persian: [
    { key: 'ret_events', labelKo: '귀환 · 성전 재건', subLabelKo: '칙령·성전 완공', color: '#9a4d24' },
    { key: 'ret_leaders', labelKo: '총독 · 귀환 인물', subLabelKo: '', color: '#2c6252' },
    { key: 'ret_prophets', labelKo: '선지자 · 학사', subLabelKo: '', color: '#8f6b3e' },
    { key: 'ret_persia', labelKo: '페르시아 제국 · 황제', subLabelKo: '', color: '#526b7a' },
  ],
  intertestamental: [
    { key: 'int_events', labelKo: '역사적 격변 사건', subLabelKo: '원정·마카비·로마', color: '#9a4d24' },
    { key: 'int_polities', labelKo: '제국 · 왕조', subLabelKo: '', color: '#526b7a' },
    { key: 'int_rulers', labelKo: '헬레니즘 · 유대 통치자', subLabelKo: '', color: '#4c6f94' },
  ],
  jesus_life: [
    { key: 'jl_preparation', labelKo: '탄생 · 공생애 준비', subLabelKo: '탄생·성장·세례·광야 시험', color: '#8b5e34' },
    { key: 'jl_teaching', labelKo: '가르침 · 제자 사역', subLabelKo: '부르심·가르침·신앙 고백', color: '#2c6252' },
    { key: 'jl_signs', labelKo: '표적 · 치유', subLabelKo: '가나·오병이어·나사로', color: '#4c6f94' },
    { key: 'jl_passion', labelKo: '수난 · 부활 · 승천', subLabelKo: '예루살렘 입성부터 승천까지', color: '#9a4d24' },
    { key: 'jl_emperors', labelKo: '로마 황제', subLabelKo: '', color: '#4c6f94' },
    { key: 'jl_judea', labelKo: '유대 통치자', subLabelKo: '', color: '#8f6b3e' },
  ],
  early_church: [
    { key: 'ec_events', labelKo: '교회 주요 사건', subLabelKo: '오순절·회심·예루살렘 회의', color: '#9a4d24' },
    { key: 'ec_journeys', labelKo: '바울의 여정', subLabelKo: '전도여행·구금·로마행', color: '#2c6252' },
    { key: 'ec_pauline', labelKo: '바울 서신 작성', subLabelKo: '로마서~목회서신', color: '#7b5e3b' },
    { key: 'ec_general_nt', labelKo: '일반서신 · 계시록', subLabelKo: '히브리서~요한계시록', color: '#6b5876' },
    { key: 'ec_apostles', labelKo: '사도', subLabelKo: '', color: '#2c6252' },
    { key: 'ec_jerusalem', labelKo: '예루살렘 교회', subLabelKo: '', color: '#44725f' },
    { key: 'ec_coworkers', labelKo: '선교 동역자', subLabelKo: '', color: '#627660' },
    { key: 'ec_emperors', labelKo: '로마 황제', subLabelKo: '', color: '#4c6f94' },
    { key: 'ec_governors', labelKo: '로마 지방 통치자', subLabelKo: '', color: '#8f6b3e' },
    { key: 'ec_herodian', labelKo: '헤롯 가문', subLabelKo: '', color: '#735c70' },
  ],
};

const EARLY_CHURCH_PERSON_TRACKS: Record<string, string> = {
  'item-peter': 'ec_apostles',
  'item-john-apostle': 'ec_apostles',
  'item-paul': 'ec_apostles',
  'item-stephen': 'ec_jerusalem',
  'item-james': 'ec_jerusalem',
  'item-barnabas': 'ec_coworkers',
  'item-timothy': 'ec_coworkers',
  'item-luke': 'ec_coworkers',
};

function isVisibleEraItem(eraId: HistoryEraId, item: TimelineItem): boolean {
  if (eraId === 'united_kingdom' && item.category === 'polity') return false;
  if (eraId === 'divided_kingdom' && ['item-north-israel', 'item-judah'].includes(item.id)) return false;
  if (eraId === 'judah_alone' && item.id === 'item-judah') return false;
  if (eraId === 'exodus' && (item.id === 'item-miriam' || item.id === 'item-caleb')) return false;
  if (eraId === 'jesus_life') {
    return item.category === 'event' || item.category === 'ruler' || item.category === 'polity';
  }
  if (eraId === 'early_church' && item.category === 'person') {
    return item.id in EARLY_CHURCH_PERSON_TRACKS;
  }
  return true;
}

export function resolveEraCustomTrackDef(
  eraId: HistoryEraId,
  item: TimelineItem,
): EraCustomTrackDef {
  const defs = ERA_CUSTOM_TRACKS[eraId];
  const byKey = (k: string) => defs.find((d) => d.key === k) ?? defs[defs.length - 1];

  switch (eraId) {
    case 'primeval': {
      if (item.id === 'event-flood') return byKey('prim_flood');
      if (item.id === 'event-babel') return byKey('prim_babel');
      return byKey('prim_creation');
    }
    case 'patriarchs': {
      return byKey(PATRIARCH_CHRONOLOGY[item.id]?.trackKey ?? 'pat_abraham');
    }
    case 'exodus': {
      if (['item-aaron', 'event-golden-calf', 'event-aaron-ordination', 'event-aaron-death'].includes(item.id)) return byKey('exo_aaron');
      if (['item-joshua', 'event-amalek', 'event-spies', 'event-joshua-commissioned'].includes(item.id)) return byKey('exo_joshua');
      return byKey('exo_moses');
    }
    case 'conquest_judges': {
      return byKey(JUDGES_NARRATIVE[item.id]?.trackKey ?? 'jud_prophets');
    }
    case 'united_kingdom': {
      if (item.category === 'ruler') return byKey('uk_kings');
      if (item.category === 'prophet_priest') return byKey('uk_prophets');
      return byKey('uk_events');
    }
    case 'divided_kingdom': {
      if (['item-egypt-third-intermediate', 'item-shishak'].includes(item.id)) {
        return { ...byKey('dk_polities'), color: '#a17a35' };
      }
      if (item.category === 'polity') return byKey('dk_polities');
      if (item.category === 'ruler') {
        if (item.roleLabelKo.includes('북이스라엘')) return byKey('dk_israel');
        if (item.roleLabelKo.includes('남유다')) return byKey('dk_judah');
        return byKey('dk_polities');
      }
      if (item.category === 'prophet_priest') return byKey('dk_prophets');
      return byKey('dk_events');
    }
    case 'judah_alone': {
      if (['item-egypt-saite', 'item-necho'].includes(item.id)) {
        return { ...byKey('ja_empires'), color: '#a17a35' };
      }
      if (item.category === 'ruler' && item.roleLabelKo.includes('남유다')) {
        return byKey('ja_judah');
      }
      if (item.id === 'item-daniel') return byKey('ja_prophets');
      if (item.category === 'polity' || item.category === 'ruler') {
        if (['item-babylonian-empire', 'item-nebuchadnezzar'].includes(item.id)) {
          return { ...byKey('ja_empires'), color: '#735c70' };
        }
        return byKey('ja_empires');
      }
      if (item.category === 'prophet_priest') return byKey('ja_prophets');
      return byKey('ja_events');
    }
    case 'exile': {
      if (item.category === 'polity') return byKey('exl_empires');
      if (item.category === 'ruler') {
        if (item.roleLabelKo.includes('남유다')) return byKey('exl_exiles');
        return byKey('exl_empires');
      }
      if (item.category === 'prophet_priest') return byKey('exl_prophets');
      if (item.category === 'person') return byKey('exl_exiles');
      return byKey('exl_events');
    }
    case 'return_persian': {
      if (item.category === 'polity' || item.category === 'ruler') return byKey('ret_persia');
      if (item.category === 'person') return byKey('ret_leaders');
      if (item.category === 'prophet_priest') return byKey('ret_prophets');
      return byKey('ret_events');
    }
    case 'intertestamental': {
      if (item.category === 'polity') return byKey('int_polities');
      if (item.category === 'ruler') return byKey('int_rulers');
      return byKey('int_events');
    }
    case 'jesus_life': {
      if (item.category === 'ruler' || item.category === 'polity') {
        return byKey(item.roleLabelKo.includes('황제') ? 'jl_emperors' : 'jl_judea');
      }
      if (['event-jesus-birth', 'event-jesus-temple-child', 'event-jesus-baptism', 'event-jesus-temptation'].includes(item.id)) {
        return byKey('jl_preparation');
      }
      if (['event-first-disciples', 'event-samaritan-woman', 'event-twelve-apostles', 'event-sermon-mount', 'event-peter-confession', 'event-transfiguration'].includes(item.id)) {
        return byKey('jl_teaching');
      }
      if (['event-cana', 'event-paralytic-healed', 'event-storm-calmed', 'event-feeding-five-thousand', 'event-lazarus'].includes(item.id)) {
        return byKey('jl_signs');
      }
      return byKey('jl_passion');
    }
    case 'early_church': {
      if (item.category === 'ruler' || item.category === 'polity') {
        if (item.roleLabelKo.includes('황제')) return byKey('ec_emperors');
        if (item.roleLabelKo.includes('총독')) return byKey('ec_governors');
        return byKey('ec_herodian');
      }
      if (item.recordType === 'epistle_background') {
        const epMatch = item.id.match(/^epistle-(\d+)$/);
        const bookNum = epMatch ? Number(epMatch[1]) : 0;
        if (bookNum >= 45 && bookNum <= 57) return byKey('ec_pauline');
        return byKey('ec_general_nt');
      }
      if (item.category === 'event') return byKey(item.periodScale === 'actual_duration' ? 'ec_journeys' : 'ec_events');
      return byKey(EARLY_CHURCH_PERSON_TRACKS[item.id] ?? 'ec_jerusalem');
    }
  }
}

interface CompressedStretchSpec {
  startYear: number;
  endYear: number;
  factor: number;
  labelKo: string;
}

interface EraNumericAxisSpec {
  domainStartYear: number;
  domainEndYear: number;
  baseCanvasPx: number;
  tickYears: readonly number[];
  compressedStretches?: readonly CompressedStretchSpec[];
}

const ERA_NUMERIC_SPECS: Partial<Record<HistoryEraId, EraNumericAxisSpec>> = {
  united_kingdom: {
    domainStartYear: -1060,
    domainEndYear: -928,
    baseCanvasPx: 760,
    tickYears: [-1050, -1030, -1010, -990, -970, -950, -930],
  },
  divided_kingdom: {
    domainStartYear: -935,
    domainEndYear: -718,
    baseCanvasPx: 1120,
    tickYears: [-930, -900, -875, -850, -825, -800, -775, -750, -722],
  },
  judah_alone: {
    domainStartYear: -726,
    domainEndYear: -582,
    baseCanvasPx: 920,
    tickYears: [-722, -700, -680, -660, -640, -620, -605, -597, -586],
  },
  exile: {
    domainStartYear: -608,
    domainEndYear: -535,
    baseCanvasPx: 760,
    tickYears: [-605, -597, -586, -575, -560, -550, -538],
  },
  return_persian: {
    domainStartYear: -542,
    domainEndYear: -426,
    baseCanvasPx: 820,
    tickYears: [-538, -520, -515, -485, -475, -458, -445, -430],
    compressedStretches: [
      { startYear: -512, endYear: -488, factor: 0.35, labelKo: '성전 완공~아하수에로 공백 압축' },
    ],
  },
  intertestamental: {
    domainStartYear: -432,
    domainEndYear: -4,
    baseCanvasPx: 880,
    tickYears: [-430, -334, -301, -198, -175, -164, -142, -63, -37, -4],
    compressedStretches: [
      { startYear: -425, endYear: -340, factor: 0.24, labelKo: '페르시아 후기 축척 압축' },
      { startYear: -295, endYear: -205, factor: 0.28, labelKo: '프톨레마이오스기 축척 압축' },
      { startYear: -135, endYear: -70, factor: 0.36, labelKo: '하스몬 중기 축척 압축' },
    ],
  },
  jesus_life: {
    domainStartYear: -8,
    domainEndYear: 35,
    baseCanvasPx: 1120,
    tickYears: [-6, -4, 1, 14, 24, 27, 28, 29, 30, 31, 33, 35],
    compressedStretches: [
      { startYear: -2, endYear: 24, factor: 0.12, labelKo: '나사렛 성장기 축척 압축' },
      { startYear: 27, endYear: 31, factor: 5, labelKo: '공생애 AD 27–30년 축척 확대' },
      { startYear: 31, endYear: 35, factor: 0.3, labelKo: '공생애 이후 축척 압축' },
    ],
  },
  early_church: {
    domainStartYear: 29,
    domainEndYear: 98,
    baseCanvasPx: 1066,
    tickYears: [30, 35, 40, 45, 50, 55, 60, 65, 70, 85, 95],
    compressedStretches: [
      { startYear: 70, endYear: 85, factor: 0.1, labelKo: 'AD 70–85년 축척 압축' },
    ],
  },
};

const RELATIVE_ERA_SLOT_LABELS: Partial<Record<HistoryEraId, Record<number, string>>> = {
  primeval: {
    1: '1. 창조',
    2: '2. 에덴 타락',
    3: '3. 노아 홍수',
    4: '4. 바벨탑',
  },
  patriarchs: {
    5: '아브라함 소명',
    6: '이삭 출생',
    7: '야곱 출생',
    8: '야곱 · 이스라엘',
    9: '요셉 세대',
    10: '요셉 통치',
    11: '애굽 이주·보존',
  },
  exodus: {
    13: '출애굽·유월절',
    14: '시내산 언약·성막',
    15: '광야 40년 여정',
    16: '모압 평지 고별',
  },
  conquest_judges: {
    17.2: '가나안 정복',
    18.7: '사사 시대',
    25.5: '왕정 전환',
  },
};

export interface EraScaleBreakMark {
  x: number;
  labelKo: string;
}

export interface PackedEraTimelineItem extends PackedTimelineItem {
  clippedLeft: boolean;
  clippedRight: boolean;
  isEventDateWindow: boolean;
  isApproximateEventMarker: boolean;
  hasUncertaintyWhisker: boolean;
  customTrackKey: string;
  customTrackLabelKo: string;
}

export interface PackedEraCustomTrack {
  key: string;
  labelKo: string;
  subLabelKo: string;
  defaultColor: string;
  subLaneCount: number;
  items: PackedEraTimelineItem[];
}

export interface DedicatedEraChartLayout {
  axisStart: number;
  axisWidth: number;
  era: TimelineEra;
  canvasWidth: number;
  ticks: AxisTick[];
  scaleBreaks: EraScaleBreakMark[];
  tracks: PackedEraCustomTrack[];
  yearOrOrderToX: (year: number | null, relativeOrder?: number) => number;
  spanToGeometry: (
    startYear: number | null,
    endYear: number | null,
    relativeOrder?: number,
    relativeSpan?: number,
  ) => { x: number; width: number; clippedLeft: boolean; clippedRight: boolean };
}

const ERA_ZOOM_FACTORS = [0.76, 1.0, 1.32, 1.72, 2.25] as const;

export const EXODUS_JOURNEY_STAGES = ['애굽 · 부르심', '출애굽 · 구원', '시내산 · 언약', '광야 · 훈련', '모압 · 계승'] as const;

// 여정 단계 안의 서사 위치이며, 실제 경과 연수나 인물의 전체 생애 길이가 아니다.
export const EXODUS_JOURNEY_POSITIONS: Record<string, readonly [number, number]> = {
  'event-moses-call': [0.35, 0.35], 'event-passover': [1.1, 1.1],
  'item-exodus': [1.3, 1.3], 'event-red-sea': [1.5, 1.5],
  'event-manna': [1.7, 1.7], 'event-amalek': [1.88, 1.88],
  'item-sinai': [2.1, 2.1], 'event-golden-calf': [2.35, 2.35],
  'event-tabernacle': [2.7, 2.7], 'event-aaron-ordination': [2.85, 2.85],
  'event-spies': [3.1, 3.1], 'event-miriam-death': [3.65, 3.65],
  'event-aaron-death': [3.8, 3.8], 'event-bronze-serpent': [3.93, 3.93],
  'event-moses-farewell': [4.35, 4.35], 'event-moses-death': [4.8, 4.8],
  'event-joshua-commissioned': [4.15, 4.15],
  'item-moses': [0.35, 4.8], 'item-aaron': [0.55, 3.8],
  'item-joshua': [1.88, 5],
};

// 창 21:5; 25:26; 41:46; 45:6; 47:9의 나이·연수를 아브라함 출생 기준으로 연결한다.
export const PATRIARCH_CHRONOLOGY: Record<string, { start: number; end: number; trackKey: string }> = {
  'item-abraham': { start: 0, end: 175, trackKey: 'pat_abraham' },
  'item-isaac': { start: 100, end: 280, trackKey: 'pat_isaac' },
  'item-jacob': { start: 160, end: 307, trackKey: 'pat_jacob' },
  'item-joseph': { start: 251, end: 361, trackKey: 'pat_joseph' },
  'event-abraham-call': { start: 75, end: 75, trackKey: 'pat_abraham' },
  'event-ishmael-birth': { start: 86, end: 86, trackKey: 'pat_abraham' },
  'event-abraham-covenant': { start: 99, end: 99, trackKey: 'pat_abraham' },
  'event-isaac-birth': { start: 100, end: 100, trackKey: 'pat_abraham' },
  'event-sarah-death': { start: 137, end: 137, trackKey: 'pat_abraham' },
  'event-abraham-death': { start: 175, end: 175, trackKey: 'pat_abraham' },
  'event-isaac-marriage': { start: 140, end: 140, trackKey: 'pat_isaac' },
  'event-jacob-birth': { start: 160, end: 160, trackKey: 'pat_isaac' },
  'event-esau-marriage': { start: 200, end: 200, trackKey: 'pat_isaac' },
  'event-isaac-death': { start: 280, end: 280, trackKey: 'pat_isaac' },
  'event-jacob-bethel': { start: 237, end: 237, trackKey: 'pat_jacob' },
  'event-jacob-marriage': { start: 244, end: 244, trackKey: 'pat_jacob' },
  'event-joseph-birth': { start: 251, end: 251, trackKey: 'pat_jacob' },
  'event-jacob-israel': { start: 257, end: 257, trackKey: 'pat_jacob' },
  'event-jacob-esau-reunion': { start: 257, end: 257, trackKey: 'pat_jacob' },
  'event-jacob-mourns-joseph': { start: 268, end: 268, trackKey: 'pat_jacob' },
  'event-jacob-egypt': { start: 290, end: 290, trackKey: 'pat_jacob' },
  'event-jacob-death': { start: 307, end: 307, trackKey: 'pat_jacob' },
  'event-joseph-sold': { start: 268, end: 268, trackKey: 'pat_joseph' },
  'event-joseph-prison-dreams': { start: 279, end: 279, trackKey: 'pat_joseph' },
  'event-joseph-ruler': { start: 281, end: 281, trackKey: 'pat_joseph' },
  'event-egypt-famine': { start: 288, end: 288, trackKey: 'pat_joseph' },
  'event-joseph-reunion': { start: 290, end: 290, trackKey: 'pat_joseph' },
  'event-joseph-death': { start: 361, end: 361, trackKey: 'pat_joseph' },
};

export const JESUS_EVENT_ORDER = [
  'event-jesus-birth', 'event-jesus-temple-child',
  'event-jesus-baptism', 'event-jesus-temptation', 'event-first-disciples', 'event-cana',
  'event-samaritan-woman', 'event-paralytic-healed', 'event-twelve-apostles', 'event-sermon-mount',
  'event-storm-calmed', 'event-feeding-five-thousand', 'event-peter-confession', 'event-transfiguration',
  'event-lazarus', 'event-triumphal-entry', 'event-last-supper', 'event-gethsemane-arrest',
  'event-pilate-trial', 'item-crucifixion', 'event-resurrection', 'event-emmaus', 'event-ascension',
];

// 인물별 본문 순서이며 실제 연수나 동시대 여부를 나타내지 않는다. 룻은 사사 시대 안의 추정 배치다.
export const JUDGES_NARRATIVE: Record<string, { start: number; end: number; trackKey: string }> = {
  'item-joshua': { start: 17, end: 18.7, trackKey: 'jud_leaders' },
  'item-othniel': { start: 19, end: 19.95, trackKey: 'jud_leaders' },
  'item-ehud': { start: 20, end: 20.95, trackKey: 'jud_leaders' },
  'item-deborah': { start: 21, end: 21.95, trackKey: 'jud_prophets' },
  'item-gideon': { start: 22, end: 22.95, trackKey: 'jud_leaders' },
  'item-jephthah': { start: 23, end: 23.95, trackKey: 'jud_leaders' },
  'item-samson': { start: 24, end: 24.95, trackKey: 'jud_leaders' },
  'item-samuel': { start: 25, end: 25.95, trackKey: 'jud_prophets' },
  'item-ruth': { start: 22, end: 24.95, trackKey: 'jud_ruth' },
  'event-jordan-crossing': { start: 17.1, end: 17.1, trackKey: 'jud_leaders' },
  'event-jericho': { start: 17.23, end: 17.23, trackKey: 'jud_leaders' },
  'event-ai-defeat': { start: 17.36, end: 17.36, trackKey: 'jud_leaders' },
  'event-ai-victory': { start: 17.5, end: 17.5, trackKey: 'jud_leaders' },
  'event-ebal-covenant': { start: 17.64, end: 17.64, trackKey: 'jud_leaders' },
  'event-gibeon-treaty': { start: 17.77, end: 17.77, trackKey: 'jud_leaders' },
  'event-gibeon-battle': { start: 17.9, end: 17.9, trackKey: 'jud_leaders' },
  'event-land-allotment': { start: 18.15, end: 18.15, trackKey: 'jud_leaders' },
  'event-shiloh-tabernacle': { start: 18.4, end: 18.4, trackKey: 'jud_leaders' },
  'event-shechem-covenant': { start: 18.55, end: 18.55, trackKey: 'jud_leaders' },
  'event-joshua-death': { start: 18.65, end: 18.65, trackKey: 'jud_leaders' },
  'event-othniel-deliverance': { start: 19.3, end: 19.3, trackKey: 'jud_leaders' },
  'event-ehud-eglon': { start: 20.2, end: 20.2, trackKey: 'jud_leaders' },
  'event-ehud-deliverance': { start: 20.65, end: 20.65, trackKey: 'jud_leaders' },
  'event-deborah-calls-barak': { start: 21.1, end: 21.1, trackKey: 'jud_prophets' },
  'event-deborah-barak': { start: 21.35, end: 21.35, trackKey: 'jud_prophets' },
  'event-jael-sisera': { start: 21.6, end: 21.6, trackKey: 'jud_prophets' },
  'event-deborah-song': { start: 21.85, end: 21.85, trackKey: 'jud_prophets' },
  'event-gideon-call': { start: 22.08, end: 22.08, trackKey: 'jud_leaders' },
  'event-gideon-altar': { start: 22.25, end: 22.25, trackKey: 'jud_leaders' },
  'event-gideon-fleece': { start: 22.42, end: 22.42, trackKey: 'jud_leaders' },
  'event-gideon-300': { start: 22.65, end: 22.65, trackKey: 'jud_leaders' },
  'event-gideon-ephod': { start: 22.9, end: 22.9, trackKey: 'jud_leaders' },
  'event-jephthah-leader': { start: 23.1, end: 23.1, trackKey: 'jud_leaders' },
  'event-jephthah-vow': { start: 23.35, end: 23.35, trackKey: 'jud_leaders' },
  'event-jephthah-ammon': { start: 23.6, end: 23.6, trackKey: 'jud_leaders' },
  'event-jephthah-ephraim': { start: 23.85, end: 23.85, trackKey: 'jud_leaders' },
  'event-samson-birth-promise': { start: 24.05, end: 24.05, trackKey: 'jud_leaders' },
  'event-samson-timnah': { start: 24.25, end: 24.25, trackKey: 'jud_leaders' },
  'event-samson-lehi': { start: 24.5, end: 24.5, trackKey: 'jud_leaders' },
  'event-samson-captured': { start: 24.7, end: 24.7, trackKey: 'jud_leaders' },
  'event-samson-temple': { start: 24.9, end: 24.9, trackKey: 'jud_leaders' },
  'event-samuel-call': { start: 25.08, end: 25.08, trackKey: 'jud_prophets' },
  'event-ark-captured': { start: 25.25, end: 25.25, trackKey: 'jud_prophets' },
  'event-ark-returned': { start: 25.45, end: 25.45, trackKey: 'jud_prophets' },
  'event-mizpah': { start: 25.7, end: 25.7, trackKey: 'jud_prophets' },
  'event-request-king': { start: 25.9, end: 25.9, trackKey: 'jud_prophets' },
  'event-micah-idol': { start: 18.76, end: 18.76, trackKey: 'jud_context' },
  'event-levite-concubine': { start: 18.88, end: 18.88, trackKey: 'jud_context' },
  'event-ruth-return': { start: 22.1, end: 22.1, trackKey: 'jud_ruth' },
  'event-ruth-gleaning': { start: 23.4, end: 23.4, trackKey: 'jud_ruth' },
  'event-ruth-redemption': { start: 24.8, end: 24.8, trackKey: 'jud_ruth' },
};

const ERA_EVENT_ORDER_GROUPS: Partial<Record<HistoryEraId, readonly (readonly string[])[]>> = {
  patriarchs: [['event-jacob-israel', 'event-jacob-esau-reunion']],
  divided_kingdom: [['event-jehu', 'event-athaliah-coup']],
  return_persian: [
    ['event-cyrus-decree', 'item-return'],
    ['event-nehemiah-return', 'event-wall-complete', 'event-torah-reading', 'event-return-covenant'],
  ],
  jesus_life: [JESUS_EVENT_ORDER],
  early_church: [
    ['event-seven-chosen', 'event-stephen-martyrdom', 'event-samaria-gospel'],
    ['item-council', 'item-second-journey'],
  ],
};

function findEventOrder(eraId: HistoryEraId, itemId: string): readonly string[] | undefined {
  return ERA_EVENT_ORDER_GROUPS[eraId]?.find((group) => group.includes(itemId));
}

export function buildDedicatedEraChartLayout(
  era: TimelineEra,
  allItems: readonly TimelineItem[],
  zoomIndex: number,
  categoryFilter: TimelineCategoryFilter,
  earlyChurchScope: 'all' | 'acts' = 'all',
): DedicatedEraChartLayout {
  const actsOnly = era.id === 'early_church' && earlyChurchScope === 'acts';
  const zFactor = ERA_ZOOM_FACTORS[Math.max(0, Math.min(ERA_ZOOM_FACTORS.length - 1, zoomIndex))] ?? 1.0;
  const leftPad = 24;
  const rightPad = 150;

  const eraItems = allItems.filter(
    (it) =>
      it.eraIds.includes(era.id) &&
      isVisibleEraItem(era.id, it) &&
      !(era.id === 'early_church' && ['ec_apostles', 'ec_jerusalem'].includes(resolveEraCustomTrackDef(era.id, it).key)) &&
      (!actsOnly || (it.startYear ?? 30) <= 62) &&
      (categoryFilter === 'ALL' || it.category === categoryFilter),
  );

  let innerWidth = Math.round(680 * zFactor);
  let ticks: AxisTick[] = [];
  const scaleBreaks: EraScaleBreakMark[] = [];

  let mapSpan: DedicatedEraChartLayout['spanToGeometry'];
  let mapPoint: DedicatedEraChartLayout['yearOrOrderToX'];

  const numericSpec = actsOnly
    ? { ...ERA_NUMERIC_SPECS.early_church!, baseCanvasPx: 1180, domainEndYear: 62, tickYears: [30, 35, 40, 45, 50, 55, 60, 62], compressedStretches: [] }
    : ERA_NUMERIC_SPECS[era.id];

  if (era.id === 'patriarchs') {
    innerWidth = Math.round(600 * zFactor);
    const toX = (relativeYear: number) => leftPad + relativeYear / 370 * innerWidth;
    const slotYears: Record<number, number> = { 5: 75, 6: 100, 7: 160, 8: 257, 9: 251, 10: 281, 11: 290, 12: 361 };
    ticks = [0, 50, 100, 150, 200, 250, 300, 350].map((year) => ({
      year, x: toX(year), label: year === 0 ? '출생 기준' : `+${year}년`,
    }));
    mapPoint = (relativeYear, relativeOrder) => toX(relativeYear ?? slotYears[relativeOrder ?? 5] ?? 0);
    mapSpan = (start, end, relativeOrder, relativeSpan) => {
      const first = start ?? slotYears[relativeOrder ?? 5] ?? 0;
      const last = end ?? slotYears[(relativeOrder ?? 5) + (relativeSpan ?? 1) - 1] ?? first;
      return { x: toX(first), width: Math.max(MIN_BAR_VISUAL_PX, toX(last) - toX(first)), clippedLeft: false, clippedRight: false };
    };
  } else if (era.id === 'exodus') {
    innerWidth = Math.round(1080 * zFactor);
    const toX = (position: number) => leftPad + position / 5 * innerWidth;
    ticks = EXODUS_JOURNEY_STAGES.map((stage, index) => ({ year: index + 13, x: toX(index + 0.5), label: stage }));
    mapPoint = (position, relativeOrder) => toX(position ?? Math.max(0, Math.min(4, (relativeOrder ?? 13) - 12)));
    mapSpan = (start, end, relativeOrder, relativeSpan) => {
      const first = start ?? Math.max(0, Math.min(4, (relativeOrder ?? 13) - 12));
      const last = end ?? Math.min(5, first + (relativeSpan ?? 1));
      return { x: toX(first), width: Math.max(MIN_BAR_VISUAL_PX, toX(last) - toX(first)), clippedLeft: false, clippedRight: false };
    };
    scaleBreaks.push({ x: toX(3.5), labelKo: '긴 광야 여정 압축 · 실제 연수와 비례하지 않음' });
  } else if (era.id === 'conquest_judges') {
    innerWidth = Math.round(1440 * zFactor);
    const toX = (position: number) => leftPad + (position - 17) / 9 * innerWidth;
    ticks = [
      { year: 17.2, label: '가나안 정복' },
      { year: 18.7, label: '사사 시대' },
      { year: 25.5, label: '왕정 전환' },
    ].map((tick) => ({ ...tick, x: toX(tick.year) + 20 }));
    mapPoint = (position, relativeOrder) => toX(position !== null && position >= 17 && position <= 26 ? position : relativeOrder ?? 25);
    mapSpan = (start, end, relativeOrder, relativeSpan) => {
      const first = start !== null && start >= 17 && start <= 26 ? start : relativeOrder ?? 25;
      const last = end !== null && end >= first && end <= 26 ? end : Math.min(26, first + (relativeSpan ?? 1));
      return { x: toX(first), width: Math.max(MIN_BAR_VISUAL_PX, toX(last) - toX(first)), clippedLeft: false, clippedRight: false };
    };
  } else if (!numericSpec && era.relativeRange) {
    const [slotMin, slotMax] = era.relativeRange;
    const slotCount = Math.max(1, slotMax - slotMin + 1);
    const pxPerSlot = Math.max(92, Math.round(110 * zFactor));
    innerWidth = Math.max(1, slotCount - 1) * pxPerSlot;

    const slotToX = (slot: number) => leftPad + (slot - slotMin) * pxPerSlot;

    const labelMap = RELATIVE_ERA_SLOT_LABELS[era.id] ?? {};
    for (let s = slotMin; s <= slotMax; s += 1) {
      const customLbl = labelMap[s];
      if (customLbl || slotCount <= 6) {
        ticks.push({
          year: s,
          x: slotToX(s),
          label: customLbl ?? `순서 ${s - slotMin + 1}`,
        });
      }
    }

    mapPoint = (_year, relOrder) => {
      const effectiveSlot = relOrder ?? slotMax;
      return slotToX(Math.max(slotMin, Math.min(slotMax, effectiveSlot)));
    };

    mapSpan = (_sy, _ey, relOrder, relSpan) => {
      const isDatedTransition = relOrder === undefined;
      const startSlot = isDatedTransition ? slotMax : Math.max(slotMin, relOrder);
      const spanSlots = isDatedTransition ? 1 : Math.max(1, relSpan ?? 1);
      const clippedRight = isDatedTransition || startSlot + spanSlots - 1 > slotMax;
      const clampedEnd = Math.min(slotMax + 1, startSlot + spanSlots);
      const x = slotToX(startSlot);
      const width = Math.max(22, (clampedEnd - startSlot) * pxPerSlot - 10);
      return { x, width, clippedLeft: startSlot < slotMin, clippedRight };
    };
  } else {
    const spec: EraNumericAxisSpec = numericSpec ?? {
      domainStartYear: era.startYear ?? -1000,
      domainEndYear: era.endYear ?? 100,
      baseCanvasPx: 840,
      tickYears: [era.startYear ?? -1000, era.endYear ?? 100],
    };
    innerWidth = Math.round(spec.baseCanvasPx * zFactor);

    const cMin = yearToContinuous(spec.domainStartYear);
    const cMax = yearToContinuous(spec.domainEndYear) + 1;
    const stretches = (spec.compressedStretches ?? []).map((st) => ({
      cStart: yearToContinuous(st.startYear),
      cEnd: yearToContinuous(st.endYear),
      factor: st.factor,
      labelKo: st.labelKo,
    }));

    const effectiveUnitsUpTo = (cVal: number): number => {
      const clamped = Math.max(cMin, Math.min(cMax, cVal));
      let cursor = cMin;
      let acc = 0;
      for (const st of stretches) {
        if (clamped <= cursor) break;
        if (st.cStart > cursor) {
          const normalEnd = Math.min(clamped, st.cStart);
          acc += normalEnd - cursor;
          cursor = normalEnd;
        }
        if (clamped > st.cStart && cursor < st.cEnd) {
          const compEnd = Math.min(clamped, st.cEnd);
          acc += (compEnd - Math.max(cursor, st.cStart)) * st.factor;
          cursor = compEnd;
        }
      }
      if (clamped > cursor) {
        acc += clamped - cursor;
      }
      return acc;
    };

    const totalEffective = Math.max(1, effectiveUnitsUpTo(cMax));
    const contToX = (cVal: number): number =>
      leftPad + (effectiveUnitsUpTo(cVal) / totalEffective) * innerWidth;

    // 예수님 생애는 확대·압축 구간의 실제 경계에 축척 전환점을 표시한다.
    for (const st of stretches) {
      if (era.id === 'jesus_life') {
        for (const boundary of [st.cStart, st.cEnd]) {
          const x = contToX(boundary);
          if (!scaleBreaks.some((mark) => mark.x === x)) {
            scaleBreaks.push({ x, labelKo: st.labelKo });
          }
        }
      } else {
        const midX = (contToX(st.cStart) + contToX(st.cEnd)) / 2;
        scaleBreaks.push({ x: midX, labelKo: st.labelKo });
      }
    }

    // 비겹침 눈금 생성 (BC/AD 0년 없음)
    const rawTicks: AxisTick[] = spec.tickYears
      .filter((y) => y !== 0 && y >= spec.domainStartYear && y <= spec.domainEndYear)
      .map((y) => ({
        year: y,
        x: contToX(yearToContinuous(y)),
        label: formatHistoricalYearKo(y),
        isBoundary: y === 1,
      }));

    const minLabelGapPx = 56;
    const filteredTicks: AxisTick[] = [];
    for (const tk of rawTicks) {
      const prev = filteredTicks[filteredTicks.length - 1];
      if (!prev || tk.x - prev.x >= minLabelGapPx || tk.isBoundary) {
        if (prev && tk.isBoundary && tk.x - prev.x < minLabelGapPx) {
          filteredTicks[filteredTicks.length - 1] = tk;
        } else {
          filteredTicks.push(tk);
        }
      }
    }
    ticks = filteredTicks;

    mapPoint = (year) => {
      if (year === null || year === 0) return leftPad;
      return contToX(yearToContinuous(year));
    };

    mapSpan = (sy, ey) => {
      const rawStart = sy ?? spec.domainStartYear;
      const rawEnd = ey ?? rawStart;
      const clippedLeft = rawStart < spec.domainStartYear;
      const clippedRight = rawEnd > spec.domainEndYear;
      const clampedStart = Math.max(spec.domainStartYear, Math.min(spec.domainEndYear, rawStart));
      const clampedEnd = Math.max(clampedStart, Math.min(spec.domainEndYear, rawEnd));
      const x1 = contToX(yearToContinuous(clampedStart));
      const x2 = contToX(yearToContinuous(clampedEnd) + 1);
      return {
        x: x1,
        width: Math.max(MIN_BAR_VISUAL_PX, x2 - x1),
        clippedLeft,
        clippedRight,
      };
    };
  }

  const canvasWidth = leftPad + innerWidth + rightPad;
  const trackDefs = ERA_CUSTOM_TRACKS[era.id];
  const bucketMap = new Map<string, TimelineItem[]>();
  for (const d of trackDefs) bucketMap.set(d.key, []);

  for (const item of eraItems) {
    const tDef = resolveEraCustomTrackDef(era.id, item);
    bucketMap.get(era.id === 'exodus' && item.category === 'event' ? 'exo_events' : tDef.key)?.push(item);
  }

  // 항목이 존재하는 맞춤 행만 노출하되, 필터로 인해 모두 비었으면 첫 행 유지
  const activeDefs = trackDefs.filter((d) => (bucketMap.get(d.key)?.length ?? 0) > 0);
  const effectiveDefs = activeDefs.length > 0 ? activeDefs : [trackDefs[0]];

  const packedTracks: PackedEraCustomTrack[] = effectiveDefs.map((def) => {
    const groupItems = bucketMap.get(def.key) ?? [];
    const measured = groupItems.map((item) => {
      const itemTrack = era.id === 'exodus' ? resolveEraCustomTrackDef(era.id, item) : def;
      const genealogy = era.id === 'patriarchs' ? PATRIARCH_CHRONOLOGY[item.id] : undefined;
      const journey = era.id === 'exodus' ? EXODUS_JOURNEY_POSITIONS[item.id] : undefined;
      const narrative = era.id === 'conquest_judges' ? JUDGES_NARRATIVE[item.id] : undefined;
      const label = genealogy && item.category === 'person'
        ? `${item.nameKo} (${genealogy.end - genealogy.start}세)`
        : item.shortLabelKo ?? (era.id === 'early_church' && item.recordType === 'epistle_background'
          ? item.nameKo.replace(/ 작성$/, '') : item.nameKo);
      const isApproximateEventMarker = era.id === 'jesus_life' && item.category === 'event' && item.periodScale === 'uncertainty_window';
      const displayLabel = isApproximateEventMarker ? `~ ${label}` : ['dk_israel', 'dk_judah', 'ja_judah'].includes(def.key)
        ? label.replace(/^(?:남유다|유다|북이스라엘)\s+|\s*\((?:남유다|북이스라엘)(?: 왕)?\)$/g, '')
        : label;
      const geom = mapSpan(
        genealogy?.start ?? journey?.[0] ?? narrative?.start ?? item.startYear,
        genealogy?.end ?? journey?.[1] ?? narrative?.end ?? item.endYear,
        item.relativeOrder,
        item.relativeSpan,
      );
      const isRange = item.category === 'event' && item.periodScale === 'uncertainty_window';
      const eventOrder = findEventOrder(era.id, item.id);
      const sameSlotEvents =
        era.id === 'conquest_judges' && !narrative && item.category === 'event'
          ? groupItems.filter((candidate) =>
              candidate.category === 'event' && candidate.relativeOrder === item.relativeOrder,
            )
          : eventOrder
            ? eraItems.filter((candidate) => eventOrder.includes(candidate.id) &&
                candidate.startYear === item.startYear &&
                (!genealogy || PATRIARCH_CHRONOLOGY[candidate.id]?.start === genealogy.start))
                .sort((a, b) => eventOrder.indexOf(a.id) - eventOrder.indexOf(b.id))
          : [];
      // 예수님 생애의 추정 사건도 첫해 안에서 순서만 구분한다. 선택 범위는 원래 연대를 따른다.
      const barX = (!isRange || isApproximateEventMarker) && sameSlotEvents.length > 1
        ? geom.x + Math.round(
            (eventOrder ? mapPoint((genealogy?.start ?? item.startYear ?? 0) + 1) - geom.x : geom.width)
            * 0.75 * sameSlotEvents.indexOf(item) / (sameSlotEvents.length - 1),
          )
        : geom.x;
      const isSuccessiveRuler = ['ret_persia', 'ec_emperors', 'jl_emperors'].includes(def.key) && item.category === 'ruler';
      // 실제 활동 기간은 종료 연도의 경계에서 끝내어 다음 활동과 겹치지 않는다.
      const durationWidth = numericSpec && (isSuccessiveRuler || def.key === 'ec_governors' || (item.category === 'event' && item.periodScale === 'actual_duration')) &&
        item.startYear !== null && item.endYear !== null && item.endYear > item.startYear
        ? Math.max(1, mapPoint(Math.min(item.endYear, numericSpec.domainEndYear + 1)) - barX)
        : null;
      const barWidth = isRange && !isApproximateEventMarker ? geom.width : durationWidth ?? (item.category === 'event' && item.periodScale !== 'actual_duration'
        ? 14
        : item.periodScale === 'point_or_brief'
          ? Math.min(26, Math.max(MIN_BAR_VISUAL_PX, geom.width))
          : Math.max(MIN_BAR_VISUAL_PX, geom.width));

      const prefixExtra = (geom.clippedLeft ? 12 : 0) + (geom.clippedRight ? 12 : 0);
      const fullLabelPx = estimateLabelWidthPx(displayLabel) + prefixExtra;
      const labelInside = isSuccessiveRuler || barWidth >= fullLabelPx + 14;
      // Reserve two balanced lines at a word boundary for longer point labels.
      // Packing depends only on the layout, never on the visible scroll window.
      let labelPx = fullLabelPx;
      if (item.category === 'event' && (!isRange || isApproximateEventMarker) && item.periodScale !== 'actual_duration' && fullLabelPx > 114) {
        for (const split of displayLabel.matchAll(/ /g)) {
          const lineWidth = Math.max(estimateLabelWidthPx(displayLabel.slice(0, split.index)),
            estimateLabelWidthPx(displayLabel.slice(split.index + 1)));
          labelPx = Math.min(labelPx, lineWidth + prefixExtra);
        }
      }
      const totalInteractiveWidth = labelInside
        ? Math.max(barWidth, MIN_TOUCH_TARGET_PX)
        : Math.max(MIN_TOUCH_TARGET_PX, barWidth + 8 + labelPx);

      return {
        item,
        displayLabel,
        barX,
        barWidth,
        labelInside,
        visualWidth: totalInteractiveWidth,
        footprintEndX: barX + totalInteractiveWidth,
        clippedLeft: geom.clippedLeft,
        clippedRight: geom.clippedRight,
        isEventDateWindow: isRange && item.periodKind === 'event' && !isApproximateEventMarker,
        isApproximateEventMarker,
        hasUncertaintyWhisker: (item.periodScale === 'uncertainty_window' && !isApproximateEventMarker) ||
          (item.category !== 'event' && item.datePrecision === 'range'),
        customTrackKey: itemTrack.key,
        customTrackLabelKo: itemTrack.labelKo,
      };
    });

    measured.sort((a, b) => {
      if (era.id === 'jesus_life' && a.item.category === 'event' && b.item.category === 'event') {
        return JESUS_EVENT_ORDER.indexOf(a.item.id) - JESUS_EVENT_ORDER.indexOf(b.item.id);
      }
      if (def.key === 'ec_governors') {
        const provinceOrder = Number(b.item.roleLabelKo.includes('유대')) - Number(a.item.roleLabelKo.includes('유대'));
        if (provinceOrder !== 0) return provinceOrder;
      }
      if (a.barX !== b.barX) return a.barX - b.barX;
      return b.barWidth - a.barWidth;
    });

    // 같은 주제 안에서 시점과 발생 가능 범위를 따로 채워 본문 순서와 가로 좌표를 유지한다.
    const regularEnds: number[] = [];
    const windowEnds: number[] = [];
    const packed: PackedEraTimelineItem[] = [];

    for (const m of measured) {
      const laneEnds = m.isEventDateWindow ? windowEnds : regularEnds;
      let chosenLane = -1;
      const laneGap = ['ret_persia', 'ec_emperors', 'ec_governors', 'jl_emperors'].includes(def.key) && m.item.category === 'ruler' ? 0 : 6;
      for (let i = 0; i < laneEnds.length; i += 1) {
        if (laneEnds[i] + laneGap <= m.barX) {
          chosenLane = i;
          laneEnds[i] = m.footprintEndX;
          break;
        }
      }
      if (chosenLane === -1) {
        chosenLane = laneEnds.length;
        laneEnds.push(m.footprintEndX);
      }
      packed.push({ ...m, subLane: chosenLane });
    }
    for (const entry of packed) {
      if (entry.isEventDateWindow) entry.subLane += regularEnds.length;
    }

    return {
      key: def.key,
      labelKo: def.labelKo,
      subLabelKo: def.subLabelKo,
      defaultColor: def.color,
      subLaneCount: Math.max(1, regularEnds.length + windowEnds.length),
      items: packed,
    };
  });

  return {
    era: actsOnly ? { ...era, displayPeriodKo: 'AD 30–62년경' } : era,
    canvasWidth,
    axisStart: leftPad,
    axisWidth: innerWidth,
    ticks,
    scaleBreaks,
    tracks: packedTracks,
    yearOrOrderToX: mapPoint,
    spanToGeometry: mapSpan,
  };
}

export interface VerticalEraCardEntry {
  item: TimelineItem;
  customTrackLabelKo: string;
  customTrackColor: string;
}

export interface VerticalEraSection {
  era: TimelineEra;
  entries: VerticalEraCardEntry[];
}

export function buildVerticalEraSections(
  dataset: BibleHistoryDataset,
  categoryFilter: TimelineCategoryFilter,
  targetEraId: HistoryEraId | 'ALL',
): VerticalEraSection[] {
  const targetEras =
    targetEraId === 'ALL'
      ? dataset.eras
      : dataset.eras.filter((e) => e.id === targetEraId);

  return targetEras.map((era) => {
    const rawItems = dataset.items.filter(
      (it) =>
        it.eraIds.includes(era.id) &&
        isVisibleEraItem(era.id, it) &&
        (categoryFilter === 'ALL' || it.category === categoryFilter),
    );

    const sorted = [...rawItems].sort((a, b) => {
      const eventOrder = findEventOrder(era.id, a.id);
      const sequence = eventOrder?.includes(b.id) ? eventOrder.indexOf(a.id) - eventOrder.indexOf(b.id) : 0;
      if (era.id === 'exodus') {
        const order = (EXODUS_JOURNEY_POSITIONS[a.id]?.[0] ?? 0) - (EXODUS_JOURNEY_POSITIONS[b.id]?.[0] ?? 0);
        return order || Number(b.category === 'event') - Number(a.category === 'event');
      }
      if (era.id === 'conquest_judges') {
        return (JUDGES_NARRATIVE[a.id]?.start ?? 25) - (JUDGES_NARRATIVE[b.id]?.start ?? 25);
      }
      if (era.id === 'patriarchs') {
        return (PATRIARCH_CHRONOLOGY[a.id]?.start ?? 0) - (PATRIARCH_CHRONOLOGY[b.id]?.start ?? 0) || sequence;
      }
      const aRel = a.relativeOrder;
      const bRel = b.relativeOrder;
      if (aRel !== undefined && bRel !== undefined) {
        if (aRel !== bRel) return aRel - bRel;
        return (b.relativeSpan ?? 1) - (a.relativeSpan ?? 1);
      }
      if (aRel !== undefined) return -1;
      if (bRel !== undefined) return 1;
      const aStart = a.startYear ?? 0;
      const bStart = b.startYear ?? 0;
      if (aStart !== bStart) return aStart - bStart;
      return sequence || (a.endYear ?? aStart) - (b.endYear ?? bStart);
    });

    const entries: VerticalEraCardEntry[] = sorted.map((item) => {
      const def = resolveEraCustomTrackDef(era.id, item);
      return {
        item,
        customTrackLabelKo: def.labelKo,
        customTrackColor: def.color,
      };
    });

    return { era, entries };
  });
}

let historyDatasetPromise: Promise<BibleHistoryDataset> | null = null;

export function clearHistoryDataCache(): void {
  historyDatasetPromise = null;
}

export function loadBibleHistoryDataset(): Promise<BibleHistoryDataset> {
  if (historyDatasetPromise) return historyDatasetPromise;
  historyDatasetPromise = fetch('./data/history/timeline.json').then(async (res) => {
    if (!res.ok) {
      throw new Error('통합 역사 연대표 데이터를 불러오지 못했습니다.');
    }
    return (await res.json()) as BibleHistoryDataset;
  });
  historyDatasetPromise.catch(() => {
    historyDatasetPromise = null;
  });
  return historyDatasetPromise;
}
