import type { BibleHistoryDataset, HistoryEraId, TimelineEra, TimelineItem } from '../types/history';
import {
  buildVerticalEraSections, EXODUS_JOURNEY_POSITIONS, EXODUS_JOURNEY_STAGES,
  JESUS_EVENT_ORDER, JUDGES_NARRATIVE, PATRIARCH_CHRONOLOGY, resolveEraCustomTrackDef,
} from './historyDataService';

type Template = 'flow' | 'family' | 'stages' | 'reigns' | 'history' | 'readings';
interface EraDesign { template: Template; heading: string; axis: string }

export const designs: Record<HistoryEraId, EraDesign> = {
  primeval: { template: 'flow', heading: '창조에서 바벨까지', axis: '본문 순서 · 연대 미상' },
  patriarchs: { template: 'family', heading: '네 세대의 생애', axis: '아브라함 출생 기준 · 상대 연대' },
  exodus: { template: 'stages', heading: '애굽에서 모압까지', axis: '여정 순서 · 광야 약 40년 압축' },
  conquest_judges: { template: 'stages', heading: '정복과 사사들의 활동', axis: '본문 순서 · 막대 길이는 연수와 무관' },
  united_kingdom: { template: 'reigns', heading: '세 왕과 선지자', axis: '왕의 재위와 선지자의 활동 기간' },
  divided_kingdom: { template: 'reigns', heading: '두 왕국과 선지자', axis: '북이스라엘과 남유다 · 재위 추정 포함' },
  judah_alone: { template: 'reigns', heading: '유다와 주변 제국', axis: '개혁과 침공 · 예루살렘 함락까지' },
  exile: { template: 'history', heading: '예루살렘에서 바벨론으로', axis: 'BC 586–538년 · 앞뒤 배경 포함' },
  return_persian: { template: 'stages', heading: '귀환과 공동체 재건', axis: '성전 완공 이후 일부 기간 압축' },
  intertestamental: { template: 'history', heading: '유대를 둘러싼 세력', axis: '외부 역사 · 세 구간 압축' },
  jesus_life: { template: 'readings', heading: '복음서로 보는 예수님의 생애', axis: '성장기 압축 · 공생애 5배 확대' },
  early_church: { template: 'readings', heading: '복음이 전해진 도시와 서신', axis: '사건과 집필 시기 · AD 70–85년 압축' },
};

export interface FocusGroup {
  label: string;
  items: TimelineItem[];
  year?: number;
  context?: string;
  stops?: string[];
}

export function activeAt(item: TimelineItem, year: number) {
  return item.startYear !== null && item.endYear !== null && item.startYear <= year && item.endYear >= year;
}

// Presets point to events already dated in the history dataset. A year is a
// comparison cursor, not a claim that every person listed met at that event.
const comparisons = {
  united_kingdom: [['사울','event-saul-rejected'], ['다윗','event-david-covenant'], ['솔로몬','event-first-temple']],
  divided_kingdom: [['왕국 분열','item-division'], ['갈멜산','event-carmel'], ['아모스','event-amos-justice'], ['북왕국 멸망','item-samaria-fall']],
  judah_alone: [['성전 정화','event-hezekiah-temple-restoration'], ['침공','event-jerusalem-deliverance'], ['개혁','event-josiah-reform'], ['포로 이주','event-second-deportation'], ['함락','item-jerusalem-fall']],
};

const journeys: Record<string, [string, string[]]> = {
  'item-first-journey': ['1차', ['antioch','pisidian_antioch','lystra']],
  'item-second-journey': ['2차', ['lystra','troas','philippi','thessalonica','athens','corinth']],
  'item-third-journey': ['3차', ['ephesus','corinth']],
  'item-caesarea-custody': ['가이사랴', []],
  'item-rome-journey': ['로마행', ['rome']],
  'item-rome-custody': ['로마 연금', ['rome']],
};

