import { useEffect, useMemo, useState } from 'react';
import { getBookMeta, getChapterLabel, getTranslationLabel } from '../../config/books';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { loadChapterData } from '../../services/dataLoader';
import type {
  BookOverview,
  ChapterCommentary,
  ScriptureRef,
  TranslationId,
  VerseItem,
} from '../../types/bible';
import { getBookMaps } from '../../config/passageMaps';
import { PassageMap } from './PassageMap';

type CommentaryTabKey = 'bookOverview';

interface CommentarySheetProps {
  isOpen: boolean;
  inline?: boolean;
  book: number;
  chapter: number;
  translation: TranslationId;
  chapterCommentary: ChapterCommentary | null;
  bookOverview: BookOverview | null;
  onReadFullRelatedChapter: (ref: ScriptureRef) => void;
  onClose: () => void;
}

interface PreviewState {
  ref: ScriptureRef;
  loading: boolean;
  verses: VerseItem[];
  error: string | null;
}

export function CommentarySheet({
  isOpen,
  inline = false,
  book,
  chapter,
  translation,
  chapterCommentary,
  bookOverview,
  onReadFullRelatedChapter,
  onClose,
}: CommentarySheetProps) {
  useBodyScrollLock(isOpen && !inline);

  const bookMaps = useMemo(() => getBookMaps(book), [book]);
  const [openMapUrl, setOpenMapUrl] = useState<string | null>(null);

  const availableTabs = useMemo(() => {
    const tabs: { key: CommentaryTabKey; label: string }[] = [];
    if (inline) return tabs;
    if (bookOverview?.reviewed) {
      tabs.push({ key: 'bookOverview', label: `${getBookMeta(book).nameKo} 개관` });
    }
    return tabs;
  }, [bookOverview, book, inline]);

  const [activeTab, setActiveTab] = useState<CommentaryTabKey>('bookOverview');
  const [preview, setPreview] = useState<PreviewState | null>(null);

  useEffect(() => {
    setOpenMapUrl(null);
  }, [book, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setPreview(null);
      return;
    }
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.key === activeTab)) {
      setActiveTab(availableTabs[0].key);
    }
  }, [isOpen, availableTabs, activeTab]);

  useEffect(() => {
    if (isOpen && availableTabs.length > 0) {
      setActiveTab(availableTabs[0].key);
      setPreview(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, chapter, isOpen]);

  const handleOpenPreview = (ref: ScriptureRef) => {
    setPreview({ ref, loading: true, verses: [], error: null });
    loadChapterData(translation, ref.book, ref.chapter)
      .then((chData) => {
        const end = ref.verseEnd ?? ref.verseStart;
        const matched = chData.verses.filter((v) => v.verse >= ref.verseStart && v.verse <= end);
        setPreview({
          ref,
          loading: false,
          verses: matched.length > 0 ? matched : chData.verses.slice(0, 2),
          error: null,
        });
      })
      .catch(() => {
        setPreview({
          ref,
          loading: false,
          verses: [],
          error: '구절 미리보기를 불러오지 못했습니다.',
        });
      });
  };

  if (!isOpen) return null;

  const summaryContent = chapterCommentary?.summary?.reviewed ? (
    <article className="commentary-section">
      <div className="comm-card">
        <span className="comm-tag comm-tag-neutral">장별 흐름</span>
        <p className="comm-body-text">{chapterCommentary.summary.flow}</p>
      </div>

      <div className="comm-card">
        <span className="comm-tag comm-tag-fact">본문 명시 사실</span>
        <p className="comm-body-text">{chapterCommentary.summary.statedFacts}</p>
      </div>

      <div className="comm-card">
        <span className="comm-tag comm-tag-interp">해설 및 신학적 의미</span>
        <p className="comm-body-text">{chapterCommentary.summary.interpretations}</p>
      </div>

      <footer className="comm-sources-box">
        <strong>근거 장절 및 참고자료:</strong> {chapterCommentary.summary.sources.join(' · ')}
      </footer>
    </article>
  ) : null;

  return (
    <div
      className={inline ? 'chapter-commentary-inline' : 'layer-backdrop'}
      role={inline ? 'region' : 'dialog'}
      aria-modal={inline ? undefined : true}
      aria-label={inline ? `${getChapterLabel(book, chapter, 'kr')} 해설` : `${getBookMeta(book).nameKo} 이해`}
    >
      <div className={inline ? undefined : 'layer-sheet commentary-layer-sheet'}>
        {!inline ? <div className="layer-header">
          <div>
            <h2 className="layer-title">{getBookMeta(book).nameKo} 이해</h2>
            <p className="layer-subtitle">책 개관과 시대 배경</p>
          </div>
          <button type="button" className="layer-close-btn" onClick={onClose} aria-label="해설 팝업 닫기">
            닫기
          </button>
        </div> : null}

        {availableTabs.length === 0 && !summaryContent ? (
          <div className="layer-scroll-body">
            <p className="empty-state-msg">현재 해설 자료가 없습니다.</p>
          </div>
        ) : (
          <>
            {inline ? summaryContent : null}
            {availableTabs.length > 0 ? <div className="commentary-tabs" role="tablist" aria-label="해설 항목">
              {availableTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.key}
                  className={`commentary-tab-btn ${
                    activeTab === tab.key ? 'commentary-tab-active' : ''
                  }`}
                  onClick={() => {
                    setActiveTab(tab.key);
                    setPreview(null);
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div> : null}

            {availableTabs.length > 0 || preview ? <div className="layer-scroll-body commentary-scroll-body">
              {/* 구절 미리보기 카드 (이어서 읽기 위치를 절대 갱신하지 않음) */}
              {preview ? (
                <section className="related-preview-box" aria-live="polite">
                  <div className="related-preview-header">
                    <strong>
                      구절 미리보기 · {preview.ref.label} ({getTranslationLabel(translation)})
                    </strong>
                    <button
                      type="button"
                      className="preview-close-btn"
                      onClick={() => setPreview(null)}
                    >
                      접기
                    </button>
                  </div>
                  {preview.loading ? (
                    <p className="preview-loading">본문을 불러오는 중...</p>
                  ) : preview.error ? (
                    <p className="preview-error">{preview.error}</p>
                  ) : (
                    <div className="preview-verses">
                      {preview.verses.map((v) => (
                        <p key={v.verse} className="preview-verse-line">
                          <span className="preview-verse-num">{v.verse}</span> {v.text}
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="related-preview-footer">
                    <span className="preview-hint">미리보기 중에는 이어서 읽기 위치가 바뀌지 않습니다.</span>
                    <button
                      type="button"
                      className="read-full-chapter-btn"
                      onClick={() => onReadFullRelatedChapter(preview.ref)}
                    >
                      해당 장 전체 읽기 →
                    </button>
                  </div>
                </section>
              ) : null}

              {activeTab === 'bookOverview' && bookOverview ? (
                <article className="commentary-section">
                  <div className="comm-card">
                    <span className="comm-tag comm-tag-fact">권 전체 구성</span>
                    <p className="comm-body-text">{bookOverview.statedFacts}</p>
                  </div>

                  <div className="comm-card">
                    <span className="comm-tag comm-tag-interp">핵심 메시지와 신학적 의미</span>
                    <p className="comm-body-text">{bookOverview.interpretations}</p>
                  </div>

                  <div className="comm-card">
                    <span className="comm-tag comm-tag-neutral">시대 배경</span>
                    <p className="comm-body-text">{bookOverview.eraBackground}</p>
                  </div>

                  <div className="comm-card comm-card-views">
                    <span className="comm-tag comm-tag-views">연대 및 학계 견해 안내</span>
                    <p className="comm-body-text">{bookOverview.chronology}</p>
                  </div>

                  {!inline && bookMaps.length > 0 ? (
                    <section className="comm-card" aria-label="관련 지도">
                      <h3 className="comm-sub-heading">관련 지도</h3>
                      {bookMaps.map(({ map, chapterStart, chapterEnd }) => (
                        <div className="book-map-entry" key={map.imageUrl}>
                          <button
                            type="button"
                            className="inline-preview-btn"
                            aria-expanded={openMapUrl === map.imageUrl}
                            aria-controls={`book-map-${book}-${chapterStart}-${chapterEnd}`}
                            onClick={() => setOpenMapUrl(openMapUrl === map.imageUrl ? null : map.imageUrl)}
                          >
                            {chapterStart === chapterEnd ? chapterStart : `${chapterStart}~${chapterEnd}`}장 지도 보기 · {map.title}
                          </button>
                          {openMapUrl === map.imageUrl ? (
                            <div id={`book-map-${book}-${chapterStart}-${chapterEnd}`}>
                              <PassageMap map={map} />
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </section>
                  ) : null}

                  <div className="comm-card">
                    <div className="comm-ref-row">
                      <strong>대표 핵심 구절 · {bookOverview.keyVerse.label}</strong>
                      <button
                        type="button"
                        className="inline-preview-btn"
                        onClick={() => handleOpenPreview(bookOverview.keyVerse)}
                      >
                        구절 미리보기
                      </button>
                    </div>
                    <p className="comm-body-text">{bookOverview.keyVerse.reason}</p>
                    <div className="related-btn-group">
                      <button
                        type="button"
                        className="read-full-chapter-btn"
                        onClick={() => onReadFullRelatedChapter(bookOverview.keyVerse)}
                      >
                        해당 장 전체 읽기
                      </button>
                    </div>
                  </div>

                  <footer className="comm-sources-box">
                    <strong>근거 장절 및 참고자료:</strong> {bookOverview.sources.join(' · ')}
                  </footer>
                </article>
              ) : null}
            </div> : null}
          </>
        )}
      </div>
    </div>
  );
}
