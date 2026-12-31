import { useLayoutEffect, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import type { DedicatedEraChartLayout, PackedEraTimelineItem } from '../../services/historyDataService';
import { chartFocus, overviewExtent } from './chartAtlas';

export interface OverviewControls {
  left: ReactNode;
  right: ReactNode;
  scope: ReactNode;
  scale: string;
}

interface Props {
  controls?: OverviewControls;
  layout: DedicatedEraChartLayout;
  viewport: RefObject<HTMLDivElement | null>;
  selected?: PackedEraTimelineItem;
  onLocate: (id: string) => void;
  comparisonYear?: number;
  actsOnly: boolean;
}

export function AtlasOverview({ controls, layout, viewport, selected, onLocate, comparisonYear, actsOnly }: Props) {
  const [extent, setExtent] = useState(() => overviewExtent(0, 0, layout.canvasWidth));
  const trackedItem = controls && selected ? selected.item.id : null;
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    // Keep a cropped "BC 605" from reading as "605" behind the fixed row heading.
    const labels = Array.from(el.querySelectorAll<SVGTextElement>('.timeline-ruler-svg .atlas-tick-label'))
      .map(node => ({ node, box: node.getBBox?.() }));
    const corner = el.querySelector('.timeline-corner-cell');
    const target = trackedItem ? el.querySelector<HTMLElement>(`[data-item-id="${trackedItem}"]`) : null;
    let wasVisible = false;
    let lastWidth = el.clientWidth;
    let lastHeight = el.clientHeight;
    const update = () => {
      const col = corner?.clientWidth ?? 0;
      if (target && corner && lastWidth === el.clientWidth && lastHeight === el.clientHeight) {
        const box = target.getBoundingClientRect();
        const axis = corner.getBoundingClientRect();
        wasVisible = box.right > axis.right && box.left < axis.left + lastWidth &&
          box.bottom > axis.bottom && box.top < axis.top + lastHeight;
      }
      const width = el.clientWidth - col;
      const next = overviewExtent(el.scrollLeft, width, el.scrollWidth - col);
      for (const { node, box } of labels) {
        if (!box) continue;
        const clipped = box.x < next.left || box.x + box.width > next.left + next.width;
        const visibility = clipped ? 'hidden' : 'visible';
        if (node.style.visibility !== visibility) node.style.visibility = visibility;
      }
      setExtent(prev => prev.left === next.left && prev.width === next.width && prev.max === next.max ? prev : next);
    };
    update();
    // On rotation keep a previously visible selection in view, but respect a deliberate pan away.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      if (wasVisible && trackedItem && (el.clientWidth < lastWidth || el.clientHeight < lastHeight)) {
        onLocate(trackedItem);
      }
      lastWidth = el.clientWidth;
      lastHeight = el.clientHeight;
      update();
    });
    observer?.observe(el);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      el.removeEventListener('scroll', update);
      observer?.disconnect();
    };
  }, [layout, viewport, trackedItem, onLocate]);

  const total = extent.width + extent.max || layout.canvasWidth;
  const middle = extent.left + extent.width / 2;
  const nearest = layout.ticks.reduce((best, tick) =>
    Math.abs(tick.x - middle) < Math.abs(best.x - middle) ? tick : best, layout.ticks[0]);
  const { era } = layout;
  const period = actsOnly ? 'AD 30–62년경' : era.id === 'exodus' ? '여정 순서 · 광야 약 40년' : era.displayPeriodKo;
  const label = selected ? chartFocus(layout, selected).label
    : comparisonYear != null ? `BC ${-comparisonYear}년경` : period;
  const caption = <>
    <strong>{selected ? selected.displayLabel.replace(' (시기 미상)', '') : actsOnly ? '사도행전' : era.nameKo}</strong>
    <span>{label}</span>
  </>;
  return (
    <div className="atlas-overview">
      {selected ? (
        <button type="button" className="atlas-caption" onClick={() => onLocate(selected.item.id)}
          aria-label={`${selected.displayLabel} · ${label} 위치로 이동`}>
          {caption}
        </button>
      ) : <div className="atlas-caption">{caption}</div>}
      {controls && <span className="chart-scale">{controls.scale}</span>}
      {controls?.scope}
      {controls?.left}
      <div className="atlas-mini" style={{ '--view-width': (100 * extent.width / total) + '%' } as CSSProperties}>
        <svg viewBox={`0 0 ${total} 24`} preserveAspectRatio="none" aria-hidden="true">
          {layout.tracks.map((row, i) => (
            <g key={row.key} transform={`translate(0 ${(i + 0.5) * 24 / layout.tracks.length})`}>
              {row.items.map(entry => <line key={entry.item.id}
                x1={entry.barX} x2={entry.barX + entry.barWidth} y1="0" y2="0"
                strokeDasharray={entry.item.periodScale === 'uncertainty_window' ? '5 4' : undefined}
                stroke={entry === selected ? '#ffcf78' : '#bcd7cb'} strokeWidth={entry === selected ? 4 : 2} />)}
            </g>
          ))}
        </svg>
        <span className="atlas-window" style={{left: (100 * extent.left / total) + '%'}} />
        <input type="range" min={0} max={extent.max} value={extent.left} disabled={!extent.max}
          step={1} aria-label="연대표 가로 위치" aria-valuetext={extent.max ? `가까운 눈금 · ${nearest?.label ?? era.nameKo}` : '전체 범위'}
          onChange={e => {
            if (viewport.current) viewport.current.scrollLeft = e.target.valueAsNumber;
          }} />
      </div>
      {controls?.right}
    </div>
  );
}
