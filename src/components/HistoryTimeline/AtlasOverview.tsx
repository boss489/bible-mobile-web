import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';
import type { DedicatedEraChartLayout, PackedEraTimelineItem } from '../../services/historyDataService';
import { chartFocus, overviewExtent } from './chartAtlas';

interface Props {
  layout: DedicatedEraChartLayout;
  viewport: RefObject<HTMLDivElement | null>;
  selected?: PackedEraTimelineItem;
  onLocate: (id: string) => void;
  comparisonYear?: number;
  actsOnly: boolean;
}

export function AtlasOverview({ layout, viewport, selected, onLocate, comparisonYear, actsOnly }: Props) {
  const [extent, setExtent] = useState(() => overviewExtent(0, 0, layout.canvasWidth));
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    // Keep a cropped "BC 605" from reading as "605" behind the fixed row heading.
    const labels = Array.from(el.querySelectorAll<SVGTextElement>('.timeline-ruler-svg .atlas-tick-label'))
      .map(node => ({ node, box: node.getBBox?.() }));
    const update = () => {
      const col = el.querySelector('.timeline-corner-cell')?.clientWidth ?? 0;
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
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(el);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      el.removeEventListener('scroll', update);
      observer?.disconnect();
    };
  }, [layout, viewport]);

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
    </div>
  );
}