export function focusGroups(data: BibleHistoryDataset, era: TimelineEra): FocusGroup[] {
  const id = era.id;
  const items = buildVerticalEraSections(data, 'ALL', id)[0].entries.map(entry => entry.item);
  const events = items.filter(i => i.category === 'event' && i.recordType !== 'epistle_background');
  const byId = new Map(data.items.map(i => [i.id, i]));
  const group = (label: string, ids: string[], context?: string): FocusGroup => ({
    label, items: ids.flatMap(key => byId.get(key) ?? []), context,
  });
  switch (id) {
    case 'primeval': return [{ label: '네 사건', items: events }];
    case 'patriarchs':
      return items.filter(i => i.category === 'person').map(person => ({
        label: person.nameKo, items: [person, ...events.filter(i =>
          PATRIARCH_CHRONOLOGY[i.id]?.trackKey === PATRIARCH_CHRONOLOGY[person.id]?.trackKey)],
      }));
    case 'exodus':
      return EXODUS_JOURNEY_STAGES.map((label, index) => ({
        label: label.split(' · ')[0],
        context: label,
        items: items.filter(i => {
          const range = EXODUS_JOURNEY_POSITIONS[i.id];
          return range && range[0] < index + 1 && range[1] >= index;
        }),
      }));
    case 'conquest_judges': {
      const track = (i: TimelineItem) => JUDGES_NARRATIVE[i.id];
      const side = (i: TimelineItem) => ['jud_ruth','jud_context'].includes(track(i)?.trackKey);
      return [...items.filter(i => !side(i) && i.category !== 'event').map(person => ({
        label: person.id === 'item-joshua' ? '정복' : person.id === 'item-samuel' ? '왕정 전환' : person.nameKo,
        items: [person, ...events.filter(i => !side(i) && track(i)?.start >= track(person).start && track(i)?.start <= track(person).end)],
      })), { label: '시기 미상', items: items.filter(side), context: '룻기와 사사기 말미의 사건은 어느 사사 때인지 알기 어렵습니다.' }];
    }
    case 'united_kingdom':
    case 'divided_kingdom':
    case 'judah_alone':
      return comparisons[id].map(([label, key]) => ({ label, year: byId.get(key)?.startYear ?? undefined, items: events }));
    case 'exile':
      return [
        group('포로 이주', ['event-first-deportation','event-second-deportation','item-jerusalem-fall'], '유다에서 바벨론으로 여러 차례 이주가 이어졌습니다. 예루살렘이 무너지기 전의 사건도 포함합니다.'),
        group('바벨론 생활', ['item-daniel','item-ezekiel','item-jehoiachin','event-jehoiachin-release','event-babylon-fall'], '바벨론에서 지낸 사람들과 제국의 변화'),
        group('시기 미정', ['event-fiery-furnace','event-nebuchadnezzar-restored','event-dry-bones'], '풀무불 사건과 왕의 회복이 예루살렘 함락 전인지 후인지는 알 수 없습니다.'),
      ];
    case 'return_persian':
      return [
        group('성전', ['event-cyrus-decree','item-return','event-altar-restored','event-temple-foundation','event-temple-work-resumed','item-temple-complete'], '페르시아의 귀환 허락에서 예루살렘 성전 완공까지'),
        group('성벽', ['event-nehemiah-return','event-wall-complete'], '느헤미야가 예루살렘으로 돌아와 성벽을 세웁니다.'),
        group('공동체', ['event-ezra-return','event-torah-reading','event-return-covenant'], '에스라와 느헤미야의 활동 순서에는 여러 견해가 있습니다.'),
        group('페르시아', ['item-xerxes','item-esther','event-esther-deliverance','item-artaxerxes-i'], '페르시아에 남은 유다 사람들'),
      ];
    case 'intertestamental':
      return [
        group('페르시아·헬라', ['item-persian-empire','external-alexander','external-ptolemaic','external-seleucid'], '알렉산드로스의 원정 뒤 유대 지배권이 프톨레마이오스 왕조에서 셀레우코스 왕조로 넘어갑니다.'),
        group('항쟁과 자치', ['external-antiochus','external-maccabean','external-temple-rededication','external-judean-independence','external-hasmonean'], '마카비 항쟁에서 하스몬 왕조의 자치까지'),
        group('로마', ['external-roman-conquest','item-herod-great','item-augustus'], '로마의 예루살렘 점령과 복음서에 등장하는 통치자들'),
      ];
    case 'jesus_life': {
      const stages = [['탄생과 성장','event-jesus-birth'], ['공생애','event-jesus-baptism'], ['수난','event-triumphal-entry'], ['부활과 승천','event-resurrection']];
      return stages.map(([label, start], n) => group(label, JESUS_EVENT_ORDER.slice(
        JESUS_EVENT_ORDER.indexOf(start), stages[n+1] ? JESUS_EVENT_ORDER.indexOf(stages[n+1][1]) : undefined,
      )));
    }
    case 'early_church': return [
      { label: '교회 탄생', items: events.filter(i => !journeys[i.id] &&
        !['event-antioch-commission', 'item-council', 'event-paul-arrest'].includes(i.id)) },
      ...Object.entries(journeys).map(([key,[label,stops]]) => {
        const related = byId.get(key)?.relatedItemIds ?? [];
        const letters = items.filter(i => related.includes(i.id) && i.recordType === 'epistle_background')
          .sort((a, b) => (a.startYear ?? Infinity) - (b.startYear ?? Infinity));
        const scenes = key === 'item-first-journey' ? ['event-antioch-commission', key, 'item-council'] :
          key === 'item-caesarea-custody' ? ['event-paul-arrest', key] : [key];
        return { ...group(label, [...scenes, ...letters.map(i => i.id)]), stops };
      }),
      { label: '서신·계시록', items: items.filter(i => i.recordType === 'epistle_background') },
    ];
  }
}

