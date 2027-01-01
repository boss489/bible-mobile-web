import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { ChapterHistorySection } from '../components/HistoryTimeline/ChapterHistorySection';
import { HistoryTimeline } from '../components/HistoryTimeline/HistoryTimeline';
import { clearDataCaches } from '../services/dataLoader';
import {
  buildDedicatedEraChartLayout,
  buildProportionalAxisTicks,
  buildVerticalEraSections,
  findChapterHistoryContext,
  historicalSpanYears,
  packTimelineTracks,
  resolveContemporaryItems,
  resolveRelatedPeopleItems,
  TIMELINE_ZOOM_PRESETS,
  yearToContinuous,
} from '../services/historyDataService';
import type { ChapterData, CommentaryIndex } from '../types/bible';
import type { BibleHistoryDataset } from '../types/history';
import { getCurrentChurchSeason } from '../utils/churchCalendar';

const UNLOCKED_SHA256 = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4';

const REAL_HISTORY_DATASET: BibleHistoryDataset = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/data/history/timeline.json'), 'utf-8'),
) as BibleHistoryDataset;

const MOCK_CHAPTERS: Record<string, ChapterData> = {
  'kr:30:1': {
    translation: 'kr',
    book: 30,
    chapter: 1,
    verses: [
      {
        verse: 1,
        text: '유다 왕 웃시야의 시대 곧 이스라엘 왕 요아스의 아들 여로보암의 시대 지진 전 이년에 드고아 목자 중 아모스가 이스라엘에 대하여 이상으로 받은 말씀이라',
      },
      {
        verse: 2,
        text: '그가 이르되 여호와께서 시온에서부터 부르짖으시며 예루살렘에서부터 소리를 내시리니',
      },
    ],
    missingVerses: [],
  },
  'kr:20:1': {
    translation: 'kr',
    book: 20,
    chapter: 1,
    verses: [{ verse: 1, text: '다윗의 아들 이스라엘 왕 솔로몬의 잠언이라' }],
    missingVerses: [],
  },
  'kr:1:1': {
    translation: 'kr',
    book: 1,
    chapter: 1,
    verses: [{ verse: 1, text: '태초에 하나님이 천지를 창조하시니라' }],
    missingVerses: [],
  },
  'kr:45:1': {
    translation: 'kr',
    book: 45,
    chapter: 1,
    verses: [{ verse: 1, text: '예수 그리스도의 종 바울은 사도로 부르심을 받아' }],
    missingVerses: [],
  },
};

const EMPTY_COMMENTARY_INDEX: CommentaryIndex = {
  version: 1,
  maps: {},
  bookOverviews: {},
  chaptersWithCommentary: [],
};

function settingsTrigger() {
  return screen.getByRole('button', { name: /보기 설정/ });
}

async function chooseViewSetting(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(settingsTrigger());
  const settings = screen.getByRole('dialog', { name: '보기 설정' });
  await user.click(within(settings).getByRole('button', { name }));
}

