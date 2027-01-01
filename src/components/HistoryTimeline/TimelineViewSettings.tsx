import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import type { DedicatedEraChartLayout } from '../../services/historyDataService';
import type { TimelineDisplayMode } from '../../types/history';
import { ChartLegend } from './ChartLegend';

const modes = [
  { mode: 'focus', label: '시대 맞춤' },
  { mode: 'era', label: '차트' },
  { mode: 'vertical', label: '세로 읽기' },
] as const;

interface Props {
  mode: TimelineDisplayMode;
  layout: DedicatedEraChartLayout | null;
  zoomControls: ReactNode;
  scale: string;
  notice: string;
  fullscreen: boolean;
  notes: boolean;
  anchorActive?: boolean;
  onOpen: () => void;
  onMode: (mode: TimelineDisplayMode) => void;
  onLocate: () => void;
  onFullscreen: () => void;
}

export function TimelineViewSettings({
  mode, layout, zoomControls, scale, notice, fullscreen, notes, anchorActive, onOpen, onMode, onLocate, onFullscreen,
}: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<'settings' | 'guide' | null>(null);
  const label = modes.find(item => item.mode === mode)?.label;
  const title = panel === 'guide' ? (layout ? layout.era.nameKo + ' 범례' : '기준 안내') : '보기 설정';

  useLayoutEffect(() => {
    if (!panel) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    closeButton.current?.focus({ preventScroll: true });
  }, [panel]);

  function close() {
    dialog.current?.close();
    setPanel(null);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <button type="button" ref={trigger} className="timeline-view-trigger"
        aria-label={`보기 설정 · ${label}`} aria-haspopup="dialog" aria-controls={id} aria-expanded={!!panel}
        onClick={() => { onOpen(); setPanel('settings'); }}>
        <span><small>보기 설정</small>{label}</span>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m3 6 5 5 5-5" />
        </svg>
      </button>
      <dialog ref={dialog} id={id} className="timeline-settings" aria-labelledby={id + '-title'}
        onCancel={event => { event.preventDefault(); close(); }}
        onClick={event => { if (event.target === event.currentTarget) close(); }}>
        <div>
          <header>
            <strong id={id + '-title'}>{title}</strong>
            <button type="button" ref={closeButton} onClick={close}>닫기</button>
          </header>
          {panel === 'settings' && (
            <div className="timeline-settings-body">
              <div className="timeline-mode-switch-bar" role="group" aria-label="연대표 표시 방식 선택">
                {modes.map(item => (
                  <button type="button" key={item.mode} aria-pressed={mode === item.mode}
                    onClick={() => { close(); onMode(item.mode); }}>
                    {item.label}
                  </button>
                ))}
              </div>
              {layout && (
                <div className="chart-zoom" role="group" aria-label="연대표 배율">
                  {zoomControls}
                </div>
              )}
              {!notes && (mode === 'era' || mode === 'vertical') && (
                <button type="button" aria-pressed={anchorActive} onClick={() => { close(); onLocate(); }}>
                  {anchorActive === undefined ? '현재 위치 복귀' : <>현재 본문 시점 <span>{anchorActive ? '켜짐' : '꺼짐'}</span></>}
                </button>
              )}
              {(notes || mode !== 'focus') && (
                <button type="button" onClick={() => setPanel('guide')}>
                  {layout ? '범례' : '기준 안내'} <span aria-hidden="true">›</span>
                </button>
              )}
              <button type="button" aria-pressed={fullscreen} onClick={() => { close(); onFullscreen(); }}>
                {fullscreen ? '전체화면 종료' : '크게 보기'}
                <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d={fullscreen ? 'M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6' : 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'} />
                </svg>
              </button>
            </div>
          )}
          {panel === 'guide' && (layout
            ? <ChartLegend layout={layout} scale={scale} notice={notice} />
            : <div className="chart-legend-body" tabIndex={0}>{notice}</div>)}
        </div>
      </dialog>
    </>
  );
}
