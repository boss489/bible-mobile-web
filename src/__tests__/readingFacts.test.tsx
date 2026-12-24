import { render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ChapterView } from '../components/ChapterView/ChapterView';

it('절마다 여러 설명과 출처를 표시하고 영어 본문과 다음 장에 섞이지 않는다', () => {
  const props = {
    chapterData: { book: 1, chapter: 1, translation: 'kr' as const, verses: [{ verse: 1, text: '첫 절' }, { verse: 2, text: '둘째 절' }], missingVerses: [] },
    loading: false, error: null, fontSize: 2 as const, highlightedVerse: null, selectedVerse: null,
    verseNotice: null, returnOrigin: null, recordIds: new Set<string>(), isChapterExplanationOpen: false,
    onChapterExplanationOpenChange: vi.fn(), onDismissNotice: vi.fn(), onSelectVerse: vi.fn(),
    onToggleRecord: vi.fn(), onAddUnderlines: vi.fn(), onNavigateChapter: vi.fn(), onReturnToOrigin: vi.fn(),
    readingFacts: [
      { verse: 1, term: '천지', text: '하늘과 땅을 함께 이르는 표현입니다.', sourceUrl: 'https://example.com/heavens' },
      { verse: 1, term: '태초', text: '창조 이야기의 시작을 알립니다.', sourceUrl: 'https://example.com/beginning' },
      { verse: 2, term: '깊음', text: '깊은 물을 가리킵니다.', sourceUrl: 'https://example.com/deep' },
    ],
  };
  const { rerender } = render(<ChapterView {...props} />);
  const rows = screen.getAllByRole('listitem');
  expect(within(rows[0]).getByLabelText('천지 설명')).toHaveTextContent('하늘과 땅을 함께 이르는 표현입니다.');
  expect(within(rows[0]).getByLabelText('태초 설명')).toBeInTheDocument();
  expect(within(rows[0]).queryByLabelText('깊음 설명')).not.toBeInTheDocument();
  expect(within(rows[1]).getByLabelText('깊음 설명')).toBeInTheDocument();
  expect(within(rows[0]).getByRole('link', { name: '천지 설명 출처' })).toHaveAttribute('href', 'https://example.com/heavens');
  expect(within(rows[0]).getByRole('button')).not.toHaveTextContent('하늘과 땅을 함께');

  rerender(<ChapterView {...props} chapterData={{ ...props.chapterData, translation: 'en' }} />);
  expect(screen.queryByLabelText('천지 설명')).not.toBeInTheDocument();
  rerender(<ChapterView {...props} chapterData={{ ...props.chapterData, chapter: 2 }} readingFacts={undefined} />);
  expect(screen.queryByLabelText('천지 설명')).not.toBeInTheDocument();
});