describe('성경 앱 개편: 성경순 · 연대순 읽기 및 역사 연대표 요구사항 검증', () => {
  it('보기 설정을 닫으면 선택한 모드를 표시하고 버튼으로 초점이 돌아간다', async () => {
    const user = userEvent.setup();
    render(<HistoryTimeline dataset={REAL_HISTORY_DATASET} translation="kr" preferredMode="focus" onSelectPassage={vi.fn()} />);
    const trigger = settingsTrigger();
    expect(trigger).toHaveTextContent('시대 맞춤');
    expect(screen.queryByRole('group', { name: '연대표 표시 방식 선택' })).toBeNull();
    await chooseViewSetting(user, '차트');
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveTextContent('차트');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: '연대표 확대' })).toBeNull();
    expect(screen.queryByRole('button', { name: '범례' })).toBeNull();
    await chooseViewSetting(user, '세로 읽기');
    expect(trigger).toHaveTextContent('세로 읽기');
    expect(screen.queryByRole('button', { name: '연대표 확대' })).toBeNull();
    expect(screen.queryByRole('button', { name: '연대표 축소' })).toBeNull();
    expect(screen.queryByRole('group', { name: /연대표 배율/ })).toBeNull();
    expect(screen.queryByText(/배율/)).toBeNull();
    expect(screen.getByRole('group', { name: '세로 읽기 범위' })).toBeVisible();
    await user.click(trigger);
    expect(screen.queryByRole('group', { name: '연대표 배율' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '기준 안내' }));
    const guide = screen.getByRole('dialog', { name: '기준 안내' });
    expect(guide).toHaveTextContent(REAL_HISTORY_DATASET.overviewNoticeKo);
    fireEvent.click(guide);
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('상세와 설정, 범례가 겹치지 않고 범례를 닫아도 전체화면과 선택이 유지된다', async () => {
    const user = userEvent.setup();
    render(<HistoryTimeline dataset={REAL_HISTORY_DATASET} translation="kr" preferredMode="era" onSelectPassage={vi.fn()} />);
    await chooseViewSetting(user, '크게 보기');
    const chart = screen.getByRole('region', { name: '분열왕국 전용 역사 시간축' });
    const amos = within(chart).getByRole('button', { name: /^아모스,/ });
    await user.click(amos);
    expect(screen.getByRole('article', { name: '선택된 역사 항목 상세 정보' })).toBeVisible();
    await chooseViewSetting(user, '범례');
    expect(screen.queryByRole('article', { name: '선택된 역사 항목 상세 정보' })).toBeNull();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    const legend = screen.getByRole('dialog', { name: '분열왕국 범례' });
    fireEvent(legend, new Event('cancel', { cancelable: true }));
    expect(settingsTrigger()).toHaveFocus();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(amos).toHaveClass('timeline-item-hit-selected');
    expect(screen.getByRole('region', { name: '성경 역사 연대표' })).toHaveClass('history-timeline-fullscreen');
  });

  it('시대 맞춤에서 역사적 배경과 본문을 열어도 비교 연도와 보기별 위치를 복원한다', async () => {
    const user = userEvent.setup();
    const select = vi.fn();
    const props = { dataset: REAL_HISTORY_DATASET, translation: 'kr' as const, onSelectPassage: select };
    const { unmount } = render(<HistoryTimeline {...props} preferredMode="focus" preferredTarget="divided_kingdom" />);
    const focus = screen.getByRole('region', { name: '분열왕국 시대 맞춤' });
    await user.click(within(focus).getByRole('button', { name: '다음 해' }));
    focus.scrollTop = 34;
    await user.click(within(focus).getByRole('button', { name: '역사적 배경 더 보기' }));
    const back = screen.getByRole('button', { name: '시대 맞춤으로 돌아가기' });
    expect(back).toHaveFocus();
    expect(settingsTrigger()).toHaveTextContent('시대 맞춤');
    const notes = screen.getByRole('region', { name: '성경 역사 해설' });
    await user.click(within(notes).getByRole('button', { name: '현재 선택만' }));
    expect(within(notes).getAllByRole('article')).toHaveLength(1);
    expect(within(notes).getByText('분열왕국')).toBeVisible();
    expect(within(notes).getByText('참고 자료')).toBeVisible();
    notes.scrollTop = 416;
    await user.click(within(notes).getByRole('button', { name: /열왕기상 12:16/ }));
    const [ref, state] = select.mock.calls[0];
    expect(ref).toMatchObject({ book: 11, chapter: 12, verseStart: 16 });
    expect(state).toMatchObject({ displayMode: 'notes', notesScope: 'selected', scrollTop: 416,
      positions: { focus: { scrollTop: 34, focusYear: -759 } } });
    unmount();
    render(<HistoryTimeline {...props} initialViewState={state} />);
    expect(screen.getByRole('region', { name: '성경 역사 해설' }).scrollTop).toBe(416);
    await user.click(screen.getByRole('button', { name: '시대 맞춤으로 돌아가기' }));
    expect(screen.getByRole('region', { name: '분열왕국 시대 맞춤' }).scrollTop).toBe(34);
    expect(screen.getByRole('slider')).toHaveValue('-759');
    expect(screen.getByRole('button', { name: '역사적 배경 더 보기' })).toHaveFocus();
  });

  it.each(['vertical', 'era'] as const)('특집 배경에서 원래 %s 보기로 돌아간다', async (mode) => {
    const user = userEvent.setup();
    const target = REAL_HISTORY_DATASET.specialChronicles![0];
    const { container } = render(<HistoryTimeline dataset={REAL_HISTORY_DATASET} translation="kr"
      preferredMode={mode} preferredTarget={target.id} onSelectPassage={vi.fn()} />);
    const view = settingsTrigger();
    await user.click(view);
    expect(screen.queryByRole('group', { name: '연대표 배율' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '닫기' }));
    await user.click(screen.getByRole('button', { name: '역사적 배경 더 보기' }));
    expect(view).toHaveTextContent(mode === 'vertical' ? '세로 읽기' : '차트');
    await user.click(view);
    expect(screen.queryByRole('group', { name: '연대표 배율' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '닫기' }));
    expect(container.querySelector('.study-note-era-card-active')).toHaveAttribute('data-special-id', target.id);
    await user.click(screen.getByRole('button', { name: mode === 'vertical' ? '세로 읽기로 돌아가기' : '특집 차트로 돌아가기' }));
    expect(container.querySelector('.history-timeline-page')).toHaveAttribute('data-view', mode);
    expect(screen.getByRole('button', { name: '✦ ' + target.shortNameKo })).toHaveAttribute('aria-pressed', 'true');
  });

  it('세로 읽기의 관련 서신 버튼은 서신 카드로 스크롤하고 초점과 선택을 옮긴다', async () => {
    render(<HistoryTimeline dataset={REAL_HISTORY_DATASET} translation="kr" onSelectPassage={vi.fn()}
      initialViewState={{ scrollLeft: 0, scrollTop: 0, zoomIndex: 3, categoryFilter: 'ALL', activeEraId: 'early_church', selection: null, displayMode: 'vertical', activeChronicle: { kind: 'era', id: 'early_church' } }} />);
    const viewport = screen.getByRole('region', { name: '모바일 세로 읽기 연대기' });
    const group = within(viewport).getByRole('group', { name: '바울 3차 전도여행 관련 서신' });
    expect(within(group).getAllByRole('button')).toHaveLength(3);
    expect(within(viewport).getByRole('group', { name: '바울의 로마 연금 관련 서신' })).toBeInTheDocument();
    expect(within(viewport).queryByRole('group', { name: '바울의 가이사랴 구금 관련 서신' })).not.toBeInTheDocument();
    const target = viewport.querySelector<HTMLElement>('[data-item-id="epistle-45"]')!;
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect);
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({ top: 650 } as DOMRect);
    viewport.scrollTop = 200;
    await userEvent.click(within(group).getByRole('button', { name: '로마서 카드로 이동' }));
    expect(viewport.scrollTop).toBe(750);
    expect(target).toHaveClass('vertical-event-card-selected');
    expect(target.querySelector('.vertical-card-title-btn')).toHaveFocus();
    expect(screen.queryByRole('button', { name: '상세 시트 닫기' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '12시대 전체 연속' }));
    const allGroup = within(viewport).getByRole('group', { name: '바울 3차 전도여행 관련 서신' });
    await userEvent.click(within(allGroup).getByRole('button', { name: '고린도전서 카드로 이동' }));
    expect(viewport.querySelector('[data-item-id="epistle-46"]')).toHaveClass('vertical-event-card-selected');
  });

  it('초대교회 AD 70–85년을 압축하되 요한 서신의 기록 연대와 순서를 유지한다', () => {
    const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === 'early_church')!;
    for (const preset of TIMELINE_ZOOM_PRESETS) {
      const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, preset.index, 'ALL');
      const x = layout.yearOrOrderToX;
      expect(x(85) - x(70)).toBeCloseTo((x(65) - x(50)) * 0.1);
      const letters = layout.tracks.find((track) => track.key === 'ec_general_nt')!.items
        .filter((entry) => ['epistle-62', 'epistle-63', 'epistle-64'].includes(entry.item.id));
      expect(letters).toHaveLength(3);
      for (const letter of letters) {
        expect(letter.item.startYear).toBe(85);
        expect(letter.item.endYear).toBe(95);
        expect(letter.barX).toBeCloseTo(x(85));
      }
      expect(new Set(letters.map((letter) => letter.subLane)).size).toBe(3);
      expect(layout.scaleBreaks).toEqual([expect.objectContaining({ labelKo: 'AD 70–85년 축척 압축' })]);
    }
  });

  it('교회 주요 사건 네 개를 본문에 연결하고 같은 해의 사건 순서와 파송 위치를 유지한다', () => {
    const additions = ['event-seven-chosen', 'event-samaria-gospel', 'event-herod-persecution', 'event-antioch-commission'];
    for (const [index, chapter] of [6, 8, 12, 13].entries()) {
      expect(findChapterHistoryContext(REAL_HISTORY_DATASET, 44, chapter)?.primaryItemIds).toContain(additions[index]);
    }
    const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === 'early_church')!;
    for (const scope of ['all', 'acts'] as const) {
      for (const preset of TIMELINE_ZOOM_PRESETS) {
        const layout = buildDedicatedEraChartLayout(era, [...REAL_HISTORY_DATASET.items].reverse(), preset.index, 'ALL', scope);
        const events = layout.tracks.find((track) => track.key === 'ec_events')!.items;
        expect(events.map((entry) => entry.item.id)).toEqual(expect.arrayContaining(additions));
        const order = ['event-seven-chosen', 'event-stephen-martyrdom', 'event-samaria-gospel'].map((id) => events.find((entry) => entry.item.id === id)!.barX);
        expect(order[0]).toBeLessThan(order[1]);
        expect(order[1]).toBeLessThan(order[2]);
        const firstJourney = layout.tracks.find((track) => track.key === 'ec_journeys')!.items.find((entry) => entry.item.id === 'item-first-journey')!;
        expect(events.find((entry) => entry.item.id === 'event-antioch-commission')!.barX).toBeCloseTo(firstJourney.barX);
      }
    }
    expect(REAL_HISTORY_DATASET.items.find((item) => item.id === 'event-herod-persecution')!.relatedItemIds).not.toContain('item-james');
  });

  it('사도행전 범위에서 구금과 로마행을 연결하고 이후 서신은 전체 범위에 보존한다', () => {
    const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === 'early_church')!;
    for (const preset of TIMELINE_ZOOM_PRESETS) {
      const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, preset.index, 'ALL', 'acts');
      const journeys = layout.tracks.find((track) => track.key === 'ec_journeys')!;
      const custody = journeys.items.find((entry) => entry.item.id === 'item-caesarea-custody')!;
      const rome = journeys.items.find((entry) => entry.item.id === 'item-rome-journey')!;
      expect(custody.barX).toBeCloseTo(layout.yearOrOrderToX(57));
      expect(custody.barX + custody.barWidth).toBeCloseTo(rome.barX);
      expect(layout.ticks.every((tick) => tick.year <= 62)).toBe(true);
      const entries = layout.tracks.flatMap((track) => track.items);
      expect(entries.some((entry) => entry.item.id === 'epistle-66')).toBe(false);
      expect(entries.find((entry) => entry.item.id === 'item-luke')?.clippedRight).toBe(true);
      expect(layout.tracks.find((track) => track.key === 'ec_events')?.items.some((entry) => entry.item.id === 'event-pentecost')).toBe(true);
      for (const track of layout.tracks) {
        for (const entry of track.items) {
          const next = track.items.find((candidate) => candidate.subLane === entry.subLane && candidate.barX > entry.barX);
          if (next) expect(entry.footprintEndX).toBeLessThanOrEqual(next.barX);
        }
      }
    }
    const full = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, 3, 'ALL');
    expect(full.tracks.flatMap((track) => track.items).some((entry) => entry.item.id === 'epistle-66')).toBe(true);
  });

  it('여행 선택 시 관련 서신을 강조하고 사도행전 범위를 복원한다', async () => {
    const onViewStateChange = vi.fn();
    const props = { dataset: REAL_HISTORY_DATASET, translation: 'kr' as const, onSelectPassage: vi.fn(), onViewStateChange };
    const view = render(<HistoryTimeline {...props} initialViewState={{ scrollLeft: 0, scrollTop: 0, zoomIndex: 3, categoryFilter: 'ALL', activeEraId: 'early_church', selection: null, activeChronicle: { kind: 'era', id: 'early_church' } }} />);
    await userEvent.click(screen.getByRole('button', { name: '사도행전 · AD 30–62년경' }));
    const chart = screen.getByRole('region', { name: '초대교회 전용 역사 시간축' });
    expect(within(chart).queryByText('사도')).not.toBeInTheDocument();
    expect(within(chart).queryByText('예루살렘 교회')).not.toBeInTheDocument();
    expect(chart.querySelectorAll('.timeline-epistle-connection')).toHaveLength(10);
    await userEvent.click(chart.querySelector('[data-item-id="item-third-journey"]')!);
    for (const id of ['epistle-45', 'epistle-46', 'epistle-47']) {
      expect(chart.querySelector(`[data-item-id="${id}"]`)).toHaveClass('timeline-item-hit-related');
      expect(chart.querySelector(`[data-journey-id="item-third-journey"][data-epistle-id="${id}"]`)).toHaveClass('timeline-epistle-connection-active');
      expect(chart.querySelector(`[data-item-id="${id}"]`)).toHaveAccessibleName(/관련 여정: 바울 3차 전도여행/);
    }
    await userEvent.click(screen.getByRole('button', { name: '상세 시트 닫기' }));
    const state = onViewStateChange.mock.calls.at(-1)![0];
    expect(state.earlyChurchScope).toBe('acts');
    view.unmount();
    render(<HistoryTimeline {...props} initialViewState={state} />);
    expect(screen.getByRole('button', { name: '사도행전 · AD 30–62년경' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: '초대교회 전체' }));
    expect(screen.getByRole('region', { name: '초대교회 전용 역사 시간축' }).querySelector('[data-item-id="epistle-66"]')).not.toBeNull();
  });

  it('사도행전 이후 본문 시점을 범위 끝으로 잘못 표시하지 않고 위치 복귀 시 전체를 연다', async () => {
    render(<HistoryTimeline dataset={REAL_HISTORY_DATASET} translation="kr" onSelectPassage={vi.fn()}
      anchorMapping={{ id: 'late-anchor', book: 66, chapterStart: 1, chapterEnd: 1, eraId: 'early_church', periodKind: 'composition_time', datePrecision: 'estimated', displayPeriodKo: 'AD 95년경', focusStartYear: 95, focusEndYear: 95, contextSummaryKo: '', primaryItemIds: ['epistle-66'], sourceIds: [] }}
      initialViewState={{ scrollLeft: 0, scrollTop: 0, zoomIndex: 3, categoryFilter: 'ALL', activeEraId: 'early_church', selection: null, earlyChurchScope: 'acts', activeChronicle: { kind: 'era', id: 'early_church' } }} />);
    const chart = screen.getByRole('region', { name: '초대교회 전용 역사 시간축' });
    expect(chart.querySelector('rect[fill="rgba(217, 119, 6, 0.13)"]')).toBeNull();
    const user = userEvent.setup();
    await chooseViewSetting(user, '현재 본문 시점 켜짐');
    await chooseViewSetting(user, '현재 본문 시점 꺼짐');
    expect(screen.getByRole('button', { name: '초대교회 전체' })).toHaveAttribute('aria-pressed', 'true');
    expect(chart.querySelector('[data-item-id="epistle-66"]')).not.toBeNull();
  });

  beforeEach(() => {
    window.localStorage.clear();
    clearDataCaches();
    window.scrollY = 0;
    window.location.hash = '';

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/data/history/timeline.json')) {
          return { ok: true, status: 200, json: async () => REAL_HISTORY_DATASET };
        }
        if (url.endsWith('/data/commentary/index.json')) {
          return { ok: true, status: 200, json: async () => EMPTY_COMMENTARY_INDEX };
        }
        if (url.endsWith('/data/reading-facts/index.json')) {
          return { ok: true, status: 200, json: async () => ({}) };
        }
        if (url.endsWith('/data/study/index.json')) {
          return { ok: false, status: 404, json: async () => ({}) };
        }
        const m = url.match(/\/data\/bible\/(kr|en)\/(\d+)\/(\d+)\.json$/);
        if (m) {
          const found = MOCK_CHAPTERS[`${m[1]}:${m[2]}:${m[3]}`];
          if (found) {
            return { ok: true, status: 200, json: async () => found };
          }
          // 기본 모의 장 응답
          return {
            ok: true,
            status: 200,
            json: async () => ({
              translation: m[1],
              book: Number(m[2]),
              chapter: Number(m[3]),
              verses: [{ verse: 1, text: `${m[2]}권 ${m[3]}장 1절 본문` }],
              missingVerses: [],
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );
  });

  it('장별 요약이 있어도 연대표 이동 버튼을 표시한다', async () => {
    const context = findChapterHistoryContext(REAL_HISTORY_DATASET, 1, 38)!;
    const onOpenTimelineModal = vi.fn();
    const user = userEvent.setup();
    render(<ChapterHistorySection dataset={REAL_HISTORY_DATASET} context={context} translation="kr"
      chapterKey="1_38" isOpen onOpenChange={vi.fn()} onOpenTimelineModal={onOpenTimelineModal}>
      <p>장별 요약 내용</p>
    </ChapterHistorySection>);
    const position = screen.getByText('요약 위치 표시');
    const summary = screen.getByText('장별 요약 내용');
    expect(position.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(context.contextSummaryKo)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /이 시점 연대표 크게 열기/ }));
    expect(onOpenTimelineModal).toHaveBeenCalledOnce();
  });

  it('현재 교회력 절기를 날짜 경계와 해마다 이동하는 부활절에 맞춰 계산한다', () => {
    const cases: [number, number, number, string, string | null][] = [
      [2026, 11, 28, '성령강림절 이후 기간', null],
      [2026, 11, 29, '대림절', 'church-advent'],
      [2026, 12, 25, '성탄절 기간', 'church-christmas'],
      [2027, 1, 6, '주현절', 'church-epiphany'],
      [2026, 2, 18, '사순절', 'church-lent'],
      [2026, 3, 29, '고난주간', 'church-holy-week'],
      [2026, 4, 3, '성금요일 · 고난주간', 'church-good-friday'],
      [2026, 4, 5, '부활절', 'church-easter'],
      [2026, 5, 14, '승천일 · 부활절 기간', 'church-ascension'],
      [2026, 5, 24, '성령강림절', 'church-pentecost'],
      [2027, 3, 28, '부활절', 'church-easter'],
    ];
    for (const [year, month, day, label, eventId] of cases) {
      expect(getCurrentChurchSeason(new Date(year, month - 1, day))).toEqual({ label, eventId });
    }
  });

  it('유다 단독왕국은 제국과 통치자를 같은 색으로 표시하고 남유다 왕국 막대를 생략한다', async () => {
    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /역사 연대표/ }));
    await user.click(await screen.findByRole('button', { name: '유다 단독왕국' }));
    const chart = screen.getByRole('region', { name: '유다 단독왕국 전용 역사 시간축' });
    const bar = (id: string) => chart.querySelector(`[data-item-id="${id}"] .timeline-bar-shape`) as HTMLElement;
    expect(bar('item-assyrian-empire')).toHaveStyle({ backgroundColor: '#526b7a' });
    expect(bar('item-sennacherib')).toHaveStyle({ backgroundColor: '#526b7a' });
    expect(bar('item-babylonian-empire')).toHaveStyle({ backgroundColor: '#735c70' });
    expect(bar('item-nebuchadnezzar')).toHaveStyle({ backgroundColor: '#735c70' });
    expect(bar('item-egypt-saite')).toHaveStyle({ backgroundColor: '#a17a35' });
    expect(bar('item-necho')).toHaveStyle({ backgroundColor: '#a17a35' });
    expect(chart.querySelector('[data-item-id="item-judah"]')).not.toBeInTheDocument();
    expect(bar('item-hezekiah')).toBeInTheDocument();

    const entries = buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'judah_alone')[0].entries;
    expect(entries.some(({ item }) => item.id === 'item-judah')).toBe(false);
    for (const [empire, ruler] of [['item-assyrian-empire', 'item-sennacherib'], ['item-babylonian-empire', 'item-nebuchadnezzar'], ['item-egypt-saite', 'item-necho']]) {
      expect(entries.find(({ item }) => item.id === ruler)!.customTrackColor)
        .toBe(entries.find(({ item }) => item.id === empire)!.customTrackColor);
    }
    expect(REAL_HISTORY_DATASET.items.some((item) => item.id === 'item-judah')).toBe(true);
  });

  it('분열왕국은 남북 왕국 막대를 생략하고 애굽과 시삭을 주변 세력으로 표시한다', async () => {
    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /역사 연대표/ }));
    const chart = await screen.findByRole('region', { name: '분열왕국 전용 역사 시간축' });
    expect(within(chart).getByText('주변 왕국 · 통치자')).toBeInTheDocument();
    for (const id of ['item-north-israel', 'item-judah']) {
      expect(chart.querySelector(`[data-item-id="${id}"]`)).not.toBeInTheDocument();
    }
    for (const id of ['item-egypt-third-intermediate', 'item-shishak']) {
      expect(chart.querySelector(`[data-item-id="${id}"] .timeline-bar-shape`))
        .toHaveStyle({ backgroundColor: '#a17a35' });
    }
    expect(chart.querySelector('[data-item-id="item-rehoboam"]')).toBeInTheDocument();
    expect(chart.querySelector('[data-item-id="item-jeroboam-i"]')).toBeInTheDocument();
    const entries = buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'divided_kingdom')[0].entries;
    expect(entries.some(({ item }) => ['item-north-israel', 'item-judah'].includes(item.id))).toBe(false);
    expect(entries.filter(({ item }) => ['item-egypt-third-intermediate', 'item-shishak'].includes(item.id)).map((entry) => entry.customTrackColor))
      .toEqual(['#a17a35', '#a17a35']);
    expect(REAL_HISTORY_DATASET.items.find((item) => item.id === 'event-shishak-jerusalem')!.relatedItemIds)
      .toEqual(expect.arrayContaining(['item-shishak', 'item-egypt-third-intermediate']));
  });

  it('귀환·페르시아에 느헤미야를 파송한 아닥사스다 1세와 귀환 사건을 연결한다', async () => {
    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /역사 연대표/ }));
    await user.click(await screen.findByRole('button', { name: '귀환·페르시아' }));
    const chart = screen.getByRole('region', { name: '귀환·페르시아 전용 역사 시간축' });
    expect(within(chart).getByRole('button', { name: /^아닥사스다 1세,/ })).toBeInTheDocument();
    const entries = buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'return_persian')[0].entries;
    const king = entries.find(({ item }) => item.id === 'item-artaxerxes-i')!.item;
    const nehemiah = entries.find(({ item }) => item.id === 'item-nehemiah')!.item;
    const arrival = entries.find(({ item }) => item.id === 'event-nehemiah-return')!.item;
    expect(king.startYear).toBeLessThan(arrival.startYear!);
    expect(king.endYear).toBeGreaterThanOrEqual(nehemiah.endYear!);
    expect(king.passages.map((passage) => passage.verseId)).toContain('NEH.2.1-8');
    expect(king.relatedItemIds).toEqual(expect.arrayContaining(['item-nehemiah', 'event-nehemiah-return']));
    expect(nehemiah.relatedItemIds).toContain(king.id);
    expect(arrival.relatedItemIds).toContain(king.id);
    expect(findChapterHistoryContext(REAL_HISTORY_DATASET, 16, 2, 1)!.contemporaryItemIds).toContain(king.id);
    const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === 'return_persian')!;
    for (const preset of TIMELINE_ZOOM_PRESETS) {
      const track = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, preset.index, 'ALL')
        .tracks.find((entry) => entry.key === 'ret_persia')!;
      const xerxes = track.items.find((entry) => entry.item.id === 'item-xerxes')!;
      const artaxerxes = track.items.find((entry) => entry.item.id === king.id)!;
      expect(artaxerxes.subLane).toBe(xerxes.subLane);
      expect(xerxes.barX + xerxes.barWidth).toBeCloseTo(artaxerxes.barX);
      expect(xerxes.footprintEndX).toBeLessThanOrEqual(artaxerxes.barX);
      expect(xerxes.labelInside).toBe(true);
      expect(artaxerxes.labelInside).toBe(true);
    }
  });

  it('차트 좌측은 반복 이름과 개수를 생략하고 성경 범위는 유지한다', async () => {
    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /역사 연대표/ }));
    await user.click(screen.getByRole('button', { name: '초대교회' }));
    const chart = screen.getByRole('region', { name: '초대교회 전용 역사 시간축' });
    expect(within(chart).getByText('분류')).toBeInTheDocument();
    expect(within(chart).getByText('로마 지방 통치자')).toBeInTheDocument();
    expect(within(chart).queryByText('로마 총독')).not.toBeInTheDocument();
    expect(chart.querySelector('.timeline-track-count')).not.toBeInTheDocument();
    for (const label of ['선교 동역자', '로마 황제', '로마 지방 통치자', '헤롯 가문']) {
      const cell = within(chart).getByText(label).closest('.timeline-track-label-cell')!;
      expect(cell.textContent).toBe(label);
    }
    expect(within(chart).getByRole('button', { name: /^본디오 빌라도,/ })).toBeInTheDocument();
    expect(within(chart).getByRole('button', { name: /^갈리오,/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '원역사' }));
    expect(screen.getByText('창 1–4장')).toBeInTheDocument();
  });

  it('예수님 생애의 통치자는 로마 황제와 유대 통치자 두 행으로 나뉜다', () => {
    const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === 'jesus_life')!;
    const vertical = buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'jesus_life')[0].entries;
    for (const preset of TIMELINE_ZOOM_PRESETS) {
      const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, preset.index, 'ALL');
      const emperors = layout.tracks.find((track) => track.key === 'jl_emperors')!;
      const judea = layout.tracks.find((track) => track.key === 'jl_judea')!;
      expect(emperors.items.map((entry) => entry.item.id)).toEqual(['item-augustus', 'item-tiberius']);
      expect(new Set(emperors.items.map((entry) => entry.subLane)).size).toBe(1);
      expect(judea.items.map((entry) => entry.item.id)).toEqual(['item-herod-great', 'item-herod-antipas', 'item-pilate']);
      expect(judea.defaultColor).not.toBe(emperors.defaultColor);
      for (const track of [emperors, judea]) {
        for (const { item } of track.items) {
          expect(vertical.find((entry) => entry.item.id === item.id)?.customTrackColor).toBe(track.defaultColor);
        }
      }
    }
  });

  it('초대교회 통치자는 직책별 행과 색상을 공유하고 유대 총독은 같은 줄에 이어진다', () => {
    const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === 'early_church')!;
    const groups = [
      ['ec_emperors', ['item-tiberius', 'item-claudius', 'external-nero']],
      ['ec_governors', ['item-pilate', 'item-felix', 'item-festus', 'item-gallio']],
      ['ec_herodian', ['item-herod-antipas', 'item-agrippa-ii']],
    ] as const;
    const vertical = buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'early_church')[0].entries;
    for (const preset of TIMELINE_ZOOM_PRESETS) {
      const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, preset.index, 'ALL');
      const colors = new Set<string>();
      for (const [key, ids] of groups) {
        const track = layout.tracks.find((entry) => entry.key === key)!;
        expect(track.items.map((entry) => entry.item.id).sort()).toEqual([...ids].sort());
        colors.add(track.defaultColor);
        for (const id of ids) {
          expect(vertical.find((entry) => entry.item.id === id)?.customTrackColor).toBe(track.defaultColor);
        }
        const succession = track.items.filter((entry) => entry.item.id !== 'item-gallio');
        expect(new Set(succession.map((entry) => entry.subLane)).size).toBe(1);
      }
      expect(colors.size).toBe(3);
    }
  });

  it('1. 시간축 수학 및 레이아웃 검증: BC/AD 사이 0년이 없고, 모든 배율에서 막대·텍스트 수평 영역이 절대 겹치지 않는다', () => {
    // BC 1년(-1)과 AD 1년(+1) 사이 간격은 2년이 아닌 정확히 1년이어야 함
    expect(yearToContinuous(-1)).toBe(0);
    expect(yearToContinuous(1)).toBe(1);
    expect(historicalSpanYears(-1, 1)).toBe(2); // BC 1년 한 해 + AD 1년 한 해 = 2개 연도
    expect(() => yearToContinuous(0)).toThrow(/0년/);

    for (const preset of TIMELINE_ZOOM_PRESETS) {
      const ticks = buildProportionalAxisTicks(preset);
      expect(ticks.some((t) => t.year === 0 || t.label.includes(' 0'))).toBe(false);
      expect(ticks.some((t) => t.year === 1 && t.label === 'AD 1')).toBe(true);

      // 모든 트랙·하위 레인(subLane) 내에서 인접 항목 간 [barX, footprintEndX] 겹침 0건 검증
      const tracks = packTimelineTracks(REAL_HISTORY_DATASET.items, preset, 'ALL');
      for (const track of tracks) {
        const byLane = new Map<number, typeof track.items>();
        for (const p of track.items) {
          const arr = byLane.get(p.subLane) ?? [];
          arr.push(p);
          byLane.set(p.subLane, arr);
        }
        for (const laneItems of byLane.values()) {
          laneItems.sort((a, b) => a.barX - b.barX);
          for (let i = 1; i < laneItems.length; i++) {
            expect(laneItems[i].barX).toBeGreaterThanOrEqual(laneItems[i - 1].footprintEndX);
          }
        }
      }
    }
  });

  it('2. 메인 화면 & 이어서 읽기 & 홈 복귀: 마지막 읽기 기록 유무에 따라 이어 읽기를 조건부 표시한다', async () => {
    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    // 기록이 없을 때는 이어서 읽기 미표시
    expect(screen.getByText('원하는 방식으로 성경을 읽어보세요')).toBeInTheDocument();
    expect(screen.queryByText('이어서 읽기')).not.toBeInTheDocument();
    unmount();

    // 마지막 읽기 기록이 있을 때는 이어서 읽기 표시 및 즉시 이동·홈 복귀 동작
    window.localStorage.setItem(
      'bible_web_v1:last_read',
      JSON.stringify({ translation: 'kr', book: 30, chapter: 1, verse: 1 }),
    );
    render(<App />);
    const resumeBtn = screen.getByRole('button', { name: /이어서 읽기.*아모스 1:1/ });
    await user.click(resumeBtn);

    expect(await screen.findByRole('heading', { name: '아모스 1장' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '메인 홈 화면으로 이동' }));
    expect(await screen.findByText('원하는 방식으로 성경을 읽어보세요')).toBeInTheDocument();
  });

  it('3. 시대별 차트 탐색 → 인물(아모스) 선택 → 말씀 이동 → 뒤로 가기 시 확대 배율·선택·스크롤 상태 복원', async () => {
    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /역사 연대표/ }));
    expect(
      await screen.findByRole('heading', { name: '연대순 읽기 · 역사 연대표' }),
    ).toBeInTheDocument();

    await user.click(settingsTrigger());
    const modeTabs = within(screen.getByRole('group', { name: '연대표 표시 방식 선택' })).getAllByRole('button');
    expect(modeTabs.map(button => button.textContent)).toEqual(['시대 맞춤', '차트', '세로 읽기']);
    expect(screen.getByRole('button', { name: '세로 읽기' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: /연대 노트/ })).not.toBeInTheDocument();
    expect(modeTabs[1]).toHaveAttribute('aria-pressed', 'true');
    await user.click(modeTabs[1]);
    expect(screen.queryByRole('group', { name: '연대표 유형 필터' })).not.toBeInTheDocument();

    // 확대 + 버튼 클릭
    await chooseViewSetting(user, '연대표 확대');
    expect(screen.getByText('배율: 초상세 (신약·왕정)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '닫기' }));

    // 스크롤 좌표 설정
    const viewport = screen.getByRole('region', { name: '분열왕국 전용 역사 시간축' });
    viewport.scrollLeft = 980;

    // 아모스 막대 선택 -> 동시대 인물 및 관련 말씀 표시 확인
    const amosBar = screen.getByRole('button', { name: /^아모스,/ });
    await user.click(amosBar);

    expect(screen.getByRole('heading', { name: '아모스 · 관련 말씀' })).toBeInTheDocument();
    expect(screen.getByText('동시대 인물')).toBeInTheDocument();

    // 첫 번째 관련 말씀(아모스 1장) 클릭 -> 본문 화면으로 이동
    const passageButtons = screen.getAllByRole('button', { name: /아모스 1:1/ });
    await user.click(passageButtons[0]);

    expect(await screen.findByRole('heading', { name: '아모스 1장' })).toBeInTheDocument();
    expect(
      screen.getByText(/유다 왕 웃시야의 시대 곧 이스라엘 왕 요아스의 아들 여로보암의 시대/),
    ).toBeInTheDocument();

    // 연대표로 돌아가기 -> 배율(초상세), 선택(아모스), 스크롤(980) 모두 복원!
    await user.click(screen.getByRole('button', { name: '연대표로 돌아가기' }));

    expect(
      await screen.findByRole('heading', { name: '연대순 읽기 · 역사 연대표' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '아모스 · 관련 말씀' })).toBeInTheDocument();
    const restoredViewport = screen.getByRole('region', {
      name: '분열왕국 전용 역사 시간축',
    });
    expect(restoredViewport.scrollLeft).toBe(980);
    await user.click(settingsTrigger());
    expect(screen.getByText('배율: 초상세 (신약·왕정)')).toBeInTheDocument();
  });

  it('4. 중간기 외부 역사와 서신서 작성 시기 구분: 외부 역사는 억지 성경 구절을 연결하지 않고, 서신서는 작성 시기와 관련 사건을 구분한다', async () => {
    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /역사 연대표/ }));
    await screen.findByRole('heading', { name: '연대순 읽기 · 역사 연대표' });

    // 중간기 빠른 이동 후 외부 역사 사건(마카비 항쟁) 선택
    const eraNav = screen.getByRole('navigation', { name: '시대 빠른 이동' });
    await user.click(within(eraNav).getByRole('button', { name: /중간기/ }));

    const maccabeanBar = screen.getByRole('button', { name: /^마카비 항쟁,/ });
    await user.click(maccabeanBar);

    expect(screen.getByText('성경 밖 역사·전승')).toBeInTheDocument();
    expect(
      screen.getByText(/이 사건은 성경 시대의 외부 역사에 해당합니다/),
    ).toBeInTheDocument();

    // 초대교회로 이동 후 로마서 작성 선택 -> '본문 작성 시기' 및 연결된 전도여행 구분 확인
    await user.click(within(eraNav).getByRole('button', { name: /초대교회/ }));
    const romansEpistleBar = screen.getByRole('button', { name: /^로마서 작성,/ });
    await user.click(romansEpistleBar);

    expect(screen.getByText(/본문 작성 시기:/)).toBeInTheDocument();
    expect(screen.getByText('서신 작성·역사 배경')).toBeInTheDocument();
    expect(screen.getByText('연결된 사건 · 배경')).toBeInTheDocument();
  });

  it('사도행전 사건은 장 전체에 연결하고 같은 장의 여러 사건을 함께 보여준다', () => {
    for (const [chapter, eventIds] of [
      [9, ['event-paul-conversion']],
      [11, ['event-antioch-church']],
      [13, ['event-antioch-commission', 'item-first-journey']],
      [21, ['event-paul-arrest']],
      [28, ['item-rome-journey', 'item-rome-custody']],
    ] as const) {
      expect(findChapterHistoryContext(REAL_HISTORY_DATASET, 44, chapter)?.primaryItemIds).toEqual(eventIds);
      expect(findChapterHistoryContext(REAL_HISTORY_DATASET, 44, chapter, 1)?.primaryItemIds).toEqual(eventIds);
      expect(findChapterHistoryContext(REAL_HISTORY_DATASET, 44, chapter, 30)?.primaryItemIds).toEqual(eventIds);
    }
  });

  it('사복음서 사건은 장 전체에 연결하고 같은 장의 여러 사건을 함께 보여준다', () => {
    for (const [book, chapter, eventIds] of [
      [40, 4, ['event-jesus-temptation', 'event-first-disciples']],
      [41, 1, ['event-jesus-baptism', 'event-jesus-temptation', 'event-first-disciples']],
      [42, 24, ['event-resurrection', 'event-emmaus', 'event-ascension']],
      [43, 18, ['event-gethsemane-arrest', 'event-pilate-trial']],
    ] as const) {
      expect(findChapterHistoryContext(REAL_HISTORY_DATASET, book, chapter)?.primaryItemIds).toEqual(eventIds);
      expect(findChapterHistoryContext(REAL_HISTORY_DATASET, book, chapter, 1)?.primaryItemIds).toEqual(eventIds);
      expect(findChapterHistoryContext(REAL_HISTORY_DATASET, book, chapter, 30)?.primaryItemIds).toEqual(eventIds);
    }
    expect(findChapterHistoryContext(REAL_HISTORY_DATASET, 42, 2)?.displayPeriodKo).toContain('AD 8');
    expect(REAL_HISTORY_DATASET.chapterMappings.filter((mapping) =>
      mapping.book >= 40 && mapping.book <= 44,
    ).every((mapping) => mapping.verseStart === undefined && mapping.verseEnd === undefined)).toBe(true);
  });

  it('5. 본문 화면 역사적 배경: 역사 배경이 있는 장(아모스 1장, 창세기 1장)에만 기본 접힘 배너를 제공하고, 비역사 지혜서(잠언 1장)에는 임의 연대를 표시하지 않는다', async () => {
    // 데이터 레벨 검증: 잠언(20), 욥기(18)은 null, 요엘·오바댜는 해당 선지자에 연결
    expect(findChapterHistoryContext(REAL_HISTORY_DATASET, 20, 1)).toBeNull();
    expect(findChapterHistoryContext(REAL_HISTORY_DATASET, 18, 1)).toBeNull();
    for (const [book, lastChapter, itemId] of [[29, 3, 'item-joel'], [31, 1, 'item-obadiah']] as const) {
      for (let chapter = 1; chapter <= lastChapter; chapter += 1) {
        const context = findChapterHistoryContext(REAL_HISTORY_DATASET, book, chapter);
        expect(context?.eraId).toBe('divided_kingdom');
        expect(context?.primaryItemIds).toEqual([itemId]);
      }
    }
    // 원역사(창 1장)는 숫자 BC 연도가 없어야 함
    const gen1Ctx = findChapterHistoryContext(REAL_HISTORY_DATASET, 1, 1);
    expect(gen1Ctx?.datePrecision).toBe('undetermined');
    expect(gen1Ctx?.focusStartYear).toBeNull();
    expect(gen1Ctx?.displayPeriodKo).not.toMatch(/BC/i);

    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    window.localStorage.setItem(
      'bible_web_v1:last_read',
      JSON.stringify({ translation: 'kr', book: 30, chapter: 1, verse: 1 }),
    );
    window.location.hash = '#/read';

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('heading', { name: '아모스 1장' })).toBeInTheDocument();

    // 기본 접힘(aria-expanded="false") 상태 확인
    const historyToggle = await screen.findByRole('button', { name: /이 장의 해설.*분열왕국/ });
    expect(historyToggle).toHaveAttribute('aria-expanded', 'false');

    // 펼치면 동시대 인물과 현재 시점 연대표 버튼만 표시됨
    await user.click(historyToggle);
    expect(historyToggle).toHaveAttribute('aria-expanded', 'true');
    const drawer = screen.getByRole('region', { name: '현재 장의 해설' });
    expect(within(drawer).getByText('동시대 인물:')).toBeInTheDocument();
    expect(
      within(drawer).queryByRole('button', { name: /전체 역사 연대표 보기/ }),
    ).not.toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: /이 시점 연대표 크게 열기/ })).toBeInTheDocument();

    // 다시 접으면 본문 읽기 상태(아모스 1장) 그대로 유지
    await user.click(historyToggle);
    expect(historyToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('heading', { name: '아모스 1장' })).toBeInTheDocument();

    // 잠언 1장으로 이동 시 '역사적 배경' 버튼 및 임의 연대가 일절 표시되지 않아야 함!
    await user.click(screen.getByRole('button', { name: /책·장·절 이동 열기/ }));
    const navDialog = screen.getByRole('dialog', { name: '책·장·절 선택' });
    await user.click(within(navDialog).getByRole('tab', { name: /1\. 책/ }));
    await user.click(within(navDialog).getByRole('button', { name: /잠언/ }));
    await user.click(within(navDialog).getByRole('button', { name: '1' }));
    await user.click(within(navDialog).getByRole('button', { name: '1절부터 바로 읽기' }));

    expect(await screen.findByRole('heading', { name: '잠언 1장' })).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: '현재 장의 해설' }),
    ).not.toBeInTheDocument();
  });

  it('6. 상세 팝업 열기·닫기, 기준 안내 토글, 전체화면 모드를 지원한다', async () => {
    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /역사 연대표/ }));
    await screen.findByRole('heading', { name: '연대순 읽기 · 역사 연대표' });

    // 초기 진입 시 상세 팝업은 닫혀 있다
    expect(
      screen.queryByRole('article', { name: '선택된 역사 항목 상세 정보' }),
    ).not.toBeInTheDocument();

    const chart = screen.getByRole('region', { name: '분열왕국 전용 역사 시간축' });
    await user.click(within(chart).getByRole('button', { name: /^아모스,/ }));

    const detailSheet = screen.getByRole('article', { name: '선택된 역사 항목 상세 정보' });
    expect(within(detailSheet).getByRole('heading', { name: '아모스' })).toBeInTheDocument();

    // 크기 전환 버튼 없이 기본 크게 열린 상태에서 닫기 동작 확인
    expect(within(detailSheet).queryByRole('button', { name: /크게|기본 높이/ })).not.toBeInTheDocument();
    await user.click(within(detailSheet).getByRole('button', { name: '상세 시트 닫기' }));
    expect(
      screen.queryByRole('article', { name: '선택된 역사 항목 상세 정보' }),
    ).not.toBeInTheDocument();

    const infoToggle = settingsTrigger();
    expect(infoToggle).toHaveAttribute('aria-expanded', 'false');
    await chooseViewSetting(user, '범례');
    const legend = screen.getByRole('dialog', { name: '분열왕국 범례' });
    expect(infoToggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(legend).getByText(/왕정 이전은 세대와 사건 순서/)).toBeInTheDocument();
    const closeLegend = within(legend).getByRole('button', { name: '닫기' });
    expect(closeLegend).toHaveFocus();
    await user.click(closeLegend);
    expect(legend).not.toHaveAttribute('open');

    await chooseViewSetting(user, '크게 보기');
    expect(screen.getByRole('region', { name: '성경 역사 연대표' })).toHaveClass(
      'history-timeline-fullscreen',
    );
    expect(document.body.style.position).toBe('fixed');

    await chooseViewSetting(user, '전체화면 종료');
    expect(screen.getByRole('region', { name: '성경 역사 연대표' })).not.toHaveClass(
      'history-timeline-fullscreen',
    );
  });

  it('7. 본문 내 역사적 배경 경량화 및 크게 열기 모달: 인라인 동시대 인물 퀵 프리뷰와 풀스크린 연대표 팝업 열기·닫기(스크롤 보존)를 지원한다', async () => {
    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    window.localStorage.setItem(
      'bible_web_v1:last_read',
      JSON.stringify({ translation: 'kr', book: 30, chapter: 1, verse: 1 }),
    );
    window.location.hash = '#/read';

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('heading', { name: '아모스 1장' })).toBeInTheDocument();
    window.scrollY = 180;

    const historyToggle = await screen.findByRole('button', { name: /이 장의 해설.*분열왕국/ });
    await user.click(historyToggle);

    const drawer = screen.getByRole('region', { name: '현재 장의 해설' });
    // 본문 드로어 내부에는 무거운 가로 스크롤 타임라인 뷰포트가 바로 렌더링되지 않아 본문 가독성을 해치지 않음
    expect(
      within(drawer).queryByRole('region', { name: '좌우 스크롤 가능한 통합 역사 시간축' }),
    ).not.toBeInTheDocument();

    // 동시대 인물 칩 클릭 시 인라인 요약 카드 노출
    const amosChip = within(drawer).getByRole('button', { name: '아모스' });
    await user.click(amosChip);
    expect(within(drawer).getByRole('button', { name: '접기' })).toBeInTheDocument();

    // '⤢ 이 시점 연대표 크게 열기' 클릭 시 풀스크린 레이어 팝업으로 공통 연대표가 열리고 배경 스크롤이 잠긴다
    await user.click(within(drawer).getByRole('button', { name: /이 시점 연대표 크게 열기/ }));
    const modal = screen.getByRole('dialog', { name: '아모스 1장 역사 연대표 크게 보기' });
    expect(
      within(modal).getByRole('region', { name: '분열왕국 전용 역사 시간축' }),
    ).toBeInTheDocument();
    const currentPoint = within(modal).getByRole('button', { name: '현재 본문 시점 켜짐' });
    expect(currentPoint.parentElement).toContainElement(
      within(modal).getByRole('button', { name: 'ⓘ 기준 안내' }),
    );
    expect(currentPoint).toHaveAttribute('aria-pressed', 'true');
    expect(modal.querySelector('.timeline-item-hit-primary')).toBeInTheDocument();
    await user.click(currentPoint);
    expect(currentPoint).toHaveAttribute('aria-pressed', 'false');
    expect(currentPoint).toHaveTextContent('현재 본문 시점 꺼짐');
    expect(modal.querySelector('.timeline-item-hit-primary')).not.toBeInTheDocument();
    await user.click(currentPoint);
    expect(currentPoint).toHaveAttribute('aria-pressed', 'true');
    expect(currentPoint).toHaveTextContent('현재 본문 시점 켜짐');
    expect(modal.querySelector('.timeline-item-hit-primary')).toBeInTheDocument();
    expect(document.body.style.position).toBe('fixed');
    expect(document.body.style.top).toBe('-180px');

    // 팝업을 닫으면 원래 본문(아모스 1장) 상태와 스크롤이 복원된다
    await user.click(within(modal).getByRole('button', { name: '연대표 팝업 닫기' }));
    expect(
      screen.queryByRole('dialog', { name: '아모스 1장 역사 연대표 크게 보기' }),
    ).not.toBeInTheDocument();
    expect(document.body.style.position).toBe('');
    expect(screen.getByRole('heading', { name: '아모스 1장' })).toBeInTheDocument();
  });

  it('8. 연대기 정확성 회귀 검증: 아브라함-요셉 비동시대 분리, 모세·아론·여호수아·출애굽 기간 정합성, 장별 배경 정확성 보장', async () => {
    const byId = new Map(REAL_HISTORY_DATASET.items.map((i) => [i.id, i]));
    const abraham = byId.get('item-abraham')!;
    const joseph = byId.get('item-joseph')!;
    const moses = byId.get('item-moses')!;
    const aaron = byId.get('item-aaron')!;
    const joshua = byId.get('item-joshua')!;
    const exodus = byId.get('item-exodus')!;
    const sinai = byId.get('item-sinai')!;
    const deborah = byId.get('item-deborah')!;
    const jesus = byId.get('person-jesus')!;

    // 1) 아브라함과 요셉은 동시대 인물에 절대 함께 나오지 않으며, 차트 막대 구간도 겹치지 않는다
    const abrahamContemp = resolveContemporaryItems(REAL_HISTORY_DATASET, abraham);
    const josephContemp = resolveContemporaryItems(REAL_HISTORY_DATASET, joseph);
    expect(abrahamContemp.map((c) => c.id)).toContain('item-isaac');
    expect(abrahamContemp.map((c) => c.id)).not.toContain('item-joseph');
    expect(josephContemp.map((c) => c.id)).not.toContain('item-abraham');
    // 요셉은 동시대 인물이 아닌 '계보·연관 인물'로 분리됨
    expect(
      resolveRelatedPeopleItems(REAL_HISTORY_DATASET, abraham, abrahamContemp).map((r) => r.id),
    ).toContain('item-joseph');

    const personTrack = packTimelineTracks(
      REAL_HISTORY_DATASET.items,
      TIMELINE_ZOOM_PRESETS[2],
      'person',
    )[0];
    const abrBar = personTrack.items.find((p) => p.item.id === 'item-abraham')!;
    const josBar = personTrack.items.find((p) => p.item.id === 'item-joseph')!;
    expect(abrBar.barX + abrBar.barWidth).toBeLessThanOrEqual(josBar.barX);

    // 2) 모세·아론의 활동이 250년으로 표시되지 않고 약 40년 규모이며, 드보라·기드온·삼손과 동시대로 엮이지 않는다
    expect(moses.displayPeriodKo).toContain('40년');
    expect(aaron.displayPeriodKo).toContain('40년');
    expect(joshua.displayPeriodKo).toContain('110세');
    expect(exodus.displayPeriodKo).not.toMatch(/1450|1200/);
    expect(sinai.displayPeriodKo).toContain('1년');

    const mosesContempIds = resolveContemporaryItems(REAL_HISTORY_DATASET, moses).map((c) => c.id);
    expect(mosesContempIds).toEqual(expect.arrayContaining(['item-aaron', 'item-joshua']));
    expect(mosesContempIds).not.toContain('item-deborah');
    expect(mosesContempIds).not.toContain('item-gideon');
    expect(mosesContempIds).not.toContain('item-samson');

    // 사사 시대 인물 간 불확실한 범위를 근거로 자동 동시대 판정을 하지 않는다
    expect(resolveContemporaryItems(REAL_HISTORY_DATASET, deborah)).toEqual([]);

    // 3) 왕국 분열·남북왕국 멸망은 지정된 단일 연도와 이름으로 표시
    for (const [id, name, year] of [
      ['item-division', '왕국 분열', -930],
      ['item-samaria-fall', '북이스라엘 멸망', -722],
      ['item-jerusalem-fall', '남유다 멸망', -586],
    ] as const) {
      expect(byId.get(id)).toMatchObject({
        nameKo: name,
        startYear: year,
        endYear: year,
        displayPeriodKo: `BC ${-year}년`,
        datePrecision: 'confirmed',
      });
    }
    expect(REAL_HISTORY_DATASET.eras.find((era) => era.id === 'united_kingdom')?.endYear).toBe(-930);
    expect(REAL_HISTORY_DATASET.eras.find((era) => era.id === 'divided_kingdom')?.startYear).toBe(-930);
    expect(jesus.periodKind).toBe('lifespan');

    // 4) 출애굽기·민수기·신명기·창세기 26장·아모스 1장 장별 매핑 검증
    for (const [b, ch] of [
      [2, 12],
      [4, 14],
      [5, 6],
    ] as const) {
      const ctx = findChapterHistoryContext(REAL_HISTORY_DATASET, b, ch)!;
      expect(ctx.datePrecision).toBe('undetermined');
      expect(ctx.displayPeriodKo).not.toMatch(/1450|1200/);
    }
    expect(findChapterHistoryContext(REAL_HISTORY_DATASET, 1, 26)?.primaryItemIds).toContain(
      'item-isaac',
    );
    const amos1Ctx = findChapterHistoryContext(REAL_HISTORY_DATASET, 30, 1)!;
    expect(amos1Ctx.contemporaryItemIds).toEqual(
      expect.arrayContaining(['item-uzziah', 'item-jeroboam-ii']),
    );
  });

  it('왕국별 왕 행에서는 국가명을 생략하고 별칭과 원본 이름은 유지한다', () => {
    for (const [eraId, expectedLabels] of [
      ['divided_kingdom', {
        'item-jehoram-judah': '여호람',
        'item-ahaziah-judah': '아하시야',
        'item-ahaziah-israel': '아하시야',
        'item-jehoahaz-israel': '여호아하스',
        'item-hoshea-king': '호세아',
        'item-joash-judah': '요아스',
        'item-joash-israel': '요아스',
        'item-abijah-judah': '아비야 (아비얌)',
        'event-athaliah-coup': '아달랴의 왕위 찬탈',
        'event-joash-crowned': '요아스의 즉위',
      }],
      ['judah_alone', { 'item-jehoahaz-judah': '여호아하스' }],
    ] as const) {
      const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === eraId)!;
      const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, 2, 'ALL');
      const entries = layout.tracks.flatMap((track) => track.items);
      for (const [id, label] of Object.entries(expectedLabels)) {
        expect(entries.find((entry) => entry.item.id === id)?.displayLabel).toBe(label);
      }
    }
    expect(REAL_HISTORY_DATASET.items.find((item) => item.id === 'item-jehoahaz-judah')?.nameKo)
      .toBe('여호아하스 (남유다)');
    expect(REAL_HISTORY_DATASET.items.find((item) => item.id === 'event-athaliah-coup')?.nameKo)
      .toBe('아달랴의 왕위 찬탈과 요아스 구출');
    expect(REAL_HISTORY_DATASET.items.find((item) => item.id === 'event-joash-crowned')?.nameKo)
      .toBe('요아스 즉위와 여호야다의 언약 갱신');
    const jehoiada = REAL_HISTORY_DATASET.items.find((item) => item.id === 'item-jehoiada')!;
    expect(jehoiada.roleLabelKo).toBe('남유다 제사장');
    expect(jehoiada.eraIds).toContain('divided_kingdom');
    expect(REAL_HISTORY_DATASET.items.find((item) => item.id === 'event-joash-crowned')?.relatedItemIds)
      .toContain('item-jehoiada');
    expect(buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'divided_kingdom')[0].entries
      .some((entry) => entry.item.id === 'item-jehoiada')).toBe(true);
  });

  it('통일왕국은 왕국 체제 행 없이 이스라엘 왕과 네 선지자를 표시한다', () => {
    const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === 'united_kingdom')!;
    const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, 2, 'ALL');
    expect(layout.tracks.map((track) => track.labelKo)).toEqual(['언약 · 성전 사건', '이스라엘 왕', '선지자']);
    expect(layout.tracks.find((track) => track.key === 'uk_kings')!.items.map((entry) => entry.item.nameKo))
      .toEqual(['사울', '다윗', '솔로몬']);
    expect(layout.tracks.find((track) => track.key === 'uk_prophets')!.items.map((entry) => entry.item.nameKo))
      .toEqual(expect.arrayContaining(['사무엘', '나단', '갓', '아히야']));
    expect(layout.tracks.flatMap((track) => track.items).some((entry) => entry.item.id === 'item-united-israel')).toBe(false);
    const section = buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'united_kingdom')[0];
    expect(section.entries.some((entry) => entry.item.id === 'item-united-israel')).toBe(false);
    for (const id of ['item-samuel', 'item-nathan', 'item-gad', 'item-ahijah']) {
      const item = REAL_HISTORY_DATASET.items.find((entry) => entry.id === id)!;
      expect(item.periodScale).toBe('uncertainty_window');
      expect(item.passages.length).toBeGreaterThan(0);
      expect(item.displayPeriodKo).not.toMatch(/BC|AD|\d+년|기준|범위|미상/);
      expect(layout.tracks.flatMap((track) => track.items).find((entry) => entry.item.id === id)!.hasUncertaintyWhisker).toBe(true);
    }
    const byId = new Map(REAL_HISTORY_DATASET.items.map((item) => [item.id, item]));
    expect(byId.get('item-samuel')!.endYear).toBeLessThan(byId.get('item-david')!.startYear!);
    expect(byId.get('item-samuel')!.passages.some((passage) => passage.verseId === '1SAM.25.1')).toBe(true);
    expect(byId.get('item-nathan')!.startYear).toBe(byId.get('event-david-covenant')!.startYear);
    expect(byId.get('item-gad')!.startYear).toBe(byId.get('event-david-goliath')!.startYear);
    expect(byId.get('item-ahijah')!.startYear).toBe(byId.get('event-solomon-idolatry')!.startYear);
    expect(byId.get('item-ahijah')!.endYear).toBe(byId.get('item-jeroboam-i')!.endYear);
    const divided = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === 'divided_kingdom')!;
    expect(buildDedicatedEraChartLayout(divided, REAL_HISTORY_DATASET.items, 2, 'ALL').tracks
      .find((track) => track.key === 'dk_prophets')!.items.some((entry) => entry.item.id === 'item-ahijah')).toBe(true);
    expect(buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'divided_kingdom')[0].entries
      .some((entry) => entry.item.id === 'item-ahijah')).toBe(true);
    const davidContext = findChapterHistoryContext(REAL_HISTORY_DATASET, 10, 7, 1)!;
    expect(davidContext.contemporaryItemIds).not.toContain('item-samuel');
    expect(davidContext.contemporaryItemIds).toEqual(expect.arrayContaining(['item-nathan', 'item-gad']));
  });

  it('9. 시대별 전용 차트 엔진 검증: 12시대 맞춤 행 분리(북이스라엘/남유다 왕, 족장 4대, 바울서신 등), 가변 축척(≈) 및 전 배율 비겹침 보장', () => {
    const hiddenEarlyChurchPeople = new Set(['item-mary', 'item-philip', 'item-cornelius', 'item-silas']);
    for (const era of REAL_HISTORY_DATASET.eras) {
      const expectedEraItems = REAL_HISTORY_DATASET.items.filter((it) =>
        it.eraIds.includes(era.id) &&
        !(era.id === 'jesus_life' && (it.category === 'person' || it.category === 'prophet_priest')) &&
        !(era.id === 'exodus' && (it.id === 'item-miriam' || it.id === 'item-caleb')) &&
        !(era.id === 'united_kingdom' && it.category === 'polity') &&
        !(era.id === 'judah_alone' && it.id === 'item-judah') &&
        !(era.id === 'divided_kingdom' && ['item-north-israel', 'item-judah'].includes(it.id)) &&
        !(era.id === 'early_church' && (hiddenEarlyChurchPeople.has(it.id) || ['item-peter', 'item-john-apostle', 'item-paul', 'item-stephen', 'item-james'].includes(it.id))),
      );

      for (const preset of TIMELINE_ZOOM_PRESETS) {
        const layout = buildDedicatedEraChartLayout(
          era,
          REAL_HISTORY_DATASET.items,
          preset.index,
          'ALL',
        );
        // 0년 눈금 금지 검증
        if (era.id !== 'patriarchs') {
          expect(layout.ticks.some((tk) => tk.year === 0 || tk.label.includes(' 0'))).toBe(false);
        }

        // 누락 항목 0건 검증
        const packedCount = layout.tracks.reduce((acc, tr) => acc + tr.items.length, 0);
        expect(packedCount).toBe(expectedEraItems.length);
        if (era.id === 'return_persian') {
          const entries = layout.tracks.flatMap((track) => track.items);
          const ordered = ['event-nehemiah-return', 'event-wall-complete', 'event-torah-reading', 'event-return-covenant'];
          const positions = ordered.map((id) => entries.find((entry) => entry.item.id === id)!.barX);
          for (let index = 1; index < positions.length; index += 1) {
            expect(positions[index]).toBeGreaterThan(positions[index - 1]);
          }
          expect(positions[0]).toBeGreaterThanOrEqual(layout.yearOrOrderToX(-445));
          expect(positions[3]).toBeLessThan(layout.yearOrOrderToX(-444));
        }
        if (era.id === 'early_church') {
          const entries = layout.tracks.flatMap((track) => track.items);
          const journey = entries.find((entry) => entry.item.id === 'item-rome-journey')!;
          const custody = entries.find((entry) => entry.item.id === 'item-rome-custody')!;
          expect(journey.barX + journey.barWidth).toBeCloseTo(custody.barX);
          expect(journey.barX + journey.barWidth).toBeCloseTo(layout.yearOrOrderToX(60));
          expect(custody.barX + custody.barWidth).toBeCloseTo(layout.yearOrOrderToX(62));
        }
        for (const event of layout.tracks.flatMap((track) => track.items).filter((entry) => entry.item.category === 'event' && entry.item.periodScale !== 'actual_duration')) {
          if (event.item.periodScale === 'uncertainty_window') {
            const geometry = layout.spanToGeometry(event.item.startYear, event.item.endYear);
            if (era.id === 'jesus_life') {
              expect(event.barX).toBeGreaterThanOrEqual(geometry.x);
              expect(event.barX).toBeLessThan(layout.yearOrOrderToX(event.item.startYear! + 1));
            } else {
              expect(event.barX).toBeCloseTo(geometry.x);
            }
            expect(event.barWidth).toBeCloseTo(era.id === 'jesus_life' ? 14 : geometry.width);
            expect(event.isApproximateEventMarker).toBe(era.id === 'jesus_life');
            expect(event.hasUncertaintyWhisker).toBe(era.id !== 'jesus_life');
            continue;
          }
          expect(event.barWidth).toBe(14);
          expect(event.labelInside).toBe(false);
          expect(event.hasUncertaintyWhisker).toBe(false);
        }

        // 모든 맞춤 행 내 하위 레인별 수평 비겹침 검증
        for (const track of layout.tracks) {
          const bySubLane = new Map<number, typeof track.items>();
          for (const p of track.items) {
            const arr = bySubLane.get(p.subLane) ?? [];
            arr.push(p);
            bySubLane.set(p.subLane, arr);
          }
          for (const laneItems of bySubLane.values()) {
            laneItems.sort((a, b) => a.barX - b.barX);
            for (let i = 1; i < laneItems.length; i += 1) {
              expect(laneItems[i].barX).toBeGreaterThanOrEqual(laneItems[i - 1].footprintEndX);
            }
          }
        }
      }
    }

    // 분열왕국: 북이스라엘 왕 / 남유다 왕 / 선지자·제사장 맞춤 행 분리 검증
    const dividedEra = REAL_HISTORY_DATASET.eras.find((e) => e.id === 'divided_kingdom')!;
    const dividedLayout = buildDedicatedEraChartLayout(
      dividedEra,
      REAL_HISTORY_DATASET.items,
      2,
      'ALL',
    );
    const dividedTrackNames = dividedLayout.tracks.map((t) => t.labelKo);
    expect(dividedTrackNames).toEqual(
      expect.arrayContaining(['북이스라엘 왕', '남유다 왕', '선지자 · 제사장']),
    );
    expect(dividedLayout.tracks.find((track) => track.key === 'dk_prophets')?.items
      .some((entry) => entry.item.id === 'item-jehoiada')).toBe(true);

    const earlyChurchEra = REAL_HISTORY_DATASET.eras.find((e) => e.id === 'early_church')!;
    const earlyChurchLayout = buildDedicatedEraChartLayout(earlyChurchEra, REAL_HISTORY_DATASET.items, 2, 'ALL');
    expect(earlyChurchLayout.tracks.map((t) => t.labelKo)).toEqual([
      '교회 주요 사건',
      '바울의 여정',
      '바울 서신 작성',
      '일반서신 · 계시록',
      '선교 동역자',
      '로마 황제',
      '로마 지방 통치자',
      '헤롯 가문',
    ]);
    expect(earlyChurchLayout.tracks.some((track) => ['ec_apostles', 'ec_jerusalem'].includes(track.key))).toBe(false);
    expect(earlyChurchLayout.tracks.find((track) => track.key === 'ec_coworkers')?.items.map((entry) => entry.item.id)).toEqual(
      expect.arrayContaining(['item-barnabas', 'item-timothy', 'item-luke']),
    );
    expect(buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'early_church')[0].entries.some((entry) => hiddenEarlyChurchPeople.has(entry.item.id))).toBe(false);

    // 족장 시대: 상대 연대에 맞춘 네 생애 행에 주요 사건을 연결
    const patEra = REAL_HISTORY_DATASET.eras.find((e) => e.id === 'patriarchs')!;
    const patLayout = buildDedicatedEraChartLayout(patEra, REAL_HISTORY_DATASET.items, 2, 'ALL');
    expect(patLayout.tracks.map((t) => t.labelKo)).toEqual([
      '아브라함 (1대)',
      '이삭 (2대)',
      '야곱 · 이스라엘',
      '요셉 (4대)',
    ]);
    expect(patLayout.tracks.flatMap((track) => track.items.map((p) => p.item.id))).toEqual(
      expect.arrayContaining([
        'event-abraham-call',
        'event-isaac-birth',
        'event-jacob-israel',
        'event-joseph-ruler',
        'event-jacob-egypt',
      ]),
    );
    const patVertical = buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'patriarchs')[0];
    expect(patVertical.entries.map((entry) => entry.item.id)).toEqual(expect.arrayContaining(['event-abraham-call', 'event-isaac-birth']));
    for (const preset of TIMELINE_ZOOM_PRESETS) {
      const layout = buildDedicatedEraChartLayout(patEra, REAL_HISTORY_DATASET.items, preset.index, 'ALL');
      const entries = layout.tracks.flatMap((track) => track.items);
      const x = layout.yearOrOrderToX;
      expect(layout.tracks).toHaveLength(4);
      for (const [id, start, age] of [
        ['item-abraham', 0, 175], ['item-isaac', 100, 180],
        ['item-jacob', 160, 147], ['item-joseph', 251, 110],
      ] as const) {
        const life = entries.find((entry) => entry.item.id === id)!;
        expect(life.barX).toBeCloseTo(x(start));
        expect(life.barWidth).toBeCloseTo(x(start + age) - x(start));
        expect(life.subLane).toBe(0);
        expect(life.item.startYear).toBeNull();
      }
      expect(x(175)).toBeLessThan(x(251));
      expect(entries.find((entry) => entry.item.id === 'event-jacob-egypt')!.barX)
        .toBeCloseTo(entries.find((entry) => entry.item.id === 'event-joseph-reunion')!.barX);
      for (const track of layout.tracks) {
        const life = track.items.find((entry) => entry.item.category === 'person')!;
        for (const event of track.items.filter((entry) => entry.item.category === 'event')) {
          expect(event.barX).toBeGreaterThanOrEqual(life.barX);
          expect(event.barX).toBeLessThanOrEqual(life.barX + life.barWidth);
          expect(event.subLane).toBeGreaterThan(0);
        }
      }
      expect(layout.ticks.every((tick) => !/BC|AD/.test(tick.label))).toBe(true);
    }

    const exodusEra = REAL_HISTORY_DATASET.eras.find((e) => e.id === 'exodus')!;
    const exodusLayout = buildDedicatedEraChartLayout(exodusEra, REAL_HISTORY_DATASET.items, 2, 'ALL');
    expect(exodusLayout.tracks[0].labelKo).toBe('주요 사건');
    expect(exodusLayout.tracks.flatMap((track) => track.items).map((p) => p.item.id)).toEqual(
      expect.arrayContaining([
        'item-exodus', 'item-sinai', 'event-manna', 'event-golden-calf',
        'event-spies', 'event-bronze-serpent', 'event-moses-farewell',
      ]),
    );
    const exodusVertical = buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'exodus')[0];
    expect(exodusVertical.entries[0].item.id).toBe('event-moses-call');
    expect(exodusLayout.tracks.map((track) => track.labelKo)).toEqual(['주요 사건', '모세', '아론', '여호수아']);
    expect(exodusLayout.tracks.map((track) => track.items.filter((entry) => entry.item.category === 'event').length)).toEqual([17, 0, 0, 0]);
    for (const preset of TIMELINE_ZOOM_PRESETS) {
      const layout = buildDedicatedEraChartLayout(exodusEra, REAL_HISTORY_DATASET.items, preset.index, 'ALL');
      const events = layout.tracks.flatMap((track) => track.items).filter((entry) => entry.item.category === 'event');
      const ordered = ['event-moses-call', 'event-passover', 'item-exodus', 'event-red-sea', 'event-manna', 'event-amalek', 'item-sinai', 'event-golden-calf', 'event-tabernacle', 'event-aaron-ordination', 'event-spies', 'event-miriam-death', 'event-aaron-death', 'event-bronze-serpent', 'event-joshua-commissioned', 'event-moses-farewell', 'event-moses-death'];
      const positions = ordered.map((id) => events.find((entry) => entry.item.id === id)!.barX);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      expect(new Set(positions).size).toBe(ordered.length);
      expect(events.every((entry) => entry.barWidth === 14 && entry.item.startYear === null)).toBe(true);
      expect(layout.ticks.every((tick) => !/BC|AD/.test(tick.label))).toBe(true);
      expect(layout.scaleBreaks).toHaveLength(1);
      for (const track of layout.tracks.slice(1)) {
        const ministry = track.items.find((entry) => entry.item.category !== 'event')!;
        expect(ministry.subLane).toBe(0);
        for (const event of events.filter((entry) => entry.customTrackKey === track.key)) {
          expect(event.subLane).toBeGreaterThanOrEqual(0);
          expect(event.barX).toBeGreaterThanOrEqual(ministry.barX);
          expect(event.barX).toBeLessThanOrEqual(ministry.barX + ministry.barWidth);
          expect(event.item.passages.length).toBeGreaterThan(0);
        }
      }
      expect(layout.tracks.find((track) => track.key === 'exo_joshua')!.items[0].clippedRight).toBe(false);
    }

    for (const [eraId, orderedIds] of [
      ['exodus', ['item-exodus', 'event-manna']],
      ['exodus', ['item-sinai', 'event-golden-calf']],
      ['exodus', ['event-spies', 'event-bronze-serpent']],
      ['conquest_judges', ['event-jordan-crossing', 'event-jericho', 'event-gibeon-battle']],
      ['conquest_judges', ['event-land-allotment', 'event-shiloh-tabernacle', 'event-shechem-covenant']],
      ['conquest_judges', ['event-ark-captured', 'event-mizpah', 'event-request-king']],
    ] as const) {
      const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === eraId)!;
      const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, 2, 'ALL');
      const positions = orderedIds.map((id) => layout.tracks.flatMap((track) => track.items).find((entry) => entry.item.id === id)!.barX);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      expect(new Set(positions).size).toBe(orderedIds.length);
    }

    const newKeyEvents: Record<string, string[]> = {
      conquest_judges: [
        'event-jordan-crossing', 'event-land-allotment', 'event-shiloh-tabernacle',
        'event-deborah-barak', 'event-gideon-300', 'event-ark-captured', 'event-request-king',
      ],
      united_kingdom: [
        'event-saul-anointed', 'event-david-goliath', 'event-david-jerusalem',
        'event-david-covenant', 'event-first-temple-start', 'event-first-temple',
        'event-solomon-idolatry',
      ],
      divided_kingdom: [
        'event-golden-calves-dan-bethel', 'event-samaria-capital', 'event-carmel', 'event-elijah-ascension',
        'event-jehu', 'event-joash-temple-repair', 'event-amos-justice',
        'event-ahaz-assyria', 'event-galilee-captivity',
        'event-shishak-jerusalem', 'event-asa-covenant', 'event-jehoshaphat-teaching',
        'event-ramoth-gilead', 'event-jehoshaphat-deliverance', 'event-athaliah-coup',
        'event-joash-crowned', 'event-amaziah-beth-shemesh', 'event-isaiah-call',
      ],
      judah_alone: [
        'event-hezekiah-temple-restoration', 'event-jerusalem-deliverance',
        'event-manasseh-captured', 'event-manasseh-repents',
        'event-jeremiah-call', 'event-josiah-reform', 'event-josiah-death',
        'event-first-deportation', 'event-second-deportation', 'item-jerusalem-fall',
      ],
      exile: ['event-jehoiachin-release', 'event-babylon-fall', 'event-fiery-furnace', 'event-nebuchadnezzar-restored', 'event-dry-bones'],
      return_persian: ['event-esther-deliverance', 'event-wall-complete', 'event-torah-reading', 'event-cyrus-decree', 'event-altar-restored', 'event-temple-foundation', 'event-temple-work-resumed', 'event-ezra-return', 'event-nehemiah-return', 'event-return-covenant'],
      intertestamental: ['external-temple-rededication', 'external-judean-independence'],
      jesus_life: [
        'event-jesus-birth', 'event-jesus-baptism', 'event-jesus-temptation',
        'event-first-disciples', 'event-cana', 'event-sermon-mount',
        'event-feeding-five-thousand', 'event-peter-confession', 'event-transfiguration',
        'event-lazarus', 'event-triumphal-entry', 'event-last-supper',
        'item-crucifixion', 'event-ascension',
      ],
      early_church: [
        'event-pentecost', 'event-stephen-martyrdom', 'event-paul-conversion',
        'event-cornelius', 'event-antioch-church', 'event-paul-arrest',
      ],
    };
    for (const era of REAL_HISTORY_DATASET.eras.filter((e) => newKeyEvents[e.id])) {
      const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, 2, 'ALL');
      if (era.id !== 'conquest_judges') expect(layout.tracks[0].items.every((p) => p.item.category === 'event')).toBe(true);
      if (era.id === 'united_kingdom') {
        expect(layout.tracks[0].items.length).toBeGreaterThanOrEqual(15);
      }
      const events = layout.tracks.flatMap((track) => track.items).filter((entry) => entry.item.category === 'event');
      expect(events.map((p) => p.item.id)).toEqual(
        expect.arrayContaining(newKeyEvents[era.id]),
      );
    }

    expect(REAL_HISTORY_DATASET.items.filter((item) => item.id.startsWith('event-manasseh-')).map((item) => item.periodScale)).toEqual(['point_or_brief', 'point_or_brief']);

    for (const id of ['event-jehoshaphat-deliverance', 'event-amaziah-beth-shemesh']) {
      const event = REAL_HISTORY_DATASET.items.find((item) => item.id === id)!;
      expect(event.periodScale).toBe('point_or_brief');
      expect(event.datePrecision).toBe('estimated');
      expect(event.startYear).toBe(event.endYear);
      expect(event.dateHypothesesKo).toContain('추정');
      expect(event.passages.length).toBeGreaterThan(0);
      for (const relatedId of event.relatedItemIds ?? []) {
        const ruler = REAL_HISTORY_DATASET.items.find((item) => item.id === relatedId)!;
        expect(event.startYear!).toBeGreaterThanOrEqual(ruler.startYear!);
        expect(event.endYear!).toBeLessThanOrEqual(ruler.endYear!);
      }
      const packed = dividedLayout.tracks[0].items.find((entry) => entry.item.id === id)!;
      expect(packed.hasUncertaintyWhisker).toBe(false);
      expect(packed.barWidth).toBeLessThanOrEqual(26);
    }
    const byId = new Map(REAL_HISTORY_DATASET.items.map((item) => [item.id, item]));
    const deliveranceYear = byId.get('event-jehoshaphat-deliverance')!.startYear!;
    expect(deliveranceYear).toBeGreaterThan(byId.get('event-ramoth-gilead')!.endYear!);
    expect(deliveranceYear).toBeLessThanOrEqual(byId.get('item-ahaziah-israel')!.endYear!);
    expect(byId.get('event-amaziah-beth-shemesh')!.startYear!)
      .toBeLessThan(byId.get('item-joash-israel')!.endYear!);

    // 예수님 생애·중간기·초대교회: 공백 구간 가변 축척 압축 마커(≈) 생성 검증
    const jesusEra = REAL_HISTORY_DATASET.eras.find((e) => e.id === 'jesus_life')!;
    const jesusLayout = buildDedicatedEraChartLayout(
      jesusEra,
      REAL_HISTORY_DATASET.items,
      2,
      'ALL',
    );
    const jesusEvents = jesusLayout.tracks.flatMap((track) => track.items).filter((entry) => entry.item.category === 'event');
    expect(jesusEvents).toHaveLength(23);
    expect(jesusEvents.find((entry) => entry.item.id === 'event-jesus-temple-child')?.item.startYear).toBe(8);
    expect(jesusEvents.find((entry) => entry.item.id === 'item-crucifixion')?.item.nameKo).toBe('예수님의 십자가');
    expect(jesusEvents.find((entry) => entry.item.id === 'event-resurrection')?.item.passages[0].verseId).toBe('MARK.16.1-8');
    const passionWeek = REAL_HISTORY_DATASET.specialChronicles!.find((chronicle) => chronicle.id === 'passion_week')!;
    expect(passionWeek.events.find((event) => event.id === 'pw-resurrection-sunday')?.linkedItemId).toBe('event-resurrection');
    for (const mapping of REAL_HISTORY_DATASET.chapterMappings.filter((entry) =>
      [40, 41, 42, 43].includes(entry.book) && (entry.relatedItemIds ?? []).includes('item-crucifixion'),
    )) {
      expect(mapping.relatedItemIds).toContain('event-resurrection');
    }
    expect(jesusLayout.tracks.map((track) => track.labelKo)).toEqual([
      '탄생 · 공생애 준비', '가르침 · 제자 사역', '표적 · 치유', '수난 · 부활 · 승천', '로마 황제', '유대 통치자',
    ]);
    expect(jesusEvents.filter(e => e.isApproximateEventMarker)).toHaveLength(7);
    expect(jesusEvents.every(e => e.barWidth === 14 && !e.hasUncertaintyWhisker)).toBe(true);
    expect(jesusEvents.find((entry) => entry.item.id === 'event-sermon-mount')?.item.displayPeriodKo).toBe('약 AD 27–29년');
    for (const [ids, nextYear] of [
      [['event-jesus-baptism', 'event-jesus-temptation', 'event-first-disciples', 'event-cana', 'event-samaritan-woman', 'event-paralytic-healed', 'event-twelve-apostles', 'event-sermon-mount'], 28],
      [['event-storm-calmed', 'event-feeding-five-thousand', 'event-peter-confession', 'event-transfiguration'], 29],
      [['event-lazarus', 'event-triumphal-entry', 'event-last-supper', 'event-gethsemane-arrest', 'event-pilate-trial', 'item-crucifixion', 'event-resurrection', 'event-emmaus', 'event-ascension'], 31],
    ] as const) {
      const positions = ids.map((id) => jesusEvents.find((entry) => entry.item.id === id)!.barX);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      expect(new Set(positions).size).toBe(positions.length);
      expect(positions.at(-1)).toBeLessThan(jesusLayout.yearOrOrderToX(nextYear));
    }
    expect(jesusLayout.tracks.map((track) => track.labelKo)).not.toContain('예수 그리스도');
    expect(jesusLayout.tracks.flatMap((track) => track.items).some((entry) => ['person', 'prophet_priest'].includes(entry.item.category))).toBe(false);
    expect(buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'jesus_life')[0].entries.some((entry) => entry.item.id === 'person-jesus')).toBe(false);
    expect(jesusLayout.scaleBreaks.length).toBeGreaterThan(0);
    for (const preset of TIMELINE_ZOOM_PRESETS) {
      const layout = buildDedicatedEraChartLayout(jesusEra, REAL_HISTORY_DATASET.items, preset.index, 'ALL');
      const x = layout.yearOrOrderToX;
      const basicYearWidth = x(26) - x(25);
      expect(x(28) - x(27)).toBeCloseTo(basicYearWidth * 5);
      expect(x(29) - x(28)).toBeCloseTo(x(30) - x(29));
      expect(x(15) - x(14)).toBeCloseTo(basicYearWidth * 0.12);
      expect(x(33) - x(32)).toBeCloseTo(basicYearWidth * 0.3);
      expect(x(31) - x(27)).toBeGreaterThan((layout.canvasWidth - 174) / 2);
      for (const year of [-2, 24, 27, 31, 35]) {
        expect(layout.scaleBreaks.some((mark) => Math.abs(mark.x - x(year)) < 0.01)).toBe(true);
      }
      expect(layout.ticks.map((tick) => tick.year)).toEqual(expect.arrayContaining([27, 28, 29, 30]));
    }

    // 세로 읽기 섹션 정렬 검증
    const verticalAll = buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'ALL');
    expect(verticalAll).toHaveLength(12);
  });

  it('정복·사사 차트는 네 주제 행에서 인물·사건의 배치와 본문 순서를 모든 배율에서 유지한다', () => {
    const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === 'conquest_judges')!;
    for (const preset of TIMELINE_ZOOM_PRESETS) {
      const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, preset.index, 'ALL');
      expect(layout.tracks.map((track) => track.labelKo)).toEqual(['정복 지도자 · 사사', '사사 시대의 혼란', '선지자', '룻']);
      expect(layout.tracks.map((track) => track.items.filter((entry) => entry.item.category === 'event').length)).toEqual([28, 2, 9, 3]);
      expect(layout.tracks.map((track) => track.items.filter((entry) => entry.item.category !== 'event').map((entry) => entry.item.nameKo)))
        .toEqual([['여호수아', '옷니엘', '에훗', '기드온', '입다', '삼손'], [], ['드보라', '사무엘'], ['룻']]);
      expect(layout.ticks.every((tick) => !/BC|AD/.test(tick.label))).toBe(true);
      for (const track of layout.tracks) {
        const people = track.items.filter((entry) => entry.item.category !== 'event');
        for (const person of people) {
          expect(person.clippedRight).toBe(false);
        }
        for (const event of track.items.filter((entry) => entry.item.category === 'event')) {
          if (people.length > 0) {
            expect(people.some((person) => event.barX >= person.barX && event.barX <= person.barX + person.barWidth)).toBe(true);
          }
          expect(event.item.startYear).toBeNull();
          expect(event.barWidth).toBe(14);
        }
      }
      const entries = layout.tracks.flatMap((track) => track.items);
      for (const ordered of [
        ['event-jericho', 'event-ai-defeat', 'event-ai-victory', 'event-ebal-covenant', 'event-gibeon-treaty', 'event-gibeon-battle'],
        ['event-gideon-call', 'event-gideon-altar', 'event-gideon-fleece', 'event-gideon-300', 'event-gideon-ephod'],
        ['event-samson-birth-promise', 'event-samson-timnah', 'event-samson-lehi', 'event-samson-captured', 'event-samson-temple'],
        ['event-samuel-call', 'event-ark-captured', 'event-ark-returned', 'event-mizpah', 'event-request-king'],
      ]) {
        const positions = ordered.map((id) => entries.find((entry) => entry.item.id === id)!.barX);
        for (let index = 1; index < positions.length; index += 1) expect(positions[index]).toBeGreaterThan(positions[index - 1]);
      }
    }
  });

  it('같은 연도의 사건 순서를 가로·세로에서 유지하고 포로기 사건을 확인 가능한 범위 안에 배치한다', () => {
    for (const [eraId, ordered] of [
      ['patriarchs', ['event-jacob-israel', 'event-jacob-esau-reunion']],
      ['divided_kingdom', ['event-jehu', 'event-athaliah-coup']],
      ['return_persian', ['event-cyrus-decree', 'item-return']],
      ['early_church', ['item-council', 'item-second-journey']],
      ['jesus_life', ['event-jesus-baptism', 'event-jesus-temptation', 'event-first-disciples', 'event-cana']],
      ['jesus_life', ['event-lazarus', 'event-triumphal-entry', 'event-last-supper', 'event-gethsemane-arrest', 'event-pilate-trial', 'item-crucifixion', 'event-resurrection', 'event-emmaus', 'event-ascension']],
    ] as const) {
      const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === eraId)!;
      const reversedItems = [...REAL_HISTORY_DATASET.items].reverse();
      for (const preset of TIMELINE_ZOOM_PRESETS) {
        const layout = buildDedicatedEraChartLayout(era, reversedItems, preset.index, 'ALL');
        const entries = layout.tracks.flatMap((track) => track.items);
        const group = ordered.map(id => entries.find(entry => entry.item.id === id)!);
        for (let index = 1; index < group.length; index += 1) {
          expect(group[index].barX).toBeGreaterThan(group[index - 1].barX);
        }
        if (eraId === 'early_church') {
          const secondJourney = entries.find((entry) => entry.item.id === 'item-second-journey')!;
          expect(secondJourney.barX + secondJourney.barWidth).toBeCloseTo(layout.yearOrOrderToX(52));
        }
      }
      const vertical = buildVerticalEraSections({ ...REAL_HISTORY_DATASET, items: reversedItems }, 'ALL', eraId)[0];
      const positions = ordered.map((id) => vertical.entries.findIndex((entry) => entry.item.id === id));
      for (let index = 1; index < positions.length; index += 1) {
        expect(positions[index]).toBeGreaterThan(positions[index - 1]);
      }
    }
    const era = REAL_HISTORY_DATASET.eras.find((entry) => entry.id === 'exile')!;
    const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, 2, 'ALL');
    const entries = layout.tracks.flatMap((track) => track.items);
    const fall = entries.find((entry) => entry.item.id === 'item-jerusalem-fall')!;
    const dryBones = entries.find((entry) => entry.item.id === 'event-dry-bones')!;
    expect(dryBones.barX).toBeCloseTo(fall.barX);
    expect(dryBones.barX + dryBones.barWidth).toBeCloseTo(layout.yearOrOrderToX(-570));
    expect(dryBones.displayLabel).toContain('시기 추정');
    for (const id of ['event-fiery-furnace', 'event-nebuchadnezzar-restored']) {
      const event = entries.find((entry) => entry.item.id === id)!;
      expect(event.barX).toBeCloseTo(layout.yearOrOrderToX(-605));
      expect(event.barX + event.barWidth).toBeCloseTo(layout.yearOrOrderToX(-561));
      expect(event.displayLabel).toContain('시기 미상');
      expect(event.item.displayPeriodKo).toContain('함락 전후 미정');
    }
    const vertical = buildVerticalEraSections(REAL_HISTORY_DATASET, 'ALL', 'exile')[0];
    expect(vertical.entries.findIndex((entry) => entry.item.id === 'event-dry-bones'))
      .toBeGreaterThan(vertical.entries.findIndex((entry) => entry.item.id === 'item-jerusalem-fall'));

  });

  it('10. 3중 뷰 전환(시대별 차트 · 특집 · 모바일 세로 읽기 · 연대 노트) 및 본문 이동 후 뷰 상태 복원', async () => {
    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /역사 연대표/ }));
    await screen.findByRole('heading', { name: '연대순 읽기 · 역사 연대표' });

    const touchPointer = (type: string, x: number, y: number) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
      Object.defineProperties(event, { pointerId: { value: 2 }, pointerType: { value: 'touch' } });
      return event;
    };
    const timelineViewport = screen.getByRole('region', { name: /전용 역사 시간축/ });
    timelineViewport.scrollLeft = 120;
    timelineViewport.scrollTop = 40;
    fireEvent(timelineViewport, touchPointer('pointerdown', 260, 260));
    fireEvent(timelineViewport, touchPointer('pointermove', 130, 170));
    fireEvent(timelineViewport, touchPointer('pointerup', 130, 170));
    expect([timelineViewport.scrollLeft, timelineViewport.scrollTop]).toEqual([120, 40]);

    const eraPills = screen.getByRole('navigation', { name: '시대 빠른 이동' });
    const primevalPill = within(eraPills).getByRole('button', { name: /원역사/ });
    eraPills.scrollLeft = 100;
    fireEvent(eraPills, touchPointer('pointerdown', 200, 100));
    fireEvent(eraPills, touchPointer('pointermove', 120, 100));
    fireEvent(eraPills, touchPointer('pointerup', 120, 100));
    expect(eraPills.scrollLeft).toBe(100);
    const mousePointer = (type: string, x: number) => {
      const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x });
      Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: 'mouse' } });
      return event;
    };
    fireEvent(primevalPill, mousePointer('pointerdown', 200));
    fireEvent(eraPills, mousePointer('pointermove', 120));
    expect(eraPills.scrollLeft).toBe(180);
    fireEvent(eraPills, mousePointer('pointerup', 120));
    fireEvent.click(primevalPill);
    expect(primevalPill).toHaveAttribute('aria-pressed', 'false');
    await user.click(primevalPill);
    expect(primevalPill).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(eraPills).getByRole('button', { name: /분열왕국/ }));

    // 1) '차트' 전환 -> 분열왕국 맞춤 행(북이스라엘 왕 / 남유다 왕) 노출 확인
    await chooseViewSetting(user, '차트');
    expect(screen.getByRole('region', { name: '분열왕국 전용 역사 시간축' })).toBeInTheDocument();
    expect(screen.getByText('북이스라엘 왕')).toBeInTheDocument();
    expect(screen.getByText('남유다 왕')).toBeInTheDocument();

    // 2) 특집 '✦ 고난주간' 클릭 -> 8일 요일별 컬럼 보드 및 4복음서 배지 확인
    await user.click(screen.getByRole('button', { name: /고난주간/ }));
    const passionBoard = screen.getByRole('region', { name: '고난주간 일별 조화 일별 조화 보드' });
    expect(within(passionBoard).getByText('종려주일')).toBeInTheDocument();
    expect(within(passionBoard).getByText('부활주일')).toBeInTheDocument();
    expect(within(passionBoard).getByText(/나귀 새끼를 타고 예루살렘 입성/)).toBeInTheDocument();

    // 3) 특집 '✦ 성막·성전사' 클릭 -> 7단계 성막·성전 매트릭스 노출 확인
    await user.click(screen.getByRole('button', { name: /성막·성전사/ }));
    const sanctuaryChart = screen.getByRole('region', { name: '성막과 성전의 역사 단계별 차트' });
    expect(within(sanctuaryChart).getByText('시내산 성막')).toBeInTheDocument();
    expect(within(sanctuaryChart).getByText('솔로몬 제1성전')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /구원의 절기/ }));
    const festivalsBoard = screen.getByRole('region', { name: '구원의 절기 절기 보드' });
    const festivalToday = screen.getByRole('status');
    expect(festivalToday).toHaveTextContent(getCurrentChurchSeason(new Date()).label);
    expect(festivalToday.closest('.era-chronicle-title-group')).not.toBeNull();
    if (getCurrentChurchSeason(new Date()).eventId) {
      expect(within(festivalsBoard).getByText('현재 절기')).toBeInTheDocument();
    }
    expect(within(festivalsBoard).getByText('오심과 드러남')).toBeInTheDocument();
    expect(within(festivalsBoard).getByText('대림절 (성탄절 전 네 번째 주일부터)')).toBeInTheDocument();
    expect(within(festivalsBoard).getByText('종려주일 (부활절 7일 전)')).toBeInTheDocument();
    expect(within(festivalsBoard).getByText('승천일 (부활절 39일 후)')).toBeInTheDocument();
    expect(within(festivalsBoard).getByText('성령강림절 (부활절 49일 후)')).toBeInTheDocument();
    expect(within(festivalsBoard).getByText('예수 그리스도의 성육신을 기념합니다.')).toBeInTheDocument();
    await chooseViewSetting(user, '세로 읽기');
    const festivalsVertical = screen.getByRole('region', { name: '모바일 세로 읽기 연대기' });
    expect(within(festivalsVertical).getByRole('status').closest('.vertical-era-title')).not.toBeNull();
    expect(within(festivalsVertical).getByRole('button', { name: '대림절 (성탄절 전 네 번째 주일부터)' })).toBeInTheDocument();
    expect(within(festivalsVertical).getByRole('button', { name: '성령강림절 (부활절 49일 후)' })).toBeInTheDocument();
    if (getCurrentChurchSeason(new Date()).eventId) {
      expect(within(festivalsVertical).getByText('현재 절기')).toBeInTheDocument();
    }

    // 4) '역사적 배경 더 보기' 뷰에서 족장 시대 차트 바로 열기 동작 확인
    await user.click(screen.getByRole('button', { name: '역사적 배경 더 보기' }));
    const notesRegion = screen.getByRole('region', {
      name: '성경 역사 해설',
    });
    expect(within(notesRegion).getByText(/기원전과 기원후/)).toBeInTheDocument();
    const jumpBtns = within(notesRegion).getAllByRole('button', { name: '🔍 이 시대 차트 열기' });
    await user.click(jumpBtns[1]); // 제2시대: 족장
    expect(screen.getByRole('region', { name: '족장 전용 역사 시간축' })).toBeInTheDocument();
    expect(screen.getByText('아브라함 (1대)')).toBeInTheDocument();
    const patriarchChart = screen.getByRole('region', { name: '족장 전용 역사 시간축' });
    expect(patriarchChart.querySelectorAll('.timeline-patriarch-row')).toHaveLength(4);
    expect(patriarchChart.querySelectorAll('.timeline-patriarch-life')).toHaveLength(4);
    expect(patriarchChart.querySelectorAll('.timeline-patriarch-event')).toHaveLength(24);
    expect(within(patriarchChart).queryByText('아들')).not.toBeInTheDocument();
    await chooseViewSetting(user, '범례');
    const patriarchLegend = within(screen.getByRole('dialog', { name: '족장 범례' }));
    expect(patriarchLegend.getByText(/아브라함 출생을 기준으로/)).toBeVisible();
    await user.click(patriarchLegend.getByRole('button', { name: '닫기' }));
    await user.click(within(patriarchChart).getByRole('button', { name: /리브가와 결혼/ }));
    const patriarchDetail = screen.getByRole('article', { name: '선택된 역사 항목 상세 정보' });
    expect(within(patriarchDetail).getByText('창세기 25:20')).toBeInTheDocument();
    await user.click(within(patriarchDetail).getByRole('button', { name: '상세 시트 닫기' }));

    await user.click(within(screen.getByRole('navigation', { name: '시대 빠른 이동' })).getByRole('button', { name: /출애굽/ }));
    const journeyChart = screen.getByRole('region', { name: '출애굽 전용 역사 시간축' });
    expect(journeyChart.querySelector('.exodus-journey-stages')).not.toBeInTheDocument();
    expect(within(journeyChart).getByText('여정 단계')).toBeInTheDocument();
    const journeyRuler = journeyChart.querySelector('.timeline-ruler-svg')!;
    for (const label of ['애굽 · 부르심', '출애굽 · 구원', '시내산 · 언약', '광야 · 훈련', '모압 · 계승']) {
      expect(within(journeyRuler as HTMLElement).getByText(label)).toBeInTheDocument();
    }
    expect(within(journeyRuler as HTMLElement).queryByText('첫해–둘째 해')).not.toBeInTheDocument();
    expect(journeyChart.querySelectorAll('.timeline-track-row')).toHaveLength(4);
    expect(journeyChart.querySelectorAll('.timeline-journey-event')).toHaveLength(17);
    expect(within(journeyChart).getByText('주요 사건')).toBeInTheDocument();
    expect(journeyChart.querySelectorAll('.timeline-event-connector')).toHaveLength(0);
    const journeyDots = journeyChart.querySelectorAll<HTMLElement>('.timeline-journey-event .timeline-bar-shape');
    expect(new Set(Array.from(journeyDots, (dot) => dot.style.backgroundColor)).size).toBe(1);
    expect(journeyChart.querySelectorAll('.timeline-ministry')).toHaveLength(3);
    expect(within(journeyChart).queryByText('함께한 인물')).not.toBeInTheDocument();
    expect(journeyChart.querySelector('[data-item-id="item-miriam"]')).not.toBeInTheDocument();
    expect(journeyChart.querySelector('[data-item-id="item-caleb"]')).not.toBeInTheDocument();
    expect(journeyChart.querySelector('.timeline-journey-event small')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '말씀을 살피는 질문' })).not.toBeInTheDocument();
    await user.click(within(journeyChart).getByRole('button', { name: /^홍해를 건넘,/ }));
    const journeyDetail = screen.getByRole('article', { name: '선택된 역사 항목 상세 정보' });
    expect(within(journeyDetail).queryByRole('heading', { name: '말씀을 살피는 질문' })).not.toBeInTheDocument();
    expect(within(journeyDetail).queryByText('두려움 속에서 백성은 어떻게 반응하며, 모세는 하나님의 구원을 어떻게 바라보게 합니까?')).not.toBeInTheDocument();
    expect(within(journeyDetail).getByRole('button', { name: /출애굽기 14:10–31/ })).toBeInTheDocument();
    await user.click(within(journeyDetail).getByRole('button', { name: '상세 시트 닫기' }));
    await user.click(within(journeyChart).getByRole('button', { name: /^여호수아,/ }));
    const joshuaDetail = screen.getByRole('article', { name: '선택된 역사 항목 상세 정보' });
    expect(within(joshuaDetail).getByText('정복기 지도자 · 출애굽')).toBeInTheDocument();
    await user.click(within(joshuaDetail).getByRole('button', { name: '상세 시트 닫기' }));
    await user.click(within(screen.getByRole('navigation', { name: '시대 빠른 이동' })).getByRole('button', { name: /정복·사사/ }));
    const conquestChart = screen.getByRole('region', { name: '정복·사사 전용 역사 시간축' });
    await user.click(within(conquestChart).getByRole('button', { name: /^여호수아,/ }));
    const conquestDetail = screen.getByRole('article', { name: '선택된 역사 항목 상세 정보' });
    expect(within(conquestDetail).getByText('정복기 지도자 · 정복·사사')).toBeInTheDocument();
    await user.click(within(conquestDetail).getByRole('button', { name: '상세 시트 닫기' }));
    expect(conquestChart.querySelectorAll('.timeline-track-row')).toHaveLength(4);
    expect(conquestChart.querySelectorAll('.timeline-ministry')).toHaveLength(9);
    expect(conquestChart.querySelectorAll('.timeline-event-point')).toHaveLength(42);
    expect(conquestChart.querySelectorAll('.timeline-event-connector')).toHaveLength(40);
    for (const id of ['event-micah-idol', 'event-levite-concubine']) {
      expect(conquestChart.querySelector(`[data-item-id="${id}"]`)).toHaveClass('timeline-event-point');
    }
    expect(within(conquestChart).getByText('선지자')).toBeInTheDocument();
    for (const phase of ['가나안 정복', '사사 시대', '왕정 전환']) {
      expect(within(conquestChart).getByText(phase)).toBeInTheDocument();
    }
    expect(within(conquestChart).queryByText('정착·분배')).not.toBeInTheDocument();
    await user.click(within(conquestChart).getByRole('button', { name: /기드온을 부르심/ }));
    const gideonDetail = screen.getByRole('article', { name: '선택된 역사 항목 상세 정보' });
    expect(within(gideonDetail).getByRole('button', { name: /사사기 6:11–16/ })).toBeInTheDocument();
    await user.click(within(gideonDetail).getByRole('button', { name: '상세 시트 닫기' }));


    await user.click(within(screen.getByRole('navigation', { name: '시대 빠른 이동' })).getByRole('button', { name: /포로/ }));
    const exileChart = screen.getByRole('region', { name: '포로 전용 역사 시간축' });
    expect(within(exileChart).queryByRole('group', { name: '연도 미상 사건' })).not.toBeInTheDocument();
    expect(exileChart.querySelectorAll('.timeline-event-point')).toHaveLength(3);
    expect(exileChart.querySelectorAll('.timeline-event-range')).toHaveLength(3);
    expect(within(exileChart).getByText('세 친구와 풀무불 (시기 미상)')).toBeInTheDocument();
    await user.click(within(exileChart).getByRole('button', { name: /세 친구와 풀무불/ }));
    const exileDetail = screen.getByRole('article', { name: '선택된 역사 항목 상세 정보' });
    expect(within(exileDetail).getByRole('button', { name: /다니엘 3:16–28/ })).toBeInTheDocument();
    await user.click(within(exileDetail).getByRole('button', { name: '상세 시트 닫기' }));

    await user.click(within(screen.getByRole('navigation', { name: '시대 빠른 이동' })).getByRole('button', { name: /초대교회/ }));
    const churchChart = screen.getByRole('region', { name: '초대교회 전용 역사 시간축' });
    for (const id of ['item-first-journey', 'item-second-journey', 'item-third-journey', 'item-rome-journey', 'item-rome-custody']) {
      const duration = churchChart.querySelector(`[data-item-id="${id}"]`)!;
      expect(duration).not.toHaveClass('timeline-event-point');
      expect(parseFloat((duration.querySelector('.timeline-bar-shape') as HTMLElement).style.width)).toBeGreaterThan(14);
    }
    expect(churchChart.querySelector('[data-item-id="event-pentecost"]')).toHaveClass('timeline-event-point');

    // 5) '세로 읽기' 전환 -> 분열왕국 선택 -> 아모스 1:1 말씀 이동 -> 연대표 복귀 시 세로 읽기 상태 그대로 유지!
    await chooseViewSetting(user, '세로 읽기');
    const allErasButton = screen.getByRole('button', { name: '12시대 전체 연속' });
    await user.click(allErasButton);
    const allEraCards = within(screen.getByRole('region', { name: '모바일 세로 읽기 연대기' }))
      .getAllByRole('article');
    expect(allEraCards).toHaveLength(12);
    expect(allEraCards[0]).toHaveAttribute('aria-label', '원역사 세로 연대기');
    expect(allEraCards[11]).toHaveAttribute('aria-label', '초대교회 세로 연대기');
    const verticalScroll = screen.getByRole('region', { name: '모바일 세로 읽기 연대기' });
    const patriarchs = within(verticalScroll).getByRole('article', { name: '족장 세로 연대기' });
    verticalScroll.scrollTop = 180;
    const viewportRect = vi.spyOn(verticalScroll, 'getBoundingClientRect')
      .mockReturnValue({ top: 100 } as DOMRect);
    const patriarchsRect = vi.spyOn(patriarchs, 'getBoundingClientRect')
      .mockReturnValue({ top: 430 } as DOMRect);
    const eraNav = screen.getByRole('navigation', { name: '시대 빠른 이동' });
    await user.click(within(eraNav).getByRole('button', { name: /족장/ }));
    expect(verticalScroll.scrollTop).toBe(510);
    expect(within(verticalScroll).getAllByRole('article')).toHaveLength(12);
    viewportRect.mockRestore();
    patriarchsRect.mockRestore();
    await user.click(screen.getByRole('button', { name: '선택 시대만' }));
    await user.click(within(eraNav).getByRole('button', { name: /분열왕국/ }));

    const verticalView = screen.getByRole('region', { name: '모바일 세로 읽기 연대기' });
    expect(within(verticalView).getByText('⚖ 분열왕국 역사 해설')).toBeInTheDocument();

    const amosVerseChip = within(verticalView).getAllByRole('button', { name: /아모스 1:1.*읽기/ })[0];
    await user.click(amosVerseChip);

    expect(await screen.findByRole('heading', { name: '아모스 1장' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '연대표로 돌아가기' }));
    expect(settingsTrigger()).toHaveTextContent('세로 읽기');
    expect(screen.getByRole('region', { name: '모바일 세로 읽기 연대기' })).toBeInTheDocument();
  });

  it('세로 읽기와 연대 노트에서 12시대 버튼이 선택한 내용으로 이동한다', async () => {
    const user = userEvent.setup();
    const { container } = render(<HistoryTimeline dataset={REAL_HISTORY_DATASET} translation="kr" onSelectPassage={vi.fn()} />);
    expect(container.querySelector('.timeline-peek-bar')).not.toBeInTheDocument();
    expect(screen.queryByText(/배율/)).toBeNull();
    const eraButtons = within(screen.getByRole('navigation', { name: '시대 빠른 이동' }))
      .getAllByRole('button').slice(0, 12);

    await chooseViewSetting(user, '세로 읽기');
    const vertical = screen.getByRole('region', { name: '모바일 세로 읽기 연대기' });
    expect(container.querySelector('.timeline-peek-bar')).not.toBeInTheDocument();
    await user.click(within(vertical).getAllByRole('button', { name: /상세 열기$/ })[0]);
    expect(screen.getByRole('article', { name: '선택된 역사 항목 상세 정보' })).toBeInTheDocument();
    expect(container.querySelector('.timeline-peek-bar')).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('article', { name: '선택된 역사 항목 상세 정보' })).not.toBeInTheDocument();
    for (const [index, era] of REAL_HISTORY_DATASET.eras.entries()) {
      vertical.scrollTop = 180;
      await user.click(eraButtons[index]);
      expect(eraButtons[index]).toHaveAttribute('aria-pressed', 'true');
      expect(within(vertical).getAllByRole('article')).toHaveLength(1);
      expect(within(vertical).getByRole('article')).toHaveAttribute('data-era-id', era.id);
      expect(vertical.scrollTop).toBe(0);
    }

    await user.click(screen.getByRole('button', { name: '12시대 전체 연속' }));
    for (const mode of ['vertical', 'notes']) {
      if (mode === 'notes') {
        await chooseViewSetting(user, '시대 맞춤');
        await user.click(screen.getByRole('button', { name: '역사적 배경 더 보기' }));
      }
      expect(container.querySelector('.timeline-peek-bar')).not.toBeInTheDocument();
      const viewport = screen.getByRole('region', {
        name: mode === 'vertical' ? '모바일 세로 읽기 연대기' : '성경 역사 해설',
      });
      const viewportRect = vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect);
      for (const [index, era] of REAL_HISTORY_DATASET.eras.entries()) {
        const card = viewport.querySelector<HTMLElement>(`[data-era-id="${era.id}"]`)!;
        const cardRect = vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ top: 430 } as DOMRect);
        viewport.scrollTop = 180;
        await user.click(eraButtons[index]);
        expect(eraButtons[index]).toHaveAttribute('aria-pressed', 'true');
        expect(viewport.scrollTop).toBe(510);
        cardRect.mockRestore();
      }
      viewportRect.mockRestore();
    }

    const notes = screen.getByRole('region', { name: '성경 역사 해설' });
    const special = REAL_HISTORY_DATASET.specialChronicles![0];
    const specialCard = notes.querySelector<HTMLElement>(`[data-special-id="${special.id}"]`)!;
    const notesRect = vi.spyOn(notes, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect);
    const specialRect = vi.spyOn(specialCard, 'getBoundingClientRect').mockReturnValue({ top: 650 } as DOMRect);
    notes.scrollTop = 180;
    await user.click(screen.getByRole('button', { name: `✦ ${special.shortNameKo}` }));
    expect(notes.scrollTop).toBe(730);
    notesRect.mockRestore();
    specialRect.mockRestore();
    await user.click(within(specialCard).getByRole('button', { name: '🔍 특집 보드 열기' }));
    expect(settingsTrigger()).toHaveTextContent('차트');
    expect(container.querySelector('.timeline-peek-bar')).not.toBeInTheDocument();
  });

  it('11. 예수님 생애 사건이 네 카테고리 행에 바로 보이고 인물 행은 생략된다', async () => {
    window.localStorage.setItem('bible_web_v1:unlocked_hash', UNLOCKED_SHA256);
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /역사 연대표/ }));
    await chooseViewSetting(user, '시대 맞춤');
    await user.click(screen.getByRole('button', { name: '역사적 배경 더 보기' }));
    const notes = screen.getByRole('region', { name: '성경 역사 해설' });
    await user.click(within(notes).getAllByRole('button', { name: '🔍 이 시대 차트 열기' })[10]);

    const chart = screen.getByRole('region', { name: '예수님의 생애 전용 역사 시간축' });
    await chooseViewSetting(user, '범례');
    const gospelLegend = within(screen.getByRole('dialog', { name: '예수님의 생애 범례' }));
    expect(gospelLegend.getByText(/공생애의 1년 간격은 주변 기본 구간보다 5배/)).toBeVisible();
    expect(gospelLegend.getByText(/축척 전환점/)).toBeVisible();
    expect(gospelLegend.getByText('~ 발생 시기 추정')).toBeVisible();
    expect(gospelLegend.getByText(/추정 범위의 첫해.*왼쪽부터 사건 순서.*실제 시간 차이/)).toBeVisible();
    expect(gospelLegend.queryByText('▨ 가능한 시기')).not.toBeInTheDocument();
    await user.click(gospelLegend.getByRole('button', { name: '닫기' }));
    for (const [label, ids] of [
      ['탄생 · 공생애 준비', ['event-jesus-birth', 'event-jesus-temple-child', 'event-jesus-baptism', 'event-jesus-temptation']],
      ['가르침 · 제자 사역', ['event-first-disciples', 'event-samaritan-woman', 'event-twelve-apostles', 'event-sermon-mount', 'event-peter-confession', 'event-transfiguration']],
      ['표적 · 치유', ['event-cana', 'event-paralytic-healed', 'event-storm-calmed', 'event-feeding-five-thousand', 'event-lazarus']],
      ['수난 · 부활 · 승천', ['event-triumphal-entry', 'event-last-supper', 'event-gethsemane-arrest', 'event-pilate-trial', 'item-crucifixion', 'event-resurrection', 'event-emmaus', 'event-ascension']],
    ] as const) {
      const row = within(chart).getByText(label).closest('.timeline-track-row') as HTMLElement;
      expect(Array.from(row.querySelectorAll<HTMLElement>('[data-item-id]'), (el) => el.dataset.itemId)).toEqual([...ids]);
    }
    expect(within(chart).queryByText('성가족 · 선구자 · 제자')).not.toBeInTheDocument();
    expect(within(chart).queryByRole('button', { name: /사건 \d+개 펼치기/ })).not.toBeInTheDocument();
    expect(within(chart).getByText('로마 황제')).toBeInTheDocument();
    expect(within(chart).getByText('유대 통치자')).toBeInTheDocument();
    await user.click(within(chart).getByRole('button', { name: /중풍병자 치유와 죄 사함/ }));
    const detail = screen.getByRole('article', { name: '선택된 역사 항목 상세 정보' });
    expect(within(detail).queryByText('절대 연대 가설 · 시기 안내')).not.toBeInTheDocument();
    expect(within(detail).queryByText(/막 1–3장의 흐름/)).not.toBeInTheDocument();
    expect(within(detail).getAllByText(/약 AD 27년/).length).toBeGreaterThan(0);
    await user.click(within(detail).getByRole('button', { name: '상세 시트 닫기' }));
    await user.click(within(chart).getByRole('button', { name: /나사로를 살리심/ }));
    expect(screen.getByRole('article', { name: '선택된 역사 항목 상세 정보' })).toBeInTheDocument();
  });

  it('12. 분열왕국 왕 행에 북이스라엘 19왕과 남유다 통치자가 빠짐없이 표시된다', () => {
    const era = REAL_HISTORY_DATASET.eras.find((item) => item.id === 'divided_kingdom')!;
    const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, 2, 'ALL');
    const north = layout.tracks.find((track) => track.key === 'dk_israel')!.items.map((packed) => packed.item.id);
    const south = layout.tracks.find((track) => track.key === 'dk_judah')!.items.map((packed) => packed.item.id);

    expect(north).toHaveLength(19);
    expect(north).toEqual(expect.arrayContaining([
      'item-jeroboam-i', 'item-nadab-israel', 'item-baasha', 'item-elah-israel',
      'item-zimri-israel', 'item-omri', 'item-ahab', 'item-ahaziah-israel',
      'item-joram-israel', 'item-jehu', 'item-jehoahaz-israel', 'item-joash-israel',
      'item-jeroboam-ii', 'item-zechariah-israel', 'item-shallum-israel',
      'item-menahem', 'item-pekahiah-israel', 'item-pekah', 'item-hoshea-king',
    ]));
    expect(south).toHaveLength(12);
    expect(south).toEqual(expect.arrayContaining([
      'item-rehoboam', 'item-abijah-judah', 'item-asa', 'item-jehoshaphat',
      'item-jehoram-judah', 'item-ahaziah-judah', 'item-athaliah',
      'item-joash-judah', 'item-amaziah', 'item-uzziah', 'item-jotham', 'item-ahaz',
    ]));
  });

  it('남유다 여호아하스의 3개월 재위가 왕 행에 표시된다', () => {
    const era = REAL_HISTORY_DATASET.eras.find((item) => item.id === 'judah_alone')!;
    const layout = buildDedicatedEraChartLayout(era, REAL_HISTORY_DATASET.items, 2, 'ALL');
    const kings = layout.tracks.find((track) => track.key === 'ja_judah')!.items;
    const jehoahaz = kings.find((packed) => packed.item.id === 'item-jehoahaz-judah');

    expect(jehoahaz?.item.nameKo).toBe('여호아하스 (남유다)');
    expect(jehoahaz?.item.displayPeriodKo).toBe('BC 609년 · 재위 3개월');
  });
});
