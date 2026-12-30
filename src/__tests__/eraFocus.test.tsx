import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HistoryTimeline } from '../components/HistoryTimeline/HistoryTimeline';
import { companionIds, comparisonRows, designs, episodeLinks, focusGroups } from '../services/eraFocus';
import { buildVerticalEraSections } from '../services/historyDataService';
import type { BibleHistoryDataset } from '../types/history';
import type { BibleMapMeta, ChapterData } from '../types/bible';
import { parseCanonicalVerseId } from '../utils/verseId';

const data: BibleHistoryDataset = JSON.parse(readFileSync('public/data/history/timeline.json', 'utf8'));
const groups = (order: number) => focusGroups(data, data.eras[order - 1]);

describe('시대 맞춤', () => {
  it('여섯 가지 구성으로 12시대의 모든 사건에 접근할 수 있다', () => {
    expect(new Set(Object.values(designs).map(d => d.template)).size).toBe(6);
    for (const {era, entries} of buildVerticalEraSections(data, 'ALL', 'ALL')) {
      const sections = groups(era.order);
      expect(new Set(sections.map(g => g.label)).size).toBe(sections.length);
      expect(sections.every(g => g.items.length > 0)).toBe(true);
      const ids = new Set(sections.flatMap(g => g.items.map(i => i.id)));
      const missing = entries.filter(e => e.item.category === 'event' && !ids.has(e.item.id));
      expect(missing.map(e => e.item.id), era.id).toEqual([]);
      if (era.order < 5) expect(sections.every(g => g.year == null)).toBe(true);
    }
  });

  it('족장의 세대, 출애굽 여정과 사사의 사건을 구분한다', () => {
    expect(groups(2).map(g => g.label)).toEqual(['아브라함','이삭','야곱','요셉']);
    expect(groups(2)[1].items.map(i => i.id)).toContain('event-isaac-marriage');
    expect(groups(3).map(g => g.label)).toEqual(['애굽','출애굽','시내산','광야','모압']);
    expect(groups(4).at(-1)?.items.map(i => i.id)).toContain('item-ruth');
    expect(groups(9).find(g => g.label === '성벽')?.items.map(i => i.id)).toContain('event-wall-complete');
  });

  it('왕과 선지자의 활동 기간 경계와 비교 연도를 적용한다', () => {
    const ids = (year: number) => [...comparisonRows(data, data.eras[5], year).values()].flat().map(i => i.id);
    expect(ids(-761)).not.toContain('item-amos');
    expect(ids(-760)).toContain('item-amos');
    expect(ids(-750)).toContain('item-amos');
    expect(ids(-749)).not.toContain('item-amos');
    for (const n of [5,6,7]) for (const g of groups(n)) {
      expect(g.year).toBeGreaterThanOrEqual(data.eras[n-1].startYear!);
      expect(g.year).toBeLessThanOrEqual(data.eras[n-1].endYear!);
    }
  });

  it('본문과 동시대 목록을 분리하고 연도 선택과 본문 이동 상태를 보존한다', () => {
    const select = vi.fn();
    render(<HistoryTimeline dataset={data} translation="kr" preferredMode="focus" onSelectPassage={select} />);
    const region = within(screen.getByRole('region', { name: '분열왕국 시대 맞춤' }));
    expect(region.getByText('여로보암 2세')).toBeVisible();
    expect(region.getByText('웃시야')).toBeVisible();
    fireEvent.change(region.getByRole('slider'), {target:{value:'-755'}});
    fireEvent.click(region.getByRole('button', {name:/호세아 1:1/}));
    expect(select).toHaveBeenCalledWith(expect.objectContaining({book:28,chapter:1}),
      expect.objectContaining({displayMode:'focus',focusYear:-755}));
    fireEvent.click(region.getByText('왕국 분열'));
    expect(region.getByRole('button',{name:'이전 해'})).toBeDisabled();
    expect(region.queryByText('웃시야')).toBeNull();
  });

  it('포로 이주 배경과 시기 미정 사건을 분리하고 외부 역사에 본문을 만들지 않는다', () => {
    expect(groups(8)[0].items.map(i => i.id)).toEqual(['event-first-deportation','event-second-deportation','item-jerusalem-fall']);
    expect(groups(8)[2].items.every(i => i.periodScale === 'uncertainty_window')).toBe(true);
    const external = groups(10).flatMap(g => g.items).filter(i => i.recordType === 'external_history');
    expect(external).toHaveLength(9);
    expect(external.flatMap(i => episodeLinks(data,i))).toEqual([]);
  });

  it('병행 본문과 추가 본문을 두 번역의 실제 장절에 연결한다', () => {
    const refs = new Set([...Object.values(companionIds).flat(), 'ACTS.18.1-11', '1SAM.16.12-13', '2SAM.2.4', '2SAM.5.1-5']);
    for (const item of groups(11).flatMap(g => g.items)) {
      const ids = [...episodeLinks(data, item).map(l => l.verseId), ...(companionIds[item.id] ?? [])];
      expect(new Set(ids).size).toBe(ids.length);
      if (item.id === 'event-feeding-five-thousand') expect(ids).toHaveLength(4);
      if (item.id === 'item-crucifixion') expect(ids).toContain('JOHN.19.28-30');
      ids.forEach(id => refs.add(id));
    }
    for (const id of refs) {
      const {book,chapter,verseStart,verseEnd} = parseCanonicalVerseId(id)!;
      for (const language of ['kr','en']) {
        const file: ChapterData = JSON.parse(readFileSync(`public/data/bible/${language}/${book}/${chapter}.json`, 'utf8'));
        for (let v = verseStart; v <= verseEnd; v++) expect(file.verses.some(line => line.verse === v), id).toBe(true);
      }
    }
  });

  it('바울의 여정에는 기존 지도 지점과 연결된 서신만 넣고 집필 시기순으로 보여 준다', () => {
    const map: BibleMapMeta = JSON.parse(readFileSync('public/data/commentary/index.json','utf8')).maps['paul-mediterranean'];
    for (const g of groups(12).filter(g => g.stops)) {
      for (const stop of g.stops!) expect(map.stops.some(s => s.id === stop), stop).toBe(true);
      const letters = g.items.filter(i => i.recordType === 'epistle_background');
      const years = letters.map(i => i.startYear!);
      expect(years).toEqual([...years].sort((a,b) => a-b));
      for (const letter of letters) expect(g.items.some(i => i.relatedItemIds?.includes(letter.id))).toBe(true);
      if (g.label === '2차') expect(letters.map(i => i.id)).not.toContain('epistle-46');
      if (g.label === '3차') expect(letters.map(i => i.id)).toContain('epistle-46');
    }
  });
});
