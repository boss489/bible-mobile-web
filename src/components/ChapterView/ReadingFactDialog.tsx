import { useEffect, useRef } from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { ReadingFact } from '../../types/bible';

export function ReadingFactDialog({ fact, number, verseLabel, onClose }: {
  fact: ReadingFact;
  number: number;
  verseLabel: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useBodyScrollLock(true);

  useEffect(() => {
    const trigger = document.activeElement;
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="reading-fact-dialog"
      aria-labelledby="reading-fact-title"
      aria-describedby="reading-fact-text"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="layer-sheet reading-fact-sheet">
        <div className="layer-header">
          <div>
            <h2 id="reading-fact-title" className="layer-title">{fact.term}</h2>
            <p className="layer-subtitle">{verseLabel} · [{number}]</p>
          </div>
          <button type="button" className="layer-close-btn" onClick={onClose} aria-label="각주 닫기">닫기</button>
        </div>
        <div className="layer-scroll-body">
          <p id="reading-fact-text">{fact.text}</p>
          <a href={fact.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`${fact.term} 설명 출처`}>출처</a>
        </div>
      </div>
    </dialog>
  );
}
