import { useId, useRef, useState } from 'react';
import type { DedicatedEraChartLayout } from '../../services/historyDataService';
import { trackInk } from './chartAtlas';

export function ScaleExplanation({ layout }: { layout: DedicatedEraChartLayout }) {
  switch (layout.era.id) {
    case 'jesus_life':
      return <>성장기인 BC 2–AD 24년과 AD 31년 이후는 압축했습니다. AD 27–30년 공생애의 1년 간격은 주변 기본 구간보다 5배 넓습니다.</>;
    case 'patriarchs':
      return <>아브라함 출생을 기준으로 한 상대 연대입니다. 막대는 생애, 원은 주요 사건을 나타냅니다.</>;
    case 'exodus':
      return <>광야 구간을 압축해 여정 순서로 표시했습니다. 구간 폭은 실제 연수와 비례하지 않습니다. 인물 막대는 이 여정에서의 활동을 나타냅니다.</>;
    case 'conquest_judges':
      return <>사사기 본문 순서로 표시했습니다. 막대 길이는 실제 연수와 비례하지 않습니다.</>;
    default:
      return null;
  }
}

interface Props {
  layout: DedicatedEraChartLayout;
  scale: string;
  notice: string;
}

export function ChartLegend({ layout, scale, notice }: Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const { era } = layout;
  return (
    <>
      <button type="button" className="timeline-info-toggle-btn" aria-haspopup="dialog"
        aria-controls={id} aria-expanded={open} onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}>범례</button>
      <dialog ref={dialog} id={id} className="chart-legend" aria-labelledby={id + '-title'}
        onClose={() => setOpen(false)}
        onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div>
          <header>
            <strong id={id + '-title'}>{era.nameKo} 범례</strong>
            <button type="button" onClick={() => dialog.current?.close()}>닫기</button>
          </header>
          {open && <div className="chart-legend-body" tabIndex={0}>
            <strong>{scale}</strong>
            <p><ScaleExplanation layout={layout} /></p>
            <div className="chart-symbols">
              <span>◆ 주요 본문과 연결된 사건</span><span>● 사건</span>
              {era.id !== 'primeval' && <span>━ {era.id === 'patriarchs' ? '생애' : era.datePrecision === 'undetermined' ? '활동' : '기간'}</span>}
              {era.datePrecision !== 'undetermined' && <>
                <span>┄ 추정 연대</span><span>▨ 가능한 시기</span><span>⋯ 성경 밖의 역사</span>
              </>}
              {layout.scaleBreaks.length > 0 && <span>≈ 축척 전환점</span>}
            </div>
            <div className="atlas-key">
              {layout.tracks.map(row =>
                <span key={row.key} style={{ borderColor: trackInk(row.key) }}>{row.labelKo}</span>)}
            </div>
            {era.id === 'exile' && <p>연보라색 바탕은 포로기 앞뒤의 배경입니다.</p>}
            {era.id === 'jesus_life' && <p>공생애의 연도와 사건 순서는 추정이며 수난 연대에는 AD 30년설과 33년설이 있습니다.</p>}
            <p>{notice}</p>
          </div>}
        </div>
      </dialog>
    </>
  );
}
