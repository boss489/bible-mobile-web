import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ChapterView } from '../components/ChapterView/ChapterView';

function makeProps() {
  return {
    chapterData: { book: 1, chapter: 1, translation: 'kr' as const, verses: [{ verse: 1, text: '태초에 하나님이 천지를 창조하시니라' }, { verse: 2, text: '깊음 위에 흑암이 있고 깊음이 있었다' }], missingVerses: [] },
    loading: false, error: null, fontSize: 2 as const, highlightedVerse: null, selectedVerse: null,
    verseNotice: null, returnOrigin: null, recordIds: new Set<string>(), isChapterExplanationOpen: false,
    onChapterExplanationOpenChange: vi.fn(), onDismissNotice: vi.fn(), onSelectVerse: vi.fn(),
    onToggleRecord: vi.fn(), onAddUnderlines: vi.fn(), onNavigateChapter: vi.fn(), onReturnToOrigin: vi.fn(),
    readingFacts: [
      { verse: 2, term: '깊음', text: '깊은 물을 가리킵니다.', sourceUrl: 'https://example.com/deep' },
      { verse: 1, term: '천지', text: '하늘과 땅을 함께 이르는 표현입니다.', sourceUrl: 'https://example.com/heavens' },
      { verse: 1, term: '태초', text: '창조 이야기의 시작을 알립니다.', sourceUrl: 'https://example.com/beginning' },
    ],
  };
}

it('본문 순서로 각주 번호를 표시하고 선택한 설명과 출처만 팝업에서 연다', async () => {
  const props = makeProps();
  const user = userEvent.setup();
  render(<ChapterView {...props} />);
  const rows = screen.getAllByRole('listitem');
  const first = within(rows[0]).getByRole('button', { name: '1절 각주 2: 천지' });
  expect(first).toHaveTextContent('[2]');
  expect(rows[0].querySelector('.verse-text')?.textContent).toBe('태초[1]에 하나님이 천지[2]를 창조하시니라');
  expect(rows[1].querySelector('.verse-text')?.textContent).toBe('깊음[3] 위에 흑암이 있고 깊음이 있었다');
  expect(first.closest('[role=button]')).toBeNull();
  expect(within(rows[0]).getByRole('button', { name: '1절 각주 1: 태초' })).toHaveTextContent('[1]');
  expect(within(rows[1]).getByRole('button', { name: '2절 각주 3: 깊음' })).toHaveTextContent('[3]');
  expect(screen.queryByText(props.readingFacts[1].text)).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  await user.click(first);
  const dialog = screen.getByRole('dialog', { name: '천지' });
  expect(dialog).toHaveTextContent(props.readingFacts[1].text);
  expect(dialog).toHaveTextContent('창세기 1:1');
  expect(within(dialog).getByRole('link', { name: '천지 설명 출처' })).toHaveAttribute('href', 'https://example.com/heavens');
  expect(props.onSelectVerse).not.toHaveBeenCalled();
  expect(document.body.style.position).toBe('fixed');
  expect(screen.getByRole('button', { name: '각주 닫기' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: '각주 닫기' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(first).toHaveFocus();
  expect(document.body.style.position).toBe('');

  await user.click(screen.getByRole('button', { name: '1절 각주 1: 태초' }));
  expect(screen.getByRole('dialog', { name: '태초' })).toHaveTextContent(props.readingFacts[2].text);
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { bubbles: false, cancelable: true }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  await user.click(first);
  fireEvent.click(screen.getByRole('dialog'));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '1절 선택' }));
  expect(props.onSelectVerse).toHaveBeenCalledWith(1);
  await user.keyboard(' ');
  expect(props.onSelectVerse).toHaveBeenLastCalledWith(null);
  await user.keyboard('{Enter}');
  expect(props.onSelectVerse).toHaveBeenLastCalledWith(1);
});

it('장·권·번역 전환 시 팝업을 닫고 영어 본문에는 각주를 표시하지 않는다', async () => {
  const props = makeProps();
  const user = userEvent.setup();
  const { rerender } = render(<ChapterView {...props} />);
  for (const chapterData of [
    { ...props.chapterData, chapter: 2 },
    { ...props.chapterData, book: 2 },
    { ...props.chapterData, translation: 'en' as const },
  ]) {
    rerender(<ChapterView {...props} />);
    await user.click(screen.getByRole('button', { name: '1절 각주 2: 천지' }));
    rerender(<ChapterView {...props} chapterData={chapterData} readingFacts={undefined} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /각주/ })).not.toBeInTheDocument();
  }
  rerender(<ChapterView {...props} chapterData={{ ...props.chapterData, translation: 'en' }} />);
  expect(screen.queryByRole('button', { name: /각주/ })).not.toBeInTheDocument();
  rerender(<ChapterView {...props} chapterData={{ ...props.chapterData, chapter: 2 }} readingFacts={[props.readingFacts[0]]} />);
  expect(screen.getByRole('button', { name: '2절 각주 1: 깊음' })).toHaveTextContent('[1]');
});

it('생략된 절과 없는 절의 각주는 건너뛰고 번호를 연속으로 매긴다', () => {
  const props = makeProps();
  render(<ChapterView {...props} chapterData={{ ...props.chapterData, verses: [
    { verse: 1, text: '(없음)', isOmitted: true }, { verse: 2, text: '깊음 위에 흑암이 있고 깊음이 있었다' },
  ] }} readingFacts={[...props.readingFacts,
    { verse: 9, term: '다른 절', text: '설명', sourceUrl: 'https://example.com/other' },
  ]} />);
  expect(screen.getByRole('button', { name: '2절 각주 1: 깊음' })).toHaveTextContent('[1]');
  expect(screen.getAllByRole('button', { name: /각주/ })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: '1절 선택' }));
  fireEvent.keyDown(screen.getByRole('button', { name: '1절 선택' }), { key: 'Enter' });
  expect(props.onSelectVerse).not.toHaveBeenCalled();
});

it('설명 제목과 다른 본문 표현을 지정하면 그 뒤에 연결하고 없는 표현은 절 끝에 붙이지 않는다', () => {
  const props = makeProps();
  const { container } = render(<ChapterView {...props} readingFacts={[
    { ...props.readingFacts[1], term: '하늘과 땅', anchor: '천지' },
    { ...props.readingFacts[2], term: '본문에 없는 말' },
  ]} />);
  const text = container.querySelector('#verse-1 .verse-text')!;
  expect(text.textContent).toBe('태초에 하나님이 천지[1]를 창조하시니라');
  expect(within(text as HTMLElement).getByRole('button', { name: '1절 각주 1: 하늘과 땅' })).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /각주/ })).toHaveLength(1);
});
