import { useLayoutEffect, useRef, useState } from 'react';
import type { BibleHistoryDataset, HistoryEraId } from '../../types/history';
import type { StoryStep } from '../../services/storyGuide';
import './story.css';

type Reading = StoryStep['readings'][number];
interface GuideProps {
  steps: StoryStep[];
  index: number;
  onChoose: (step: StoryStep, reading?: Reading) => void;
}

function period({ era }: StoryStep) {
  if (era.id === 'exile') return '예루살렘 함락 전후';
  if (era.datePrecision === 'undetermined') return era.id === 'primeval' ? '연대 미상' : '본문 순서 · 연대 미상';
  if (era.datePrecision === 'estimated' && !era.displayPeriodKo.includes('약')) return '약 ' + era.displayPeriodKo;
  return era.displayPeriodKo;
}

export function StoryGuide({ steps, index, onChoose, dataset, savedId, onChart, scrollY }: GuideProps & {
  dataset: BibleHistoryDataset;
  savedId?: string;
  onChart: (id: HistoryEraId) => void;
  scrollY: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const step = steps[index];
  const { era, readings } = step;
  const [main, ...others] = readings;
  const resume = others.find(r => r.id === savedId);
  const previous = steps[index - 1];
  const next = steps[index + 1];
  const bridge = era.id === 'intertestamental';
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, scrollY);
  }, [index, scrollY]);

  function select(target: StoryStep) {
    setExpanded(false);
    onChoose(target);
    if (target === step) {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  return (
    <div className="story-layout">
      <nav className="story-index" aria-label="12시대 목차">
        <button className="story-toggle" type="button" aria-expanded={expanded}
          aria-controls="story-eras" onClick={() => setExpanded(!expanded)}>
          <strong>{index + 1} / {steps.length}　{era.nameKo}</strong>
          <span>{expanded ? '목차 닫기 −' : '시대 선택 ＋'}</span>
        </button>
        <h2>12시대 한눈에 보기</h2>
        <ol id="story-eras" className={expanded ? 'is-open' : ''}>
          {steps.map((s, n) => (
            <li key={s.era.id}>
              <button type="button" aria-current={n === index ? 'step' : undefined} onClick={() => select(s)}>
                <span>{String(n + 1).padStart(2, '0')}</span>{s.era.nameKo}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <article className="story-content">
        {resume && (
          <button type="button" className="story-resume" onClick={() => onChoose(step, resume)}>
            <span>읽던 본문으로</span> <strong>{resume.ref.label} →</strong>
          </button>
        )}
        <header className="story-hero">
          <svg viewBox="0 0 400 96" preserveAspectRatio="none" aria-hidden="true">
            <path fill="#456459" d="M0 80Q90 44 166 72T318 54T400 34V96H0Z" />
            <path fill="#80947d" d="M0 93Q96 64 145 82T290 72T400 60V96H0Z" />
            <path fill="#b1b99b" d="M0 96Q121 77 187 88T320 81T400 76V96Z" />
            <path fill="#e8d9ad" d="M244 96Q228 89 283 86T309 79Q350 86 297 89T282 96Z" />
          </svg>
          <p><span className="story-desktop-era">{index + 1} / {steps.length}　{era.nameKo} · </span>
            {bridge ? '외부 역사' : '시대 배경'} · {period(step)}</p>
          <h2 ref={heading} tabIndex={-1}>{step.title}</h2>
          <p>{step.lead}</p>
        </header>
        {main ? (
          <section className="story-passages" aria-label="주요 본문과 함께 읽을 말씀">
            <button type="button" className="story-main" onClick={() => onChoose(step, main)}>
              <span>{main.id === savedId ? '읽던 본문' : '중심 본문'} · {main.title}</span>
              <strong>{main.ref.label} 읽기 →</strong>
            </button>
            <h3>함께 읽기</h3>
            {others.map(r => (
              <button type="button" className="story-related" key={r.id} onClick={() => onChoose(step, r)}>
                <b>{r.title}</b>
                <span>{r.connection}</span>
                <strong>{r.id === savedId && '읽던 본문 · '}{r.ref.label} →</strong>
              </button>
            ))}
          </section>
        ) : (
          <ol className="story-events" aria-label="신구약 사이의 역사">
            {['external-alexander', 'external-maccabean', 'external-roman-conquest'].map(id => {
              const item = dataset.items.find(it => it.id === id);
              return item && <li key={id}><strong>{item.displayPeriodKo}</strong>{item.nameKo}</li>;
            })}
          </ol>
        )}
        <aside className="story-background">
          <h3>{bridge ? '복음서의 배경' : '배경 더 보기'}</h3>
          <p>{step.context}</p>
          <button type="button" onClick={() => onChart(era.id)}>{era.nameKo} 차트 보기 →</button>
        </aside>
        <nav className="story-pager" aria-label="이야기 앞뒤로 이동">
          {previous && <button type="button" onClick={() => select(previous)}>
            <span>← 앞 이야기</span>{previous.title}
            <small>{previous.readings[0]?.ref.label ?? '외부 역사'}</small>
          </button>}
          {next && <button type="button" onClick={() => select(next)}>
            <span>다음 이야기 →</span>{next.title}
            <small>{next.readings[0]?.ref.label ?? '외부 역사'}</small>
          </button>}
        </nav>
      </article>
    </div>
  );
}

export function StoryContinuation({ steps, index, onChoose, reading }: GuideProps & { reading: Reading }) {
  const step = steps[index];
  const n = step.readings.indexOf(reading);
  const prev = n ? step : steps[index - 1];
  const next = step.readings[n + 1] ? step : steps[index + 1];
  const before = n ? step.readings[n - 1] : prev?.readings.at(-1);
  const after = step.readings[n + 1] ?? next?.readings[0];
  return (
    <nav className="story-continuation" aria-label="이야기 본문 이동">
      <strong>{step.era.nameKo} · {reading.ref.label}</strong>
      <p>{next && next !== step && <b>다음 이야기 · {next.era.nameKo}<br /></b>}
        {next === step ? after.connection : next?.lead ?? '초대교회의 마지막 주요 본문입니다.'}</p>
      <div className="story-pager">
        {prev && <button type="button" onClick={() => onChoose(prev, before)}>
          <span>← 이전 {before ? '본문' : '배경'}</span>{before?.ref.label ?? prev.era.nameKo}
        </button>}
        {next && <button type="button" onClick={() => onChoose(next, after)}>
          <span>다음 {after ? '본문' : '배경'} →</span>{after?.ref.label ?? next.era.nameKo}
        </button>}
      </div>
    </nav>
  );
}
