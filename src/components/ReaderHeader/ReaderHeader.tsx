import { useState } from 'react';
import { getBookMeta, getChapterLabel } from '../../config/books';
import { FONT_SIZE_OPTIONS } from '../../config/siteConfig';
import type { FontSizeLevel, TranslationId } from '../../types/bible';

interface ReaderHeaderProps {
  book: number;
  chapter: number;
  translation: TranslationId;
  fontSize: FontSizeLevel;
  recordsCount: number;
  backLabel?: string | null;
  onBack?: (() => void) | null;
  onGoHome?: () => void;
  onOpenNavigator: () => void;
  onSwitchTranslation: (next: TranslationId) => void;
  onChangeFontSize: (next: FontSizeLevel) => void;
  onOpenCommentary: () => void;
  onOpenSearch: () => void;
  onOpenRecords: () => void;
}

export function ReaderHeader({
  book,
  chapter,
  translation,
  fontSize,
  recordsCount,
  backLabel,
  onBack,
  onGoHome,
  onOpenNavigator,
  onSwitchTranslation,
  onChangeFontSize,
  onOpenCommentary,
  onOpenSearch,
  onOpenRecords,
}: ReaderHeaderProps) {
  const [fontPanelOpen, setFontPanelOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const currentFontMeta = FONT_SIZE_OPTIONS.find((f) => f.level === fontSize) ?? FONT_SIZE_OPTIONS[2];

  return (
    <header className="reader-header" id="reader-sticky-header">
      <div className="reader-header-row">
        <button
          type="button"
          className="reader-icon-btn reader-back-btn"
          onClick={onBack ?? onGoHome}
          aria-label={onBack && backLabel ? `${backLabel}로 돌아가기` : '메인 홈 화면으로 이동'}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="m14.5 5-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <button
          type="button"
          className="passage-trigger-btn"
          onClick={onOpenNavigator}
          aria-label={`현재 본문 ${getChapterLabel(book, chapter, 'kr')}, 책·장·절 이동 열기`}
        >
          <span className="passage-trigger-main">{getChapterLabel(book, chapter, 'kr')}</span>
          <span className="passage-trigger-chevron" aria-hidden="true">⌄</span>
        </button>

        <div className="reader-header-actions">
          <button type="button" className="reader-icon-btn" onClick={onOpenSearch} aria-label="본문 검색 열기">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="10.8" cy="10.8" r="6.3" />
              <path d="m15.5 15.5 4.3 4.3" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            aria-label="더보기"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((prev) => !prev)}
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" />
            </svg>
          </button>
        </div>
      </div>

      {moreOpen ? (
        <div className="reader-more-menu" role="group" aria-label="읽기 메뉴">
          {onBack && onGoHome ? (
            <button type="button" onClick={() => { setMoreOpen(false); onGoHome(); }}>홈</button>
          ) : null}
          <button type="button" aria-label="글자 크기 조절" onClick={() => {
            setMoreOpen(false);
            setFontPanelOpen((prev) => !prev);
          }}>글자 크기</button>
          <button type="button" aria-label={`내 기록 열기${recordsCount > 0 ? ` (${recordsCount}개)` : ''}`}
            onClick={() => { setMoreOpen(false); onOpenRecords(); }}>
            내 기록{recordsCount > 0 ? ` (${recordsCount})` : ''}
          </button>
        </div>
      ) : null}

      <div className="reader-toolbar-row">
        <button type="button" className="toolbar-commentary-btn" onClick={onOpenCommentary}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M12 5.5c-2.4-1.5-5.2-1.7-8-.7v13.5c2.8-1 5.6-.8 8 .7m0-13.5c2.4-1.5 5.2-1.7 8-.7v13.5c-2.8-1-5.6-.8-8 .7m0-13.5V19" strokeLinejoin="round" />
          </svg>
          <span>{getBookMeta(book).nameKo} 이해</span>
          <span aria-hidden="true">›</span>
        </button>

        <div className="translation-toggle" role="group" aria-label="번역본 선택">
          <button
            type="button"
            className={`tr-btn ${translation === 'kr' ? 'tr-btn-active' : ''}`}
            aria-pressed={translation === 'kr'}
            onClick={() => {
              if (translation !== 'kr') onSwitchTranslation('kr');
            }}
          >
            개역개정
          </button>
          <button
            type="button"
            className={`tr-btn ${translation === 'en' ? 'tr-btn-active' : ''}`}
            aria-pressed={translation === 'en'}
            onClick={() => {
              if (translation !== 'en') onSwitchTranslation('en');
            }}
          >
            NIV
          </button>
        </div>
      </div>

      {fontPanelOpen ? (
        <div className="font-size-bar" role="region" aria-label="글자 크기 단계 선택">
          <button
            type="button"
            className="font-step-btn"
            disabled={fontSize <= 1}
            onClick={() => fontSize > 1 && onChangeFontSize((fontSize - 1) as FontSizeLevel)}
            aria-label="글자 작게"
          >
            가-
          </button>
          <div className="font-pills">
            {FONT_SIZE_OPTIONS.map((opt) => (
              <button
                key={opt.level}
                type="button"
                className={`font-pill ${opt.level === fontSize ? 'font-pill-active' : ''}`}
                aria-pressed={opt.level === fontSize}
                onClick={() => onChangeFontSize(opt.level)}
              >
                {opt.level}단계
              </button>
            ))}
          </div>
          <button
            type="button"
            className="font-step-btn"
            disabled={fontSize >= 5}
            onClick={() => fontSize < 5 && onChangeFontSize((fontSize + 1) as FontSizeLevel)}
            aria-label="글자 크게"
          >
            가+
          </button>
          <span className="font-current-label">{currentFontMeta.label}</span>
        </div>
      ) : null}
    </header>
  );
}
