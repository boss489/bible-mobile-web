import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { BOOKS_LIST } from '../config/books';
import { getBookMaps, getPassageMap, PASSAGE_MAPS } from '../config/passageMaps';
import { CommentarySheet } from '../components/CommentarySheet/CommentarySheet';
import { PassageMap } from '../components/CommentarySheet/PassageMap';
import { ChapterView } from '../components/ChapterView/ChapterView';
import type { BookOverview, ChapterCommentary } from '../types/bible';

const overviews = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../public/data/commentary/index.json'), 'utf-8')).bookOverviews as Record<string, BookOverview>;
const chapterCommentary = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../content/commentaries/01_12.json'), 'utf-8')) as ChapterCommentary;

describe('본문별 원본 지도', () => {
  it('지정된 장에서만 지도를 표시하고 왕국 분열에 맞춰 전환한다', () => {
    for (const [book, chapter, expected] of [
      [1, 11, null], [1, 12, PASSAGE_MAPS.patriarchs], [1, 50, PASSAGE_MAPS.patriarchs],
      [2, 11, null], [2, 12, PASSAGE_MAPS.exodus], [2, 19, PASSAGE_MAPS.exodus], [2, 20, null],
      [4, 9, null], [4, 10, PASSAGE_MAPS.exodus], [4, 36, PASSAGE_MAPS.exodus],
      [5, 1, PASSAGE_MAPS.exodus], [6, 24, PASSAGE_MAPS.canaan],
      [9, 1, PASSAGE_MAPS.kingdom], [10, 24, PASSAGE_MAPS.kingdom], [13, 29, PASSAGE_MAPS.kingdom],
      [11, 11, PASSAGE_MAPS.kingdom], [11, 12, PASSAGE_MAPS.dividedKingdom],
      [12, 25, PASSAGE_MAPS.dividedKingdom],
      [14, 9, PASSAGE_MAPS.kingdom], [14, 10, PASSAGE_MAPS.dividedKingdom],
      [15, 1, PASSAGE_MAPS.empires], [23, 1, PASSAGE_MAPS.empires],
      [24, 1, PASSAGE_MAPS.empires], [26, 1, PASSAGE_MAPS.empires],
      [40, 1, PASSAGE_MAPS.gospels], [41, 1, PASSAGE_MAPS.gospels],
      [42, 1, PASSAGE_MAPS.gospels], [43, 21, PASSAGE_MAPS.gospels],
      [44, 12, null], [44, 13, PASSAGE_MAPS.paul], [44, 28, PASSAGE_MAPS.paul],
      [7, 1, null], [16, 1, null], [66, 1, null], [66, 4, null],
    ] as const) {
      expect(getPassageMap(book, chapter), `${book}:${chapter}`).toBe(expected);
    }
    const mappedBooks = new Set([1, 2, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15, 23, 24, 26, 40, 41, 42, 43, 44]);
    for (const book of BOOKS_LIST.filter((b) => !mappedBooks.has(b.book))) {
      for (let chapter = 1; chapter <= book.chapters; chapter++) {
        expect(getPassageMap(book.book, chapter)).toBeNull();
      }
    }
  });

  it('연결한 이미지가 올바른 형식이며 여러 권에서 원본을 재사용한다', () => {
    for (const map of Object.values(PASSAGE_MAPS)) {
      const bytes = fs.readFileSync(path.resolve(__dirname, '../../public', map.imageUrl));
      expect([...bytes.subarray(0, map.imageUrl.endsWith('.png') ? 8 : 3)]).toEqual(
        map.imageUrl.endsWith('.png') ? [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] : [0xff, 0xd8, 0xff],
      );
    }
    expect(getPassageMap(2, 14)).toBe(getPassageMap(4, 10));
    expect(getPassageMap(40, 1)).toBe(getPassageMap(43, 1));
  });

  it('원본 표시, 확대, 출처 링크를 제공하고 이미지 오류 시 영역을 숨긴다', async () => {
    const user = userEvent.setup();
    const { container } = render(<PassageMap map={PASSAGE_MAPS.exodus} />);
    const img = screen.getByRole('img', { name: '출애굽과 광야' });
    expect(img).toHaveAttribute('src', PASSAGE_MAPS.exodus.imageUrl);
    expect(screen.getByRole('link', { name: '원본 보기' })).toHaveAttribute('href', PASSAGE_MAPS.exodus.imageUrl);
    expect(screen.getByRole('link', { name: /American Bible Society/ })).toHaveAttribute('href', PASSAGE_MAPS.exodus.sourceUrl);
    await user.click(screen.getByRole('button', { name: '크게 보기' }));
    expect(img).toHaveClass('bible-map-svg-expanded');
    await user.click(screen.getByRole('button', { name: '기본 크기' }));
    expect(img).not.toHaveClass('bible-map-svg-expanded');
    fireEvent.error(img);
    expect(container).toBeEmptyDOMElement();
  });

  it('현재 장에 관계없이 권 설명에서 관련 장 지도 버튼을 열고 닫는다', async () => {
    const user = userEvent.setup();
    const props = { isOpen: true, book: 44, chapter: 1, translation: 'kr' as const,
      chapterCommentary: null, bookOverview: overviews['44'], onReadFullRelatedChapter: vi.fn(), onClose: vi.fn() };
    const { rerender } = render(<CommentarySheet {...props} />);
    const button = await screen.findByRole('button', { name: '13~28장 지도 보기 · 바울 선교 여행' });
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('img', { name: '바울 선교 여행' })).toBeInTheDocument();
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    await user.click(button);
    rerender(<CommentarySheet {...props} isOpen={false} />);
    rerender(<CommentarySheet {...props} />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('사도행전 개관에서 여행별 지도를 열고 겹치는 장을 각각 제공한다', async () => {
    const user = userEvent.setup();
    render(<CommentarySheet isOpen book={44} chapter={18} translation="kr"
      chapterCommentary={null} bookOverview={overviews['44']}
      onReadFullRelatedChapter={vi.fn()} onClose={vi.fn()} />);
    for (const [range, map] of [
      ['13~14', PASSAGE_MAPS.paulFirst],
      ['15~18', PASSAGE_MAPS.paulSecond],
      ['18~21', PASSAGE_MAPS.paulThird],
    ] as const) {
      await user.click(screen.getByRole('button', { name: `${range}장 지도 보기 · ${map.title}` }));
      expect(screen.getByRole('img', { name: map.title })).toHaveAttribute('src', map.imageUrl);
      expect(screen.queryByText(/American Bible Society/)).not.toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: '13~28장 지도 보기 · 바울 선교 여행' })).toBeInTheDocument();
  });

  it('여러 지도가 있는 권은 지도별 버튼을 제공하고 선택한 지도를 표시한다', async () => {
    const user = userEvent.setup();
    render(<CommentarySheet isOpen book={11} chapter={1} translation="kr"
      chapterCommentary={null} bookOverview={overviews['11']}
      onReadFullRelatedChapter={vi.fn()} onClose={vi.fn()} />);
    const united = await screen.findByRole('button', { name: '1~11장 지도 보기 · 다윗과 솔로몬 왕국' });
    const divided = screen.getByRole('button', { name: '12~22장 지도 보기 · 이스라엘과 유다' });
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    await user.click(united);
    expect(screen.getByRole('img', { name: '다윗과 솔로몬 왕국' })).toBeInTheDocument();
    await user.click(divided);
    expect(screen.getByRole('img', { name: '이스라엘과 유다' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: '다윗과 솔로몬 왕국' })).not.toBeInTheDocument();
    expect(united).toHaveAttribute('aria-expanded', 'false');
    expect(getBookMaps(14).map(({ chapterStart, chapterEnd }) => [chapterStart, chapterEnd])).toEqual([[1, 9], [10, 36]]);
    expect(getBookMaps(19)).toEqual([]);
  });

  it('이 장의 해설에서는 장별 요약만 표시한다', () => {
    render(<CommentarySheet isOpen inline book={1} chapter={12} translation="kr"
      chapterCommentary={chapterCommentary} bookOverview={null}
      onReadFullRelatedChapter={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText(chapterCommentary.summary!.flow)).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByText('핵심 구절과 선정 이유')).not.toBeInTheDocument();
    expect(screen.queryByText('사건 및 이동 순서')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /장 지도 보기/ })).not.toBeInTheDocument();
  });

  it('지도만 있는 장에서는 본문 해설을 추가하지 않는다', () => {
    render(<ChapterView chapterData={{ book: 6, chapter: 1, translation: 'kr', verses: [], missingVerses: [] }}
      loading={false} error={null} fontSize={2} highlightedVerse={null} selectedVerse={null}
      verseNotice={null} returnOrigin={null} recordIds={new Set()} isChapterExplanationOpen
      onChapterExplanationOpenChange={vi.fn()} onDismissNotice={vi.fn()} onSelectVerse={vi.fn()}
      onToggleRecord={vi.fn()} onAddUnderlines={vi.fn()} onNavigateChapter={vi.fn()} onReturnToOrigin={vi.fn()} />);
    expect(screen.queryByRole('region', { name: '현재 장의 해설' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
