import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { ENTRY_PASSWORD_SHA256 } from '../config/siteConfig';
import { clearDataCaches } from '../services/dataLoader';
import { buildStoryGuide } from '../services/storyGuide';
import { loadChronology, saveUnlockedSession } from '../services/storage';
import type { ChapterData } from '../types/bible';
import type { BibleHistoryDataset } from '../types/history';

const json = (path: string) => JSON.parse(readFileSync('public/data/' + path, 'utf8'));
const dataset: BibleHistoryDataset = json('history/timeline.json');
const button = (name: RegExp) => screen.findByRole('button', { name });

describe('이야기 따라 읽기', () => {
  beforeEach(() => {
    clearDataCaches();
    window.localStorage.clear();
    window.history.replaceState({}, '', '#/');
    saveUnlockedSession(ENTRY_PASSWORD_SHA256);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const path = url.split('/data/')[1];
      const data = path === 'history/timeline.json' ? dataset : json(path);
      return { ok: true, json: async () => data };
    }));
  });

  it.each(['kr', 'en'] as const)('%s 본문 범위와 12시대 순서가 실제 자료와 맞는다', translation => {
    const steps = buildStoryGuide(dataset, translation);
    expect(steps.map(s => s.era.order)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(steps.filter(s => !s.readings.length).map(s => s.era.id)).toEqual(['intertestamental']);
    const links = steps.flatMap(s => s.readings);
    expect(links).toHaveLength(30);
    expect(new Set(links.map(r => r.id)).size).toBe(30);
    for (const { ref, id } of links) {
      const data: ChapterData = json(`bible/${translation}/${ref.book}/${ref.chapter}.json`);
      expect([data.book, data.chapter]).toEqual([ref.book, ref.chapter]);
      for (let v = ref.verseStart; v <= (ref.verseEnd ?? ref.verseStart); v++) {
        const row = data.verses.find(item => item.verse === v);
        if (translation === 'kr' && id === 'MARK.15.25-39' && v === 28) {
          expect(row?.isOmitted).toBe(true);
        } else {
          expect(row?.text.trim(), id).toBeTruthy();
          expect(row?.isOmitted, id).toBeFalsy();
        }
      }
    }
  });

  it('이야기 선택만으로 읽기 기록을 만들지 않고 본문 사이를 이동한 뒤 위치를 복원한다', async () => {
    const user = userEvent.setup();
    const app = render(<App />);
    await user.click(await button(/이야기 따라 읽기/));
    expect(await screen.findByText(/세상의 시작과/)).toBeVisible();
    await user.click(await button(/05.*통일왕국/));
    expect(window.localStorage.getItem('bible_web_v1:last_read')).toBeNull();
    await user.click(await button(/사무엘하 12:7/));
    const move = await screen.findByRole('navigation', { name: '이야기 본문 이동' });
    expect(move.closest('[data-verse]')).toHaveAttribute('data-verse', '13');
    await user.click(within(move).getByRole('button', { name: /다음 본문.*시편/ }));
    await user.click(await button(/이전 본문.*사무엘하/));
    expect(loadChronology().reading).toBe('2SAM.12.7-13');
    await user.click(await button(/이야기 따라 읽기로 돌아가기/));
    app.unmount();
    render(<App />);
    expect(await button(/읽던 본문.*사무엘하/)).toBeVisible();
    expect(await screen.findByText('다윗을 찾아온 나단')).toHaveFocus();
  });

  it('신구약 중간기에는 외부 사건만 보이고 복음서의 병행 기사로 이어진다', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await button(/이야기 따라 읽기/));
    await user.click(await button(/10.*신구약 중간기/));
    expect(screen.getByText(/외부 역사/)).toBeVisible();
    expect(screen.queryByText(/중심 본문/)).toBeNull();
    expect(screen.getByText(/로마의 예루살렘 점령/)).toBeVisible();
    await user.click(await button(/다음 이야기/));
    await user.click(await button(/마가복음 15/));
    await user.click(await button(/다음 본문.*요한복음 19/));
    expect(await button(/이전 본문.*마가복음 15/)).toBeVisible();
  });

  it('연대표에서 선택한 시대 맞춤과 시대를 이야기 화면에서 돌아왔을 때 복원한다', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await button(/역사 연대표/));
    await user.click(await button(/^초대교회$/));
    await user.click(await button(/보기 설정/));
    await user.click(await button(/^시대 맞춤$/));
    expect(screen.queryByRole('button', { name: '이야기 읽기' })).toBeNull();
    await user.click(await button(/^홈$/));
    await user.click(await button(/이야기 따라 읽기/));
    expect(screen.getByRole('group', { name: '번역본 선택' })).toBeVisible();
    expect(await button(/메인 홈 화면으로 이동/)).toHaveTextContent('홈');
    expect(await button(/내 기록 열기/)).toBeVisible();
    await user.click(await button(/^역사 연대표$/));
    expect(await button(/보기 설정/)).toHaveTextContent('시대 맞춤');
    expect(screen.getByRole('region', { name: '초대교회 시대 맞춤' })).toBeVisible();
    expect(await button(/^초대교회$/)).toHaveAttribute('aria-pressed', 'true');
  });

  it.each(['early_church', 'passion_week'])('기존 세로 읽기 설정을 남은 보기로 복원한다 (%s)', async target => {
    const user = userEvent.setup();
    window.localStorage.setItem('bible_web_v1:chronology', JSON.stringify({ view: 'timeline', mode: 'vertical', target }));
    render(<App />);
    await user.click(await button(/역사 연대표/));
    const trigger = await button(/보기 설정/);
    expect(trigger).toHaveTextContent(target === 'early_church' ? '시대 맞춤' : '차트');
    await user.click(trigger);
    expect(screen.queryByRole('button', { name: '세로 읽기' })).toBeNull();
    expect(screen.queryByRole('button', { name: '기준 안내' })).toBeNull();
  });

  it('기존 브라우저 기록의 세로 읽기를 같은 시대로 복원하고 번역본은 유지한다', async () => {
    window.history.replaceState({ screen: 'timeline', timelineTranslation: 'en', timeline: {
      scrollLeft: 0, scrollTop: 100, zoomIndex: 3, categoryFilter: 'ALL',
      activeEraId: 'early_church', selection: { kind: 'era', id: 'early_church' },
      activeChronicle: { kind: 'era', id: 'early_church' }, displayMode: 'vertical'
    } }, '', '#/timeline');
    render(<App />);
    expect(await screen.findByRole('region', { name: '초대교회 시대 맞춤' })).toBeVisible();
    expect(await button(/보기 설정/)).toHaveTextContent('시대 맞춤');
    expect(window.history.state.timelineTranslation).toBe('en');
  });

  it('연대표에는 홈 아이콘과 검색만 두고 새로고침해도 홈에서 선택한 번역본과 읽던 본문을 유지한다', async () => {
    const user = userEvent.setup();
    const lastRead = JSON.stringify({ translation: 'kr', book: 1, chapter: 1, verse: 2 });
    window.localStorage.setItem('bible_web_v1:last_read', lastRead);
    const app = render(<App />);
    await user.click(await button(/^NIV$/));
    await user.click(await button(/역사 연대표/));
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('heading', { name: /역사 연대표/ })).toBeVisible();
    expect(within(header).getByRole('button', { name: '본문 검색 열기' })).toBeVisible();
    expect(header.querySelector('select, [aria-label*="번역본"], [aria-label^="내 기록"]')).toBeNull();
    expect(header).not.toHaveTextContent(/개역개정|NIV|내 기록/);
    const home = within(header).getByRole('button', { name: '홈' });
    expect(home.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument();
    expect(home.textContent).toBe('');
    app.unmount();
    render(<App />);
    await user.click(await button(/^홈$/));
    expect(await button(/^NIV$/)).toHaveAttribute('aria-pressed', 'true');
    expect(await button(/내 기록 열기/)).toBeVisible();
    expect(window.localStorage.getItem('bible_web_v1:last_read')).toBe(lastRead);
  });

  it('저장된 값이 잘못되면 처음부터 읽을 수 있다', async () => {
    window.localStorage.setItem('bible_web_v1:chronology', '{');
    expect(loadChronology()).toEqual({});
    window.localStorage.setItem('bible_web_v1:chronology', '{"era":"missing","reading":"invalid"}');
    render(<App />);
    await userEvent.click(await button(/이야기 따라 읽기/));
    expect(await button(/창세기 1:1–3/)).toBeVisible();
  });
});
