import type { TimelineEra, TimelineItem } from '../../types/history';
import {
  EXODUS_JOURNEY_POSITIONS, EXODUS_JOURNEY_STAGES, JUDGES_NARRATIVE, PATRIARCH_CHRONOLOGY,
  type DedicatedEraChartLayout, type PackedEraTimelineItem,
} from '../../services/historyDataService';
import { parseCanonicalVerseId } from '../../utils/verseId';

const inks: Record<string, string> = {
  dk_israel: '#275779', dk_judah: '#814254', ja_judah: '#814254',
  ec_journeys: '#206052', ec_pauline: '#684c81', ec_general_nt: '#584973',
};

export function trackInk(key: string) {
  if (inks[key]) return inks[key];
  if (key.endsWith('_prophets')) return '#815318';
  if (/_empires|_polities|_emperors|_persia|_governors/.test(key)) return '#445567';
  if (key.endsWith('_events')) return '#934522';
  return '#285e52';
}

// The diamond means a passage intersects an era's existing key readings.
export function linksKeyReading(era: TimelineEra, item: TimelineItem) {
  if (item.category !== 'event') return false;
  return item.passages.some(link => {
    const a = parseCanonicalVerseId(link.verseId);
    return a && era.keyPassages.some(key => {
      const b = parseCanonicalVerseId(key.verseId);
      return b && a.book === b.book && a.chapter === b.chapter &&
        a.verseStart <= b.verseEnd && b.verseStart <= a.verseEnd;
    });
  });
}

function relativeLabel(era: TimelineEra, item: TimelineItem) {
  if (era.id === 'primeval') return '본문 순서 ' + item.relativeOrder;
  if (era.id === 'patriarchs') {
    const life = PATRIARCH_CHRONOLOGY[item.id];
    return life ? `기준 +${life.start}${life.end !== life.start ? '–' + life.end : ''}년` : '상대 연대';
  }
  if (era.id === 'exodus') {
    const position = EXODUS_JOURNEY_POSITIONS[item.id];
    return position && position[0] === position[1] ? EXODUS_JOURNEY_STAGES[Math.floor(position[0])] : '여정 중 활동';
  }
  const phase = JUDGES_NARRATIVE[item.id];
  if (!phase || ['jud_ruth', 'jud_context'].includes(phase.trackKey)) return '사사 시대 · 시기 미상';
  return phase.start < 18.7 ? '가나안 정복' : phase.start >= 25 ? '왕정 전환' : '사사 시대';
}

export function chartFocus(layout: DedicatedEraChartLayout, entry: PackedEraTimelineItem) {
  const { item, barX, barWidth } = entry;
  const relative = layout.era.datePrecision === 'undetermined';
  const label = relative ? relativeLabel(layout.era, item)
    : item.displayPeriodKo.includes('이른 연대설') ? item.displayPeriodKo.replace('약 ', '')
    : item.displayPeriodKo.includes('함락 전후 미정') ? '함락 전후 미정'
    : item.displayPeriodKo.includes('33년설') ? 'AD 30년 또는 33년'
    : item.displayPeriodKo.split(/ \(| · /)[0];
  const point = item.category === 'event' && item.periodScale !== 'actual_duration' &&
    item.periodScale !== 'uncertainty_window';
  // Same-year labels may have been staggered. Only the axis maps the year itself.
  const patriarch = layout.era.id === 'patriarchs' && PATRIARCH_CHRONOLOGY[item.id];
  const x = point && patriarch ? layout.yearOrOrderToX(patriarch.start)
    : point && !relative ? layout.yearOrOrderToX(item.startYear) : barX;
  // The compact marker is not a fixed date: selecting it still highlights the actual possible range.
  const approximateRange = entry.isApproximateEventMarker ? layout.spanToGeometry(item.startYear, item.endYear) : null;
  const phase = layout.era.id === 'conquest_judges' ? JUDGES_NARRATIVE[item.id] : undefined;
  return {
    label, x: approximateRange?.x ?? x, width: approximateRange?.width ?? (point ? 0 : barWidth),
    uncertain: item.periodScale === 'uncertainty_window' || item.datePrecision === 'estimated' || item.datePrecision === 'range',
    showGuide: layout.era.id !== 'conquest_judges' || Boolean(phase && !['jud_context', 'jud_ruth'].includes(phase.trackKey)),
  };
}

export function overviewExtent(scrollLeft: number, viewport: number, total: number) {
  const width = Math.min(total, Math.max(0, viewport));
  const max = total - width;
  const left = Math.min(max, Math.max(0, scrollLeft));
  return { left, width, max };
}

// Use the chart's own scale, including compressed spans and the BC/AD boundary.
export function minorTicks(layout: DedicatedEraChartLayout) {
  if (layout.era.datePrecision === 'undetermined') return [];
  return layout.ticks.flatMap((tick, index) => {
    const next = layout.ticks[index + 1];
    if (!next) return [];
    const step = next.year - tick.year > 10 ? 5 : 1;
    const marks: number[] = [];
    for (let year = tick.year + 1; year < next.year; year++) {
      if (!year || year % step) continue;
      const x = layout.yearOrOrderToX(year);
      if (x - (marks.at(-1) ?? tick.x) >= 10 && next.x - x >= 10) marks.push(x);
    }
    return marks;
  });
}