export function comparisonRows(data: BibleHistoryDataset, era: TimelineEra, year: number) {
  const rows = new Map<string, TimelineItem[]>();
  for (const {item} of buildVerticalEraSections(data,'ALL',era.id)[0].entries) {
    if (item.category === 'event' || !activeAt(item, year)) continue;
    const label = resolveEraCustomTrackDef(era.id, item).labelKo;
    if (!rows.has(label)) rows.set(label, []);
    rows.get(label)!.push(item);
  }
  return rows;
}

// Only use passages that identify the same episode. Some special cards
// combine distinct scenes (e.g. the trial and crucifixion).
const parallelRefs: Record<string, string[]> = {
  'event-triumphal-entry': ['MATT.21.1-9', 'JOHN.12.12-15'],
  'event-last-supper': ['LUKE.22.19-20','JOHN.13.1-5'],
  'event-gethsemane-arrest': ['MARK.14.32-36','JOHN.18.4-11'],
  'item-crucifixion': ['MARK.15.25-39','JOHN.19.28-30'],
};

export function episodeLinks(data: BibleHistoryDataset, item: TimelineItem) {
  const wanted = parallelRefs[item.id];
  if (!wanted) return item.passages;
  const links = data.specialChronicles?.find(s => s.id === 'passion_week')?.events.flatMap(e => e.passages) ?? [];
  const result = [...item.passages];
  for (const link of links) {
    if (wanted.includes(link.verseId) && !result.some(p => p.verseId.split('.')[0] === link.verseId.split('.')[0])) result.push(link);
  }
  return result;
}

// Additional parallel accounts checked against the local chapter files.
export const companionIds: Record<string, string[]> = {
  'event-abraham-call': ['GEN.12.5'],
  'event-jesus-baptism': ['MARK.1.9-11','LUKE.3.21-22'],
  'event-feeding-five-thousand': ['MATT.14.13-21','LUKE.9.10-17','JOHN.6.1-15'],
  'event-resurrection': ['MATT.28.5-8','LUKE.24.1-12','JOHN.20.1-10'],
  'event-jerusalem-deliverance': ['2KGS.19.14-19','ISA.37.14-20'],
  'event-nathan-rebuke': ['PS.51.1-4'],
  'epistle-46': ['1COR.1.1-2','1COR.16.8'],
};

export const sceneLabels: Record<string, string> = {
  'event-creation': '창세기 1–2장', 'event-fall': '창세기 3장',
  'event-flood': '창세기 6–9장', 'event-babel': '창세기 11장',
  'event-abraham-call': '하란 → 가나안', 'event-jacob-bethel': '하란으로 가는 길 · 벧엘',
  'event-jacob-egypt': '가나안 → 애굽', 'event-joseph-sold': '애굽으로 가는 길',
  'event-joseph-ruler': '애굽', 'event-joseph-reunion': '애굽',
};

export function scaleNote(id: HistoryEraId) {
  if (id === 'exile') return '포로기 BC 586–538년 · 표시 범위 BC 608–535년';
  if (id === 'early_church') return '서신은 집필 시기 · AD 70–85년 압축';
  return designs[id].axis;
}
