import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PassageNavigator } from '../components/PassageNavigator/PassageNavigator';

describe('본문 선택기', () => {
  it('본문 상단에서 열면 현재 장을 선택하고, 목차 페이지는 책 목록부터 보여준다', () => {
    const props = {
      isOpen: true,
      currentBook: 8,
      currentChapter: 3,
      currentVerse: 1,
      translation: 'kr' as const,
      onSelectPassage: vi.fn(),
      onClose: vi.fn(),
    };
    const { rerender } = render(<PassageNavigator {...props} mode="sheet" />);
    const dialog = screen.getByRole('dialog', { name: '책·장·절 선택' });

    expect(within(dialog).getByRole('tab', { name: '2. 장 (3)' })).toHaveAttribute('aria-selected', 'true');
    expect(within(dialog).getByRole('button', { name: '3' })).toHaveClass('grid-btn-selected');

    rerender(<PassageNavigator {...props} mode="page" />);
    expect(screen.getByRole('tab', { name: /1\. 책/ })).toHaveAttribute('aria-selected', 'true');
  });
});
