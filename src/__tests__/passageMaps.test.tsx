import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { BOOKS_LIST } from '../config/books';
import { getPassageMap, PASSAGE_MAPS } from '../config/passageMaps';
import { CommentarySheet } from '../components/CommentarySheet/CommentarySheet';
import { PassageMap } from '../components/CommentarySheet/PassageMap';
import { ChapterView } from '../components/ChapterView/ChapterView';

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

  it('연결한 이미지는 실제 JPEG이며 여러 권에서 원본을 재사용한다', () => {
    for (const map of Object.values(PASSAGE_MAPS)) {
      const bytes = fs.readFileSync(path.resolve(__dirname, '../../public', map.imageUrl));
      expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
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

  it('상세 해설이 없는 장에서도 지도 탭을 열고 장 이동 시 바꾼다', async () => {
    const user = userEvent.setup();
    const props = { isOpen: true, inline: true, book: 1, chapter: 12, translation: 'kr' as const,
      chapterCommentary: null, bookOverview: null, onReadFullRelatedChapter: vi.fn(), onClose: vi.fn() };
    const { rerender } = render(<CommentarySheet {...props} />);
    expect(await screen.findByRole('img', { name: '족장 시대' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '크게 보기' }));
    rerender(<CommentarySheet {...props} book={44} chapter={13} />);
    expect(screen.getByRole('img', { name: '바울 선교 여행' })).not.toHaveClass('bible-map-svg-expanded');
    rerender(<CommentarySheet {...props} chapter={11} />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: '지도·연표' })).not.toBeInTheDocument();
  });

  it('장별 해설과 역사 데이터가 없어도 본문에서 지도 해설을 제공한다', () => {
    render(<ChapterView chapterData={{ book: 6, chapter: 1, translation: 'kr', verses: [], missingVerses: [] }}
      loading={false} error={null} fontSize={2} highlightedVerse={null} selectedVerse={null}
      verseNotice={null} returnOrigin={null} recordIds={new Set()} isChapterExplanationOpen
      onChapterExplanationOpenChange={vi.fn()} onDismissNotice={vi.fn()} onSelectVerse={vi.fn()}
      onToggleRecord={vi.fn()} onAddUnderlines={vi.fn()} onNavigateChapter={vi.fn()} onReturnToOrigin={vi.fn()} />);
    expect(screen.getByRole('img', { name: '가나안 지파 분배' })).toBeInTheDocument();
  });
});
