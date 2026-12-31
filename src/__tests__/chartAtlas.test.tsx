import { readFileSync } from 'node:fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HistoryTimeline } from '../components/HistoryTimeline/HistoryTimeline';
import { chartFocus, linksKeyReading, minorTicks, overviewExtent } from '../components/HistoryTimeline/chartAtlas';
import { buildDedicatedEraChartLayout, JESUS_EVENT_ORDER } from '../services/historyDataService';
import type { BibleHistoryDataset, HistoryEraId } from '../types/history';

const data: BibleHistoryDataset = JSON.parse(readFileSync('public/data/history/timeline.json', 'utf8'));

function chart(id: HistoryEraId, zoom = 2) {
  const era = data.eras.find(e => e.id === id)!;
  const layout = buildDedicatedEraChartLayout(era, data.items, zoom, 'ALL');
  const entry = (key: string) => layout.tracks.flatMap(row => row.items).find(e => e.item.id === key)!;
  return { layout, entry, focus: (key: string) => chartFocus(layout, entry(key)) };
}

describe('시대별 차트', () => {
  it('같은 해에 나란히 놓인 사건은 실제 연도 눈금을 공유한다', () => {
    for (const zoom of [0, 2, 4]) {
      const { layout, entry, focus } = chart('early_church', zoom);
      expect(entry('event-seven-chosen').barX).not.toBe(entry('event-stephen-martyrdom').barX);
      const x = layout.yearOrOrderToX(34);
      expect(focus('event-seven-chosen')).toMatchObject({ x, width: 0 });
      expect(focus('event-stephen-martyrdom')).toMatchObject({ x, width: 0 });
    }
  });

  it('본문 순서, 상대 연대, 여정, 시기 미상을 구분한다', () => {
    expect(chart('primeval').focus('event-fall').label).toBe('본문 순서 2');
    expect(chart('patriarchs').focus('item-abraham').label).toContain('+0–175년');
    expect(chart('exodus').focus('event-moses-call').label).toBe('애굽 · 부르심');
    expect(chart('conquest_judges').focus('event-ruth-return').showGuide).toBe(false);
    expect(chart('jesus_life').focus('event-resurrection').label).toMatch(/30년.*33년/);
  });

  it('연도가 불분명한 사건에 중간 연도를 부여하지 않는다', () => {
    const { entry, focus } = chart('exile');
    const item = entry('event-fiery-furnace');
    expect(focus(item.item.id)).toMatchObject({
      x: item.barX, width: item.barWidth, label: '함락 전후 미정', uncertain: true,
    });
    expect(item.barWidth).toBeGreaterThan(44);
  });

  it('주제별로 시점 기호 아래에 발생 가능 범위를 모으고 사건 순서와 연대 폭을 유지한다', () => {
    for (const zoom of [0, 1, 2, 3, 4]) {
      for (const id of ['exile', 'jesus_life'] as const) {
        const { layout } = chart(id, zoom);
        const rows = layout.tracks.filter(row => row.items.some(e => e.item.category === 'event'));
        expect(rows.map(row => row.key)).toEqual(id === 'exile' ? ['exl_events']
          : ['jl_preparation', 'jl_teaching', 'jl_signs', 'jl_passion']);
        for (const row of rows) {
          expect(row.items.every(e => e.item.category === 'event')).toBe(true);
          if (id === 'jesus_life') {
            expect(row.items.map(e => e.item.id)).toEqual(
              JESUS_EVENT_ORDER.filter(key => row.items.some(e => e.item.id === key)),
            );
          }
          const points = row.items.filter(e => e.item.periodScale === 'point_or_brief');
          expect(points.length).toBeGreaterThan(0);
          const lastPoint = Math.max(...points.map(e => e.subLane));
          for (const range of row.items.filter(e => e.item.periodScale === 'uncertainty_window')) {
            expect(range.subLane).toBeGreaterThan(lastPoint);
            const span = layout.spanToGeometry(range.item.startYear, range.item.endYear);
            expect(range.barX).toBeCloseTo(span.x);
            expect(range.barWidth).toBeCloseTo(span.width);
          }
        }
      }
    }
  });

  it.each([
    ['exile', 3], ['intertestamental', 0], ['jesus_life', 7], ['early_church', 0],
  ] as const)('%s 차트에서 실제 기간과 서신 작성 시기를 사건 발생 범위로 표시하지 않는다', (id, count) => {
    const { container } = render(<HistoryTimeline dataset={data} preferredMode="era" translation="kr"
      preferredTarget={id} onSelectPassage={vi.fn()} />);
    const windows = container.querySelectorAll('[data-event-window]');
    expect(windows).toHaveLength(count);
    for (const button of windows) {
      expect(button).toHaveClass('timeline-event-range');
      expect(button.querySelector('.timeline-bar-window')).toBeInTheDocument();
    }
  });

  it('주요 본문과 사건의 절 범위가 겹칠 때만 강조한다', () => {
    const { layout, entry } = chart('divided_kingdom');
    const matches = (id: string) => linksKeyReading(layout.era, entry(id).item);
    expect(matches('item-division')).toBe(true);
    expect(matches('event-golden-calves-dan-bethel')).toBe(false);
    expect(matches('item-amos')).toBe(false);
  });

  it('작은 눈금도 실제 연도에 맞추고 상대 순서에는 달력 눈금을 그리지 않는다', () => {
    const { layout } = chart('divided_kingdom', 3);
    expect(minorTicks(layout)).toContain(layout.yearOrOrderToX(-925));
    expect(minorTicks(chart('primeval').layout)).toEqual([]);
    const gospel = chart('jesus_life').layout;
    const toX = vi.spyOn(gospel, 'yearOrOrderToX');
    minorTicks(gospel);
    expect(toX).not.toHaveBeenCalledWith(0);
  });

  it('가로 위치를 실제로 이동할 수 있는 범위 안으로 제한한다', () => {
    expect(overviewExtent(-10, 230, 800)).toEqual({ left: 0, width: 230, max: 570 });
    expect(overviewExtent(590, 230, 800)).toEqual({ left: 570, width: 230, max: 570 });
    expect(overviewExtent(1, 900, 800)).toEqual({ left: 0, width: 800, max: 0 });
  });

  it('차트 위에서 배율을 조절하고 미니맵 양쪽에서 이동한다', () => {
    const { container } = render(<HistoryTimeline dataset={data} preferredMode="era" translation="kr"
      preferredTarget="divided_kingdom" onSelectPassage={vi.fn()} />);
    const viewport = container.querySelector('.timeline-viewport')!;
    const controls = screen.getByRole('group', { name: '연대표 배율' });
    expect(controls.closest('.timeline-top-bars')).not.toBeNull();
    expect(container.querySelector('.timeline-floating-hud')).toBeNull();
    const zoomIn = screen.getByRole('button', { name: '연대표 확대' });
    fireEvent.click(zoomIn);
    expect(zoomIn).toBeDisabled();
    expect(controls).toHaveTextContent('5 / 5');
    fireEvent.click(screen.getByRole('button', { name: '연대표 축소' }));
    expect(controls).toHaveTextContent('4 / 5');
    const slider = screen.getByRole('slider', { name: '연대표 가로 위치' });
    const right = screen.getByRole('button', { name: '연대표 오른쪽으로 스크롤' });
    expect(slider.closest('.atlas-overview')).toContainElement(right);
    viewport.scrollLeft = 0;
    fireEvent.click(right);
    expect(viewport.scrollLeft).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: '연대표 왼쪽으로 스크롤' }));
    expect(viewport.scrollLeft).toBe(0);
  });

  it('선택한 행과 탐색 막대를 연결하고 선택한 인물로 돌아간다', () => {
    const { container } = render(<HistoryTimeline dataset={data} preferredMode="era" translation="kr"
      preferredTarget="divided_kingdom" onSelectPassage={vi.fn()} />);
    const slider = screen.getByRole('slider', { name: '연대표 가로 위치' });
    const viewport = container.querySelector('.timeline-viewport')!;
    Object.defineProperties(viewport, { clientWidth: { value: 300 }, scrollWidth: { value: 1200 } });
    Object.defineProperty(viewport.querySelector('.timeline-sticky-header'), 'clientHeight', { value: 32 });
    fireEvent.scroll(viewport);
    fireEvent.change(slider, { target: { value: '340' } });
    expect(viewport.scrollLeft).toBe(340);
    fireEvent.click(container.querySelector('[data-item-id="item-amos"]')!);
    fireEvent.click(container.querySelector('.timeline-sheet-close-btn')!);
    expect(container.querySelector('[data-active] [data-item-id="item-amos"]')).toBeInTheDocument();
    const locate = screen.getByRole('button', { name: /아모스.*760–750년 위치로 이동/ });
    const target = container.querySelector('[data-item-id="item-amos"]')!;
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(new DOMRect(500, 80, 100, 44));
    fireEvent.click(locate);
    // 118px fixed column + half of the remaining 182px.
    expect(viewport.scrollLeft).toBe(340 + 550 - 209);
  });
});
