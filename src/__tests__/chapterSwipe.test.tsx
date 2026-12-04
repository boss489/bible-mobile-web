import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ChapterView } from '../components/ChapterView/ChapterView';

it('본문 가로 스와이프로 장을 이동하고 세로 스크롤과 짧은 터치는 무시한다', () => {
  const onNavigateChapter = vi.fn();
  const props = {
    chapterData: { book: 1, chapter: 2, translation: 'kr' as const, verses: [{ verse: 1, text: '본문', isOmitted: false }], missingVerses: [] },
    loading: false, error: null, fontSize: 2 as const, highlightedVerse: null, selectedVerse: null,
    verseNotice: null, returnOrigin: null, recordIds: new Set<string>(), isChapterExplanationOpen: false,
    onChapterExplanationOpenChange: vi.fn(), onDismissNotice: vi.fn(), onSelectVerse: vi.fn(),
    onToggleRecord: vi.fn(), onAddUnderlines: vi.fn(), onNavigateChapter, onReturnToOrigin: vi.fn(),
  };
  const { container, rerender } = render(<ChapterView {...props} />);
  const verses = container.querySelector('.verses-list')!;
  const swipe = (startX: number, endX: number, endY = 0) => {
    fireEvent.touchStart(verses, { touches: [{ clientX: startX, clientY: 0 }] });
    fireEvent.touchEnd(verses, { changedTouches: [{ clientX: endX, clientY: endY }] });
  };

  swipe(180, 80);
  expect(onNavigateChapter).toHaveBeenLastCalledWith(1, 3, 1);
  swipe(80, 180);
  expect(onNavigateChapter).toHaveBeenLastCalledWith(1, 1, 1);
  swipe(180, 80, 120);
  swipe(180, 140);
  expect(onNavigateChapter).toHaveBeenCalledTimes(2);

  rerender(<ChapterView {...props} chapterData={{ ...props.chapterData, chapter: 1 }} />);
  fireEvent.touchStart(screen.getByRole('list'), { touches: [{ clientX: 80, clientY: 0 }] });
  fireEvent.touchEnd(screen.getByRole('list'), { changedTouches: [{ clientX: 180, clientY: 0 }] });
  expect(onNavigateChapter).toHaveBeenCalledTimes(2);
});
