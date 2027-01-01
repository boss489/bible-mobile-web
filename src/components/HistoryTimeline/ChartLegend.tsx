import type { DedicatedEraChartLayout } from '../../services/historyDataService';
import { trackInk } from './chartAtlas';

export const jesusEventGuide = '~가 붙은 사건은 추정 범위의 첫해에 표시합니다. 같은 해의 점은 왼쪽부터 사건 순서로 읽습니다. 점 사이의 간격은 실제 시간 차이를 뜻하지 않습니다. 사건을 선택하면 추정 범위를 볼 수 있습니다.';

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
  const { era } = layout;
  return (
    <div className="chart-legend-body" tabIndex={0}>
      <strong>{scale}</strong>
      <p><ScaleExplanation layout={layout} /></p>
      <div className="chart-symbols">
        <span>◆ 주요 본문과 연결된 사건</span><span>● 사건</span>
        {era.id !== 'primeval' && <span>━ {era.id === 'patriarchs' ? '생애' : era.datePrecision === 'undetermined' ? '활동' : '기간'}</span>}
        {era.datePrecision !== 'undetermined' && <>
          <span>┄ 추정 연대</span><span>{era.id === 'jesus_life' ? '~ 발생 시기 추정' : '▨ 가능한 시기'}</span><span>⋯ 성경 밖의 역사</span>
        </>}
        {layout.scaleBreaks.length > 0 && <span>≈ 축척 전환점</span>}
      </div>
      <div className="atlas-key">
        {layout.tracks.map(row =>
          <span key={row.key} style={{ borderColor: trackInk(row.key) }}>{row.labelKo}</span>)}
      </div>
      {era.id === 'exile' && <p>연보라색 바탕은 포로기 앞뒤의 배경입니다.</p>}
      {era.id === 'jesus_life' && <p>{jesusEventGuide}</p>}
      <p>{notice}</p>
    </div>
  );
}
