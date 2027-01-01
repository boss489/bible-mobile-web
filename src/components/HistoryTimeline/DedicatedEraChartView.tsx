import { ScaleExplanation } from './ChartLegend';
import { AtlasOverview, type OverviewControls } from './AtlasOverview';
import { chartFocus, linksKeyReading, minorTicks, trackInk } from './chartAtlas';
import { useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import {
  DATE_PRECISION_LABELS_KO,
  JESUS_EVENT_ORDER,
  PERIOD_KIND_LABELS_KO,
  resolveEraCustomTrackDef,
  type DedicatedEraChartLayout,
} from '../../services/historyDataService';
import type { TranslationId } from '../../types/bible';
import type {
  HistoryPassageLink,
  SpecialChronicle,
  SpecialChronicleEvent,
  TimelineItem,
  TimelineSelection,
} from '../../types/history';

interface DedicatedEraChartViewProps {
  mode: 'era' | 'special';
  controls?: OverviewControls;
  eraLayout: DedicatedEraChartLayout | null;
  specialChronicle: SpecialChronicle | null;
  currentFestivalEventId: string | null;
  festivalTodayLabel: string;
  chroniclePositionLabel: string;
  onPrevChronicle: () => void;
  onNextChronicle: () => void;
  translation: TranslationId;
  selection: TimelineSelection | null;
  primaryHighlightIds: ReadonlySet<string>;
  relatedHighlightIds: ReadonlySet<string>;
  onLocate: (id: string) => void;
  comparisonYear?: number;
  actsOnly: boolean;
  anchorXRange?: { x: number; width: number; centerX: number } | null;
  viewportRef: RefObject<HTMLDivElement | null>;
  onScrollViewport: () => void;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: () => void;
  onSelectItem: (item: TimelineItem) => void;
  onSelectSpecialEvent: (chronicle: SpecialChronicle, ev: SpecialChronicleEvent) => void;
  onSelectPassage: (link: HistoryPassageLink) => void;
}

const SUB_LANE_HEIGHT_PX = 44;
const TRACK_PAD_Y_PX = 3;
export function DedicatedEraChartView({
  mode, controls,
  eraLayout,
  specialChronicle,
  currentFestivalEventId,
  festivalTodayLabel,
  chroniclePositionLabel,
  onPrevChronicle,
  onNextChronicle,
  translation,
  selection,
  primaryHighlightIds,
  relatedHighlightIds,
  anchorXRange, onLocate, comparisonYear, actsOnly,
  viewportRef,
  onScrollViewport,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onSelectItem,
  onSelectSpecialEvent,
  onSelectPassage,
}: DedicatedEraChartViewProps) {
  const headerTitle =
    mode === 'era' && eraLayout
      ? `${eraLayout.era.order}. ${eraLayout.era.nameKo}`
      : specialChronicle
        ? `특집 · ${specialChronicle.nameKo}`
        : '';
  const headerPeriod =
    mode === 'era' && eraLayout
      ? eraLayout.era.displayPeriodKo
      : specialChronicle?.displayPeriodKo ?? '';
  const headerColor =
    mode === 'era' && eraLayout
      ? eraLayout.era.color
      : specialChronicle?.color ?? '#2c4a3e';
  const hasScaleBreaks = Boolean(mode === 'era' && eraLayout && eraLayout.scaleBreaks.length > 0);
  const isJesusChart = mode === 'era' && eraLayout?.era.id === 'jesus_life';
  const isPatriarchChart = mode === 'era' && eraLayout?.era.id === 'patriarchs';
  const isJudgesChart = mode === 'era' && eraLayout?.era.id === 'conquest_judges';
  const isExodusChart = mode === 'era' && eraLayout?.era.id === 'exodus';
  const rulerHeight = hasScaleBreaks ? 42 : 32;
  const [keyboardId, setKeyboardId] = useState<string>();
  const activeId = keyboardId ?? (selection?.kind === 'item' ? selection.id : null);
  const selected = eraLayout?.tracks.flatMap(row => row.items).find(entry => entry.item.id === activeId);
  const focus = selected && eraLayout ? chartFocus(eraLayout, selected) : null;
  const guide = focus?.showGuide ? focus : null;
  const journeyTrack = eraLayout?.era.id === 'early_church'
    ? eraLayout.tracks.find((track) => track.key === 'ec_journeys') : undefined;
  const epistleTrack = eraLayout?.era.id === 'early_church'
    ? eraLayout.tracks.find((track) => track.key === 'ec_pauline') : undefined;
  const epistleConnections = journeyTrack?.items.flatMap((journey) =>
    (epistleTrack?.items ?? [])
      .filter((epistle) => journey.item.relatedItemIds?.includes(epistle.item.id))
      .map((epistle) => ({ journey, epistle })),
  ) ?? [];
  const dayColumns = specialChronicle?.layout === 'day_columns'
    ? specialChronicle.groups.map((group) => ({
        ...group,
        events: specialChronicle.events.filter((event) => event.groupKey === group.key),
      }))
    : [];

  return (
    <div className={`dedicated-era-chart-wrap${eraLayout ? ' chart-atlas' : ''}`}>
      {/* 상단 시리즈 카르투슈 헤더 (이전/다음 연대기 전환 + 표기 범례) */}
      {!controls && <div
        className="era-chronicle-banner"
        style={{ borderLeftColor: headerColor }}
        aria-label="선택된 시대 연대기 헤더"
      >
        <div className="era-chronicle-nav-row">
          <button
            type="button"
            className="era-chronicle-step-btn"
            onClick={onPrevChronicle}
            aria-label="이전 시대 연대기"
          >
            ‹ 이전
          </button>

          <div className="era-chronicle-title-group">
            <span className="era-chronicle-counter">{chroniclePositionLabel}</span>
            <strong className="era-chronicle-title">{headerTitle}</strong>
            {specialChronicle?.id === 'redemption_festivals' ? (
              <span className="church-season-inline" role="status">{festivalTodayLabel}</span>
            ) : null}
            <span className="era-chronicle-period">{headerPeriod}</span>
          </div>

          <button
            type="button"
            className="era-chronicle-step-btn"
            onClick={onNextChronicle}
            aria-label="다음 시대 연대기"
          >
            다음 ›
          </button>
        </div>

        <div className="era-chronicle-legend" aria-label="차트 기호 범례">
          {eraLayout && <span className="tl-legend-item">◆ 주요 본문 연결</span>}
          {eraLayout?.era.id === 'primeval' ? <span className="tl-legend-item">○ 본문 순서</span> : isPatriarchChart || isExodusChart || isJudgesChart ? (
            <>
              <span className="tl-legend-item">{isJudgesChart ? '━ 인물별 본문 흐름' : isExodusChart ? '━ 여정에서의 활동' : '━ 생애 · 본문 수명'}</span>
              <span className="tl-legend-item">○ 주요 사건</span>
              {isExodusChart ? <span className="tl-legend-item">≈ 광야 구간 압축</span> : null}
            </>
          ) : (
            <>
              <span className="tl-legend-item">
                <i className="tl-legend-swatch tl-legend-solid" aria-hidden="true" />
                확정 연대
              </span>
              <span className="tl-legend-item">
                <i className="tl-legend-swatch tl-legend-dashed" aria-hidden="true" />
                추정 연대
              </span>
              <span className="tl-legend-item">
                {isJesusChart ? '~ 발생 시기 추정' : <><i className="tl-legend-whisker" aria-hidden="true" /> 가능 범위</>}
              </span>
              <span className="tl-legend-item">
                <span className="tl-legend-diamond" aria-hidden="true">
                  ○
                </span>
                사건
              </span>
              {hasScaleBreaks ? (
                <span className="tl-legend-item tl-legend-break">
                  <strong aria-hidden="true">≈</strong> {isJesusChart ? '축척 전환점' : '공백 구간 축척 압축'}
                </span>
              ) : null}
            </>
          )}
        </div>
        {eraLayout && (isJesusChart || isPatriarchChart || isExodusChart || isJudgesChart) && (
          <p className="timeline-scale-notice"><ScaleExplanation layout={eraLayout} /></p>
        )}
      </div>}

      {eraLayout && <AtlasOverview controls={controls} layout={eraLayout} selected={selected} comparisonYear={comparisonYear}
        viewport={viewportRef} onLocate={onLocate} actsOnly={actsOnly} />}

      {/* 1) 일반 12시대 전용 차트 (시대 맞춤 좌측 고정 행 + 전용 가변 축척 눈금자) */}
      {mode === 'era' && eraLayout ? (
        <div
          ref={viewportRef}
          className="timeline-viewport"
          onScroll={onScrollViewport}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          role="region"
          aria-label={`${eraLayout.era.nameKo} 전용 역사 시간축`}
        >
          <div
            className="timeline-grid-table"
            style={{ width: `calc(var(--tl-label-col-w) + ${eraLayout.canvasWidth}px)` }}
          >
            <div className="timeline-sticky-header">
              <div className="timeline-corner-cell">{isExodusChart ? '여정 단계' : isJudgesChart ? '인물 · 사사' : isPatriarchChart ? '인물 · 세대' : '분류'}</div>
              <div
                className="timeline-ruler-cell"
                style={{ width: `${eraLayout.canvasWidth}px`, height: `${rulerHeight}px` }}
              >
                <svg
                  className="timeline-ruler-svg"
                  width={eraLayout.canvasWidth}
                  height={rulerHeight}
                  viewBox={`0 0 ${eraLayout.canvasWidth} ${rulerHeight}`}
                  aria-hidden="true"
                >
                  {minorTicks(eraLayout).map(x => (
                    <line key={x} x1={x} x2={x} y1={rulerHeight - 5} y2={rulerHeight} stroke="#ae9c80" />
                  ))}
                  {eraLayout.ticks.map((tick, index) => {
                    const major = tick.isBoundary || index % 2 === 0 || eraLayout.era.datePrecision === 'undetermined';
                    return (
                      <g key={tick.year}>
                        <line x1={tick.x} x2={tick.x} y1={major ? 22 : 26} y2={rulerHeight}
                          stroke={major ? '#82623c' : '#a89f8d'} strokeWidth={major ? 1.5 : 1} />
                        <text className="atlas-tick-label" x={Math.max(32, tick.x)} y={17} textAnchor="middle"
                          fill={major ? '#203e36' : '#5f594e'} fontSize={major ? 13 : 12}
                          fontWeight={major ? 800 : 600}>{tick.label}</text>
                      </g>
                    );
                  })}
                  {eraLayout.scaleBreaks.map((brk, idx) => (
                    <g key={idx}>
                      <title>{brk.labelKo}</title>
                      <rect x={brk.x - 9} y={23} width={18} height={17} rx={4} fill="#f2e2c8" />
                      <text x={brk.x} y={36} textAnchor="middle" fill="#86411e" fontSize={14} fontWeight={800}>≈</text>
                    </g>
                  ))}
                  {guide && <rect x={guide.x - 1} y={rulerHeight - 4} width={Math.max(3, guide.width)} height={4} fill="#a44921" />}
                </svg>

              </div>
            </div>

            {eraLayout.tracks.map((track) => {
              const isJesusEventTrack = eraLayout.era.id === 'jesus_life' && track.items.some((entry) => entry.item.category === 'event');
              const laneHeight = track.subLaneCount * SUB_LANE_HEIGHT_PX + TRACK_PAD_Y_PX * 2;
              const active = track.items.some(entry => entry === selected);
              const ink = trackInk(track.key);
              const life = isPatriarchChart || isJudgesChart ? track.items.find((entry) => entry.item.category !== 'event') : undefined;
              return (
                <div key={track.key} data-track={track.key} data-active={active || undefined}
                  style={{ '--row-ink': ink, '--axis-height': rulerHeight + 'px' } as CSSProperties}
                  className={`timeline-track-row${isPatriarchChart || isJudgesChart ? ' timeline-patriarch-row' : ''}`}>
                  <div className="timeline-track-label-cell">
                    <div className="atlas-row-heading">
                      <span className="timeline-track-name">{track.labelKo}</span>
                      {track.subLabelKo && <span className="timeline-track-sublabel">{track.subLabelKo}</span>}
                    </div>
                  </div>

                  <div
                    className="timeline-track-canvas"
                    style={{ width: eraLayout.canvasWidth, minHeight: laneHeight }}
                  >
                    {track.key === 'ec_journeys' && epistleTrack ? (
                      <svg
                        className="timeline-epistle-connections"
                        width={eraLayout.canvasWidth}
                        height={laneHeight + 1 + epistleTrack.subLaneCount * SUB_LANE_HEIGHT_PX + TRACK_PAD_Y_PX * 2}
                        aria-hidden="true"
                      >
                        {epistleConnections.map(({ journey, epistle }) => {
                          const endX = epistle.barX;
                          const startX = Math.max(journey.barX + 2, Math.min(endX, journey.barX + journey.barWidth - 2));
                          const startY = TRACK_PAD_Y_PX + journey.subLane * SUB_LANE_HEIGHT_PX + 36;
                          const endY = laneHeight + 1 + TRACK_PAD_Y_PX + epistle.subLane * SUB_LANE_HEIGHT_PX + 15;
                          const active = selection?.kind === 'item' && (selection.id === journey.item.id || selection.id === epistle.item.id);
                          return (
                            <path
                              key={`${journey.item.id}-${epistle.item.id}`}
                              data-journey-id={journey.item.id}
                              data-epistle-id={epistle.item.id}
                              className={`timeline-epistle-connection${active ? ' timeline-epistle-connection-active' : ''}`}
                              d={`M ${startX} ${startY} C ${startX} ${startY + 16}, ${endX} ${endY - 16}, ${endX} ${endY}`}
                            />
                          );
                        })}
                      </svg>
                    ) : null}
                    <svg
                      className="timeline-track-bg-svg"
                      width={eraLayout.canvasWidth}
                      height="100%"
                      aria-hidden="true"
                    >
                      {eraLayout.ticks.map((tick) => (
                        <line
                          key={`${tick.year}-${tick.label}`}
                          x1={tick.x}
                          y1={0}
                          x2={tick.x}
                          y2="100%"
                          stroke={
                            tick.isBoundary
                              ? 'rgba(154, 77, 36, 0.35)'
                              : 'rgba(191, 180, 162, 0.35)'
                          }
                          strokeWidth={tick.isBoundary ? 1.5 : 1}
                        />
                      ))}
                      {eraLayout.era.id === 'exile' && (
                        <g fill="#756085" opacity="0.09">
                          <rect width={eraLayout.yearOrOrderToX(eraLayout.era.startYear)} height={laneHeight} />
                          <rect x={eraLayout.yearOrOrderToX(eraLayout.era.endYear! + 1)} width={eraLayout.canvasWidth} height={laneHeight} />
                        </g>
                      )}
                      {life ? track.items.filter((entry) => entry.item.category === 'event').map((entry) => {
                        const connectedLife = isJudgesChart
                          ? track.items.find((candidate) => candidate.item.category !== 'event' && entry.barX >= candidate.barX && entry.barX <= candidate.barX + candidate.barWidth) ?? life
                          : life;
                        return (
                          <line key={`event-${entry.item.id}`} className="timeline-event-connector" x1={entry.barX} x2={entry.barX} y1={TRACK_PAD_Y_PX + connectedLife.subLane * SUB_LANE_HEIGHT_PX + 36} y2={TRACK_PAD_Y_PX + entry.subLane * SUB_LANE_HEIGHT_PX + 22} stroke={track.defaultColor} strokeWidth="1" opacity="0.65" />
                        );
                      }) : null}

                      {eraLayout.scaleBreaks.map((brk, idx) => (
                        <line
                          key={idx}
                          x1={brk.x}
                          y1={0}
                          x2={brk.x}
                          y2="100%"
                          stroke="rgba(194, 89, 10, 0.42)"
                          strokeWidth={1.3}
                          strokeDasharray="3 3"
                        />
                      ))}

                      {anchorXRange && <g className="atlas-reference">
                        <rect x={anchorXRange.x} width={anchorXRange.width} height="100%" fill="#20594b" opacity=".09" />
                        <line x1={anchorXRange.centerX} x2={anchorXRange.centerX} y2="100%" stroke="#20594b" strokeWidth="2" />
                      </g>}
                      {guide && (
                        <g className="atlas-guide">
                          {guide.width > 2 && <rect x={guide.x} width={guide.width} height="100%" fill="#b85c18" opacity=".08" />}
                          <line x1={guide.x} x2={guide.x} y2="100%" stroke="#a44921" strokeWidth="1.6"
                            strokeDasharray={focus?.uncertain ? '4 3' : undefined} />
                          {guide.width > 2 && <line x1={guide.x + guide.width} x2={guide.x + guide.width}
                            y2="100%" stroke="#a44921" strokeDasharray={guide.uncertain ? '4 3' : undefined} />}
                        </g>
                      )}
                    </svg>

                    {track.items.map((packed) => {
                      const { item } = packed;
                      const isSelected = selection?.kind === 'item' && selection.id === item.id;
                      const eventOrder = isJesusEventTrack ? JESUS_EVENT_ORDER.indexOf(item.id) + 1 : 0;
                      const isPrimary = primaryHighlightIds.has(item.id);
                      const isRelated = relatedHighlightIds.has(item.id);
                      const baseColor = track.key === 'dk_polities' || track.key === 'ja_empires'
                        ? resolveEraCustomTrackDef(eraLayout.era.id, item).color : ink;
                      const backgroundColor = isSelected ? '#903a19' : isPrimary ? '#924713' : baseColor;
                      const keyReading = linksKeyReading(eraLayout.era, item);
                      const topPx = TRACK_PAD_Y_PX + packed.subLane * SUB_LANE_HEIGHT_PX;
                      const isEvent = item.category === 'event';
                      const isWindow = item.periodScale === 'uncertainty_window' && !packed.isApproximateEventMarker;
                      const isPointEvent = isEvent && !isWindow && item.periodScale !== 'actual_duration';
                      const isUncertain =
                        !isPointEvent && (item.datePrecision === 'estimated' || item.datePrecision === 'range');
                      const isExternal = item.recordType === 'external_history';
                      const clipPrefix = packed.clippedLeft ? '◀ ' : '';
                      const clipSuffix = packed.clippedRight ? ' ▶' : '';
                      const linkedJourneys = epistleConnections.filter(({ epistle }) => epistle.item.id === item.id).map(({ journey }) => journey.item.nameKo);

                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-item-id={item.id}
                          data-sub-lane={packed.subLane}
                          data-event-window={packed.isEventDateWindow || undefined}
                          data-approximate-event={packed.isApproximateEventMarker || undefined}
                          data-key-reading={keyReading || undefined}
                          onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setKeyboardId(item.id); }}
                          onBlur={() => setKeyboardId(undefined)}
                          className={`timeline-item-hit ${isPointEvent ? 'timeline-event-point' : isWindow && isEvent ? 'timeline-event-range' : ''} ${isPatriarchChart ? isEvent ? 'timeline-patriarch-event' : 'timeline-patriarch-life' : ''} ${isJudgesChart && !isEvent ? 'timeline-ministry' : ''} ${isExodusChart ? isEvent ? 'timeline-journey-event' : 'timeline-ministry' : ''} ${
                            isSelected ? 'timeline-item-hit-selected' : ''
                          } ${isPrimary ? 'timeline-item-hit-primary' : ''} ${
                            isRelated && !isPrimary ? 'timeline-item-hit-related' : ''
                          } ${packed.hasUncertaintyWhisker ? 'timeline-item-has-whisker' : ''}`}
                          style={{
                            left: `${packed.barX - (isPointEvent ? 7 : 0)}px`,
                            top: `${topPx}px`,
                            width: `${packed.visualWidth}px`,
                          }}
                          aria-pressed={isSelected}
                          aria-description={[
                            packed.isApproximateEventMarker ? '발생 시기 추정, 표시 위치는 가능한 시기의 시작이며 정확한 발생 연도가 아닙니다.' : '',
                            keyReading ? '시대 주요 본문과 연결된 사건' : '',
                          ].filter(Boolean).join(' ') || undefined}
                          aria-label={`${eventOrder ? `${eventOrder}번째 사건, ` : ''}${item.recordType === 'epistle_background' ? item.nameKo : packed.displayLabel}, ${packed.customTrackLabelKo}, ${PERIOD_KIND_LABELS_KO[item.periodKind]} ${item.displayPeriodKo}${linkedJourneys.length ? `, 관련 여정: ${linkedJourneys.join(', ')}` : ''}`}
                          onClick={() => onSelectItem(item)}
                        >
                          <span
                            className={`timeline-bar-shape ${
                              isEvent ? 'timeline-bar-event' : ''
                            } ${isWindow ? 'timeline-bar-window' : ''} ${
                              isUncertain ? 'timeline-bar-uncertain' : ''
                            } ${isExternal ? 'timeline-bar-external' : ''} ${
                              packed.hasUncertaintyWhisker ? 'timeline-bar-whiskered' : ''
                            }`}
                            style={{
                              width: `${packed.barWidth}px`,
                              minWidth: isEvent && item.periodScale === 'actual_duration' ? `${packed.barWidth}px` : undefined,
                              backgroundColor,
                              color: backgroundColor === '#a17a35' ? '#100900' : undefined,
                            }}
                          >
                            {packed.labelInside ? (
                              <span className="timeline-bar-label-inside">
                                {clipPrefix}
                                {packed.displayLabel}
                                {clipSuffix}
                              </span>
                            ) : null}
                          </span>

                          {!packed.labelInside ? (
                            <span className="timeline-bar-label-outside">
                              {clipPrefix}
                              {packed.displayLabel}
                              {clipSuffix}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

          </div>
        </div>
      ) : null}

      {/* 2) 특집 연대기 A: 단계×행 매트릭스 차트 (예: 성막과 성전의 역사) */}
      {mode === 'special' && specialChronicle && specialChronicle.layout === 'stages' ? (
        <div
          ref={viewportRef}
          className="timeline-viewport special-stages-viewport"
          onScroll={onScrollViewport}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          role="region"
          aria-label={`${specialChronicle.nameKo} 단계별 차트`}
        >
          <div
            className="special-stage-matrix"
            style={{
              gridTemplateColumns: `var(--tl-label-col-w) repeat(${
                specialChronicle.stages?.length ?? 1
              }, minmax(178px, 1fr))`,
            }}
          >
            <div className="timeline-corner-cell special-stage-corner">구분 · 단계</div>
            {(specialChronicle.stages ?? []).map((stg) => (
              <div key={stg.index} className="special-stage-col-head">
                <span className="special-stage-num">단계 {stg.index}</span>
                <strong className="special-stage-name">{stg.labelKo}</strong>
                <span className="special-stage-period">{stg.periodKo}</span>
              </div>
            ))}

            {specialChronicle.groups.map((grp) => (
              <div key={grp.key} className="special-stage-row-contents">
                <div className="timeline-track-label-cell special-stage-row-label">
                  <span className="timeline-track-name">{grp.labelKo}</span>
                  <span className="timeline-track-sublabel">{grp.subLabelKo}</span>
                </div>

                {(specialChronicle.stages ?? []).map((stg) => {
                  const cellEvents = specialChronicle.events.filter(
                    (ev) => ev.groupKey === grp.key && ev.stageIndex === stg.index,
                  );
                  return (
                    <div key={`${grp.key}-${stg.index}`} className="special-stage-cell">
                      {cellEvents.map((ev) => {
                        const isSelected =
                          selection?.kind === 'special_event' && selection.eventId === ev.id;
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            className={`special-stage-card ${
                              isSelected ? 'special-stage-card-selected' : ''
                            }`}
                            style={{ borderLeftColor: grp.color }}
                            aria-pressed={isSelected}
                            onClick={() => onSelectSpecialEvent(specialChronicle, ev)}
                          >
                            <span className="special-stage-card-time">{ev.timeLabelKo}</span>
                            <strong className="special-stage-card-title">{ev.titleKo}</strong>
                            <span className="special-stage-card-prec">
                              {DATE_PRECISION_LABELS_KO[ev.datePrecision]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* 3) 특집 연대기 B: 절기·요일별 컬럼 보드 */}
      {mode === 'special' && specialChronicle && specialChronicle.layout === 'day_columns' ? (
        <div
          ref={viewportRef}
          className="timeline-viewport special-days-viewport"
          onScroll={onScrollViewport}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          role="region"
          aria-label={`${specialChronicle.nameKo} ${specialChronicle.id === 'passion_week' ? '일별 조화 보드' : '절기 보드'}`}
        >
          <div
            className="special-days-board"
            style={{ gridTemplateColumns: `repeat(${dayColumns.length}, minmax(224px, 1fr))` }}
          >
            {dayColumns.map((dayGrp) => {
              const dayEvents = dayGrp.events;
              return (
                <section key={dayGrp.key} className="special-day-column">
                  <header
                    className="special-day-head"
                    style={{ backgroundColor: dayGrp.color }}
                  >
                    <strong className="special-day-title">
                      {dayGrp.labelKo}
                    </strong>
                    <span className="special-day-sub">{dayGrp.subLabelKo}</span>
                  </header>

                  <div className="special-day-events">
                    {dayEvents.map((ev) => {
                      const isSelected =
                        selection?.kind === 'special_event' && selection.eventId === ev.id;
                      return (
                        <div
                          key={ev.id}
                          className={`special-day-card ${
                            isSelected ? 'special-day-card-selected' : ''
                          } ${specialChronicle.id === 'redemption_festivals' && ev.id === currentFestivalEventId ? 'special-day-card-current' : ''}`}
                        >
                          <button
                            type="button"
                            className="special-day-card-main"
                            aria-pressed={isSelected}
                            onClick={() => onSelectSpecialEvent(specialChronicle, ev)}
                          >
                            {specialChronicle.id === 'redemption_festivals' ? null : (
                              <span className="special-day-time">{ev.timeLabelKo}</span>
                            )}
                            <strong className="special-day-ev-title">
                              {ev.titleKo}
                              {specialChronicle.id === 'redemption_festivals' ? ` (${ev.timeLabelKo})` : null}
                            </strong>
                            {specialChronicle.id === 'redemption_festivals' && ev.id === currentFestivalEventId ? (
                              <span className="church-season-current-label">현재 절기</span>
                            ) : null}
                            <p className="special-day-ev-desc">{ev.summaryKo}</p>

                            {ev.gospelTags && ev.gospelTags.length > 0 ? (
                              <div className="gospel-tag-row" aria-label="기록된 복음서">
                                {ev.gospelTags.map((gt) => (
                                  <span
                                    key={gt}
                                    className={`gospel-mini-pill gospel-pill-${gt}`}
                                  >
                                    {gt}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </button>

                          {ev.passages.length > 0 ? (
                            <div className="special-day-passage-row">
                              {ev.passages.map((p) => (
                                <button
                                  key={p.verseId}
                                  type="button"
                                  className="special-day-verse-btn"
                                  onClick={() => onSelectPassage(p)}
                                >
                                  {translation === 'en' ? p.labelEn : p.labelKo} →
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
