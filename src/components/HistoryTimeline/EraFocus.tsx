import { useMemo, type ReactNode, type RefObject } from 'react';
import type { BibleMapMeta, TranslationId } from '../../types/bible';
import type { BibleHistoryDataset, HistoryPassageLink, TimelineEra, TimelineItem } from '../../types/history';
import { canonicalIdToScriptureRef } from '../../utils/verseId';
import { activeAt, companionIds, comparisonRows, designs, episodeLinks, focusGroups, sceneLabels } from '../../services/eraFocus';
import { ERA_CUSTOM_TRACKS, PATRIARCH_CHRONOLOGY } from '../../services/historyDataService';
import { BibleMapSvg } from '../CommentarySheet/BibleMapSvg';

interface Props {
  dataset: BibleHistoryDataset;
  era: TimelineEra;
  translation: TranslationId;
  map?: BibleMapMeta;
  group?: string;
  year?: number;
  selectedId?: string;
  viewport: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  onChange: (group: string, year?: number) => void;
  onItem: (item: TimelineItem) => void;
  onPassage: (link: HistoryPassageLink) => void;
  onPassion: () => void;
  onExile: () => void;
  backgroundLink: ReactNode;
}

export function EraFocus({ dataset, era, translation, map, group, year, selectedId, viewport,
  onChange, onItem, onPassage, onPassion, onExile, backgroundLink, onScroll }: Props) {
  const { id } = era;
  const { template, heading, axis } = designs[id];
  const subtitle = id === 'exodus' ? '여정 순서'
    : id === 'conquest_judges' ? '본문 순서 · 연대 미상'
    : id === 'intertestamental' ? '외부 역사'
    : era.datePrecision === 'undetermined' ? axis : era.displayPeriodKo;
  const groups = useMemo(() => focusGroups(dataset, era), [dataset, era]);
  const chosen = dataset.items.find(i => i.id === selectedId && i.eraIds.includes(id));
  const current = groups.find(g => g.label === group) ??
    groups.find(g => g.year == null && g.items.some(i => i.id === selectedId)) ??
    groups[id === 'divided_kingdom' ? 2 : 0];
  const lifeSpan = template === 'family'
    ? Math.max(...groups.map(g => PATRIARCH_CHRONOLOGY[g.items[0].id].end)) : 1;
  const selectedTime = chosen && current.year != null && !activeAt(chosen, current.year) ? chosen.startYear : null;
  const time = current.year == null ? undefined : Math.max(era.startYear!, Math.min(era.endYear!,
    year ?? selectedTime ?? current.year));
  const monarchs = template === 'reigns' && time != null;
  const events = monarchs ? current.items.filter(i => activeAt(i, time)) : current.items;
  const next = groups[groups.indexOf(current) + 1];
  const journey = id === 'early_church' && current.stops;
  const tracks = ERA_CUSTOM_TRACKS[id];
  const peers = monarchs ? comparisonRows(dataset, era, time) : null;
  const readings = [...(peers?.values() ?? [])].flat()
    .filter(i => i.id === 'item-amos' || i.id === 'item-hosea')
    .map(i => i.passages[0]);
  const stops = map?.stops.filter(s => current.stops?.includes(s.id)) ?? [];

  function linkFor(verseId: string): HistoryPassageLink {
    return { verseId, titleKo: '', roleKo: '', labelKo: canonicalIdToScriptureRef(verseId)!.label,
      labelEn: canonicalIdToScriptureRef(verseId, 'en')!.label };
  }

  function passage(link: HistoryPassageLink) {
    return <button key={link.verseId} type="button" className="ef-ref" onClick={() => onPassage(link)}>
      {translation === 'kr' ? link.labelKo : link.labelEn} <span aria-hidden="true">↗</span>
    </button>;
  }

  function itemButton(item: TimelineItem) {
    return <button type="button" key={item.id} className="ef-item" data-item-id={item.id}
      aria-pressed={item.id === selectedId} onClick={() => onItem(item)}>{item.nameKo}</button>;
  }

  function card(item: TimelineItem) {
    const links = [...episodeLinks(dataset, item), ...(companionIds[item.id] ?? []).map(linkFor)];
    const letter = item.recordType === 'epistle_background';
    const relative = era.datePrecision === 'undetermined';
    const period = id === 'jesus_life' ? item.displayPeriodKo.split(' (')[0] : item.displayPeriodKo;
    const location = id === 'exile' && ['event-first-deportation','event-second-deportation'].includes(item.id)
      ? '유다 → 바벨론' : item.id === 'item-jerusalem-fall' ? '예루살렘' : '';
    return (
      <li key={item.id} className="ef-event" data-item-id={item.id} aria-current={item.id === selectedId || undefined}>
        <button type="button" className="ef-open" onClick={() => onItem(item)}>
          <span>
            {relative && sceneLabels[item.id] && <small>{sceneLabels[item.id]}</small>}
            {!relative && <small>
              {id === 'intertestamental' && <span className="ef-tag">{item.recordType === 'external_history' ? '외부 역사' : '성경 배경'}</span>}
              {location && location + ' · '}{letter && '집필 시기 · '}{period}</small>}
            <b>{id === 'exile' ? item.nameKo : item.shortLabelKo ?? item.nameKo}</b>
          </span><span aria-hidden="true">›</span>
        </button>
        {(journey || id === 'intertestamental' || item.id === 'event-amos-justice') &&
          <p>{item.id === 'event-amos-justice' ? '아모스 1장 첫 절에는 유다 왕 웃시야와 이스라엘 왕 여로보암이 함께 나옵니다.' : item.summaryKo}</p>}
        {item.id === 'external-seleucid' && <p>유대에서는 이 기간 중 마카비 항쟁이 일어나 하스몬 왕조가 자치를 시작했습니다.</p>}
        {item.id === 'epistle-46' && <p>수신지 고린도 · 집필지 에베소</p>}
        {links.length > 0 && <div className="ef-links">{links.map(passage)}</div>}
      </li>
    );
  }

  const people = events.filter(i => i.category !== 'event');
  const related = template === 'stages' || template === 'family';
  const trackRow = (track: typeof tracks[number]) => {
    const entries = peers?.get(track.labelKo);
    if (!entries) return null;
    const row = <div className="ef-peer-row"><b>{track.labelKo}</b><div>{entries.map(itemButton)}</div></div>;
    return track.key === 'dk_polities'
      ? <details key={track.key}><summary>주변 왕국과 통치자</summary>{row}</details>
      : <div key={track.key}>{row}</div>;
  };
  const preset = (label: string, target?: number) => (
    <button key={label} type="button" aria-pressed={monarchs ? time === target : current.label === label}
      onClick={() => onChange(label, target)}>{label}</button>
  );

  return (
    <div className="era-focus" data-era={id} ref={viewport} tabIndex={-1} role="region" aria-label={era.nameKo + ' 시대 맞춤'} onScroll={onScroll}>
      <div className="ef-inner">
        <header className="ef-head">
          <small>{era.order} / 12　{era.nameKo} · {subtitle}</small>
          <div className="ef-title-row">
            <h2>{heading}</h2>
            {backgroundLink}
          </div>
        </header>
        {template === 'family' ? (
          <div className="ef-life" role="group" aria-label="족장별 생애와 사건">
            {groups.map(g => {
              const life = PATRIARCH_CHRONOLOGY[g.items[0].id];
              return <button key={g.label} type="button" aria-pressed={g === current} onClick={() => onChange(g.label)}>
                {g.label}<span><i style={{ marginLeft: 100 * life.start / lifeSpan + '%', width: 100 * (life.end-life.start) / lifeSpan + '%' }} /></span>
                {life.end-life.start}세
              </button>;
            })}
          </div>
        ) : groups.length > 1 && (
          <nav className="ef-choices" aria-label={era.nameKo + ' 구간'}>{groups.map(g => preset(g.label, g.year))}</nav>
        )}
        {monarchs && peers && <>
          <div className="ef-time">
            <div>
              <button type="button" aria-label="이전 해" disabled={time <= era.startYear!} onClick={() => onChange(current.label, time-1)}>−</button>
              <strong>BC {-time}년경</strong>
              <button type="button" aria-label="다음 해" disabled={time >= era.endYear!} onClick={() => onChange(current.label, time+1)}>＋</button>
            </div>
            <input type="range" aria-label="비교 연도" aria-valuetext={'BC ' + -time + '년경'} min={era.startYear!}
              max={era.endYear!} value={time} onChange={e => onChange(current.label, Number(e.target.value))} />
          </div>
          <h3>활동 시기가 겹치는 인물과 나라</h3>
          <div className="ef-peers" aria-live="polite">
            {tracks.map(trackRow)}
          </div>
          {readings.length > 0 && <div className="ef-peer-links">왕 이름이 나오는 본문 {readings.map(passage)}</div>}
          {id === 'united_kingdom' && current.label === '다윗' && time === current.year && <div className="ef-note">
            사무엘이 다윗에게 기름을 부른 뒤, 다윗은 먼저 유다의 왕이 되고 나중에 온 이스라엘의 왕이 됩니다.
            <div className="ef-links">{['1SAM.16.12-13','2SAM.2.4','2SAM.5.1-5'].map(v => passage(linkFor(v)))}</div>
          </div>}
          <h3>사건과 본문</h3>
          {!events.length && <p>이 해에 표시된 사건이 없습니다. 가까운 사건을 선택해 보세요.</p>}
        </>}
        {current.context && <p className="ef-note">{current.context}
          {id === 'exodus' && current.label === '광야' && ' · 약 40년'}
        </p>}
        {id === 'jesus_life' && <p className="ef-note">{current.label === '수난' || current.label === '부활과 승천'
          ? '수난 연대에는 AD 30년설과 33년설이 있습니다.' : '복음서마다 사건을 전하는 순서가 다릅니다. 같은 장면의 본문을 함께 읽어 보세요.'}</p>}
        {journey && <>
          {stops.length > 0 && map && <details key={current.label} className="ef-map">
            <summary>주요 도시 지도 · {stops.map(s => s.label).join(' · ')}</summary>
            <BibleMapSvg mapMeta={map} highlightStops={current.stops} />
          </details>}
          {current.label === '2차' && <p className="ef-note">바울이 2차 여정에서 고린도에 머물 때 사람들이 복음을 듣고 세례를 받으며 교회가 세워졌습니다. 고린도전서는 3차 여정 중 에베소에서 보냈습니다.</p>}
          {current.label === '3차' && <div className="ef-note">앞선 2차 여정의 고린도 방문 {passage(linkFor('ACTS.18.1-11'))}</div>}
        </>}
        {related && people.length > 0 && <div className="ef-people">{people.map(p =>
          <div key={p.id}>{itemButton(p)} {p.roleLabelKo}</div>)}</div>}
        <ol className="ef-path" data-unordered={current.label.startsWith('시기 미') || undefined}>{events.filter(i => !related || i.category === 'event').map(card)}</ol>
        {id === 'judah_alone' && events.some(i => ['item-jerusalem-fall','event-first-deportation','event-second-deportation'].includes(i.id)) &&
          <button type="button" className="ef-special" onClick={onExile}>포로 이주와 바벨론 생활 →</button>}
        {monarchs && <details className="ef-list">
          <summary>시대 전체 사건 {current.items.length}개</summary>
          {current.items.map(item => <button type="button" key={item.id} onClick={() => onChange(current.label, item.startYear!)}>
            {item.displayPeriodKo} · {item.nameKo}</button>)}
        </details>}
        {next && !monarchs && <button type="button" className="ef-next" onClick={() => {
          onChange(next.label);
          viewport.current?.focus({ preventScroll: true });
        }}>다음 구간　{next.label} →</button>}
        {id === 'jesus_life' && <button type="button" className="ef-special" onClick={onPassion}>고난주간 특집 보기 →</button>}
      </div>
    </div>
  );
}
