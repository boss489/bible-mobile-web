import { useState } from 'react';
import type { PassageMapSource } from '../../config/passageMaps';

export function PassageMap({ map }: { map: PassageMapSource }) {
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);

  if (failed) return null;

  return (
    <figure className="bible-map-figure">
      <div className="bible-map-title-row">
        <strong className="bible-map-title">{map.title}</strong>
        <div className="bible-map-controls" role="group" aria-label="지도 화면 제어">
          <button type="button" className="map-ctrl-btn" aria-pressed={expanded}
            onClick={() => setExpanded(!expanded)}>
            {expanded ? '기본 크기' : '크게 보기'}
          </button>
          <a className="map-ctrl-btn" href={map.imageUrl} target="_blank" rel="noopener noreferrer">
            원본 보기
          </a>
        </div>
      </div>
      <div className="bible-map-scroll-zoom" role="region" aria-label={`${map.title} 지도`} tabIndex={0}>
        <img className={`bible-map-svg${expanded ? ' bible-map-svg-expanded' : ''}`}
          src={map.imageUrl} alt={map.title} onError={() => setFailed(true)} />
      </div>
      {map.sourceUrl ? <figcaption className="bible-map-caption">
        <a href={map.sourceUrl} target="_blank" rel="noopener noreferrer">American Bible Society, 1888 · GodWeb</a>
        {' · Public Domain'}
      </figcaption> : null}
    </figure>
  );
}
